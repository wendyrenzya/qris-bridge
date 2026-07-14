import { describe, it, expect } from 'vitest';
import { crc16 } from './crc';
import { parseQRIS, parseTLV, validateCRC, QRISParseError } from './parser';
import { makeDynamic } from './modifier';
import { TAG } from './qris';

// Verified-valid QRIS payload (parsed by hand and by external tools)
const VALID_STATIC_PAYLOAD =
  '000201' +           // 00: payload format = "01"
  '010211' +           // 01: poi method = "11" (static)
  '26380015ID.CO.ASPI.QRIS0115MCHT12345678901' +  // 26: merchant account
  '52045812' +         // 52: MCC
  '5303360' +          // 53: currency = "360"
  '5802ID' +           // 58: country = "ID"
  '5918Toko Sumber Rezeki' +  // 59: merchant name
  '6008Surabaya' +     // 60: city
  '610560264' +        // 61: postal code
  '62130709KASIR 001'; // 62: additional data

// Pre-computed CRC for the payload above
function makeValidPayload(): string {
  const crcInput = VALID_STATIC_PAYLOAD + TAG.CRC + '04';
  return crcInput + crc16(crcInput);
}

describe('crc16', () => {
  it('computes CRC-16 CCITT correctly', () => {
    expect(crc16('123456789')).toBe('29B1');
  });

  it('produces 4 uppercase hex chars', () => {
    const result = crc16('hello');
    expect(result).toMatch(/^[0-9A-F]{4}$/);
  });

  it('different inputs produce different CRCs', () => {
    expect(crc16('abc')).not.toBe(crc16('abd'));
  });
});

describe('parseTLV', () => {
  it('parses flat TLV', () => {
    const tlv = '0002010102030204ABCD';
    const tags = parseTLV(tlv);
    expect(tags.get('00')?.value).toBe('01');
    expect(tags.get('01')?.value).toBe('03');
    expect(tags.get('02')?.value).toBe('ABCD');
  });

  it('throws on truncated data', () => {
    expect(() => parseTLV('000008ABC')).toThrow(QRISParseError);
  });

  it('throws on an incomplete trailing header', () => {
    expect(() => parseTLV('0002010')).toThrow(QRISParseError);
  });
});

describe('parseQRIS', () => {
  it('parses a valid static QRIS payload', () => {
    const payload = makeValidPayload();
    const parsed = parseQRIS(payload);

    expect(parsed.payloadFormat).toBe('01');
    expect(parsed.poiMethod).toBe('11');
    expect(parsed.merchantAccount.guid).toBe('ID.CO.ASPI.QRIS');
    expect(parsed.merchantAccount.acquirerData['01']).toBe('MCHT12345678901');
    expect(parsed.currency).toBe('360');
    expect(parsed.countryCode).toBe('ID');
    expect(parsed.merchantName).toBe('Toko Sumber Rezeki');
    expect(parsed.merchantCity).toBe('Surabaya');
    expect(parsed.amount).toBeNull();
  });

  it('rejects empty payload', () => {
    expect(() => parseQRIS('')).toThrow(QRISParseError);
  });

  it('rejects payload with bad CRC', () => {
    const payload = makeValidPayload();
    const corrupted = payload.slice(0, -1) + '0';
    expect(() => parseQRIS(corrupted)).toThrow(QRISParseError);
  });

  it('rejects non-EMVCo payload format', () => {
    const bad = makeValidPayload();
    // Replace "01" payload format with "02"
    const badPayload = bad.slice(0, 4) + '02' + bad.slice(6);
    expect(() => parseQRIS(badPayload)).toThrow(QRISParseError);
  });
});

describe('validateCRC', () => {
  it('returns true for valid payload', () => {
    expect(validateCRC(makeValidPayload())).toBe(true);
  });

  it('returns false for corrupted payload', () => {
    const payload = makeValidPayload();
    const corrupted = payload.slice(0, -1) + '0';
    expect(validateCRC(corrupted)).toBe(false);
  });
});

describe('makeDynamic', () => {
  it('converts static QRIS to dynamic with amount', () => {
    const payload = makeValidPayload();
    const parsed = parseQRIS(payload);

    const dynamicPayload = makeDynamic(parsed, 25000);
    const reparsed = parseQRIS(dynamicPayload);

    expect(reparsed.poiMethod).toBe('12');
    expect(reparsed.amount).toBe('25000');
    expect(validateCRC(dynamicPayload)).toBe(true);
  });

  it('refuses already-dynamic QRIS', () => {
    const payload = makeValidPayload();
    const parsed = parseQRIS(payload);
    const dynamicPayload = makeDynamic(parsed, 10000);
    const reparsed = parseQRIS(dynamicPayload);

    expect(() => makeDynamic(reparsed, 20000)).toThrow(QRISParseError);
  });

  it('preserves merchant info', () => {
    const payload = makeValidPayload();
    const parsed = parseQRIS(payload);
    const dynamicPayload = makeDynamic(parsed, 50000);
    const reparsed = parseQRIS(dynamicPayload);

    expect(reparsed.merchantName).toBe('Toko Sumber Rezeki');
    expect(reparsed.merchantCity).toBe('Surabaya');
    expect(reparsed.merchantAccount.guid).toBe('ID.CO.ASPI.QRIS');
  });

  it('preserves merchant-specific tags', () => {
    const payloadWithoutCrc = VALID_STATIC_PAYLOAD.replace(
      '26380015ID.CO.ASPI.QRIS0115MCHT12345678901',
      '26380015ID.CO.ASPI.QRIS0115MCHT12345678901' + '2705EXTRA',
    );
    const crcInput = payloadWithoutCrc + TAG.CRC + '04';
    const parsed = parseQRIS(crcInput + crc16(crcInput));

    const reparsed = parseQRIS(makeDynamic(parsed, 50000));
    expect(reparsed.rawTags.get('27')?.value).toBe('EXTRA');
  });

  it('handles small amounts', () => {
    const payload = makeValidPayload();
    const parsed = parseQRIS(payload);

    const dynamicPayload = makeDynamic(parsed, 500);
    const reparsed = parseQRIS(dynamicPayload);
    expect(reparsed.amount).toBe('500');
  });

  it('rejects zero amount', () => {
    const payload = makeValidPayload();
    const parsed = parseQRIS(payload);
    expect(() => makeDynamic(parsed, 0)).toThrow(QRISParseError);
  });

  it('does not mutate the parsed static payload', () => {
    const parsed = parseQRIS(makeValidPayload());
    makeDynamic(parsed, 25000);

    expect(parsed.poiMethod).toBe('11');
    expect(parsed.rawTags.get(TAG.POI_METHOD)?.value).toBe('11');
  });
});

describe('round-trip', () => {
  it('parsed then serialized then parsed produces same data', () => {
    const original = makeValidPayload();
    const parsed1 = parseQRIS(original);
    const dynamic1 = makeDynamic(parsed1, 15000);
    const parsed2 = parseQRIS(dynamic1);

    expect(parsed2.amount).toBe('15000');
    expect(parsed2.poiMethod).toBe('12');
    expect(parsed2.merchantAccount.guid).toBe(parsed1.merchantAccount.guid);
    expect(parsed2.merchantName).toBe(parsed1.merchantName);
    expect(validateCRC(dynamic1)).toBe(true);
  });
});
