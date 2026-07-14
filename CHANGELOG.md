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
- 15 unit tests covering parse, CRC, makeDynamic, and round-trip
- Vite library build configuration (ES + UMD)
- Project scaffolding (TypeScript strict mode, Vitest, Vite)
- Separate production builds for the library (`dist/core`) and web app (`dist/app`)
- Web app manifest metadata
