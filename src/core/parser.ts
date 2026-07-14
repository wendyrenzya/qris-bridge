import { crc16 } from './crc';
import {
  TAG, PAYLOAD_FORMAT_EMVCO,
  type ParsedQRIS, type MerchantAccount,
} from './qris';

/** Parse a flat TLV string into a map of tag ID → { length, value } */
export function parseTLV(raw: string): Map<string, { length: string; value: string }> {
  const tags = new Map<string, { length: string; value: string }>();
  let pos = 0;

  while (pos < raw.length) {
    if (pos + 4 > raw.length) {
      throw new QRISParseError(`Incomplete TLV header at position ${pos}`, QRISErrorCode.TRUNCATED);
    }

    const id = raw.slice(pos, pos + 2);
    const lenStr = raw.slice(pos + 2, pos + 4);
    const len = parseInt(lenStr, 10);

    if (isNaN(len) || len < 0) {
      throw new QRISParseError(`Invalid length at position ${pos}`, QRISErrorCode.MALFORMED);
    }

    const value = raw.slice(pos + 4, pos + 4 + len);
    if (value.length < len) {
      throw new QRISParseError(
        `Truncated value for tag ${id}: expected ${len} chars, got ${value.length}`,
        QRISErrorCode.TRUNCATED,
      );
    }

    tags.set(id, { length: lenStr, value });
    pos += 4 + len;
  }

  return tags;
}

/** Parse a Merchant Account (tag 26) value into its sub-components */
function parseMerchantAccount(raw: string): MerchantAccount {
  const subTags = parseTLV(raw);
  const guidTag = subTags.get('00');
  if (!guidTag) {
    throw new QRISParseError('Merchant account missing GUID (sub-tag 00)', QRISErrorCode.MISSING_REQUIRED);
  }

  const acquirerData: Record<string, string> = {};
  for (const [id, tlv] of subTags) {
    if (id !== '00') {
      acquirerData[id] = tlv.value;
    }
  }

  return { guid: guidTag.value, acquirerData, raw };
}

export class QRISParseError extends Error {
  constructor(
    message: string,
    public code: QRISErrorCode,
  ) {
    super(message);
    this.name = 'QRISParseError';
  }
}

export enum QRISErrorCode {
  MALFORMED = 'MALFORMED',
  TRUNCATED = 'TRUNCATED',
  CRC_MISMATCH = 'CRC_MISMATCH',
  MISSING_REQUIRED = 'MISSING_REQUIRED',
  ALREADY_DYNAMIC = 'ALREADY_DYNAMIC',
  INVALID_FORMAT = 'INVALID_FORMAT',
}

const REQUIRED_TAGS = [TAG.PAYLOAD_FORMAT, TAG.POI_METHOD, TAG.CURRENCY, TAG.COUNTRY_CODE, TAG.CRC];

function findMerchantAccount(tags: Map<string, { length: string; value: string }>) {
  for (let id = 26; id <= 51; id++) {
    const tag = tags.get(String(id).padStart(2, '0'));
    if (tag) return tag;
  }
  return undefined;
}

/**
 * Parse a QRIS TLV string into a structured object.
 * Validates CRC, required tags, and format.
 */
export function parseQRIS(raw: string): ParsedQRIS {
  if (raw.length === 0) {
    throw new QRISParseError('Empty QRIS payload', QRISErrorCode.INVALID_FORMAT);
  }

  const tags = parseTLV(raw);

  // Validate required tags
  for (const required of REQUIRED_TAGS) {
    if (!tags.has(required)) {
      throw new QRISParseError(
        `Missing required tag: ${required}`,
        QRISErrorCode.MISSING_REQUIRED,
      );
    }
  }

  const merchantAccountTag = findMerchantAccount(tags);
  if (!merchantAccountTag) {
    throw new QRISParseError(
      'Missing merchant account template (tag 26-51)',
      QRISErrorCode.MISSING_REQUIRED,
    );
  }

  // Validate CRC
  const crcTag = tags.get(TAG.CRC)!;
  if (crcTag.length !== '04' || !raw.endsWith(`${TAG.CRC}04${crcTag.value}`)) {
    throw new QRISParseError('CRC tag must be the final tag with length 04', QRISErrorCode.MALFORMED);
  }
  const dataUpToCrc = getDataExcludingCRC(raw);
  const computedCrc = crc16(`${dataUpToCrc}${TAG.CRC}04`);
  if (computedCrc !== crcTag.value.toUpperCase()) {
    throw new QRISParseError(
      `CRC mismatch: computed ${computedCrc}, got ${crcTag.value}`,
      QRISErrorCode.CRC_MISMATCH,
    );
  }

  const payloadFormat = tags.get(TAG.PAYLOAD_FORMAT)!.value;
  if (payloadFormat !== PAYLOAD_FORMAT_EMVCO) {
    throw new QRISParseError(
      `Unsupported payload format: ${payloadFormat}`,
      QRISErrorCode.INVALID_FORMAT,
    );
  }

  const merchantAccount = parseMerchantAccount(merchantAccountTag.value);

  // Parse additional data (tag 62) sub-TLVs
  const additionalDataTag = tags.get(TAG.ADDITIONAL_DATA);
  const additionalData: Record<string, string> = {};
  if (additionalDataTag) {
    for (const [id, tlv] of parseTLV(additionalDataTag.value)) {
      additionalData[id] = tlv.value;
    }
  }

  return {
    payloadFormat,
    poiMethod: tags.get(TAG.POI_METHOD)!.value,
    merchantAccount,
    mcc: tags.get(TAG.MCC)?.value ?? '',
    currency: tags.get(TAG.CURRENCY)!.value,
    amount: tags.get(TAG.AMOUNT)?.value ?? null,
    tipIndicator: tags.get(TAG.TIP_INDICATOR)?.value ?? null,
    countryCode: tags.get(TAG.COUNTRY_CODE)!.value,
    merchantName: tags.get(TAG.MERCHANT_NAME)?.value ?? '',
    merchantCity: tags.get(TAG.MERCHANT_CITY)?.value ?? '',
    postalCode: tags.get(TAG.POSTAL_CODE)?.value ?? '',
    additionalData,
    crc: crcTag.value,
    rawTags: tags,
  };
}

/** Extract all TLV segments before tag 63 (CRC) - the data CRC is computed over */
export function getDataExcludingCRC(raw: string): string {
  // Find the position where tag 63 starts and return everything before it
  let pos = 0;
  while (pos < raw.length) {
    if (pos + 2 > raw.length) break;
    const id = raw.slice(pos, pos + 2);
    if (pos + 4 > raw.length) break;
    const len = parseInt(raw.slice(pos + 2, pos + 4), 10);
    if (isNaN(len)) break;

    if (id === TAG.CRC) {
      return raw.slice(0, pos);
    }
    pos += 4 + len;
  }
  return raw;
}

/** Validate CRC-16 on a QRIS TLV payload */
export function validateCRC(raw: string): boolean {
  const data = getDataExcludingCRC(raw);

  let pos = 0;
  // Find the CRC tag value
  while (pos < raw.length) {
    if (pos + 2 > raw.length) return false;
    const id = raw.slice(pos, pos + 2);
    if (pos + 4 > raw.length) return false;
    const len = parseInt(raw.slice(pos + 2, pos + 4), 10);
    if (isNaN(len)) return false;

    if (id === TAG.CRC) {
      const value = raw.slice(pos + 4, pos + 4 + len);
      return len === 4
        && pos + 8 === raw.length
        && crc16(`${data}${TAG.CRC}04`) === value.toUpperCase();
    }
    pos += 4 + len;
  }
  return false;
}

/** Serialize parsed QRIS back to TLV string */
export function serializeQRIS(parsed: ParsedQRIS): string {
  const tags = parsed.rawTags;
  let result = '';

  for (const [tagId, tlv] of tags) {
    if (tagId !== TAG.CRC) result += tagId + tlv.length + tlv.value;
  }

  // Add CRC
  const crcTlv = tags.get(TAG.CRC);
  if (crcTlv) {
    result += TAG.CRC + crcTlv.length + crcTlv.value;
  }

  return result;
}
