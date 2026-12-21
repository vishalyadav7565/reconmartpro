import io
import re
import os
import json
import base64
from datetime import datetime, date, timedelta
from typing import List, Dict, Any, Optional, Tuple
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter
import cv2
import numpy as np
import pymupdf as fitz
from rapidocr_onnxruntime import RapidOCR
from sqlalchemy.orm import Session
from sqlalchemy import func

from backend.app.models.medicine import Medicine, MedicineBatch
from backend.app.models.supplier import Supplier, PurchaseInvoice

# Global singleton OCR engine (loads ONNX models once in memory)
_ocr_engine = None


def get_ocr_engine() -> RapidOCR:
    global _ocr_engine
    if _ocr_engine is None:
        _ocr_engine = RapidOCR()
    return _ocr_engine


class InvoiceScannerService:
    @staticmethod
    def preprocess_image(
        cv_img: np.ndarray,
        enhance: bool = True,
        rotate_deg: int = 0,
        max_dim: int = 1200,
    ) -> np.ndarray:
        """
        Resize oversized camera photos, rotate, and enhance faded invoices or dot-matrix print.
        """
        if max_dim > 0:
            h, w = cv_img.shape[:2]
            cur_max = max(h, w)
            if cur_max > max_dim:
                scale = max_dim / float(cur_max)
                cv_img = cv2.resize(
                    cv_img,
                    (int(w * scale), int(h * scale)),
                    interpolation=cv2.INTER_AREA,
                )

        if rotate_deg != 0:
            if rotate_deg == 90:
                cv_img = cv2.rotate(cv_img, cv2.ROTATE_90_CLOCKWISE)
            elif rotate_deg == 180:
                cv_img = cv2.rotate(cv_img, cv2.ROTATE_180)
            elif rotate_deg == 270:
                cv_img = cv2.rotate(cv_img, cv2.ROTATE_90_COUNTERCLOCKWISE)

        if not enhance:
            return cv_img

        # Convert to Grayscale
        if len(cv_img.shape) == 3:
            gray = cv2.cvtColor(cv_img, cv2.COLOR_BGR2GRAY)
        else:
            gray = cv_img

        # Contrast Limited Adaptive Histogram Equalization (CLAHE)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        enhanced = clahe.apply(gray)

        # Fast bilateral filter to smooth dot-matrix noise while preserving font edges
        denoised = cv2.bilateralFilter(enhanced, 5, 50, 50)

        # Convert back to 3-channel for RapidOCR
        return cv2.cvtColor(denoised, cv2.COLOR_GRAY2BGR)

    @staticmethod
    def _rotate_cv(cv_img: np.ndarray, rotate_deg: int) -> np.ndarray:
        if rotate_deg == 90:
            return cv2.rotate(cv_img, cv2.ROTATE_90_CLOCKWISE)
        if rotate_deg == 180:
            return cv2.rotate(cv_img, cv2.ROTATE_180)
        if rotate_deg == 270:
            return cv2.rotate(cv_img, cv2.ROTATE_90_COUNTERCLOCKWISE)
        return cv_img

    @classmethod
    def detect_best_rotation(cls, cv_img: np.ndarray, enhance: bool = True) -> int:
        """
        Automatically detect image orientation (~1s) using RapidOCR's text_detector
        (box aspect ratios) and text_cls (0 vs 180 orientation) on a downscaled copy.
        """
        ocr = get_ocr_engine()
        pre0 = cls.preprocess_image(cv_img, enhance=False, rotate_deg=0, max_dim=800)
        boxes0, _ = ocr.text_detector(pre0)

        if boxes0 is None or len(boxes0) == 0:
            return 0

        horiz = 0
        vert = 0
        for box in boxes0:
            xs = [p[0] for p in box]
            ys = [p[1] for p in box]
            bw = max(xs) - min(xs)
            bh = max(ys) - min(ys)
            if bw >= bh * 1.15:
                horiz += 1
            elif bh >= bw * 1.15:
                vert += 1

        # Determine whether upright text is already horizontal (0/180) or rotated 90 deg (270/90)
        candidate_deg = 0 if horiz >= vert else 270
        test_img = pre0 if candidate_deg == 0 else cls._rotate_cv(pre0, 270)
        test_boxes = boxes0 if candidate_deg == 0 else ocr.text_detector(test_img)[0]

        if test_boxes is not None and len(test_boxes) > 0:
            try:
                sample = test_boxes[:25]
                crops = ocr.get_crop_img_list(test_img, sample)
                if crops:
                    _, cls_res, _ = ocr.text_cls(crops)
                    upside_down = sum(1 for lbl, conf in cls_res if lbl == '180' and float(conf) >= 0.75)
                    upright = sum(1 for lbl, conf in cls_res if lbl == '0' and float(conf) >= 0.75)
                    if upside_down > upright * 1.5 and upside_down >= 4:
                        return 180 if candidate_deg == 0 else 90
            except Exception:
                pass

        return candidate_deg

    @staticmethod
    def normalize_string(text: str) -> str:
        """Lowercase and remove non-alphanumeric chars for resilient matching."""
        return re.sub(r'[^a-z0-9]', '', text.lower())

    @staticmethod
    def parse_expiry_date(text: str) -> Tuple[Optional[str], Optional[str]]:
        """
        Extract and normalize expiry dates into ISO 'YYYY-MM-DD' (last day of month).
        Handles: MM/YY, MM/YYYY, Mon-YY, MM-YY, etc.
        Avoids matching decimal prices/quantities like '2.00'.
        """
        text = text.strip()
        months = {
            'jan': 1, 'feb': 2, 'mar': 3, 'apr': 4, 'may': 5, 'jun': 6,
            'jul': 7, 'aug': 8, 'sep': 9, 'oct': 10, 'nov': 11, 'dec': 12
        }

        # Check for Mon-YY or Mon/YY (e.g. Dec-26, Mar/2027)
        text_mon_match = re.search(r'\b([A-Za-z]{3})[\/\-](\d{2,4})\b', text)
        if text_mon_match:
            mon_str = text_mon_match.group(1).lower()
            year_str = text_mon_match.group(2)
            if mon_str in months:
                month = months[mon_str]
                year = int(year_str)
                if year < 100:
                    year += 2000
                if 2018 <= year <= 2045:
                    day = 28 if month == 2 else (30 if month in [4, 6, 9, 11] else 31)
                    exp_date = date(year, month, day)
                    warning = "EXPIRED" if exp_date < date.today() else None
                    return exp_date.isoformat(), warning

        # Check for MM/YY, MM-YY, MM/YYYY (strictly '/' or '-', never '.' like 2.00)
        num_match = re.search(r'\b(\d{1,2})[\/\-](\d{2,4})\b', text)
        if num_match:
            month = int(num_match.group(1))
            year = int(num_match.group(2))
            if 1 <= month <= 12:
                if year < 100:
                    year += 2000
                if 2018 <= year <= 2045:
                    day = 28 if month == 2 else (30 if month in [4, 6, 9, 11] else 31)
                    try:
                        exp_date = date(year, month, day)
                        warning = "EXPIRED" if exp_date < date.today() else None
                        return exp_date.isoformat(), warning
                    except Exception:
                        pass

        return None, "Invalid or missing expiry date"

    @staticmethod
    def extract_clean_number(text: str) -> float:
        """Strip non-numeric characters (except period) and convert to float."""
        clean = re.sub(r'[^0-9\.]', '', text.replace(',', '.'))
        # Handle multiple dots if OCR misread comma as dot
        if clean.count('.') > 1:
            parts = clean.split('.')
            clean = ''.join(parts[:-1]) + '.' + parts[-1]
        try:
            return float(clean)
        except Exception:
            return 0.0

    @staticmethod
    def extract_decimal_tokens(text: str) -> List[float]:
        """Extract all decimal/numeric values from a potentially merged OCR token (e.g. '25.004.70' -> [25.0, 4.7])."""
        normalized = text.replace(',', '.')
        # Split merged two-decimal prices like 25.004.70 or 45.553.00
        matches = re.findall(r'\d+\.\d{2}', normalized)
        if matches:
            return [float(m) for m in matches]
        val = InvoiceScannerService.extract_clean_number(text)
        return [val] if val > 0 else []

    @staticmethod
    def extract_qty_number(text: str) -> int:
        """
        Parse quantity tokens including dot-matrix values with pen tick marks
        like '2.00/', '2.007', '6.007', '6-00/', '2.00+'.
        """
        clean = text.strip().replace(',', '.')
        m = re.match(r'^(\d+)[.\-]00[\/\+71\|]*$', clean)
        if m:
            return int(m.group(1))
        m2 = re.match(r'^(\d+)(?:\.\d{1,2})?', clean)
        if m2:
            val = int(m2.group(1))
            if 0 < val <= 10000:
                return val
        return 0

    @staticmethod
    def is_hsn_token(text: str) -> bool:
        t = re.sub(r'\s+', '', text)
        return bool(re.match(r'^\d{6,8}$', t))

    @staticmethod
    def is_pack_token(text: str) -> bool:
        t = text.strip().upper()
        return bool(
            re.match(r'^\d+\s*(?:ML|GM|G|MG|TAB|TABS|CAP|CAPS|\'S|S|VIAL|AMP)$', t)
            or re.match(r'^\d+\s*[Xx\*]\s*\d+$', t)
        )

    @staticmethod
    def render_pdf_to_images(file_bytes: bytes) -> List[np.ndarray]:
        """Convert PDF pages to numpy BGR images using PyMuPDF (fitz) at 250 DPI."""
        images = []
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        for page_idx in range(min(len(doc), 10)):
            page = doc[page_idx]
            pix = page.get_pixmap(dpi=250)
            img_data = pix.tobytes("png")
            nparr = np.frombuffer(img_data, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            if img is not None:
                images.append(img)
        doc.close()
        return images

    @classmethod
    def match_medicine_in_db(cls, db: Session, parsed_name: str, parsed_batch: str, parsed_pack: int) -> Dict[str, Any]:
        """
        Match extracted medicine name against existing medicines in SQLite database.
        """
        clean_target = cls.normalize_string(parsed_name)
        if not clean_target:
            return {
                "match_status": "NEW_PRODUCT",
                "matched_medicine_id": None,
                "matched_medicine_name": parsed_name,
                "matched_dosage_form": "Tablet",
                "batch_action": "CREATE_NEW",
                "existing_batch_id": None,
                "confidence": 0
            }

        all_meds = db.query(Medicine).filter(Medicine.is_active == True).all()
        best_med = None
        best_score = 0

        target_numbers = set(re.findall(r'\b\d+\b', parsed_name.lower()))

        for med in all_meds:
            med_clean = cls.normalize_string(med.name)
            med_brand_clean = cls.normalize_string(med.brand) if med.brand else ""

            med_numbers = set(re.findall(r'\b\d+\b', med.name.lower()))
            if target_numbers and med_numbers and not (target_numbers & med_numbers):
                continue

            if clean_target == med_clean or clean_target == med_brand_clean:
                best_med = med
                best_score = 100
                break

            if len(clean_target) > 4 and (clean_target in med_clean or med_clean in clean_target):
                score = 88
                if score > best_score:
                    best_score = score
                    best_med = med

            t_tokens = set(re.findall(r'[a-z0-9]+', parsed_name.lower()))
            m_tokens = set(re.findall(r'[a-z0-9]+', med.name.lower()))
            common = t_tokens & m_tokens
            if common:
                score = int((len(common) * 2 / (len(t_tokens) + len(m_tokens))) * 90)
                if score > best_score and score >= 70:
                    best_score = score
                    best_med = med

        if best_med and best_score >= 70:
            clean_batch = parsed_batch.strip()
            existing_batch = None
            if clean_batch:
                existing_batch = db.query(MedicineBatch).filter(
                    MedicineBatch.medicine_id == best_med.id,
                    MedicineBatch.batch_no.ilike(clean_batch)
                ).first()

            return {
                "match_status": "EXACT_MATCH" if best_score >= 95 else "POTENTIAL_MATCH",
                "matched_medicine_id": best_med.id,
                "matched_medicine_name": best_med.name,
                "matched_dosage_form": best_med.dosage_form,
                "matched_units_per_strip": best_med.units_per_strip,
                "matched_gst_rate": best_med.gst_rate,
                "batch_action": "UPDATE_EXISTING" if existing_batch else "CREATE_NEW",
                "existing_batch_id": existing_batch.id if existing_batch else None,
                "current_stock_strips": existing_batch.quantity_strips if existing_batch else 0,
                "confidence": best_score
            }
        else:
            return {
                "match_status": "NEW_PRODUCT",
                "matched_medicine_id": None,
                "matched_medicine_name": parsed_name,
                "matched_dosage_form": "Tablet",
                "matched_units_per_strip": parsed_pack if parsed_pack > 0 else 10,
                "matched_gst_rate": 12.0,
                "batch_action": "CREATE_NEW",
                "existing_batch_id": None,
                "current_stock_strips": 0,
                "confidence": 0
            }

    @classmethod
    def match_supplier_in_db(cls, db: Session, gstin: str, name: str) -> Optional[Supplier]:
        """Find matching supplier in database by GSTIN or Name."""
        if gstin:
            supp = db.query(Supplier).filter(Supplier.gstin.ilike(gstin.strip())).first()
            if supp:
                return supp
        if name:
            clean_name = cls.normalize_string(name)
            for supp in db.query(Supplier).all():
                if clean_name in cls.normalize_string(supp.name) or cls.normalize_string(supp.name) in clean_name:
                    return supp
        return None

    @staticmethod
    def _cluster_rows(all_ocr_results: List[Any], y_tolerance: Optional[float] = None) -> List[List[Dict[str, Any]]]:
        """Convert RapidOCR boxes into top-to-bottom horizontal rows sorted left-to-right."""
        blocks = []
        heights = []
        for box, text, conf in all_ocr_results:
            text = text.strip()
            if not text:
                continue
            xs = [p[0] for p in box]
            ys = [p[1] for p in box]
            bh = max(ys) - min(ys)
            if bh > 0:
                heights.append(bh)
            blocks.append({
                "text": text,
                "conf": float(conf),
                "y": sum(ys) / len(ys),
                "y_top": min(ys),
                "h": bh,
                "x": min(xs),
                "x_right": max(xs),
                "box": box,
            })

        if y_tolerance is None:
            if heights:
                med_h = sorted(heights)[len(heights) // 2]
                y_tolerance = max(8.0, min(18.0, med_h * 0.62))
            else:
                y_tolerance = 14.0

        blocks.sort(key=lambda b: b["y"])

        rows: List[List[Dict[str, Any]]] = []
        current_row: List[Dict[str, Any]] = []
        anchor_y: Optional[float] = None

        for b in blocks:
            if anchor_y is None:
                anchor_y = b["y"]
                current_row.append(b)
            elif abs(b["y"] - anchor_y) <= y_tolerance:
                current_row.append(b)
            else:
                current_row.sort(key=lambda item: item["x"])
                rows.append(current_row)
                current_row = [b]
                anchor_y = b["y"]

        if current_row:
            current_row.sort(key=lambda item: item["x"])
            rows.append(current_row)

        return rows

    @staticmethod
    def _detect_table_columns(rows: List[List[Dict[str, Any]]]) -> Tuple[Optional[int], Dict[str, float]]:
        """
        Locate the table header row and extract X-positions of key columns.
        Supports merged header bands (e.g. 2 sub-lines within 16px).
        """
        header_kw = re.compile(
            r'\b(HSN|ITEM|DESC\w*|PARTICULAR\w*|PRODUCT|PACK|QTY|QUANTITY|FREE|RATE|PTR|DIS\w*|AMOUNT|AMT|SGST|CGST|GST|NET\s*RATE|NETRATE|MRP|NRP|BATCH|EXP\w*)\b',
            re.IGNORECASE,
        )

        for idx, row in enumerate(rows):
            row_text = " ".join(b["text"] for b in row)
            hits = header_kw.findall(row_text)
            if len(hits) < 3:
                continue

            # Include adjacent sub-header row within 16px if it also looks like header labels
            header_blocks = list(row)
            row_y = sum(b["y"] for b in row) / len(row)
            last_header_idx = idx
            if idx + 1 < len(rows):
                next_y = sum(b["y"] for b in rows[idx + 1]) / len(rows[idx + 1])
                next_text = " ".join(b["text"] for b in rows[idx + 1])
                if abs(next_y - row_y) <= 16 and header_kw.findall(next_text):
                    header_blocks.extend(rows[idx + 1])
                    last_header_idx = idx + 1

            def interp_x(b_dict: Dict[str, Any], kw_pattern: str) -> float:
                raw_t = b_dict["text"].upper()
                m = re.search(kw_pattern, raw_t)
                box_w = max(1.0, b_dict["x_right"] - b_dict["x"])
                if not m or len(raw_t) == 0:
                    return (b_dict["x"] + b_dict["x_right"]) / 2.0
                center_ratio = ((m.start() + m.end()) / 2.0) / float(len(raw_t))
                return b_dict["x"] + box_w * center_ratio

            cols: Dict[str, float] = {}
            for b in header_blocks:
                t = b["text"].upper()
                if "HSN" in t and "hsn" not in cols:
                    cols["hsn"] = interp_x(b, r'HSN')
                if ("ITEM" in t or "DESC" in t or "PRODUCT" in t or "PARTICULAR" in t) and "desc" not in cols:
                    cols["desc"] = interp_x(b, r'(?:ITEM|DESC\w*|PRODUCT|PARTICULAR\w*)')
                if "PACK" in t and "pack" not in cols:
                    cols["pack"] = interp_x(b, r'PACK')
                if ("QTY" in t or "QUANTITY" in t) and "qty" not in cols:
                    cols["qty"] = interp_x(b, r'(?:QTY|QUANTITY)')
                if "FREE" in t and "free" not in cols:
                    cols["free"] = interp_x(b, r'FREE')
                if ("NETRATE" in t or "NET RATE" in t) and "net_rate" not in cols:
                    cols["net_rate"] = interp_x(b, r'NET\s*RATE')
                if re.search(r'(?<!NET)\bRATE\b', t) and "rate" not in cols:
                    cols["rate"] = interp_x(b, r'(?<!NET)\bRATE\b')
                if ("DIS" in t) and "disc" not in cols:
                    cols["disc"] = interp_x(b, r'DIS\w*')
                if ("AMOUNT" in t or re.search(r'\bAMT\b', t)) and "amount" not in cols:
                    cols["amount"] = interp_x(b, r'(?:AMOUNT|AMT)')
                if ("SGST" in t or "CGST" in t or "GST" in t) and "gst" not in cols:
                    cols["gst"] = interp_x(b, r'(?:SGST(?:\s*\+\s*CGST)?|CGST|GST)')
                if ("MRP" in t or "NRP" in t) and "mrp" not in cols:
                    cols["mrp"] = interp_x(b, r'(?:MRP|NRP)')
                if "BATCH" in t and "batch" not in cols:
                    cols["batch"] = interp_x(b, r'BATCH')
                if ("EXP" in t or "EXO" in t) and "exp" not in cols:
                    cols["exp"] = interp_x(b, r'(?:EXP\w*|EXO\w*)')

            return last_header_idx, cols

        return None, {}

    @classmethod
    def _parse_row_with_columns(
        cls,
        row: List[Dict[str, Any]],
        cols: Dict[str, float],
        row_id_counter: int,
        db: Session,
    ) -> Optional[Dict[str, Any]]:
        """Parse a single table body row using midpoint binning across detected column centers."""
        pack_x = cols.get("pack", 300.0)
        qty_x = cols.get("qty", 380.0)
        free_x = cols.get("free", qty_x + 42.0)
        rate_x = cols.get("rate", 480.0)
        disc_x = cols.get("disc", rate_x + 45.0)
        amount_x = cols.get("amount", disc_x + 50.0)
        gst_x = cols.get("gst", amount_x + 50.0)
        net_rate_x = cols.get("net_rate", gst_x + 80.0)
        mrp_x = cols.get("mrp", net_rate_x + 50.0)
        exp_x = cols.get("exp", mrp_x + 90.0)

        # Midpoint boundaries between adjacent columns (scaled relative to column spacing)
        col_gap = max(35.0, abs(qty_x - pack_x))
        b_desc_pack = pack_x - col_gap * 0.55
        b_pack_qty = (pack_x + qty_x) / 2.0
        b_qty_rate = (max(qty_x, free_x) + rate_x) / 2.0 if "free" in cols else (qty_x + rate_x) / 2.0
        b_rate_amt = (max(rate_x, disc_x) + amount_x) / 2.0
        b_amt_gst = (amount_x + gst_x) / 2.0
        b_gst_net = (gst_x + net_rate_x) / 2.0
        b_net_mrp = (net_rate_x + mrp_x) / 2.0
        b_mrp_exp = exp_x - max(35.0, (exp_x - mrp_x) * 0.35)

        hsn_code = "3004"
        med_name_parts: List[str] = []
        name_conf = 0.9
        pack_str = ""
        pack_size = 10
        qty = 0
        free_qty = 0
        rate = 0.0
        disc = 0.0
        gst_rate = 12.0
        net_rate = 0.0
        mrp = 0.0
        batch_no = ""
        expiry_iso = None
        exp_warning = None

        for b in row:
            txt = b["text"].strip()
            x = b["x"]
            x_mid = (b["x"] + b["x_right"]) / 2.0

            # 1. HSN column (far left)
            if x < b_desc_pack - 40 and cls.is_hsn_token(txt):
                hsn_code = txt
                continue

            # 2. Item Description column
            if x < b_desc_pack and x_mid < b_desc_pack + 15:
                if not re.match(r'^[\d\.\-\/]+$', txt):
                    med_name_parts.append(txt)
                    name_conf = min(name_conf, b["conf"]) if med_name_parts else b["conf"]
                continue

            # 3. Pack column
            if x_mid < b_pack_qty:
                if cls.is_pack_token(txt) or re.match(r'^\d+$', txt):
                    pack_str = txt.upper()
                    pm = re.search(r'(\d+)', pack_str)
                    if pm:
                        pack_size = int(pm.group(1))
                continue

            # 4. Expiry column (far right)
            if x_mid >= b_mrp_exp:
                exp_val, warn = cls.parse_expiry_date(txt)
                if exp_val:
                    expiry_iso = exp_val
                    exp_warning = warn
                    continue

            # 5. MRP + Batch No zone
            if x_mid >= b_net_mrp and x_mid < b_mrp_exp:
                merged = re.match(r'^(\d+(?:[.,]\d{1,2})?)\s*([A-Z0-9\-\:\/]{4,16})$', txt.upper())
                if merged:
                    mrp_candidate = cls.extract_clean_number(merged.group(1))
                    if mrp == 0.0 and mrp_candidate >= 0:
                        mrp = mrp_candidate
                    batch_candidate = merged.group(2).replace(':', '')
                    if not batch_no and (any(c.isalpha() for c in batch_candidate) or (len(batch_candidate) >= 6 and '.' not in batch_candidate)):
                        batch_no = batch_candidate
                    continue

                clean_tok = txt.upper().replace(':', '')
                if re.match(r'^[A-Z0-9\-\/]{4,16}$', clean_tok) and not re.match(r'^\d+\.\d+$', clean_tok):
                    if not batch_no and (any(c.isalpha() for c in clean_tok) or len(clean_tok) >= 6):
                        batch_no = clean_tok
                    continue

                vals = cls.extract_decimal_tokens(txt)
                if vals and mrp == 0.0:
                    mrp = vals[0]
                continue

            # 6. QTY / Free zone
            if x_mid < b_qty_rate:
                q_val = cls.extract_qty_number(txt)
                if q_val > 0 and qty == 0:
                    qty = q_val
                elif q_val > 0 and "free" in cols and abs(x_mid - free_x) < abs(x_mid - qty_x):
                    free_qty = q_val
                continue

            # 7. Rate / Disc zone (often merged like '25.004.70' or '56.96 14.00')
            if x_mid < b_rate_amt:
                vals = cls.extract_decimal_tokens(txt)
                if len(vals) >= 2:
                    if rate == 0.0:
                        rate = vals[0]
                    if disc == 0.0:
                        disc = vals[1]
                elif len(vals) == 1:
                    if abs(x_mid - disc_x) < abs(x_mid - rate_x) and rate > 0:
                        disc = vals[0]
                    elif rate == 0.0:
                        rate = vals[0]
                    elif disc == 0.0:
                        disc = vals[0]
                continue

            # 8. Amount zone (skip; computed from qty/rate/disc/gst)
            if x_mid < b_amt_gst:
                continue

            # 9. SGST + CGST zone (e.g. '2.50+ 2.50')
            if x_mid < b_gst_net:
                gst_parts = re.findall(r'\d+(?:\.\d+)?', txt)
                if len(gst_parts) >= 2:
                    gst_rate = float(gst_parts[0]) + float(gst_parts[1])
                elif len(gst_parts) == 1:
                    val = float(gst_parts[0])
                    gst_rate = val * 2 if val in (2.5, 6.0, 9.0, 14.0) else val
                continue

            # 10. NetRate zone
            if x_mid < b_net_mrp:
                vals = cls.extract_decimal_tokens(txt)
                if vals:
                    net_rate = vals[0]
                continue

        med_name = " ".join(med_name_parts).strip()
        # Strip merged leading HSN code (e.g. "30029090 METROGYL SYP") or explicit serial prefix ("1. DOLO")
        hsn_prefix = re.match(r'^(\d{6,8})\s+(.+)$', med_name)
        if hsn_prefix:
            if hsn_code == "3004":
                hsn_code = hsn_prefix.group(1)
            med_name = hsn_prefix.group(2).strip()
        med_name = re.sub(r'^\d+[\.\-]\s*', '', med_name).strip()
        if not med_name or len(med_name) < 3:
            return None

        # Fix common OCR artifact '0' inside SYP names if needed? Keep raw clean name
        if qty <= 0:
            qty = 1

        # Infer dosage form from name/pack
        upper_ctx = f"{med_name} {pack_str}".upper()
        dosage_form = "Tablet"
        if "SYP" in upper_ctx or "SYRUP" in upper_ctx or "SUSP" in upper_ctx:
            dosage_form = "Syrup"
        elif "DROP" in upper_ctx:
            dosage_form = "Drops"
        elif "INJ" in upper_ctx:
            dosage_form = "Injection"
        elif "CAP" in upper_ctx:
            dosage_form = "Capsule"
        elif "OINT" in upper_ctx or "CREAM" in upper_ctx or "GEL" in upper_ctx:
            dosage_form = "Ointment"

        if not batch_no:
            batch_no = f"BT-{datetime.now().strftime('%m%y')}-{row_id_counter:02d}"

        if not expiry_iso:
            expiry_iso = (date.today() + timedelta(days=730)).isoformat()
            exp_warning = "Expiry estimated (please verify from bill)"

        if rate == 0.0 and net_rate > 0:
            rate = net_rate
        if mrp <= 0 and rate > 0:
            mrp = round(rate * 1.35, 2)
        selling_rate = round(mrp if mrp > 0 else rate * 1.25, 2)

        net_cost = qty * rate * (1.0 - (disc / 100.0))
        tax_amt = net_cost * (gst_rate / 100.0)
        line_total = round(net_cost + tax_amt, 2)

        match_info = cls.match_medicine_in_db(db, med_name, batch_no, pack_size)

        warnings = []
        if exp_warning:
            warnings.append(exp_warning)
        if rate <= 0:
            warnings.append("Purchase rate is 0.00")
        if mrp <= 0:
            warnings.append("MRP is 0.00")
        if name_conf < 0.70:
            warnings.append("Low OCR confidence on medicine name")

        return {
            "row_id": row_id_counter,
            "medicine_name": med_name,
            "company": "Pharma Manufacturer",
            "salt_composition": "",
            "hsn_code": hsn_code,
            "dosage_form": match_info.get("matched_dosage_form", dosage_form) if match_info["matched_medicine_id"] else dosage_form,
            "pack_size": pack_size,
            "batch_no": batch_no,
            "mfg_date": (date.today() - timedelta(days=90)).isoformat(),
            "expiry_date": expiry_iso,
            "quantity_strips": qty,
            "free_strips": free_qty,
            "purchase_rate_per_strip": round(rate, 2),
            "mrp_per_strip": round(mrp, 2),
            "selling_price_per_strip": selling_rate,
            "discount_percent": round(disc, 2),
            "gst_rate": round(gst_rate, 2),
            "line_total": line_total,
            "ocr_confidence": round(name_conf * 100, 1),
            "match_status": match_info["match_status"],
            "matched_medicine_id": match_info["matched_medicine_id"],
            "matched_medicine_name": match_info["matched_medicine_name"],
            "batch_action": match_info["batch_action"],
            "existing_batch_id": match_info.get("existing_batch_id"),
            "current_stock_strips": match_info.get("current_stock_strips", 0),
            "warnings": warnings,
            "is_selected": True,
        }

    @classmethod
    def process_invoice(
        cls,
        file_bytes: bytes,
        filename: str,
        db: Session,
        enhance: bool = True,
        rotate_deg: int = 0
    ) -> Dict[str, Any]:
        """
        Full End-to-End Offline Wholesale Invoice Scanner & Extractor.
        Supports:
        - Image (JPEG, PNG, WEBP) with automatic orientation detection
        - Multi-page PDF
        """
        ocr = get_ocr_engine()
        ext = filename.lower().split('.')[-1] if '.' in filename else ''
        images = []

        if ext == 'pdf':
            images = cls.render_pdf_to_images(file_bytes)
        else:
            nparr = np.frombuffer(file_bytes, np.uint8)
            cv_img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            if cv_img is not None:
                images.append(cv_img)

        if not images:
            raise ValueError("Unable to read image or PDF file. Please ensure file is a valid image or PDF.")

        effective_rotate = rotate_deg
        if effective_rotate == 0:
            effective_rotate = cls.detect_best_rotation(images[0], enhance=enhance)

        # Prepare base64 preview of first page for review interface (capped at 1200px)
        first_img = cls._rotate_cv(images[0], effective_rotate)
        fh, fw = first_img.shape[:2]
        if max(fh, fw) > 1200:
            p_scale = 1200.0 / float(max(fh, fw))
            first_img = cv2.resize(first_img, (int(fw * p_scale), int(fh * p_scale)), interpolation=cv2.INTER_AREA)
        _, buffer = cv2.imencode('.jpg', first_img, [cv2.IMWRITE_JPEG_QUALITY, 80])
        preview_base64 = f"data:image/jpeg;base64,{base64.b64encode(buffer).decode('utf-8')}"

        all_ocr_results = []
        for img in images:
            preprocessed = cls.preprocess_image(img, enhance=enhance, rotate_deg=effective_rotate)
            ocr_res, _ = ocr(preprocessed)
            if ocr_res:
                all_ocr_results.extend(ocr_res)

        # -------------------------------------------------------------
        # STEP 1: Parse Header Information (Supplier, GSTIN, Invoice #, Date)
        # -------------------------------------------------------------
        rows = cls._cluster_rows(all_ocr_results)
        full_text = " \n ".join([res[1] for res in all_ocr_results])

        # 1. GSTIN Regex
        gstin_match = re.search(r'\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}Z[A-Z\d]{1}\b', full_text.upper())
        gstin = gstin_match.group(0) if gstin_match else ""

        # 2. Drug License (DL) Regex (require explicit label separator, never match batch like DLSL424)
        dl_match = re.search(
            r'\b(?:20B|21B|DL\s*NO|D\.L\.?\s*NO|LIC\.?\s*NO)\b[\s\:\.\#\-]+([A-Z0-9\-\/]{4,25})',
            full_text,
            re.IGNORECASE,
        )
        dl_number = dl_match.group(1).strip() if dl_match else ""

        # 3. Invoice / Estimate Number Regex
        inv_match = re.search(
            r'(?:EST\.?\s*NO|INV(?:OICE)?\.?\s*NO|BILL\.?\s*NO|VOUCHER\s*NO|CHALLAN\s*NO)[\s\:\.\#\-]*([A-Z0-9][A-Z0-9\-\/]{2,20})',
            full_text,
            re.IGNORECASE,
        )
        if not inv_match:
            inv_match = re.search(
                r'\b(?:INV|INVOICE|BILL|EST)\b[\s\:\.\#\-]+([A-Z0-9][A-Z0-9\-\/]{2,20})',
                full_text,
                re.IGNORECASE,
            )
        invoice_no = inv_match.group(1).strip() if inv_match else f"INV-{datetime.now().strftime('%Y%m%d%H%M')}"

        # 4. Invoice Date Regex
        date_match = re.search(r'(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})', full_text)
        invoice_date_iso = None
        if date_match:
            raw_d = date_match.group(1).replace('.', '/').replace('-', '/')
            parts = raw_d.split('/')
            if len(parts) == 3:
                try:
                    d, m, y = int(parts[0]), int(parts[1]), int(parts[2])
                    if y < 100:
                        y += 2000
                    invoice_date_iso = date(y, m, d).isoformat()
                except Exception:
                    invoice_date_iso = date.today().isoformat()
        if not invoice_date_iso:
            invoice_date_iso = date.today().isoformat()

        # 5. Grand Total / Net Value Regex (handles inline AND tabular footer values)
        total_match = re.search(
            r'(?:GRAND\s*TOTAL|NET\s*VALUE|NET\s*AMT|NET\s*PAYABLE|INVOICE\s*VALUE|TOTAL\s*AMOUNT)[\s\:\=₹Rs\.]*([\d\,]+\.\d{1,2}|\d[\d\,]{1,10})',
            full_text,
            re.IGNORECASE,
        )
        grand_total = cls.extract_clean_number(total_match.group(1)) if total_match else 0.0

        if grand_total == 0.0:
            # Look for tabular footer label like 'Net Value' with numeric value directly below it
            for r_idx, r in enumerate(rows):
                for b in r:
                    if re.search(r'(?:NET\s*VALUE|NET\s*AMT|GRAND\s*TOTAL|NET\s*PAYABLE)', b["text"], re.IGNORECASE):
                        label_x = (b["x"] + b["x_right"]) / 2.0
                        for next_r in rows[r_idx + 1: r_idx + 4]:
                            for nb in next_r:
                                nb_x = (nb["x"] + nb["x_right"]) / 2.0
                                if abs(nb_x - label_x) <= 75:
                                    val = cls.extract_clean_number(nb["text"])
                                    if val > 0:
                                        grand_total = val
                                        break
                            if grand_total > 0:
                                break
                    if grand_total > 0:
                        break
                if grand_total > 0:
                    break

        # 6. Supplier Name detection
        supplier_name = "Wholesale Pharma Distributor"
        for idx in range(min(len(all_ocr_results), 8)):
            line_str = all_ocr_results[idx][1].strip()
            if len(line_str) > 4 and not re.search(
                r'(TAX|INVOICE|GSTIN|BILL|ORIGINAL|DUPLICATE|PAGE|ESTIMATE|FSTIMATE|DATE|EST\.?\s*NO)',
                line_str,
                re.IGNORECASE,
            ):
                supplier_name = line_str
                break

        matched_supplier = cls.match_supplier_in_db(db, gstin, supplier_name)
        supplier_id = matched_supplier.id if matched_supplier else None
        if matched_supplier:
            supplier_name = matched_supplier.name

        # Check for Duplicate Invoice
        is_duplicate = False
        duplicate_msg = ""
        if invoice_no and supplier_id:
            existing_inv = db.query(PurchaseInvoice).filter(
                PurchaseInvoice.supplier_id == supplier_id,
                PurchaseInvoice.supplier_invoice_no.ilike(invoice_no.strip())
            ).first()
            if existing_inv:
                is_duplicate = True
                duplicate_msg = f"Duplicate Warning: Invoice #{invoice_no} from this supplier was already imported on {existing_inv.invoice_date} (System Ref: {existing_inv.purchase_no})."

        # -------------------------------------------------------------
        # STEP 2: Identify Medicine Line Items (Column-Aware + Fallback)
        # -------------------------------------------------------------
        parsed_items: List[Dict[str, Any]] = []
        row_id_counter = 1

        footer_pattern = re.compile(
            r'(SUB\s*T[OE]TAL|TAXABLE\s*AMT|NET\s*VALUE|GRAND\s*TOTAL|TOT\.?\s*[QA]TY|CRDR|RUPEES\s+.*\s+ONLY|BANK\s*NAME|IFSC|AUTHORIZED\s*SIGN)',
            re.IGNORECASE,
        )
        ignore_row_patterns = re.compile(
            r'(HSN|BATCH|EXPIRY|RATE|AMOUNT|SUBTOTAL|CGST|SGST|IGST|TERMS|CONDITIONS|SIGNATURE|AUTHORIZED|BANK\s*NAME|IFSC|GSTIN|PAN\s*NO|TOTAL\s*QTY)',
            re.IGNORECASE,
        )

        header_idx, cols = cls._detect_table_columns(rows)

        if header_idx is not None and cols:
            for r in rows[header_idx + 1:]:
                row_text = " ".join(b["text"] for b in r)
                if footer_pattern.search(row_text):
                    break
                parsed = cls._parse_row_with_columns(r, cols, row_id_counter, db)
                if parsed:
                    parsed_items.append(parsed)
                    row_id_counter += 1
        else:
            # Generic fallback when no table header row is recognized
            for r in rows:
                row_text = " ".join([b["text"] for b in r])
                if footer_pattern.search(row_text):
                    break
                if ignore_row_patterns.search(row_text) and not re.search(r'\b(TAB|CAP|SYP|INJ|OINT|SUSP|GEL|DROP)\b', row_text, re.IGNORECASE):
                    continue

                has_expiry_match = re.search(r'\b(\d{1,2}[\/\-]\d{2,4})\b', row_text)
                numbers = [
                    cls.extract_clean_number(b["text"])
                    for b in r
                    if cls.extract_clean_number(b["text"]) > 0 and not cls.is_hsn_token(b["text"])
                ]

                if len(numbers) >= 2 or has_expiry_match:
                    med_name = ""
                    name_conf = 0.9
                    other_tokens = []
                    hsn_code = "3004"

                    for b in r:
                        txt = b["text"]
                        if cls.is_hsn_token(txt):
                            hsn_code = txt
                            continue
                        if not med_name and not re.match(r'^[\d\.\-\/]+$', txt) and len(txt) > 2:
                            med_name = txt
                            name_conf = b["conf"]
                        else:
                            other_tokens.append(b)

                    if not med_name or len(med_name) < 3:
                        continue

                    med_name = re.sub(r'^\d+[\.\-\s]+', '', med_name).strip()

                    pack_size = 10
                    pack_match = re.search(r'(\d+)\s*(?:\'S|T|TAB|CAP|ML|VIAL|S)\b', row_text, re.IGNORECASE)
                    if pack_match:
                        try:
                            pack_size = int(pack_match.group(1))
                        except Exception:
                            pack_size = 10

                    batch_no = ""
                    for b in other_tokens:
                        t = b["text"].upper()
                        if cls.is_pack_token(t) or cls.is_hsn_token(t):
                            continue
                        if re.match(r'^[A-Z0-9\-\/]{4,14}$', t) and any(c.isalpha() for c in t) and not re.match(r'^\d{1,2}[\/\-]\d{2,4}$', t):
                            batch_no = t
                            break
                    if not batch_no:
                        batch_no = f"BT-{datetime.now().strftime('%m%y')}-{row_id_counter:02d}"

                    expiry_iso, exp_warning = None, None
                    for b in other_tokens:
                        exp_iso, warn = cls.parse_expiry_date(b["text"])
                        if exp_iso:
                            expiry_iso = exp_iso
                            exp_warning = warn
                            break
                    if not expiry_iso:
                        expiry_iso = (date.today() + timedelta(days=730)).isoformat()
                        exp_warning = "Expiry estimated (please verify from bill)"

                    qty = 10
                    free_qty = 0
                    rate = 0.0
                    mrp = 0.0
                    disc = 0.0
                    gst_rate = 12.0

                    float_nums = []
                    for b in other_tokens:
                        if cls.is_hsn_token(b["text"]) or cls.is_pack_token(b["text"]):
                            continue
                        n = cls.extract_clean_number(b["text"])
                        if n > 0:
                            float_nums.append((n, b["conf"]))

                    if len(float_nums) == 1:
                        rate = float_nums[0][0]
                        mrp = round(rate * 1.35, 2)
                    elif len(float_nums) >= 2:
                        if float_nums[0][0].is_integer() and float_nums[0][0] <= 1000:
                            qty = int(float_nums[0][0])
                            rate = float_nums[1][0]
                        else:
                            rate = float_nums[0][0]
                            qty = int(float_nums[1][0]) if float_nums[1][0].is_integer() else 10
                        mrp = float_nums[2][0] if len(float_nums) >= 3 else round(rate * 1.35, 2)

                    selling_rate = round(max(rate * 1.15, mrp), 2)
                    if mrp < rate:
                        mrp = round(rate * 1.35, 2)

                    net_cost = qty * rate * (1.0 - (disc / 100.0))
                    tax_amt = net_cost * (gst_rate / 100.0)
                    line_total = round(net_cost + tax_amt, 2)

                    match_info = cls.match_medicine_in_db(db, med_name, batch_no, pack_size)

                    warnings = []
                    if exp_warning:
                        warnings.append(exp_warning)
                    if rate <= 0:
                        warnings.append("Purchase rate is 0.00")
                    if mrp <= 0:
                        warnings.append("MRP is 0.00")
                    if name_conf < 0.70:
                        warnings.append("Low OCR confidence on medicine name")

                    parsed_items.append({
                        "row_id": row_id_counter,
                        "medicine_name": med_name,
                        "company": "Pharma Manufacturer",
                        "salt_composition": "",
                        "hsn_code": hsn_code,
                        "dosage_form": match_info.get("matched_dosage_form", "Tablet"),
                        "pack_size": pack_size,
                        "batch_no": batch_no,
                        "mfg_date": (date.today() - timedelta(days=90)).isoformat(),
                        "expiry_date": expiry_iso,
                        "quantity_strips": qty,
                        "free_strips": free_qty,
                        "purchase_rate_per_strip": rate,
                        "mrp_per_strip": mrp,
                        "selling_price_per_strip": selling_rate,
                        "discount_percent": disc,
                        "gst_rate": gst_rate,
                        "line_total": line_total,
                        "ocr_confidence": round(name_conf * 100, 1),
                        "match_status": match_info["match_status"],
                        "matched_medicine_id": match_info["matched_medicine_id"],
                        "matched_medicine_name": match_info["matched_medicine_name"],
                        "batch_action": match_info["batch_action"],
                        "existing_batch_id": match_info.get("existing_batch_id"),
                        "current_stock_strips": match_info.get("current_stock_strips", 0),
                        "warnings": warnings,
                        "is_selected": True,
                    })
                    row_id_counter += 1

        if grand_total == 0.0:
            grand_total = round(sum(it["line_total"] for it in parsed_items), 2)

        return {
            "success": True,
            "filename": filename,
            "preview_image_url": preview_base64,
            "invoice_metadata": {
                "supplier_name": supplier_name,
                "supplier_id": supplier_id,
                "gstin": gstin,
                "dl_number": dl_number,
                "supplier_invoice_no": invoice_no,
                "invoice_date": invoice_date_iso,
                "grand_total": grand_total,
                "is_duplicate": is_duplicate,
                "duplicate_message": duplicate_msg,
            },
            "summary": {
                "total_items": len(parsed_items),
                "matched_existing_items": len([i for i in parsed_items if i["match_status"] == "EXACT_MATCH"]),
                "new_product_items": len([i for i in parsed_items if i["match_status"] == "NEW_PRODUCT"]),
                "calculated_subtotal": round(sum(it["line_total"] for it in parsed_items), 2),
            },
            "items": parsed_items,
        }
