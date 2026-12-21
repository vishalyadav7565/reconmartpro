# PharmaCare Pro - Android Mobile Application

A production-grade, offline-first Flutter application for medical store counter billing, shelf barcode scanning, and bi-directional local Wi-Fi synchronization with the Windows Desktop master server.

---

## 🌟 Key Features

1. **100% Offline-First Architecture**:
   - Maintains a local SQLite database (`sqflite`) directly on the Android device.
   - Pharmacists can scan barcodes, check stock, and bill medicines even if Wi-Fi temporarily disconnects.
   - Pending bills are queued locally and automatically pushed to the desktop master database once reconnected.

2. **Camera Barcode & QR Scanner**:
   - High-speed camera scanner using `mobile_scanner` for 1D barcodes (EAN-13, Code 128) and 2D QR codes on medicine packaging.
   - Instant pairing by scanning the desktop screen QR code.

3. **Stock & Shelf Location Lookup**:
   - Scan any box on pharmacy shelves to view rack location (e.g. `Shelf A-2`), pack size, unexpired batches, and days to expiry.

4. **FEFO Inventory Protection**:
   - First-Expiry-First-Out dispensing logic automatically applied to ensure earliest expiring medicines are sold first.

---

## 🛠 Prerequisites

- Flutter SDK `>= 3.0.0`
- Android Studio / Android SDK (API Level 21+)
- Local Wi-Fi router connecting both the Desktop computer and Android device(s).

---

## 🚀 Running the App

### Debug Mode (Connected Device / Emulator):
```bash
cd mobile_app
flutter pub get
flutter run
```

### Production Release APK Build:
```bash
flutter build apk --release
```
The compiled APK will be located at:
`build/app/outputs/flutter-apk/app-release.apk`

---

## 📡 Wi-Fi Pairing Guide

1. Ensure the Windows Desktop application is running on the pharmacy counter computer.
2. In the Desktop App, navigate to the **Mobile Sync** tab.
3. Open the Android App, go to **Pair Host**, and scan the QR code displayed on the desktop screen.
4. The Android app will automatically configure the server IP (e.g. `http://192.168.1.15:8000`) and download the initial medicine database snapshot.
