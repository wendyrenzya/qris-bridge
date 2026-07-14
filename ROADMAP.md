# Roadmap

## v1.0 — Web App (current focus)

- [x] **App shell** - Build the SPA UI in `src/app/`
- [x] **Scan flow** - Camera capture and image upload of static QRIS
- [x] **Amount input** - User enters transaction amount
- [x] **Dynamic QR display** - Render the resulting dynamic QR code
- [x] **Download** - Save the generated QR image
- [x] **Share** - Share the generated QR image with the Web Share API

## Future

- [x] **PWA support** — Installable manifest, app icons, and offline asset caching via `vite-plugin-pwa`
- [x] **History** — Save recent transactions locally and reopen generated QR codes
- [x] **Saved merchant QRIS** — Reuse a static QRIS stored locally for each sale
- [ ] **Sales integration** — Generate one dynamic QRIS from the current sale total
- [ ] **QRIS validation API** — Expose validation as a standalone endpoint
- [ ] **i18n** — English + Bahasa Indonesia
