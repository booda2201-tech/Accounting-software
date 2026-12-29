import { CountryPack } from '../models/localization.models';

const FORMATTERS = new Map<number, Intl.NumberFormat>();

function getFormatter(decimals: number): Intl.NumberFormat {
  let fmt = FORMATTERS.get(decimals);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    FORMATTERS.set(decimals, fmt);
  }
  return fmt;
}

export function formatMoney(
  value: number,
  pack: Pick<CountryPack, 'currencyDecimals' | 'currencySymbolAr' | 'currencySymbolEn'>,
  options?: { showSymbol?: boolean; lang?: 'ar' | 'en' },
): string {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = getFormatter(pack.currencyDecimals).format(safe);
  if (options?.showSymbol === false) return formatted;
  const sym = options?.lang === 'en' ? pack.currencySymbolEn : pack.currencySymbolAr;
  return `${formatted} ${sym}`;
}

export function stepForDecimals(decimals: 2 | 3): string {
  return decimals === 3 ? '0.001' : '0.01';
}

export function toleranceForDecimals(decimals: 2 | 3): number {
  return 1 / Math.pow(10, decimals);
}
