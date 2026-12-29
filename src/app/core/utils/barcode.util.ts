export interface BarcodeBar {
  x: number;
  w: number;
}

/**
 * Deterministic Code-128 style SVG bar generator.
 * Produces crisp monochrome bars and spaces suitable for thermal label printing.
 */
const CODE128_PATTERNS: number[][] = [
  [2, 1, 2, 2, 2, 2],
  [2, 2, 2, 1, 2, 2],
  [2, 2, 2, 2, 2, 1],
  [1, 2, 1, 2, 2, 3],
  [1, 2, 1, 3, 2, 2],
  [1, 3, 1, 2, 2, 2],
  [1, 2, 2, 2, 1, 3],
  [1, 2, 2, 3, 1, 2],
  [1, 3, 2, 2, 1, 2],
  [2, 2, 1, 2, 1, 3],
  [2, 2, 1, 3, 1, 2],
  [2, 3, 1, 2, 1, 2],
  [1, 1, 2, 2, 3, 2],
  [1, 2, 2, 1, 3, 2],
  [1, 2, 2, 2, 3, 1],
  [1, 1, 3, 2, 2, 2],
  [1, 2, 3, 1, 2, 2],
  [1, 2, 3, 2, 2, 1],
  [2, 2, 3, 2, 1, 1],
  [2, 2, 1, 1, 3, 2],
  [2, 2, 1, 2, 3, 1],
  [2, 1, 3, 2, 1, 2],
  [2, 2, 3, 1, 1, 2],
  [3, 1, 2, 1, 3, 1],
  [3, 1, 1, 2, 2, 2],
  [3, 2, 1, 1, 2, 2],
  [3, 2, 1, 2, 2, 1],
  [3, 1, 2, 2, 1, 2],
  [3, 2, 2, 1, 1, 2],
  [3, 2, 2, 2, 1, 1],
];

const START_B = [2, 1, 1, 2, 1, 4];
const STOP = [2, 3, 3, 1, 1, 1, 2];

function encodeSequence(code: string): number[] {
  const safe = (code || 'MIZAN-001').toUpperCase().trim();
  const widths: number[] = [...START_B];
  let checksum = 104;
  for (let i = 0; i < safe.length; i++) {
    const ch = safe.charCodeAt(i);
    const val = Math.max(0, Math.min(95, ch - 32));
    const pat = CODE128_PATTERNS[val % CODE128_PATTERNS.length];
    widths.push(...pat);
    checksum += val * (i + 1);
  }
  const checkPat = CODE128_PATTERNS[checksum % CODE128_PATTERNS.length];
  widths.push(...checkPat, ...STOP);
  return widths;
}

export function generateBarcodeBars(code: string, unit = 1.6, quietZone = 8): BarcodeBar[] {
  const widths = encodeSequence(code);
  const bars: BarcodeBar[] = [];
  let cursor = quietZone;
  for (let i = 0; i < widths.length; i++) {
    const w = widths[i] * unit;
    if (i % 2 === 0) {
      bars.push({ x: Math.round(cursor * 100) / 100, w: Math.round(w * 100) / 100 });
    }
    cursor += w;
  }
  return bars;
}

export function barcodeViewBoxWidth(code: string, unit = 1.6, quietZone = 8): number {
  const widths = encodeSequence(code);
  const totalUnits = widths.reduce((a, b) => a + b, 0);
  return Math.ceil(totalUnits * unit + quietZone * 2);
}
