# Progress

Last updated: 2026-07-15

## Current state

**Core library, web app, and PWA support are implemented.** Parsing, modification, generation, and scanning logic lives in `src/core/`. The UI in `src/app/` supports camera scanning, image upload, amount entry, dynamic QR rendering, local transaction history, PNG download, and native file sharing on compatible devices. The production app includes installable metadata and an auto-updating service worker for offline use.

## What was built last

- `src/core/parser.ts` — Full TLV parser with CRC validation, tag extraction, and serialization back to string
- `src/core/modifier.ts` — `makeDynamic()`: injects amount (tag 54), flips POI method to `12`, updates CRC
- `src/core/crc.ts` - CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF)
- `src/core/qris.ts` — Type definitions, tag constants, EMVCo defaults
- `src/core/generator.ts` — QR code rendering (canvas + data URL) via `qrcode`
- `src/core/scanner.ts` — Camera scanner wrapper around `html5-qrcode`
- `src/core/parser.test.ts` - tests for parsing, validation, static-to-dynamic conversion, and round-trip behavior
- Vite library mode build producing ES + UMD bundles
- Responsive single-page UI in `src/app/`
- PWA manifest, install icons, and Workbox-powered offline asset caching
- Web Share API integration for generated QR images
- Local history for the 10 most recent transactions with offline QR reopening
- Saved static merchant QRIS for repeated local transactions without rescanning
- Public usage and Laundry App WebView integration documentation

## Key decisions

### Why `amount` is in Rupiah
`makeDynamic(parsed, amount)` takes Rupiah (e.g., `25000`) and writes `25000` to tag 54. EMVCo represents the transaction amount in the currency's major unit, and IDR has no fractional denomination.

### Why no decimal amounts
Rupiah has no decimal denomination, so `amount` must be a positive integer. If fractional amounts were needed for another currency, the API would change.

### CRC is computed, not just validated
`makeDynamic` recalculates CRC from scratch rather than patching the existing one. This avoids edge cases where the existing CRC might be corrupted but the QRIS otherwise parses (parser validates CRC on `parseQRIS`, so this shouldn't happen in practice).

### html5-qrcode for scanning
Chose `html5-qrcode` over native `BarcodeDetector` API because `BarcodeDetector` has limited browser support (Chrome only as of 2026) and `html5-qrcode` works across all modern browsers with a camera.

### Tag ordering in serialization
`makeDynamic` and `serializeQRIS` always output tags in the canonical EMVCo order. Some readers are order-dependent, so this avoids interoperability issues.

### Library-first structure
The project is structured as a library (`src/core/`) with an optional app (`src/app/`). Vite config builds the library only. This lets the QRIS logic be published to npm independently of the UI.

## What's next

1. Implement the Laundry App integration documented in `laundry-app.md` when requested.
2. Test installation, offline use, camera scanning, sharing, and generated QRIS payloads on physical devices.
