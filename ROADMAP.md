# Roadmap

## v1.0 — Web App (current focus)

- [x] **App shell** - Build the SPA UI in `src/app/`
- [x] **Scan flow** - Camera capture and image upload of static QRIS
- [x] **Amount input** - User enters transaction amount
- [x] **Dynamic QR display** - Render the resulting dynamic QR code
- [x] **Download** - Save the generated QR image
- [ ] **Share** - Share the generated QR image with the Web Share API

## Future

- [ ] **PWA support** — Offline-capable, manifest already linked (need service worker via `vite-plugin-pwa`)
- [ ] **History** — Save recent transactions locally
- [ ] **Merchant lookup** — Resolve merchant name/logo from GUID
- [ ] **Batch QR** — Generate multiple amount variants from a single scan
- [ ] **QRIS validation API** — Expose validation as a standalone endpoint
- [ ] **i18n** — English + Bahasa Indonesia
