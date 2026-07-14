# Roadmap

## v1.0 — Web App (current focus)

- [ ] **App shell** — Build the SPA UI in `src/app/`
- [ ] **Scan flow** — Camera capture of static QRIS
- [ ] **Amount input** — User enters transaction amount
- [ ] **Dynamic QR display** — Render the resulting dynamic QR code
- [ ] **Share/download** — Save or share the generated QR image

## Future

- [ ] **PWA support** — Offline-capable, manifest already linked (need service worker via `vite-plugin-pwa`)
- [ ] **History** — Save recent transactions locally
- [ ] **Merchant lookup** — Resolve merchant name/logo from GUID
- [ ] **Batch QR** — Generate multiple amount variants from a single scan
- [ ] **QRIS validation API** — Expose validation as a standalone endpoint
- [ ] **i18n** — English + Bahasa Indonesia
