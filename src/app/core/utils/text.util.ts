/** Arabic-friendly search normalisation: unify alef forms, strip diacritics, fold Arabic-Indic digits. */
export function normalize(text: string | number | null | undefined) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u0640\u064B-\u065F]/g, '')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - '٠'.charCodeAt(0)));
}
