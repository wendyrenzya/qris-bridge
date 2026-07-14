import { crc16 } from './crc';
import { TAG, POI_DYNAMIC, POI_STATIC, type ParsedQRIS, type ModifyOptions } from './qris';
import { QRISParseError, QRISErrorCode, parseTLV } from './parser';

/**
 * Convert a parsed static QRIS to a dynamic QRIS TLV string.
 *
 * Changes:
 * - Adds tag 54 (transaction amount)
 * - Changes tag 01 from "11" to "12" (dynamic indicator)
 * - Updates tag 62 sub-tag 07 (terminal label) if provided
 * - Updates tag 59/60 if provided
 * - Recalculates tag 63 CRC
 */
export function makeDynamic(
  parsed: ParsedQRIS,
  amount: number,
  options: ModifyOptions = {},
): string {
  if (parsed.amount !== null || parsed.poiMethod !== POI_STATIC) {
    throw new QRISParseError(
      'QRIS already has transaction amount (already dynamic)',
      QRISErrorCode.ALREADY_DYNAMIC,
    );
  }

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new QRISParseError(
      'Amount must be a positive integer in Rupiah',
      QRISErrorCode.INVALID_FORMAT,
    );
  }

  // Clone raw tags
  const tags = new Map(
    Array.from(parsed.rawTags, ([id, tlv]) => [id, { ...tlv }]),
  );

  // 1. Update POI method: static → dynamic
  const poi = tags.get(TAG.POI_METHOD)!;
  poi.value = POI_DYNAMIC;
  poi.length = String(POI_DYNAMIC.length).padStart(2, '0');

  // 2. Add transaction amount (tag 54)
  // Tag 54 uses the currency's major unit. IDR has no fractional denomination.
  const amountStr = String(amount);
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
  const payload = buildPayload(tags);
  const newCrc = crc16(`${payload}${TAG.CRC}04`);

  tags.set(TAG.CRC, {
    length: '04',
    value: newCrc,
  });

  // 6. Serialize full TLV
  return buildFull(payload, newCrc);
}

/** Build the TLV string up to (but not including) tag 63 */
function buildPayload(tags: Map<string, { length: string; value: string }>): string {
  let result = '';
  const orderedTags = Array.from(tags.entries())
    .filter(([tagId]) => tagId !== TAG.CRC)
    .sort(([left], [right]) => Number(left) - Number(right));

  for (const [tagId, tlv] of orderedTags) {
    result += tagId + tlv.length + tlv.value;
  }
  return result;
}

/** Build the full TLV string including CRC */
function buildFull(preCrc: string, crc: string): string {
  return preCrc + TAG.CRC + '04' + crc;
}
