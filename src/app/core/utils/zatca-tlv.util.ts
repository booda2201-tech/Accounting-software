import { EtaSubmission, Tenant } from '../models/accounting.models';

export interface ZatcaTlvInput {
  sellerName: string;
  vatNumber: string;
  timestamp: string;
  totalWithVat: string;
  vatTotal: string;
}

export interface ZatcaTlvField {
  tag: number;
  labelAr: string;
  labelEn: string;
  value: string;
}

const TAG_LABELS: Record<number, { ar: string; en: string }> = {
  1: { ar: 'اسم البائع', en: 'Seller Name' },
  2: { ar: 'الرقم الضريبي للمورد', en: 'VAT Registration Number' },
  3: { ar: 'الطابع الزمني (ISO 8601)', en: 'Timestamp (ISO 8601)' },
  4: { ar: 'إجمالي الفاتورة مع الضريبة', en: 'Invoice Total (incl. VAT)' },
  5: { ar: 'مبلغ ضريبة القيمة المضافة', en: 'VAT Total' },
};

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes ZATCA Phase 1/2 TLV (Tag-Length-Value) QR payload as UTF-8 Base64.
 * Tags 1-5: Seller Name, VAT Number, ISO Timestamp, Invoice Total, VAT Total.
 */
export function encodeZatcaTlv(input: ZatcaTlvInput): string {
  const encoder = new TextEncoder();
  const entries: [number, string][] = [
    [1, input.sellerName],
    [2, input.vatNumber],
    [3, input.timestamp],
    [4, input.totalWithVat],
    [5, input.vatTotal],
  ];
  const chunks: Uint8Array[] = [];
  let totalLen = 0;
  for (const [tag, raw] of entries) {
    const valBytes = encoder.encode(raw ?? '');
    const chunk = new Uint8Array(2 + valBytes.length);
    chunk[0] = tag;
    chunk[1] = valBytes.length & 0xff;
    chunk.set(valBytes, 2);
    chunks.push(chunk);
    totalLen += chunk.length;
  }
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return bytesToBase64(merged);
}

/** Decodes a Base64 ZATCA TLV QR string into inspectable Tags 1-5. */
export function decodeZatcaTlv(base64: string): ZatcaTlvField[] {
  if (!base64) return [];
  try {
    const bytes = base64ToBytes(base64);
    const decoder = new TextDecoder();
    const out: ZatcaTlvField[] = [];
    let idx = 0;
    while (idx + 2 <= bytes.length) {
      const tag = bytes[idx];
      const len = bytes[idx + 1];
      const start = idx + 2;
      const end = start + len;
      if (end > bytes.length) break;
      const value = decoder.decode(bytes.slice(start, end));
      const meta = TAG_LABELS[tag] ?? { ar: `حقل ${tag}`, en: `Tag ${tag}` };
      out.push({ tag, labelAr: meta.ar, labelEn: meta.en, value });
      idx = end;
    }
    return out;
  } catch {
    return [];
  }
}

/** Validates Saudi 15-digit VAT number format (starts with 3 and ends with 3). */
export function isValidSaudiVat(vatNumber: string): boolean {
  return /^3\d{13}3$/.test((vatNumber ?? '').trim());
}

function escapeXml(str: string): string {
  return (str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Generates a standards-aligned ZATCA Phase 2 UBL 2.1 XML invoice document. */
export function generateUbl21Xml(tenant: Tenant, doc: EtaSubmission, tlvBase64: string): string {
  const decimals = tenant.countryPack.currencyDecimals;
  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: false,
    }).format(n);
  const profileId = doc.clearanceMode === 'B2B_CLEARANCE' ? 'clearance:1.0' : 'reporting:1.0';
  const typeCode = doc.docType === 'Credit Note' ? '381' : doc.docType === 'Debit Note' ? '383' : '388';
  const subType = doc.clearanceMode === 'B2B_CLEARANCE' ? '0100000' : '0200000';
  const issueTime = '14:30:00';
  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ProfileID>${profileId}</cbc:ProfileID>
  <cbc:ID>${escapeXml(doc.docNumber)}</cbc:ID>
  <cbc:UUID>${escapeXml(doc.uuid || 'PENDING')}</cbc:UUID>
  <cbc:IssueDate>${escapeXml(doc.date)}</cbc:IssueDate>
  <cbc:IssueTime>${issueTime}</cbc:IssueTime>
  <cbc:InvoiceTypeCode name="${subType}">${typeCode}</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>${tenant.countryPack.currencyCode}</cbc:DocumentCurrencyCode>
  <cbc:TaxCurrencyCode>${tenant.countryPack.currencyCode}</cbc:TaxCurrencyCode>
  <cac:AdditionalDocumentReference>
    <cbc:ID>QR</cbc:ID>
    <cac:Attachment>
      <cbc:EmbeddedDocumentBinaryObject mimeCode="text/plain">${escapeXml(tlvBase64)}</cbc:EmbeddedDocumentBinaryObject>
    </cac:Attachment>
  </cac:AdditionalDocumentReference>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${escapeXml(tenant.taxId)}</cbc:CompanyID>
        <cac:TaxScheme>
          <cbc:ID>VAT</cbc:ID>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(tenant.name)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyTaxScheme>
        <cbc:CompanyID>${escapeXml(doc.partyTaxId || 'N/A')}</cbc:CompanyID>
        <cac:TaxScheme>
          <cbc:ID>VAT</cbc:ID>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(doc.partyName)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${tenant.countryPack.currencyCode}">${fmt(doc.vat)}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="${tenant.countryPack.currencyCode}">${fmt(doc.subtotal)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="${tenant.countryPack.currencyCode}">${fmt(doc.vat)}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>${tenant.countryPack.defaultVatRate}</cbc:Percent>
        <cac:TaxScheme>
          <cbc:ID>VAT</cbc:ID>
        </cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${tenant.countryPack.currencyCode}">${fmt(doc.subtotal)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${tenant.countryPack.currencyCode}">${fmt(doc.subtotal)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${tenant.countryPack.currencyCode}">${fmt(doc.total)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="${tenant.countryPack.currencyCode}">${fmt(doc.total)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
</Invoice>
`;
}
