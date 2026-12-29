import { BaseCurrencyCode } from '../models/localization.models';

const COMMERCIAL_REGISTERS: Record<string, string> = {
  rwad: '184522',
  nile: '209341',
  ofq: '163890',
  najd: '1010654321',
  salmiya: 'KW-2026-441902',
};

function hashSeed(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Deterministic Commercial Register (س.ت) number per tenant. */
export function commercialRegister(tenantId: string): string {
  if (COMMERCIAL_REGISTERS[tenantId]) return COMMERCIAL_REGISTERS[tenantId];
  return String(100000 + (hashSeed(tenantId) % 899999));
}

/** Deterministic 26-character ETA Document UUID. */
export function etaUuid(tenantId: string, docNumber: string, prefix = 'EG26'): string {
  const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let seed = hashSeed(`${tenantId}:${docNumber}:eta-v1`);
  let code = prefix;
  for (let i = 0; i < 22; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    code += alphabet[seed % alphabet.length];
  }
  return code;
}

/** Deterministic UUID v4-formatted identifier for ZATCA Phase 2 invoices. */
export function zatcaUuid(tenantId: string, docNumber: string): string {
  const hex = '0123456789abcdef';
  let seed = hashSeed(`${tenantId}:${docNumber}:zatca-v2`);
  const chunk = (len: number) => {
    let s = '';
    for (let i = 0; i < len; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      s += hex[(seed >>> 16) % 16];
    }
    return s;
  };
  return `${chunk(8)}-${chunk(4)}-4${chunk(3)}-a${chunk(3)}-${chunk(12)}`;
}

/**
 * Generates deterministic 21×21 QR-code SVG module coordinates with
 * authentic finder patterns, separators, timing patterns, and payload-seeded data modules.
 */
export function etaQrCells(payload: string): { x: number; y: number }[] {
  const size = 21;
  const cells: { x: number; y: number }[] = [];
  const inFinder = (x: number, y: number, fx: number, fy: number) =>
    x >= fx - 1 && x <= fx + 7 && y >= fy - 1 && y <= fy + 7;
  const finderBit = (x: number, y: number, fx: number, fy: number) => {
    const lx = x - fx;
    const ly = y - fy;
    if (lx < 0 || ly < 0 || lx > 6 || ly > 6) return false;
    if (lx === 0 || lx === 6 || ly === 0 || ly === 6) return true;
    return lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4;
  };

  let seed = hashSeed(payload);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let dark = false;
      if (inFinder(x, y, 0, 0)) dark = finderBit(x, y, 0, 0);
      else if (inFinder(x, y, 14, 0)) dark = finderBit(x, y, 14, 0);
      else if (inFinder(x, y, 0, 14)) dark = finderBit(x, y, 0, 14);
      else if (y === 6 || x === 6) dark = (x + y) % 2 === 0;
      else {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        dark = ((seed >>> 16) & 1) === 1;
      }
      if (dark) cells.push({ x, y });
    }
  }
  return cells;
}

const ONES = [
  '',
  'واحد',
  'اثنان',
  'ثلاثة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'ثمانية',
  'تسعة',
  'عشرة',
  'أحد عشر',
  'اثنا عشر',
  'ثلاثة عشر',
  'أربعة عشر',
  'خمسة عشر',
  'ستة عشر',
  'سبعة عشر',
  'ثمانية عشر',
  'تسعة عشر',
];
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUNDREDS = [
  '',
  'مائة',
  'مائتان',
  'ثلاثمائة',
  'أربعمائة',
  'خمسمائة',
  'ستمائة',
  'سبعمائة',
  'ثمانمائة',
  'تسعمائة',
];

function belowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h) parts.push(HUNDREDS[h]);
  if (rem > 0) {
    if (rem < 20) parts.push(ONES[rem]);
    else {
      const o = rem % 10;
      const t = Math.floor(rem / 10);
      parts.push(o ? `${ONES[o]} و${TENS[t]}` : TENS[t]);
    }
  }
  return parts.join(' و');
}

function scaleWord(n: number, singular: string, dual: string, plural: string, acc: string): string {
  if (n === 1) return singular;
  if (n === 2) return dual;
  if (n >= 3 && n <= 10) return `${belowThousand(n)} ${plural}`;
  return `${belowThousand(n)} ${acc}`;
}

function integerToArabic(n: number): string {
  if (n === 0) return 'صفر';
  const parts: string[] = [];
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  if (millions) parts.push(scaleWord(millions, 'مليون', 'مليونان', 'ملايين', 'مليوناً'));
  if (thousands) parts.push(scaleWord(thousands, 'ألف', 'ألفان', 'آلاف', 'ألفاً'));
  if (rest) parts.push(belowThousand(rest));
  return parts.join(' و');
}

interface ArabicCurrencyWords {
  scale: number;
  zero: string;
  one: string;
  two: string;
  few: string;
  many: string;
  subOne: string;
  subTwo: string;
  subFew: string;
  subMany: string;
}

const ARABIC_CURRENCY_WORDS: Record<BaseCurrencyCode, ArabicCurrencyWords> = {
  EGP: {
    scale: 100,
    zero: 'صفر جنيه مصري',
    one: 'جنيه مصري واحد',
    two: 'جنيهان مصريان',
    few: 'جنيهات مصرية',
    many: 'جنيهاً مصرياً',
    subOne: 'قرش واحد',
    subTwo: 'قرشان',
    subFew: 'قروش',
    subMany: 'قرشاً',
  },
  SAR: {
    scale: 100,
    zero: 'صفر ريال سعودي',
    one: 'ريال سعودي واحد',
    two: 'ريالان سعوديان',
    few: 'ريالات سعودية',
    many: 'ريالاً سعودياً',
    subOne: 'هللة واحدة',
    subTwo: 'هللتان',
    subFew: 'هللات',
    subMany: 'هللة',
  },
  KWD: {
    scale: 1000,
    zero: 'صفر دينار كويتي',
    one: 'دينار كويتي واحد',
    two: 'ديناران كويتيان',
    few: 'دنانير كويتية',
    many: 'ديناراً كويتياً',
    subOne: 'فلس واحد',
    subTwo: 'فلسان',
    subFew: 'فلوس',
    subMany: 'فلساً',
  },
};

/** Arabic financial tafqeet supporting EGP (piasters), SAR (halalas), and KWD (fils / 3 decimals). */
export function amountInArabicWords(amount: number, currencyCode: BaseCurrencyCode = 'EGP'): string {
  const meta = ARABIC_CURRENCY_WORDS[currencyCode] ?? ARABIC_CURRENCY_WORDS.EGP;
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const totalUnits = Math.round(safe * meta.scale);
  const main = Math.floor(totalUnits / meta.scale);
  const sub = totalUnits % meta.scale;
  const mainLabel =
    main === 0
      ? meta.zero
      : main === 1
        ? meta.one
        : main === 2
          ? meta.two
          : main % 100 >= 3 && main % 100 <= 10
            ? `${integerToArabic(main)} ${meta.few}`
            : `${integerToArabic(main)} ${meta.many}`;
  if (sub === 0) return `فقط ${mainLabel} لا غير`;
  const subLabel =
    sub === 1
      ? meta.subOne
      : sub === 2
        ? meta.subTwo
        : sub % 100 >= 3 && sub % 100 <= 10
          ? `${integerToArabic(sub)} ${meta.subFew}`
          : `${integerToArabic(sub)} ${meta.subMany}`;
  return `فقط ${mainLabel} و${subLabel} لا غير`;
}

const EN_ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const EN_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function belowThousandEn(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${EN_ONES[h]} Hundred`);
  if (rem > 0) {
    if (rem < 20) parts.push(EN_ONES[rem]);
    else {
      const t = Math.floor(rem / 10);
      const o = rem % 10;
      parts.push(o ? `${EN_TENS[t]}-${EN_ONES[o]}` : EN_TENS[t]);
    }
  }
  return parts.join(' ');
}

function integerToEnglish(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1000);
  const rest = n % 1000;
  if (millions) parts.push(`${belowThousandEn(millions)} Million`);
  if (thousands) parts.push(`${belowThousandEn(thousands)} Thousand`);
  if (rest) parts.push(belowThousandEn(rest));
  return parts.join(' ');
}

const EN_CURRENCY_WORDS: Record<
  BaseCurrencyCode,
  { scale: number; mainS: string; mainP: string; subS: string; subP: string }
> = {
  EGP: { scale: 100, mainS: 'Egyptian Pound', mainP: 'Egyptian Pounds', subS: 'Piaster', subP: 'Piasters' },
  SAR: { scale: 100, mainS: 'Saudi Riyal', mainP: 'Saudi Riyals', subS: 'Halala', subP: 'Halalas' },
  KWD: { scale: 1000, mainS: 'Kuwaiti Dinar', mainP: 'Kuwaiti Dinars', subS: 'Fils', subP: 'Fils' },
};

/** English financial words for bilingual A4 invoices. */
export function amountInEnglishWords(amount: number, currencyCode: BaseCurrencyCode = 'EGP'): string {
  const meta = EN_CURRENCY_WORDS[currencyCode] ?? EN_CURRENCY_WORDS.EGP;
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const totalUnits = Math.round(safe * meta.scale);
  const main = Math.floor(totalUnits / meta.scale);
  const sub = totalUnits % meta.scale;
  const mainName = main === 1 ? meta.mainS : meta.mainP;
  if (sub === 0) return `Only ${integerToEnglish(main)} ${mainName}`;
  const subName = sub === 1 ? meta.subS : meta.subP;
  return `Only ${integerToEnglish(main)} ${mainName} and ${sub} ${subName}`;
}
