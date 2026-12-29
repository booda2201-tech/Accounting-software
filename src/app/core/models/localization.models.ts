export type CountryCode = 'EG' | 'SA' | 'KW';
export type BaseCurrencyCode = 'EGP' | 'SAR' | 'KWD';
export type EInvoicingProvider = 'ETA' | 'ZATCA' | 'NONE';
export type PayrollPack = 'EG_TAX_INSURANCE' | 'SA_GOSI_EOSB' | 'KW_PIFSS_EOSB';

export interface CountryPack {
  countryCode: CountryCode;
  countryNameAr: string;
  countryNameEn: string;
  currencyCode: BaseCurrencyCode;
  currencyNameAr: string;
  currencyNameEn: string;
  currencySymbolAr: 'ج.م' | 'ر.س' | 'د.ك';
  currencySymbolEn: 'EGP' | 'SAR' | 'KWD';
  currencyDecimals: 2 | 3;
  defaultVatRate: 14 | 15 | 0;
  whtEnabled: boolean;
  zakatEnabled: boolean;
  eInvoicingProvider: EInvoicingProvider;
  payrollPack: PayrollPack;
  bilingualInvoiceDefault: boolean;
  taxIdLabelAr: string;
  taxIdLabelEn: string;
  primaryBankNameAr: string;
  secondaryBankNameAr: string;
}

export const COUNTRY_PACKS: Record<CountryCode, CountryPack> = {
  EG: {
    countryCode: 'EG',
    countryNameAr: 'مصر',
    countryNameEn: 'Egypt',
    currencyCode: 'EGP',
    currencyNameAr: 'الجنيه المصري',
    currencyNameEn: 'Egyptian Pound',
    currencySymbolAr: 'ج.م',
    currencySymbolEn: 'EGP',
    currencyDecimals: 2,
    defaultVatRate: 14,
    whtEnabled: true,
    zakatEnabled: false,
    eInvoicingProvider: 'ETA',
    payrollPack: 'EG_TAX_INSURANCE',
    bilingualInvoiceDefault: false,
    taxIdLabelAr: 'رقم التسجيل الضريبي',
    taxIdLabelEn: 'Tax Registration No.',
    primaryBankNameAr: 'البنك الأهلي المصري',
    secondaryBankNameAr: 'بنك مصر',
  },
  SA: {
    countryCode: 'SA',
    countryNameAr: 'المملكة العربية السعودية',
    countryNameEn: 'Saudi Arabia',
    currencyCode: 'SAR',
    currencyNameAr: 'الريال السعودي',
    currencyNameEn: 'Saudi Riyal',
    currencySymbolAr: 'ر.س',
    currencySymbolEn: 'SAR',
    currencyDecimals: 2,
    defaultVatRate: 15,
    whtEnabled: false,
    zakatEnabled: true,
    eInvoicingProvider: 'ZATCA',
    payrollPack: 'SA_GOSI_EOSB',
    bilingualInvoiceDefault: true,
    taxIdLabelAr: 'الرقم الضريبي (15 رقم)',
    taxIdLabelEn: 'VAT Registration No. (15 digits)',
    primaryBankNameAr: 'مصرف الراجحي',
    secondaryBankNameAr: 'البنك الأهلي السعودي (SNB)',
  },
  KW: {
    countryCode: 'KW',
    countryNameAr: 'دولة الكويت',
    countryNameEn: 'Kuwait',
    currencyCode: 'KWD',
    currencyNameAr: 'الدينار الكويتي',
    currencyNameEn: 'Kuwaiti Dinar',
    currencySymbolAr: 'د.ك',
    currencySymbolEn: 'KWD',
    currencyDecimals: 3,
    defaultVatRate: 0,
    whtEnabled: false,
    zakatEnabled: false,
    eInvoicingProvider: 'NONE',
    payrollPack: 'KW_PIFSS_EOSB',
    bilingualInvoiceDefault: true,
    taxIdLabelAr: 'الترخيص التجاري / المدني',
    taxIdLabelEn: 'Commercial / Civil License',
    primaryBankNameAr: 'بنك الكويت الوطني (NBK)',
    secondaryBankNameAr: 'بيت التمويل الكويتي (KFH)',
  },
};

export const COUNTRY_PACK_LIST: CountryPack[] = [
  COUNTRY_PACKS.EG,
  COUNTRY_PACKS.SA,
  COUNTRY_PACKS.KW,
];

export function getCountryPack(code: CountryCode): CountryPack {
  return COUNTRY_PACKS[code] ?? COUNTRY_PACKS.EG;
}
