/**
 * CRC-16 CCITT / XMODEM (polynomial 0x1021, initial value 0xFFFF).
 * Used as tag 63 in all QRIS TLV payloads.
 *
 * The CRC is computed over the ID+Length+Value of every tag
 * EXCLUDING tag 63 (CRC) itself. The result is 4 uppercase hex chars.
 */

const POLY = 0x1021;
const INIT = 0xFFFF;

export function crc16(data: string): string {
  let crc = INIT;
  for (let i = 0; i < data.length; i++) {
    crc ^= (data.charCodeAt(i) << 8);
    for (let j = 0; j < 8; j++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ POLY) & 0xFFFF;
      } else {
        crc = (crc << 1) & 0xFFFF;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
