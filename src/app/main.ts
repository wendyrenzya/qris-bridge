import { parseQRIS, makeDynamic, generateQRIS, generateQRISDataURL, createScanner } from '../core/index';
import { QRISParseError, QRISErrorCode } from '../core/parser';

// ── State ──────────────────────────────────────────────

type AppState = 'idle' | 'scanning' | 'uploading' | 'amount-input' | 'generating' | 'result' | 'error';

interface AppData {
  state: AppState;
  rawPayload: string;
  merchantName: string;
  merchantCity: string;
  amount: string;
  dynamicPayload: string;
  errorMessage: string;
}

interface HistoryEntry {
  id: string;
  merchantName: string;
  merchantCity: string;
  amount: string;
  dynamicPayload: string;
  createdAt: number;
}

interface SavedMerchant {
  rawPayload: string;
  merchantName: string;
  merchantCity: string;
}

function freshData(): AppData {
  return {
    state: 'idle',
    rawPayload: '',
    merchantName: '',
    merchantCity: '',
    amount: '',
    dynamicPayload: '',
    errorMessage: '',
  };
}

let data = freshData();

const QUICK_AMOUNTS = [10_000, 25_000, 50_000, 100_000, 200_000, 500_000];
const HISTORY_KEY = 'qris-bridge-history';
const HISTORY_LIMIT = 10;
const MERCHANT_KEY = 'qris-bridge-merchant';

let scanner: ReturnType<typeof createScanner> | null = null;

// ── DOM ────────────────────────────────────────────────

const app = document.getElementById('app')!;

// ── Router ─────────────────────────────────────────────

function view(): [string, (() => void)?] {
  switch (data.state) {
    case 'idle':         return [renderIdle()];
    case 'scanning':     return [renderScanning(), startScanner];
    case 'uploading':    return [renderUploading()];
    case 'amount-input': return [renderAmountInput()];
    case 'generating':   return [renderGenerating()];
    case 'result':       return [renderResult(), renderResultCanvas];
    case 'error':        return [renderError()];
  }
}

function renderUploading(): string {
  return `
    <div class="screen generating-screen">
      <div id="file-reader" class="file-reader"></div>
      <div class="spinner"></div>
      <p>Membaca gambar QRIS...</p>
    </div>
  `;
}

// ── Idle ───────────────────────────────────────────────

function renderIdle(): string {
  const history = loadHistory();
  const merchant = loadMerchant();
  return `
    <div class="screen idle-screen">
      <div class="header">
        <h1>QRIS Bridge</h1>
        <p class="subtitle">Ubah QRIS statis menjadi dinamis dengan nominal transaksi</p>
      </div>
      ${merchant ? `
        <section class="saved-merchant">
          <div class="saved-merchant-copy">
            <span class="saved-merchant-label">QRIS tersimpan</span>
            <strong>${esc(merchant.merchantName || 'Merchant')}</strong>
            ${merchant.merchantCity ? `<span>${esc(merchant.merchantCity)}</span>` : ''}
          </div>
          <button class="saved-merchant-remove" id="btn-remove-merchant" aria-label="Hapus QRIS tersimpan">Hapus</button>
        </section>
        <button class="btn btn-primary btn-full" id="btn-use-merchant">Buat QR Transaksi</button>
      ` : ''}
      <div class="actions">
        <button class="btn btn-primary" id="btn-scan">
          <span class="btn-icon">📷</span>
          <span>${merchant ? 'Ganti QRIS dengan Kamera' : 'Scan QRIS'}</span>
        </button>
        <button class="btn btn-secondary" id="btn-upload">
          <span class="btn-icon">🖼️</span>
          <span>${merchant ? 'Ganti QRIS dari Gambar' : 'Upload QRIS'}</span>
        </button>
        <input type="file" id="file-input" accept="image/*" style="display:none" />
      </div>
      ${history.length ? `
        <section class="history-section">
          <div class="history-header">
            <h2>Riwayat Terbaru</h2>
            <button class="history-clear" id="btn-clear-history">Hapus semua</button>
          </div>
          <div class="history-list">
            ${history.map(entry => `
              <button class="history-item" data-history-id="${entry.id}">
                <span class="history-info">
                  <span class="history-merchant">${esc(entry.merchantName || 'Merchant')}</span>
                  <span class="history-date">${formatHistoryDate(entry.createdAt)}</span>
                </span>
                <span class="history-amount">Rp${formatRupiah(Number(entry.amount))}</span>
              </button>
            `).join('')}
          </div>
        </section>
      ` : ''}
      <p class="footer-note">Mendukung semua QRIS statis standar EMVCo</p>
    </div>
  `;
}

function bindIdle(): void {
  document.getElementById('btn-scan')!.addEventListener('click', scan);
  document.getElementById('btn-upload')!.addEventListener('click', () => {
    document.getElementById('file-input')!.click();
  });
  document.getElementById('file-input')!.addEventListener('change', (e) => {
    uploadFile(e.target as HTMLInputElement);
  });
  document.querySelectorAll<HTMLElement>('[data-history-id]').forEach(item => {
    item.addEventListener('click', () => openHistory(item.dataset.historyId!));
  });
  document.getElementById('btn-clear-history')?.addEventListener('click', clearHistory);
  document.getElementById('btn-use-merchant')?.addEventListener('click', useSavedMerchant);
  document.getElementById('btn-remove-merchant')?.addEventListener('click', removeSavedMerchant);
}

// ── Scanning ───────────────────────────────────────────

function renderScanning(): string {
  return `
    <div class="screen scan-screen">
      <div class="scan-header">
        <button class="btn btn-back" id="btn-cancel-scan">← Kembali</button>
        <h2>Arahkan kamera ke QRIS</h2>
      </div>
      <div id="reader" class="scanner-box"></div>
      <p class="scan-hint">Pastikan QR code terlihat jelas di dalam kotak</p>
    </div>
  `;
}

function startScanner(): void {
  setTimeout(async () => {
    scanner = createScanner('reader');
    try {
      await scanner.start(
        (decoded) => {
          scanner?.stop().catch(() => {});
          scanner = null;
          handlePayload(decoded);
        },
        () => {}, // suppress html5-qrcode scanner-lookup noise
      );
    } catch {
      data.errorMessage = 'Tidak dapat mengakses kamera. Pastikan izin kamera diaktifkan.';
      data.state = 'error';
      render();
    }
  }, 150);
}

function bindScanning(): void {
  document.getElementById('btn-cancel-scan')!.addEventListener('click', stopScan);
}

// ── Amount Input ───────────────────────────────────────

function renderAmountInput(): string {
  const displayAmount = data.amount ? formatRupiah(Number(data.amount)) : '';
  return `
    <div class="screen amount-screen">
      <div class="amount-header">
        <button class="btn btn-back" id="btn-back-idle">← Kembali</button>
        <h2>Masukkan Nominal</h2>
      </div>

      <div class="merchant-card">
        <div class="merchant-icon">🏪</div>
        <div class="merchant-info">
          <div class="merchant-name">${esc(data.merchantName || 'Merchant')}</div>
          ${data.merchantCity ? `<div class="merchant-city">${esc(data.merchantCity)}</div>` : ''}
        </div>
      </div>

      <div class="amount-input-group">
        <label class="amount-label">Nominal Transaksi (Rp)</label>
        <div class="amount-input-wrapper">
          <span class="amount-prefix">Rp</span>
          <input
            type="text"
            inputmode="numeric"
            class="amount-input"
            id="amount-input"
            placeholder="0"
            value="${displayAmount}"
            autofocus
          />
        </div>
      </div>

      <div class="quick-amounts">
        ${QUICK_AMOUNTS.map(a => `
          <button class="chip chip-${a}">${formatRupiahShort(a)}</button>
        `).join('')}
      </div>

      <button
        class="btn btn-primary btn-full"
        id="btn-generate"
        ${data.amount ? '' : 'disabled'}
      >
        Buat QRIS Dinamis
      </button>
    </div>
  `;
}

function bindAmountInput(): void {
  document.getElementById('btn-back-idle')!.addEventListener('click', reset);

  const input = document.getElementById('amount-input') as HTMLInputElement;
  input.addEventListener('input', () => {
    const raw = input.value.replace(/[^0-9]/g, '');
    data.amount = raw;
    const btn = document.getElementById('btn-generate') as HTMLButtonElement | null;
    if (btn) btn.disabled = !raw || Number(raw) <= 0;
  });

  for (const a of QUICK_AMOUNTS) {
    document.querySelector(`.chip-${a}`)!.addEventListener('click', () => {
      data.amount = String(a);
      data.state = 'amount-input';
      render();
    });
  }

  document.getElementById('btn-generate')!.addEventListener('click', generate);
}

// ── Generating ─────────────────────────────────────────

function renderGenerating(): string {
  return `
    <div class="screen generating-screen">
      <div class="spinner"></div>
      <p>Membuat QRIS dinamis...</p>
    </div>
  `;
}

// ── Result ─────────────────────────────────────────────

function renderResult(): string {
  const amount = Number(data.amount);
  return `
    <div class="screen result-screen">
      <div class="result-header">
        <h2>QRIS Siap Dipindai</h2>
      </div>

      <div class="qr-card">
        <canvas id="qr-canvas"></canvas>
      </div>

      <div class="result-details">
        <div class="detail-row">
          <span class="detail-label">Merchant</span>
          <span class="detail-value">${esc(data.merchantName)}</span>
        </div>
        <div class="detail-row">
          <span class="detail-label">Nominal</span>
          <span class="detail-value amount-value">${formatRupiah(amount)}</span>
        </div>
      </div>

      <div class="result-actions">
        ${supportsFileSharing() ? '<button class="btn btn-primary btn-full" id="btn-share">Bagikan QR</button>' : ''}
        <button class="btn btn-primary btn-full" id="btn-download">⬇️ Simpan QR</button>
        <button class="btn btn-secondary btn-full" id="btn-rescan">Scan Lagi</button>
      </div>
    </div>
  `;
}

function renderResultCanvas(): void {
  setTimeout(() => {
    const canvas = document.getElementById('qr-canvas') as HTMLCanvasElement | null;
    if (canvas) generateQRIS(data.dynamicPayload, canvas, { width: 280 });
  }, 50);
}

function bindResult(): void {
  document.getElementById('btn-share')?.addEventListener('click', share);
  document.getElementById('btn-download')!.addEventListener('click', download);
  document.getElementById('btn-rescan')!.addEventListener('click', reset);
}

// ── Error ──────────────────────────────────────────────

function renderError(): string {
  return `
    <div class="screen error-screen">
      <div class="error-icon">⚠️</div>
      <h2>Gagal Membaca QRIS</h2>
      <p class="error-message">${esc(data.errorMessage)}</p>
      <div class="error-actions">
        <button class="btn btn-primary" id="btn-retry">Coba Lagi</button>
      </div>
    </div>
  `;
}

function bindError(): void {
  document.getElementById('btn-retry')!.addEventListener('click', reset);
}

// ── Bind dispatcher ────────────────────────────────────

const binders: Partial<Record<AppState, () => void>> = {
  'idle': bindIdle,
  'scanning': bindScanning,
  'amount-input': bindAmountInput,
  'result': bindResult,
  'error': bindError,
};

function render(): void {
  const [html, sideEffect] = view();
  app.innerHTML = html;
  const bind = binders[data.state];
  if (bind) bind();
  if (sideEffect) sideEffect();
}

// ── Actions ────────────────────────────────────────────

function scan(): void {
  data.state = 'scanning';
  render();
}

async function stopScan(): Promise<void> {
  if (scanner) {
    await scanner.stop().catch(() => {});
    scanner = null;
  }
  data = freshData();
  render();
}

async function uploadFile(input: HTMLInputElement): Promise<void> {
  const file = input.files?.[0];
  if (!file) return;

  input.value = '';
  data.state = 'uploading';
  render();

  scanner = createScanner('file-reader');
  try {
    const decoded = await scanner.scanFile(file);
    scanner = null;
    handlePayload(decoded);
  } catch {
    scanner = null;
    data.errorMessage = 'Gambar tidak mengandung QR code yang valid';
    data.state = 'error';
    render();
  }
}

async function generate(): Promise<void> {
  const amount = Number(data.amount);
  if (!amount || amount <= 0) return;

  data.state = 'generating';
  render();

  await sleep(50);

  try {
    const parsed = parseQRIS(data.rawPayload);
    data.dynamicPayload = makeDynamic(parsed, amount);
    data.merchantName = parsed.merchantName || data.merchantName;
    data.merchantCity = parsed.merchantCity || data.merchantCity;
    data.state = 'result';
    saveHistory();
    render();
  } catch (err) {
    data.errorMessage = err instanceof QRISParseError
      ? err.message
      : 'Gagal membuat QRIS dinamis';
    data.state = 'error';
    render();
  }
}

async function download(): Promise<void> {
  const url = await generateQRISDataURL(data.dynamicPayload, { width: 400, margin: 4 });
  const a = document.createElement('a');
  a.href = url;
  a.download = qrFileName();
  a.click();
}

async function share(): Promise<void> {
  const url = await generateQRISDataURL(data.dynamicPayload, { width: 400, margin: 4 });
  const blob = await fetch(url).then(response => response.blob());
  const file = new File([blob], qrFileName(), { type: 'image/png' });

  if (!navigator.canShare({ files: [file] })) return;

  try {
    await navigator.share({
      title: 'QRIS Bridge',
      text: `QRIS ${data.merchantName} - Rp${formatRupiah(Number(data.amount))}`,
      files: [file],
    });
  } catch (err) {
    if (!(err instanceof DOMException && err.name === 'AbortError')) await download();
  }
}

function reset(): void {
  data = freshData();
  render();
}

function openHistory(id: string): void {
  const entry = loadHistory().find(item => item.id === id);
  if (!entry) return;

  data = {
    state: 'result',
    rawPayload: '',
    merchantName: entry.merchantName,
    merchantCity: entry.merchantCity,
    amount: entry.amount,
    dynamicPayload: entry.dynamicPayload,
    errorMessage: '',
  };
  render();
}

function clearHistory(): void {
  if (!window.confirm('Hapus seluruh riwayat transaksi?')) return;
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Storage may be blocked by browser privacy settings.
  }
  render();
}

function useSavedMerchant(): void {
  const merchant = loadMerchant();
  if (!merchant) return;

  data.rawPayload = merchant.rawPayload;
  data.merchantName = merchant.merchantName;
  data.merchantCity = merchant.merchantCity;
  data.state = 'amount-input';
  render();
}

function removeSavedMerchant(): void {
  if (!window.confirm('Hapus QRIS merchant yang tersimpan?')) return;
  try {
    localStorage.removeItem(MERCHANT_KEY);
  } catch {
    // Storage may be blocked by browser privacy settings.
  }
  render();
}

// ── Shared ─────────────────────────────────────────────

function handlePayload(raw: string): void {
  try {
    const parsed = parseQRIS(raw);
    if (parsed.poiMethod !== '11' || parsed.amount !== null) {
      throw new QRISParseError(
        'Gunakan QRIS statis tanpa nominal sebagai QRIS dasar',
        QRISErrorCode.ALREADY_DYNAMIC,
      );
    }
    data.rawPayload = raw;
    data.merchantName = parsed.merchantName;
    data.merchantCity = parsed.merchantCity;
    data.state = 'amount-input';
    saveMerchant({
      rawPayload: raw,
      merchantName: parsed.merchantName,
      merchantCity: parsed.merchantCity,
    });
    render();
  } catch (err) {
    data.errorMessage = err instanceof QRISParseError
      ? err.message
      : 'QR code bukan QRIS yang valid';
    data.state = 'error';
    render();
  }
}

// ── Helpers ────────────────────────────────────────────

function formatRupiah(n: number): string {
  return n.toLocaleString('id-ID');
}

function formatRupiahShort(n: number): string {
  if (n >= 1_000_000) return `Rp${n / 1_000_000}jt`;
  if (n >= 1_000) return `Rp${n / 1_000}rb`;
  return `Rp${n}`;
}

function formatHistoryDate(timestamp: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp);
}

function loadHistory(): HistoryEntry[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((entry): entry is HistoryEntry => (
      typeof entry === 'object' && entry !== null
      && typeof entry.id === 'string'
      && typeof entry.merchantName === 'string'
      && typeof entry.merchantCity === 'string'
      && typeof entry.amount === 'string'
      && typeof entry.dynamicPayload === 'string'
      && typeof entry.createdAt === 'number'
    )).slice(0, HISTORY_LIMIT);
  } catch {
    return [];
  }
}

function saveHistory(): void {
  const entry: HistoryEntry = {
    id: String(Date.now()),
    merchantName: data.merchantName,
    merchantCity: data.merchantCity,
    amount: data.amount,
    dynamicPayload: data.dynamicPayload,
    createdAt: Date.now(),
  };

  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([entry, ...loadHistory()].slice(0, HISTORY_LIMIT)));
  } catch {
    // The generated QR remains usable when storage is unavailable or full.
  }
}

function loadMerchant(): SavedMerchant | null {
  try {
    const merchant: unknown = JSON.parse(localStorage.getItem(MERCHANT_KEY) || 'null');
    return isSavedMerchant(merchant) ? merchant : null;
  } catch {
    return null;
  }
}

function isSavedMerchant(value: unknown): value is SavedMerchant {
  if (typeof value !== 'object' || value === null) return false;
  const merchant = value as Record<string, unknown>;
  return typeof merchant.rawPayload === 'string'
    && typeof merchant.merchantName === 'string'
    && typeof merchant.merchantCity === 'string';
}

function saveMerchant(merchant: SavedMerchant): void {
  try {
    localStorage.setItem(MERCHANT_KEY, JSON.stringify(merchant));
  } catch {
    // The current transaction remains usable when storage is unavailable.
  }
}

function supportsFileSharing(): boolean {
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
  const file = new File([], 'qris.png', { type: 'image/png' });
  return navigator.canShare({ files: [file] });
}

function qrFileName(): string {
  const merchant = (data.merchantName || 'merchant').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  return `qris-${merchant || 'merchant'}-${data.amount}.png`;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

// ── Boot ───────────────────────────────────────────────

render();
