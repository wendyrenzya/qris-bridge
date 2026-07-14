# Changelog

## Unreleased

### Added
- Core QRIS parsing (`parseQRIS`) with CRC validation and TLV parser
- Static-to-dynamic QRIS conversion (`makeDynamic`) supporting transaction amount, terminal label, and merchant city/postal code overrides
- QR code generation (`generateQRIS`, `generateQRISDataURL`) via `qrcode`
- Camera scanner (`createScanner`) via `html5-qrcode`
- CRC-16/CCITT-FALSE implementation (`crc16`)
- TypeScript types: `ParsedQRIS`, `MerchantAccount`, `ModifyOptions`
- Tag constants: `TAG`, `POI_STATIC`, `POI_DYNAMIC`
- 20 unit tests covering parse, CRC, makeDynamic, and round-trip
- Vite library build configuration (ES + UMD)
- Project scaffolding (TypeScript strict mode, Vitest, Vite)
- Separate production builds for the library (`dist/core`) and web app (`dist/app`)
- Web app manifest metadata
- Installable PWA with offline asset caching and application icons
- Native file sharing for generated QR images with download fallback
- Local transaction history and reusable saved merchant QRIS
- Public usage and Laundry App WebView integration guides
- Fixed image upload scanning by providing `html5-qrcode` with a real DOM container
