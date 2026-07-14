# Progress

Last updated: 2026-07-14

## Current state

**Core library is complete.** All parsing, modification, generation, and scanning logic lives in `src/core/` and passes 15 unit tests. The UI (`src/app/`) has not been started — `index.html` references `src/app/main.ts` but the file does not exist yet.

## What was built last

- `src/core/parser.ts` — Full TLV parser with CRC validation, tag extraction, and serialization back to string
- `src/core/modifier.ts` — `makeDynamic()`: injects amount (tag 54), flips POI method to `12`, updates CRC
- `src/core/crc.ts` — CRC-16 CCITT/XMODEM (poly 0x1021)
- `src/core/qris.ts` — Type definitions, tag constants, EMVCo defaults
- `src/core/generator.ts` — QR code rendering (canvas + data URL) via `qrcode`
- `src/core/scanner.ts` — Camera scanner wrapper around `html5-qrcode`
- `src/core/parser.test.ts` — 15 tests: parsing, validation, static→dynamic, round-trip
- Vite library mode build producing ES + UMD bundles
- `index.html` scaffold with PWA meta tags, pointing to `src/app/main.ts`

## Key decisions

### Why `amount` is in Rupiah, not cents
`makeDynamic(parsed, amount)` takes Rupiah (e.g., `25000`) and internally multiplies by 100 to match the EMVCo spec (amount in smallest currency unit). This keeps the public API intuitive while producing spec-compliant TLV output.

### Why no decimal amounts
Rupiah has no decimal subunit, so `Math.round(amount * 100)` is safe. `amount` parameter is typed as `number` — no string parsing needed. If fractional amounts were needed, the API would change.

### CRC is computed, not just validated
`makeDynamic` recalculates CRC from scratch rather than patching the existing one. This avoids edge cases where the existing CRC might be corrupted but the QRIS otherwise parses (parser validates CRC on `parseQRIS`, so this shouldn't happen in practice).

### html5-qrcode for scanning
Chose `html5-qrcode` over native `BarcodeDetector` API because `BarcodeDetector` has limited browser support (Chrome only as of 2026) and `html5-qrcode` works across all modern browsers with a camera.

### Tag ordering in serialization
`makeDynamic` and `serializeQRIS` always output tags in the canonical EMVCo order. Some readers are order-dependent, so this avoids interoperability issues.

### Library-first structure
The project is structured as a library (`src/core/`) with an optional app (`src/app/`). Vite config builds the library only. This lets the QRIS logic be published to npm independently of the UI.

## What's next

The UI needs to be built in `src/app/`. The core already provides all the building blocks:

1. `createScanner` for camera capture
2. `parseQRIS` for validation
3. `makeDynamic` for conversion
4. `generateQRIS` for rendering

The app just needs to wire these together with a simple amount input form and a result display.
