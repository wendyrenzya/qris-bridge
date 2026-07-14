import { Html5Qrcode } from 'html5-qrcode';

export type ScanResult = string;

/**
 * QR code scanner using the device camera.
 * Wraps html5-qrcode for simpler API surface.
 */
export function createScanner(elementId: string) {
  const scanner = new Html5Qrcode(elementId);

  return {
    /** Start scanning. Returns the first decoded QR string. */
    start(
      onScan: (data: string) => void,
      onError?: (err: string) => void,
    ): Promise<Html5Qrcode | null> {
      return scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          onScan(decodedText);
        },
        (errorMessage) => {
          // html5-qrcode calls this continuously when no QR is in frame — not real errors
          if (onError && !errorMessage.includes('No MultiFormat Readers')) {
            onError(errorMessage);
          }
        },
      );
    },

    /** Stop scanning */
    stop(): Promise<void> {
      return scanner.stop();
    },

    /** Scan a QR code from an uploaded image file */
    scanFile(file: File): Promise<string> {
      return scanner.scanFile(file, false);
    },
  };
}
