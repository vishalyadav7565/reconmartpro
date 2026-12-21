import React, { useState, useRef } from 'react';
import { 
  UploadCloud, FileText, Image, CheckCircle, AlertTriangle, 
  RotateCw, ZoomIn, ZoomOut, Maximize2, Trash2, Plus, 
  ArrowLeft, Download, ShieldCheck, RefreshCw, Eye, AlertCircle, Check
} from 'lucide-react';
import { api } from '../services/api';

export default function PurchaseInvoiceScanner({ onBack, onImportSuccess }) {
  // File & Upload State
  const [selectedFile, setSelectedFile] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Viewer Controls
  const [zoomLevel, setZoomLevel] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [highContrast, setHighContrast] = useState(false);
  const [selectedPageIdx, setSelectedPageIdx] = useState(0);

  // Editable Form Data
  const [supplierName, setSupplierName] = useState('');
  const [supplierGstin, setSupplierGstin] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('PENDING'); // PENDING (Credit), PAID
  const [paymentMode, setPaymentMode] = useState('BANK_TRANSFER');
  const [items, setItems] = useState([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importReport, setImportReport] = useState(null);

  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processSelectedFile(file);
    }
  };

  const processSelectedFile = async (file) => {
    setSelectedFile(file);
    setErrorMsg('');
    setSuccessMsg('');
    setScanResult(null);
    setImportReport(null);
    setIsScanning(true);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await api.scanPurchaseInvoice(formData);
      setScanResult(res);

      // Populate Editable State from backend invoice_metadata
      const meta = res.invoice_metadata || res;
      setSupplierName(meta.supplier_name || 'Wholesale Supplier');
      setSupplierGstin(meta.gstin || meta.supplier_gstin || '');
      setInvoiceNo(meta.supplier_invoice_no || meta.invoice_no || `INV-${Date.now().toString().slice(-6)}`);
      setInvoiceDate(meta.invoice_date || new Date().toISOString().split('T')[0]);
      setItems((res.items || []).map((item, idx) => ({
        ...item,
        temp_id: item.row_id ?? idx,
        composition: item.salt_composition ?? item.composition ?? '',
        quantity: item.quantity_strips ?? item.quantity ?? 1,
        free_quantity: item.free_strips ?? item.free_quantity ?? 0,
        purchase_rate: item.purchase_rate_per_strip ?? item.purchase_rate ?? 0,
        mrp: item.mrp_per_strip ?? item.mrp ?? 0,
        selling_rate: item.selling_price_per_strip ?? item.mrp_per_strip ?? item.mrp ?? 0,
        confidence: typeof item.ocr_confidence === 'number' ? item.ocr_confidence / 100.0 : (item.confidence ?? 1.0),
      })));
    } catch (err) {
      setErrorMsg(err.message || 'Failed to scan invoice. Please verify file format.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleItemChange = (index, field, value) => {
    setItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };

      // Auto recalculate line total
      if (['quantity', 'purchase_rate', 'discount_percent', 'gst_rate'].includes(field)) {
        const qty = parseFloat(updated[index].quantity) || 0;
        const rate = parseFloat(updated[index].purchase_rate) || 0;
        const disc = parseFloat(updated[index].discount_percent) || 0;
        const gst = parseFloat(updated[index].gst_rate) || 0;

        const base = qty * rate * (1 - disc / 100);
        const tax = base * (gst / 100);
        updated[index].line_total = parseFloat((base + tax).toFixed(2));
      }
      return updated;
    });
  };

  const removeItem = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        temp_id: Date.now(),
        medicine_name: 'New Medicine',
        composition: '',
        pack_size: '10 Tablets',
        batch_no: 'BTH001',
        expiry_date: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().split('T')[0],
        mrp: 100,
        purchase_rate: 70,
        quantity: 10,
        free_quantity: 0,
        discount_percent: 0,
        gst_rate: 12,
        line_total: 784,
        match_status: 'NEW_PRODUCT',
        confidence: 1.0,
      }
    ]);
  };

  const calculatedTotal = items.reduce((acc, it) => acc + (parseFloat(it.line_total) || 0), 0);

  const handleOneClickImport = async () => {
    if (!supplierName.trim()) {
      setErrorMsg('Supplier name is required.');
      return;
    }
    if (!invoiceNo.trim()) {
      setErrorMsg('Invoice number is required.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('At least one medicine item is required.');
      return;
    }

    // Validation checks
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.medicine_name.trim()) {
        setErrorMsg(`Item #${i + 1} has an empty medicine name.`);
        return;
      }
      if (!it.batch_no.trim()) {
        setErrorMsg(`Item #${i + 1} (${it.medicine_name}) is missing batch number.`);
        return;
      }
      if (!it.expiry_date.trim()) {
        setErrorMsg(`Item #${i + 1} (${it.medicine_name}) is missing expiry date.`);
        return;
      }
      if (parseFloat(it.quantity) <= 0) {
        setErrorMsg(`Item #${i + 1} (${it.medicine_name}) quantity must be greater than zero.`);
        return;
      }
    }

    setIsImporting(true);
    setErrorMsg('');
    try {
      const meta = scanResult?.invoice_metadata || scanResult || {};
      const finalTotal = parseFloat(calculatedTotal.toFixed(2));
      const payload = {
        temp_file_id: scanResult?.temp_file_id || null,
        supplier_id: meta.supplier_id ?? null,
        supplier_name: supplierName.trim(),
        gstin: supplierGstin.trim(),
        dl_number: meta.dl_number || '',
        supplier_invoice_no: invoiceNo.trim(),
        invoice_date: invoiceDate,
        grand_total: finalTotal,
        paid_amount: paymentStatus === 'PAID' ? finalTotal : 0,
        payment_mode: paymentStatus === 'PAID' ? paymentMode : 'CREDIT',
        force_import: false,
        items: items.map((it) => ({
          row_id: it.row_id ?? null,
          matched_medicine_id: it.matched_medicine_id || null,
          medicine_name: it.medicine_name.trim(),
          company: it.company || 'Pharma Manufacturer',
          salt_composition: it.composition || it.salt_composition || '',
          pack_size: parseInt(it.pack_size) || 10,
          dosage_form: it.dosage_form || 'Tablet',
          hsn_code: it.hsn_code || '3004',
          batch_no: it.batch_no.trim(),
          mfg_date: it.mfg_date || null,
          expiry_date: it.expiry_date,
          mrp_per_strip: parseFloat(it.mrp) || 0,
          purchase_rate_per_strip: parseFloat(it.purchase_rate) || 0,
          selling_price_per_strip: parseFloat(it.selling_rate || it.mrp) || 0,
          quantity_strips: parseInt(it.quantity) || 1,
          free_strips: parseInt(it.free_quantity) || 0,
          discount_percent: parseFloat(it.discount_percent) || 0,
          gst_rate: parseFloat(it.gst_rate) || 12,
        }))
      };

      const res = await api.importVerifiedInvoice(payload);
      setSuccessMsg(res.message);
      setImportReport(res);
      if (onImportSuccess) onImportSuccess(res);
    } catch (err) {
      setErrorMsg(err.message || 'Import failed. Database transaction safely rolled back.');
    } finally {
      setIsImporting(false);
    }
  };

  const previewPages = scanResult?.preview_images_base64 || (scanResult?.preview_image_url ? [scanResult.preview_image_url] : []);

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl">
        <div className="flex items-center gap-3">
          {onBack && (
            <button 
              onClick={onBack}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              title="Back to Purchase Invoices"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-white tracking-tight">Wholesale Purchase Invoice Scanner</h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> 100% Offline AI OCR
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              RapidOCR & OpenCV parses Indian distributor bills into stock & batches without cloud access.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {scanResult && (
            <button
              onClick={() => {
                setScanResult(null);
                setSelectedFile(null);
                setItems([]);
              }}
              className="px-3.5 py-2 text-xs font-medium rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition flex items-center gap-1.5"
            >
              <RotateCw className="w-3.5 h-3.5" /> Scan Another Invoice
            </button>
          )}
          <a
            href={api.exportPurchasesCsvUrl()}
            download="purchase_history.csv"
            className="px-3.5 py-2 text-xs font-medium rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export History CSV
          </a>
        </div>
      </div>

      {/* Alerts */}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-center gap-3 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-3 text-sm">
          <CheckCircle className="w-5 h-5 flex-shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Import Success Report Summary Modal */}
      {importReport && (
        <div className="p-6 rounded-2xl bg-gradient-to-br from-emerald-950/60 to-slate-900 border border-emerald-500/40 shadow-2xl">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl bg-emerald-500/20 text-emerald-400">
                <Check className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Purchase Imported Successfully!</h3>
                <p className="text-xs text-slate-400">Inventory and batches have been updated atomically.</p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-lg text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              #{importReport.purchase_no}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
            <div className="bg-slate-800/60 p-3.5 rounded-xl border border-slate-700/50">
              <div className="text-xs text-slate-400">Total Items</div>
              <div className="text-lg font-bold text-white mt-0.5">
                {importReport.total_medicines_imported ?? importReport.total_items ?? 0}
              </div>
            </div>
            <div className="bg-slate-800/60 p-3.5 rounded-xl border border-slate-700/50">
              <div className="text-xs text-slate-400">New Medicines Created</div>
              <div className="text-lg font-bold text-emerald-400 mt-0.5">{importReport.new_medicines_created}</div>
            </div>
            <div className="bg-slate-800/60 p-3.5 rounded-xl border border-slate-700/50">
              <div className="text-xs text-slate-400">New Batches Added</div>
              <div className="text-lg font-bold text-sky-400 mt-0.5">{importReport.new_batches_created}</div>
            </div>
            <div className="bg-slate-800/60 p-3.5 rounded-xl border border-slate-700/50">
              <div className="text-xs text-slate-400">Batches Restocked</div>
              <div className="text-lg font-bold text-indigo-400 mt-0.5">{importReport.batches_restocked}</div>
            </div>
          </div>
        </div>
      )}

      {/* Stage 1: Upload Dropzone if no scan result */}
      {!scanResult && (
        <div 
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-3xl p-12 text-center transition cursor-pointer flex flex-col items-center justify-center min-h-[360px] ${
            isScanning 
              ? 'border-indigo-500/50 bg-indigo-500/5' 
              : 'border-slate-700 hover:border-indigo-500/60 bg-slate-900/50 hover:bg-slate-900/80'
          }`}
        >
          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            accept="image/*,application/pdf" 
            className="hidden" 
          />

          {isScanning ? (
            <div className="flex flex-col items-center space-y-4">
              <div className="w-16 h-16 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              <div className="text-center">
                <h4 className="text-base font-semibold text-white">Running Offline RapidOCR Extraction...</h4>
                <p className="text-xs text-slate-400 max-w-sm mt-1">
                  Enhancing invoice contrast, deskewing lines, detecting medicine tables, and matching existing inventory.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center space-y-4">
              <div className="w-20 h-20 rounded-2xl bg-indigo-600/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center shadow-lg">
                <UploadCloud className="w-10 h-10" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-white">Upload Wholesale Purchase Invoice</h3>
                <p className="text-sm text-slate-400">
                  Drag and drop distributor bill here, or <span className="text-indigo-400 underline font-medium">browse files</span>
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500 mt-2">
                <span className="flex items-center gap-1"><Image className="w-3.5 h-3.5" /> JPG / PNG Photo</span>
                <span>•</span>
                <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Multi-page PDF</span>
                <span>•</span>
                <span>Faded Bill Auto-Enhancement</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Stage 2: Dual Pane Side-by-Side Review Interface */}
      {scanResult && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Pane: Document Image Viewer (5 cols) */}
          <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col h-[780px] overflow-hidden shadow-xl">
            {/* Viewer Toolbar */}
            <div className="px-4 py-3 bg-slate-800/80 border-b border-slate-700/60 flex items-center justify-between text-xs text-slate-300">
              <div className="flex items-center gap-1.5 font-medium">
                <Eye className="w-4 h-4 text-indigo-400" />
                <span>Invoice Preview</span>
                {previewPages.length > 1 && (
                  <span className="ml-2 text-slate-400">
                    Page {selectedPageIdx + 1} of {previewPages.length}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => setZoomLevel((z) => Math.min(z + 0.25, 3))}
                  className="p-1.5 rounded-lg bg-slate-700/60 hover:bg-slate-700 text-slate-200"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setZoomLevel((z) => Math.max(z - 0.25, 0.5))}
                  className="p-1.5 rounded-lg bg-slate-700/60 hover:bg-slate-700 text-slate-200"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="p-1.5 rounded-lg bg-slate-700/60 hover:bg-slate-700 text-slate-200"
                  title="Rotate 90°"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setHighContrast(!highContrast)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium transition ${
                    highContrast 
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' 
                      : 'bg-slate-700/60 text-slate-300 hover:bg-slate-700'
                  }`}
                  title="Enhance faded receipts"
                >
                  Contrast
                </button>
              </div>
            </div>

            {/* Document display area */}
            <div className="flex-1 bg-slate-950 overflow-auto flex items-center justify-center p-4">
              {previewPages.length > 0 ? (
                <div 
                  style={{
                    transform: `scale(${zoomLevel}) rotate(${rotation}deg)`,
                    transformOrigin: 'center center',
                    transition: 'transform 0.15s ease-out',
                    filter: highContrast ? 'contrast(160%) brightness(95%)' : 'none'
                  }}
                  className="max-w-full shadow-2xl rounded"
                >
                  <img 
                    src={previewPages[selectedPageIdx]} 
                    alt="Invoice Page" 
                    className="max-h-[680px] object-contain rounded"
                  />
                </div>
              ) : (
                <div className="text-slate-500 text-xs">No visual preview available</div>
              )}
            </div>

            {/* Multi-page navigation */}
            {previewPages.length > 1 && (
              <div className="px-4 py-2 bg-slate-800/60 border-t border-slate-700/60 flex items-center justify-center gap-2">
                {previewPages.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedPageIdx(idx)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                      selectedPageIdx === idx 
                        ? 'bg-indigo-600 text-white' 
                        : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                    }`}
                  >
                    Page {idx + 1}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Pane: Editable Table & Import Form (7 cols) */}
          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col h-[780px] shadow-xl overflow-hidden">
            {/* Invoice Header Details */}
            <div className="p-4 bg-slate-800/40 border-b border-slate-700/60 space-y-3">
              {(scanResult?.invoice_metadata?.is_duplicate || scanResult?.is_duplicate) && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center gap-2 text-xs">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>
                    Warning: Invoice #{invoiceNo} already exists for this supplier in purchase history.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="text-slate-400 block mb-1">Distributor / Supplier Name</label>
                  <input
                    type="text"
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-medium focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Supplier GSTIN</label>
                  <input
                    type="text"
                    value={supplierGstin}
                    onChange={(e) => setSupplierGstin(e.target.value)}
                    placeholder="e.g. 27AAAAA0000A1Z5"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-indigo-500 font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-400 block mb-1">Invoice No</label>
                    <input
                      type="text"
                      value={invoiceNo}
                      onChange={(e) => setInvoiceNo(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-medium focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Invoice Date</label>
                    <input
                      type="date"
                      value={invoiceDate}
                      onChange={(e) => setInvoiceDate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Extracted Lines Table */}
            <div className="flex-1 overflow-auto p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-400 px-1">
                <span>Extracted Medicines ({items.length} lines detected)</span>
                <button
                  onClick={addItem}
                  className="px-2.5 py-1 rounded-lg bg-indigo-600/30 text-indigo-300 hover:bg-indigo-600 hover:text-white transition flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Medicine
                </button>
              </div>

              <div className="space-y-3">
                {items.map((it, idx) => {
                  const isLowConfidence = it.confidence && it.confidence < 0.65;
                  const isMatchExact = it.match_status === 'EXACT_MATCH';
                  const isMatchFuzzy = it.match_status === 'FUZZY_MATCH' || it.match_status === 'POTENTIAL_MATCH';

                  return (
                    <div 
                      key={it.temp_id || idx}
                      className={`p-3.5 rounded-xl border transition ${
                        isLowConfidence 
                          ? 'bg-amber-950/20 border-amber-500/40' 
                          : 'bg-slate-800/40 border-slate-700/60 hover:border-slate-600'
                      }`}
                    >
                      {/* Top Row: Medicine Name, Match Status Tag, Delete */}
                      <div className="flex items-center justify-between gap-3 mb-2.5">
                        <div className="flex-1 flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-slate-700 text-slate-300 text-[10px] flex items-center justify-center font-bold">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={it.medicine_name}
                            onChange={(e) => handleItemChange(idx, 'medicine_name', e.target.value)}
                            placeholder="Medicine Name & Strength"
                            className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white font-semibold focus:outline-none focus:border-indigo-500"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          {isMatchExact && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              Matched Existing
                            </span>
                          )}
                          {isMatchFuzzy && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                              Similar: {it.matched_medicine_name}
                            </span>
                          )}
                          {it.match_status === 'NEW_PRODUCT' && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                              New Product
                            </span>
                          )}
                          <button
                            onClick={() => removeItem(idx)}
                            className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                            title="Remove Line"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Middle Row: Batch, Expiry, Pack Size */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2 text-xs">
                        <div>
                          <label className="text-[10px] text-slate-400 block">Batch No</label>
                          <input
                            type="text"
                            value={it.batch_no}
                            onChange={(e) => handleItemChange(idx, 'batch_no', e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white font-mono uppercase focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block">Expiry (YYYY-MM-DD)</label>
                          <input
                            type="text"
                            value={it.expiry_date}
                            onChange={(e) => handleItemChange(idx, 'expiry_date', e.target.value)}
                            placeholder="2027-12-31"
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white font-mono focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block">Pack Size</label>
                          <input
                            type="text"
                            value={it.pack_size}
                            onChange={(e) => handleItemChange(idx, 'pack_size', e.target.value)}
                            placeholder="10 Tablets"
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block">Composition / Salt</label>
                          <input
                            type="text"
                            value={it.composition || ''}
                            onChange={(e) => handleItemChange(idx, 'composition', e.target.value)}
                            placeholder="Paracetamol 650mg"
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Bottom Row: Qty, Free, PTR (Rate), MRP, GST %, Line Total */}
                      <div className="grid grid-cols-3 md:grid-cols-6 gap-2 text-xs">
                        <div>
                          <label className="text-[10px] text-slate-400 block">Qty (Strips/Units)</label>
                          <input
                            type="number"
                            min="1"
                            value={it.quantity}
                            onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white font-semibold focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block">Free Qty</label>
                          <input
                            type="number"
                            min="0"
                            value={it.free_quantity}
                            onChange={(e) => handleItemChange(idx, 'free_quantity', e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block">PTR (Purchase Rate)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={it.purchase_rate}
                            onChange={(e) => handleItemChange(idx, 'purchase_rate', e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white font-semibold focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block">MRP (Retail Rate)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={it.mrp}
                            onChange={(e) => handleItemChange(idx, 'mrp', e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block">GST %</label>
                          <select
                            value={it.gst_rate}
                            onChange={(e) => handleItemChange(idx, 'gst_rate', e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-white focus:outline-none"
                          >
                            <option value="0">0%</option>
                            <option value="5">5%</option>
                            <option value="12">12%</option>
                            <option value="18">18%</option>
                            <option value="28">28%</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] text-slate-400 block">Line Total (₹)</label>
                          <div className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-emerald-400 font-bold text-right">
                            ₹{parseFloat(it.line_total || 0).toFixed(2)}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Controls & Import Bar */}
            <div className="p-4 bg-slate-800/80 border-t border-slate-700/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4 text-xs">
                <div>
                  <label className="text-slate-400 block text-[10px]">Payment Status</label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-white font-medium focus:outline-none"
                  >
                    <option value="PENDING">CREDIT (Supplier Payable)</option>
                    <option value="PAID">PAID (Recorded in Cash/Bank)</option>
                  </select>
                </div>

                {paymentStatus === 'PAID' && (
                  <div>
                    <label className="text-slate-400 block text-[10px]">Payment Mode</label>
                    <select
                      value={paymentMode}
                      onChange={(e) => setPaymentMode(e.target.value)}
                      className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-white font-medium focus:outline-none"
                    >
                      <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                      <option value="CHEQUE">Cheque</option>
                    </select>
                  </div>
                )}

                <div className="border-l border-slate-700 pl-4">
                  <div className="text-[11px] text-slate-400">Total Invoice Amount</div>
                  <div className="text-xl font-extrabold text-white">
                    ₹{calculatedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              <button
                onClick={handleOneClickImport}
                disabled={isImporting || items.length === 0}
                className="px-6 py-2.5 rounded-xl font-bold text-sm bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white shadow-lg shadow-emerald-900/30 transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isImporting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Importing to Inventory...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    IMPORT ALL MEDICINES (One-Click)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
