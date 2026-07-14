# Panduan Penggunaan Publik

Dokumen ini ditujukan untuk pengguna dan developer yang ingin menjalankan atau
mengintegrasikan QRIS Bridge di luar repository asli.

## Fungsi QRIS Bridge

QRIS Bridge mengubah QRIS statis menjadi QRIS dinamis dengan nominal transaksi.
Proses dilakukan dengan memodifikasi payload EMVCo QRIS:

- Memvalidasi struktur TLV dan CRC.
- Mengubah POI method dari statis (`11`) menjadi dinamis (`12`).
- Menambahkan nominal transaksi pada tag `54`.
- Menghitung ulang CRC-16.
- Merender payload sebagai QR code.

QRIS Bridge bukan payment gateway. Aplikasi tidak mengetahui apakah pelanggan
sudah membayar, tidak menerima settlement, dan tidak menggantikan pengecekan pada
aplikasi merchant atau layanan acquirer.

## Menggunakan Web App

### Menjalankan secara lokal

Persyaratan:

- Node.js versi modern.
- npm.

Jalankan:

```bash
git clone https://github.com/wendyrenzya/qris-bridge.git
cd qris-bridge
npm install
npm run dev
```

Buka URL yang ditampilkan Vite, biasanya `http://localhost:5173`.

### Alur transaksi

1. Pilih **Scan QRIS** untuk memakai kamera, atau **Upload QRIS** untuk memilih
   gambar.
2. Gunakan QRIS statis merchant yang belum memiliki nominal.
3. Masukkan nominal Rupiah atau pilih nominal cepat.
4. Tekan **Buat QRIS Dinamis**.
5. Tampilkan QR kepada pelanggan.
6. Simpan atau bagikan PNG jika diperlukan.
7. Periksa keberhasilan pembayaran melalui kanal merchant yang sah.

QRIS statis terakhir disimpan secara lokal di browser. Pada transaksi berikutnya,
pilih **Buat QR Transaksi** agar tidak perlu memindai ulang. Maksimal 10 transaksi
terbaru juga disimpan secara lokal dan dapat dibuka kembali.

Data tersebut berada di `localStorage` perangkat pengguna. Menghapus data situs,
memakai mode privat, atau menghapus aplikasi dapat menghilangkannya.

## Build untuk Hosting

```bash
npm install
npm run build:web
```

Hasil build berada di:

```text
dist/app/
```

Unggah seluruh isi `dist/app`, bukan hanya `index.html`, ke static hosting seperti
Cloudflare Pages, Netlify, GitHub Pages, Nginx, atau layanan sejenis.

Web app menggunakan aset JavaScript, CSS, manifest, dan service worker. Karena
itu jangan membuka `index.html` langsung melalui `file://`. Gunakan HTTP/HTTPS:

```bash
npm run preview
```

Kamera, instalasi PWA, dan Web Share API umumnya membutuhkan HTTPS pada deployment
publik. `localhost` biasanya dianggap secure context untuk development.

Jika deployment memakai subpath, konfigurasi base path Vite dan start URL
manifest perlu disesuaikan sebelum build.

## Menggunakan Library TypeScript/JavaScript

Repository ini belum mengharuskan package diterbitkan ke npm. Untuk memakai
source secara lokal, install dari checkout atau tambahkan repository sebagai
dependency sesuai kebijakan proyek Anda.

Contoh TypeScript:

```ts
import { parseQRIS, makeDynamic, generateQRIS } from 'qris-bridge';

const staticPayload = '000201010211...';
const parsed = parseQRIS(staticPayload);

if (parsed.poiMethod !== '11' || parsed.amount !== null) {
  throw new Error('Payload dasar harus berupa QRIS statis tanpa nominal');
}

const amount = 25_000;
const dynamicPayload = makeDynamic(parsed, amount, {
  terminalLabel: 'INV-2026-001',
});

const canvas = document.querySelector<HTMLCanvasElement>('#qris');
if (!canvas) throw new Error('Canvas tidak ditemukan');

await generateQRIS(dynamicPayload, canvas, {
  width: 300,
  margin: 4,
});
```

HTML:

```html
<canvas id="qris"></canvas>
```

## Menggunakan Bundle UMD

Build library:

```bash
npm install
npm run build:lib
```

Hasil:

```text
dist/core/index.js
dist/core/index.umd.cjs
```

- `index.js` adalah ES module.
- `index.umd.cjs` adalah bundle UMD dengan global `QRISBridge` saat dimuat sebagai
  classic browser script.

Contoh browser atau WebView tanpa bundler:

```html
<canvas id="qris"></canvas>
<script src="vendor/qris-bridge.umd.js"></script>
<script>
  async function createPaymentQr(staticPayload, amount) {
    const parsed = QRISBridge.parseQRIS(staticPayload);

    if (parsed.poiMethod !== '11' || parsed.amount !== null) {
      throw new Error('QRIS dasar harus statis');
    }

    const payload = QRISBridge.makeDynamic(parsed, amount);
    await QRISBridge.generateQRIS(
      payload,
      document.getElementById('qris'),
      { width: 300, margin: 4 }
    );
  }
</script>
```

Salin `dist/core/index.umd.cjs` menjadi `vendor/qris-bridge.umd.js` bila server atau
platform embedded Anda lebih mudah mengenali ekstensi `.js`.

## API Utama

### `parseQRIS(raw)`

Mem-parsing dan memvalidasi payload QRIS. Fungsi melempar `QRISParseError` jika
payload tidak lengkap, CRC salah, atau format wajib tidak valid.

```ts
const parsed = parseQRIS(rawPayload);
console.log(parsed.merchantName);
console.log(parsed.merchantCity);
console.log(parsed.poiMethod);
```

### `makeDynamic(parsed, amount, options?)`

Mengubah QRIS statis menjadi payload dinamis.

```ts
const payload = makeDynamic(parsed, 50_000, {
  terminalLabel: 'INV-001',
});
```

Aturan nominal:

- Satuan Rupiah.
- Bilangan bulat positif.
- `25000` berarti Rp25.000.
- Bukan string berformat seperti `"25.000"`.
- Bukan pecahan seperti `25000.50`.

Opsi yang tersedia:

- `terminalLabel`
- `merchantCity`
- `postalCode`

### `generateQRIS(payload, canvas, options?)`

Merender payload pada `HTMLCanvasElement`.

```ts
await generateQRIS(payload, canvas, { width: 300, margin: 2 });
```

### `generateQRISDataURL(payload, options?)`

Menghasilkan PNG data URL untuk preview atau unduhan.

```ts
const png = await generateQRISDataURL(payload, { width: 400, margin: 4 });
image.src = png;
```

### `createScanner(elementId)`

Membuat scanner kamera dan file berbasis `html5-qrcode`.

```ts
const scanner = createScanner('reader');

await scanner.start((decodedPayload) => {
  console.log(decodedPayload);
});
```

Elemen dengan ID tersebut harus benar-benar ada di DOM:

```html
<div id="reader"></div>
```

Untuk file gambar:

```ts
const scanner = createScanner('file-reader');
const payload = await scanner.scanFile(file);
```

`file-reader` juga harus berupa elemen DOM nyata karena library membuat canvas
pemrosesan di dalamnya.

### `validateCRC(raw)`

Memeriksa CRC tanpa melakukan parsing penuh:

```ts
if (!validateCRC(rawPayload)) {
  throw new Error('CRC QRIS tidak valid');
}
```

## Error Handling

```ts
import { QRISParseError } from 'qris-bridge';

try {
  const parsed = parseQRIS(rawPayload);
  const dynamic = makeDynamic(parsed, amount);
} catch (error) {
  if (error instanceof QRISParseError) {
    console.error(error.code, error.message);
  } else {
    throw error;
  }
}
```

Kasus yang perlu ditangani aplikasi pemakai:

- Gambar tidak berisi QR code.
- QR bukan QRIS.
- CRC tidak valid.
- QRIS dasar sudah dinamis.
- Nominal kosong, nol, negatif, pecahan, atau terlalu besar.
- Izin kamera ditolak.
- Browser tidak mendukung Web Share API.

## Keamanan dan Privasi

- Jangan menganggap QR berhasil dirender sebagai pembayaran berhasil.
- Ambil nominal final dari backend jika aplikasi terhubung dengan sistem kasir.
- Jangan percaya nominal dari DOM atau query string tanpa validasi.
- Batasi siapa yang boleh mengganti QRIS statis merchant.
- Validasi kembali payload pada boundary backend bila payload disimpan di cloud.
- Jangan memuat bundle dari CDN yang tidak dikontrol di WebView dengan native
  JavaScript bridge.
- Gunakan `textContent` saat menampilkan nama merchant atau metadata payload.
- Hindari mencatat payload lengkap ke log produksi tanpa kebutuhan operasional.

## Pengujian Sebelum Produksi

1. Jalankan `npm test`.
2. Jalankan `npm run build`.
3. Uji QRIS statis dari merchant yang benar.
4. Uji nominal kecil dan besar yang masih valid.
5. Pindai QR hasil dengan lebih dari satu aplikasi pembayaran.
6. Pastikan nominal yang tampil di aplikasi pembayar sama.
7. Uji kamera dan upload gambar pada perangkat fisik.
8. Uji offline bila memakai PWA.
9. Uji pembatalan share dan fallback unduhan.
10. Tetap verifikasi transaksi melalui aplikasi merchant atau acquirer.

## Batas Tanggung Jawab

QRIS Bridge menyediakan transformasi dan rendering payload. Pengguna atau sistem
yang mengintegrasikan library bertanggung jawab atas:

- Keabsahan QRIS merchant yang dipakai.
- Hak penggunaan QRIS tersebut.
- Kebenaran nominal transaksi.
- Konfirmasi dan rekonsiliasi pembayaran.
- Kepatuhan terhadap ketentuan penyelenggara QRIS dan regulasi yang berlaku.
- Pengamanan data merchant dan transaksi.
