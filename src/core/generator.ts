import QRCode from 'qrcode';

/**
 * Generate a QR code from a QRIS TLV string and render it to a canvas element.
 * Uses medium error correction (M) — suitable for screen display.
 */
export function generateQRIS(
  qrisString: string,
  canvas: HTMLCanvasElement,
  options?: { width?: number; margin?: number },
): Promise<void> {
  return QRCode.toCanvas(canvas, qrisString, {
    errorCorrectionLevel: 'M',
    width: options?.width ?? 300,
    margin: options?.margin ?? 2,
  });
}

/**
 * Generate a QR code as a data URL (PNG).
 */
export function generateQRISDataURL(
  qrisString: string,
  options?: { width?: number; margin?: number },
): Promise<string> {
  return QRCode.toDataURL(qrisString, {
    errorCorrectionLevel: 'M',
    width: options?.width ?? 300,
    margin: options?.margin ?? 2,
  });
}
