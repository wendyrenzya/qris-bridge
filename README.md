# QRIS Bridge

Convert static QRIS codes to dynamic QRIS codes with transaction amounts.

QRIS Bridge parses static QRIS TLV payloads, injects a transaction amount (tag 54), switches the POI method from static (`11`) to dynamic (`12`), recalculates the CRC-16 checksum, and outputs a valid dynamic QRIS string ready to be rendered as a QR code. Built per the EMVCo MPQR specification.

![From static QRIS to dynamic QRIS](docs/alur.jpg)

The merchant and QRIS shown here are made-up samples.

## Features

- **Parse** QRIS TLV strings with full CRC validation
- **Convert** static QRIS → dynamic QRIS with a transaction amount
- **Generate** QR codes (canvas or data URL)
- **Scan** QR codes via camera or file upload
- **TypeScript** — fully typed with strict mode

## Install

```bash
npm install
```

## Usage

```ts
import { parseQRIS, makeDynamic, generateQRIS } from 'qris-bridge';

// 1. Parse a static QRIS payload
const qris = parseQRIS('000201010211...');

// 2. Convert to dynamic with amount (Rp 25.000)
const dynamicPayload = makeDynamic(qris, 25000);

// 3. Render as QR code
const canvas = document.getElementById('qr') as HTMLCanvasElement;
await generateQRIS(dynamicPayload, canvas);
```

See `src/core/qris.ts` for the full API surface.

For deployment, browser/WebView integration, operational caveats, and public
usage examples, see [`PUBLIC-USAGE.md`](PUBLIC-USAGE.md). The planned integration
with [`wendyrenzya/laundry-app`](https://github.com/wendyrenzya/laundry-app) is
documented in [`laundry-app.md`](laundry-app.md).

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Type-check and build the library and web app |
| `npm run build:lib` | Build the library to `dist/core` |
| `npm run build:web` | Build the web app to `dist/app` |
| `npm test` | Run Vitest test suite |
| `npm run preview` | Preview the production web app |

## API

### `parseQRIS(raw: string): ParsedQRIS`
Parse and validate a QRIS TLV payload string. Throws `QRISParseError` on invalid CRC, missing required tags, or unsupported format.

### `makeDynamic(parsed: ParsedQRIS, amount: number, options?: ModifyOptions): string`
Convert a parsed static QRIS into a dynamic QRIS TLV string with a transaction amount. `amount` is in Rupiah (e.g., `25000` = Rp 25.000).

### `generateQRIS(qrisString: string, canvas: HTMLCanvasElement, options?)`
Render a QRIS payload as a QR code on a canvas element.

### `generateQRISDataURL(qrisString: string, options?): Promise<string>`
Generate a QRIS payload as a PNG data URL.

### `createScanner(elementId: string)`
Create a camera-based QR scanner bound to a DOM element. Also supports scanning from uploaded image files.

### `validateCRC(raw: string): boolean`
Validate the CRC-16 checksum of a QRIS payload without full parsing.

## QRIS Standard

- **Format:** EMVCo MPQR (Merchant Presented QR)
- **Encoding:** TLV (Tag-Length-Value) with 2-digit tag IDs
- **CRC:** CRC-16/CCITT-FALSE (polynomial `0x1021`, init `0xFFFF`)
- **Currency:** IDR (code `360`)

## Lisensi

MIT, lihat berkas LICENSE.
