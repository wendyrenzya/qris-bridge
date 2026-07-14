import { crc16 } from './crc';
import { TAG, POI_DYNAMIC, type ParsedQRIS, type ModifyOptions } from './qris';
import { QRISParseError, QRISErrorCode, parseTLV } from './parser';

/**
 * Convert a parsed static QRIS to a dynamic QRIS TLV string.
 *
 * Changes:
 * - Adds tag 54 (transaction amount)
 * - Changes tag 02 from "11" to "12" (dynamic indicator)
 * - Updates tag 62 sub-tag 07 (terminal label) if provided
 * - Updates tag 59/60 if provided
 * - Recalculates tag 63 CRC
 */
export function makeDynamic(
  parsed: ParsedQRIS,
  amount: number,
  options: ModifyOptions = {},
): string {
  if (parsed.amount !== null) {
    throw new QRISParseError(
      'QRIS already has transaction amount (already dynamic)',
      QRISErrorCode.ALREADY_DYNAMIC,
    );
  }

  // Clone raw tags
  const tags = new Map(parsed.rawTags);

  // 1. Update POI method: static → dynamic
  const poi = tags.get(TAG.POI_METHOD)!;
  poi.value = POI_DYNAMIC;
  poi.length = String(POI_DYNAMIC.length).padStart(2, '0');

  // 2. Add transaction amount (tag 54)
  // Per EMVCo MPQR: amount in smallest currency unit, no decimal point
  // IDR has exponent 2, so Rp 100,000 = 10000000 (cents already included)
  const amountStr = String(Math.round(amount * 100));
  tags.set(TAG.AMOUNT, {
    length: String(amountStr.length).padStart(2, '0'),
    value: amountStr,
  });

  // 3. Add/update terminal label in additional data (tag 62 sub 07)
  if (options.terminalLabel) {
    let adTag = tags.get(TAG.ADDITIONAL_DATA);
    let adParts: Record<string, string> = {};

    if (adTag) {
      for (const [id, tlv] of parseTLV(adTag.value)) {
        adParts[id] = tlv.value;
      }
    }

    adParts['07'] = options.terminalLabel;

    // Rebuild tag 62
    let adValue = '';
    for (const [subId, subVal] of Object.entries(adParts)) {
      adValue += subId + String(subVal.length).padStart(2, '0') + subVal;
    }

    tags.set(TAG.ADDITIONAL_DATA, {
      length: String(adValue.length).padStart(2, '0'),
      value: adValue,
    });
  }

  // 4. Update merchant city / postal code if provided
  if (options.merchantCity !== undefined) {
    const val = options.merchantCity;
    tags.set(TAG.MERCHANT_CITY, {
      length: String(val.length).padStart(2, '0'),
      value: val,
    });
  }
  if (options.postalCode !== undefined) {
    const val = options.postalCode;
    tags.set(TAG.POSTAL_CODE, {
      length: String(val.length).padStart(2, '0'),
      value: val,
    });
  }

  // 5. Build data before CRC for recalculation
  const crcData = buildPreCRC(tags);
  const newCrc = crc16(crcData);

  tags.set(TAG.CRC, {
    length: '04',
    value: newCrc,
  });

  // 6. Serialize full TLV
  return buildFull(crcData, newCrc);
}

/** Build the TLV string up to (but not including) tag 63 */
function buildPreCRC(tags: Map<string, { length: string; value: string }>): string {
  const order = [
    TAG.PAYLOAD_FORMAT,
    TAG.POI_METHOD,
    TAG.MERCHANT_ACCOUNT,
    TAG.MERCHANT_CATEGORY,
    TAG.MCC,
    TAG.CURRENCY,
    TAG.AMOUNT,
    TAG.TIP_INDICATOR,
    TAG.COUNTRY_CODE,
    TAG.MERCHANT_NAME,
    TAG.MERCHANT_CITY,
    TAG.POSTAL_CODE,
    TAG.POI_DATA,
    TAG.ADDITIONAL_DATA,
    TAG.MERCHANT_LANG,
  ];

  let result = '';
  for (const tagId of order) {
    const tlv = tags.get(tagId);
    if (tlv) {
      result += tagId + tlv.length + tlv.value;
    }
  }
  return result;
}

/** Build the full TLV string including CRC */
function buildFull(preCrc: string, crc: string): string {
  return preCrc + TAG.CRC + '04' + crc;
}
