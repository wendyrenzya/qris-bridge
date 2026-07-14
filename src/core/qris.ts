/** QRIS TLV tag IDs */
export const TAG = {
  PAYLOAD_FORMAT: '00',
  POI_METHOD: '02',
  MERCHANT_ACCOUNT: '26',
  MERCHANT_CATEGORY: '51',
  MCC: '52',
  CURRENCY: '53',
  AMOUNT: '54',
  TIP_INDICATOR: '55',
  COUNTRY_CODE: '57',
  MERCHANT_NAME: '58',
  MERCHANT_CITY: '59',
  POSTAL_CODE: '60',
  POI_DATA: '61',
  ADDITIONAL_DATA: '62',
  CRC: '63',
  MERCHANT_LANG: '64',
} as const;

export const POI_STATIC = '11';
export const POI_DYNAMIC = '12';

export const PAYLOAD_FORMAT_EMVCO = '01';
export const CURRENCY_IDR = '360';
export const COUNTRY_CODE_ID = 'ID';

export interface ParsedQRIS {
  payloadFormat: string;
  /** "11" = static, "12" = dynamic */
  poiMethod: string;
  merchantAccount: MerchantAccount;
  merchantCategory: string;
  mcc: string;
  currency: string;
  /** Present only in dynamic QRIS */
  amount: string | null;
  tipIndicator: string | null;
  countryCode: string;
  merchantName: string;
  merchantCity: string;
  postalCode: string;
  additionalData: Record<string, string>;
  crc: string;
  /** The raw TLV segments as a map (ID -> { length, value }) */
  rawTags: Map<string, { length: string; value: string }>;
}

export interface MerchantAccount {
  /** Globally unique identifier (e.g., "ID.CO.ASPI.QRIS") */
  guid: string;
  /** Contents of sub-tag 01 (acquirer-specific data, nested TLVs) */
  acquirerData: Record<string, string>;
  /** Full raw value of tag 26 */
  raw: string;
}

export interface ModifyOptions {
  /** Override merchant city */
  merchantCity?: string;
  /** Override postal code */
  postalCode?: string;
  /** Label shown in transaction history (tag 62 sub 07) */
  terminalLabel?: string;
}
