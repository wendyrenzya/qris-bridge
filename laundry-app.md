# Integrasi QRIS Bridge dengan Laundry App

Dokumen ini mencatat rancangan integrasi QRIS Bridge dengan repository
[`wendyrenzya/laundry-app`](https://github.com/wendyrenzya/laundry-app). Acuan yang
ditinjau adalah branch `main` Laundry App versi 1.14.0.

## Tujuan

Laundry App perlu membuat satu QRIS dinamis untuk nominal pembayaran yang sedang
dilakukan. QRIS statis milik outlet disimpan sebagai data dasar, lalu QRIS Bridge:

1. Memvalidasi payload QRIS statis.
2. Mengubah Point of Initiation Method dari `11` menjadi `12`.
3. Menambahkan nominal Rupiah pada tag `54`.
4. Menambahkan nomor invoice sebagai terminal label bila diperlukan.
5. Menghitung ulang CRC.
6. Merender payload hasilnya sebagai QR code pada canvas.

QRIS Bridge hanya menghasilkan payload dan gambar QR. Library ini tidak
memverifikasi bahwa pelanggan telah membayar dan tidak menerima callback dari
acquirer.

## Konteks Laundry App

Laundry App memiliki dua target dari source frontend yang sama:

- Web statis di `apps/web/`.
- Android WebView yang memuat `file:///android_asset/index.html`.

Source of truth frontend tetap `apps/web/`. Script `scripts/sync-assets.sh`
menyalinnya ke `apps/android/app/src/main/assets/`.

Frontend memakai JavaScript klasik tanpa bundler. Karena itu integrasi tidak
boleh bergantung pada runtime ES module, CDN, service worker, atau aplikasi PWA
QRIS Bridge.

## Arsitektur yang Direkomendasikan

Gunakan bundle UMD QRIS Bridge sebagai aset lokal:

```text
apps/web/js/vendor/qris-bridge.umd.js
```

Setelah sinkronisasi aset, file yang sama tersedia di APK:

```text
apps/android/app/src/main/assets/js/vendor/qris-bridge.umd.js
```

Muat bundle dengan classic script dan path relatif:

```html
<script src="js/vendor/qris-bridge.umd.js"></script>
<script src="js/pages/create-order.js"></script>
```

Bundle UMD mengekspos API melalui global `window.QRISBridge`.

Jangan gunakan bentuk berikut:

```html
<!-- Path absolut tidak cocok untuk file:///android_asset. -->
<script src="/js/vendor/qris-bridge.umd.js"></script>

<!-- Module lokal dapat terkena pembatasan origin file:// pada WebView. -->
<script type="module" src="js/qris.js"></script>

<!-- CDN menambah ketergantungan jaringan dan menjalankan kode remote di WebView. -->
<script src="https://cdn.example.com/qris-bridge.js"></script>
```

## Menyiapkan Bundle UMD

Dari repository QRIS Bridge:

```bash
npm install
npm run build:lib
```

Hasil UMD saat ini:

```text
dist/core/index.umd.cjs
```

Salin dan beri nama yang jelas di Laundry App:

```text
dist/core/index.umd.cjs
  -> apps/web/js/vendor/qris-bridge.umd.js
```

Walaupun ekstensi build asalnya `.cjs`, isi hasil Vite tersebut adalah UMD dan
dapat dimuat sebagai classic browser script. Simpan hash commit QRIS Bridge yang
digunakan agar build dapat direproduksi. Jangan mengambil branch `main` secara
dinamis saat APK dibangun.

## Data yang Dibutuhkan

Generator hanya membutuhkan:

```js
{
  staticPayload: '000201010211...',
  amount: 25000,
  invoiceNumber: 'INV-2026-001'
}
```

Ketentuannya:

- `staticPayload` harus berupa QRIS statis yang valid.
- POI method harus `11`.
- Payload dasar tidak boleh sudah memiliki nominal.
- `amount` harus bilangan bulat positif dalam Rupiah.
- Gunakan total yang dikembalikan backend, bukan total sementara dari DOM.
- `invoiceNumber` dapat dipakai sebagai `terminalLabel` untuk menghubungkan QR
  dengan transaksi.

## QRIS per Outlet

Setiap outlet memiliki QRIS statis sendiri. Payload sebaiknya disimpan di backend
sebagai bagian dari konfigurasi outlet, bukan hanya di `localStorage` atau Android
`SharedPreferences`.

Alasannya:

- Konfigurasi tetap tersedia setelah APK dipasang ulang.
- Semua perangkat pada outlet memakai payload yang sama.
- Perubahan QRIS dapat dikelola dari cloud.
- Web dan APK memakai sumber data yang sama.

Frontend harus memilih payload berdasarkan outlet aktif. Backend hanya boleh
mengembalikan payload outlet yang dapat diakses pengguna tersebut. Update payload
tetap membutuhkan permission pengelolaan outlet atau pengaturan.

Sebelum disimpan, validasi payload dengan `parseQRIS()` dan pastikan payload
statis:

```js
function validateStaticQris(rawPayload) {
  const parsed = QRISBridge.parseQRIS(rawPayload.trim());

  if (parsed.poiMethod !== '11' || parsed.amount !== null) {
    throw new Error('QRIS dasar harus statis dan tidak memiliki nominal');
  }

  return {
    payload: rawPayload.trim(),
    merchantName: parsed.merchantName,
    merchantCity: parsed.merchantCity,
  };
}
```

Validasi frontend membantu UX, tetapi backend tetap perlu memvalidasi bentuk,
ukuran, dan hak akses sebelum menyimpan konfigurasi.

## Membuat QR Pembayaran

Tambahkan canvas dan informasi pembayaran pada modal atau halaman pembayaran:

```html
<section id="qris-payment" hidden>
  <canvas id="qris-canvas"></canvas>
  <strong id="qris-amount"></strong>
  <p id="qris-invoice"></p>
</section>
```

Implementasi minimal:

```js
async function showQrisPayment(staticPayload, amount, invoiceNumber) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error('Nominal QRIS harus berupa Rupiah positif');
  }

  const parsed = QRISBridge.parseQRIS(staticPayload);

  if (parsed.poiMethod !== '11' || parsed.amount !== null) {
    throw new Error('QRIS outlet harus berupa QRIS statis tanpa nominal');
  }

  const dynamicPayload = QRISBridge.makeDynamic(parsed, amount, {
    terminalLabel: invoiceNumber,
  });

  const canvas = document.getElementById('qris-canvas');
  await QRISBridge.generateQRIS(dynamicPayload, canvas, {
    width: 280,
    margin: 4,
  });

  document.getElementById('qris-amount').textContent =
    `Rp${amount.toLocaleString('id-ID')}`;
  document.getElementById('qris-invoice').textContent = invoiceNumber;
  document.getElementById('qris-payment').hidden = false;

  return dynamicPayload;
}
```

Gunakan `textContent`, bukan `innerHTML`, untuk nilai merchant, invoice, dan pesan
yang berasal dari payload atau API. Hal ini penting karena halaman WebView juga
memiliki akses ke JavaScript bridge Android.

## Alur Order Baru

Total backend adalah sumber kebenaran. Alur yang direkomendasikan:

1. Kasir memilih metode QRIS dan nominal lunas atau DP.
2. Frontend membuat order tanpa langsung mencatat pembayaran QRIS.
3. Backend mengembalikan `order_id`, `invoice_number`, dan `total_amount` resmi.
4. Untuk lunas, nominal QR adalah `total_amount`.
5. Untuk DP, nominal QR adalah nominal DP yang sudah divalidasi backend.
6. Frontend mengambil QRIS statis outlet aktif.
7. Frontend memanggil `showQrisPayment()` dan menampilkan QR.
8. Pelanggan memindai dan menyelesaikan pembayaran.
9. Bukti transaksi berhasil diproses sesuai alur Laundry App.
10. Payment baru dicatat setelah proses bukti/konfirmasi berhasil.

Jangan mengirim `initial_payment` sebagai QRIS sebelum QR ditampilkan dan
pembayaran benar-benar dikonfirmasi. Menampilkan QR bukan bukti pembayaran.

## Alur Pembayaran Order Lama

Untuk pembayaran dari halaman detail order:

1. Hitung sisa tagihan dari data backend.
2. Kasir memasukkan nominal pembayaran.
3. Pastikan nominal lebih besar dari nol dan tidak melebihi sisa tagihan.
4. Jika metode QRIS dipilih, buat QR untuk nominal tersebut.
5. Jangan langsung memanggil endpoint pencatatan payment saat metode dipilih.
6. Catat payment setelah alur bukti transaksi selesai.
7. Muat ulang detail order setelah API berhasil.

Dengan aturan ini, QRIS dapat digunakan untuk pelunasan maupun DP. Setiap payment
attempt memperoleh QR sesuai nominal pembayaran saat itu.

## Bukti Pembayaran

Keputusan produk saat ini adalah kasir memotret bukti transaksi berhasil dan
mengunggahnya ke R2. Integrasi detail bukti akan dikerjakan terpisah, tetapi
generator QR harus mempertahankan batas berikut:

- QRIS Bridge tidak menganggap render QR sebagai pembayaran berhasil.
- Tombol konfirmasi/payment API baru aktif setelah bukti tersedia sesuai aturan
  Laundry App.
- Metadata payment idealnya menyimpan referensi objek R2, invoice, nominal, metode
  `qris`, outlet, dan waktu pencatatan.
- Backend harus mencegah nominal payment melebihi sisa tagihan.
- UI harus mencegah double submit ketika upload atau pencatatan sedang berjalan.

## Dukungan `file:///android_asset`

Pembuatan QR tidak membutuhkan perubahan native Android karena WebView sudah
mendukung JavaScript, DOM storage, dan canvas. Fungsi generator berjalan lokal
dan tidak melakukan network request.

Fitur berikut tidak digunakan dalam integrasi embedded:

- Manifest PWA.
- Service worker.
- Kamera scanner milik web app QRIS Bridge.
- Web Share API.
- Aplikasi standalone di `dist/app`.

Yang dipakai hanya UMD core dari `dist/core/index.umd.cjs`.

Jika nanti bukti pembayaran diambil langsung dari kamera/file chooser, dukungan
`WebChromeClient.onShowFileChooser`, permission kamera, URI, dan R2 harus diuji
terpisah. Hal itu bukan kebutuhan generator QR.

## Sinkronisasi Android Assets

Setelah mengubah frontend Laundry App:

```bash
bash scripts/sync-assets.sh
```

Pastikan file berikut identik:

```text
apps/web/js/vendor/qris-bridge.umd.js
apps/android/app/src/main/assets/js/vendor/qris-bridge.umd.js
```

Referensi script pada semua halaman harus relatif agar bekerja pada web hosting
dan `file:///android_asset`.

## Checklist Pengujian

### Browser

- Bundle lokal menghasilkan `window.QRISBridge`.
- QRIS statis dengan CRC salah ditolak.
- QRIS yang sudah dinamis ditolak sebagai payload dasar.
- Nominal nol, negatif, pecahan, dan melebihi safe integer ditolak.
- Lunas memakai total backend.
- DP memakai nominal DP yang disetujui backend.
- QR dapat dipindai oleh minimal dua aplikasi pembayaran.
- Membatalkan modal tidak mencatat payment.

### Android WebView

- Script dimuat dari `file:///android_asset/js/vendor/qris-bridge.umd.js`.
- QR dirender tanpa koneksi internet setelah payload outlet tersedia.
- Navigasi antarhalaman tidak kehilangan kemampuan generate QR.
- Canvas tampil dengan ukuran yang benar pada berbagai density layar.
- Rotasi, background/resume, dan tombol kembali tidak mencatat pembayaran ganda.
- Tidak ada request ke CDN atau service worker.

### Integrasi Data

- Outlet A tidak menerima payload QRIS outlet B.
- Pengguna tanpa permission tidak dapat mengganti payload.
- Nominal QR sama dengan nominal payment yang dicatat backend.
- Invoice yang dipakai sebagai terminal label sesuai order.
- Kegagalan upload bukti tidak menandai order sebagai dibayar.
- Retry tidak membuat payment duplikat.

## Urutan Implementasi Nanti

1. Pin commit atau release QRIS Bridge yang akan digunakan.
2. Build dan vendor bundle UMD ke `apps/web/js/vendor/`.
3. Tambahkan konfigurasi QRIS statis per outlet pada schema dan API.
4. Tambahkan UI validasi dan penyimpanan QRIS outlet.
5. Tambahkan loader konfigurasi outlet aktif.
6. Tambahkan modal QRIS pada create order dan order detail.
7. Gunakan total resmi backend untuk pembuatan QR.
8. Integrasikan foto bukti dan upload R2.
9. Catat payment hanya setelah alur bukti berhasil.
10. Sinkronkan Android assets, jalankan test, dan uji APK fisik.

## Ringkasan

Integrasi yang benar bukan menyematkan ZIP web QRIS Bridge. Laundry App hanya
memerlukan bundle UMD core sebagai aset lokal. Dengan classic script, path
relatif, dan canvas, konversi QRIS dapat berjalan sepenuhnya di WebView
`file:///android_asset`. Data QRIS tetap dikelola per outlet oleh Laundry App,
sedangkan verifikasi pembayaran dan bukti R2 berada di luar tanggung jawab QRIS
Bridge.
