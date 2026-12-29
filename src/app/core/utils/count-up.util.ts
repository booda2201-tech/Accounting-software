import gsap from 'gsap';

const SELECTOR =
  '.kpi-card > strong, .workspace .stats strong, .figure, .sa-kpis strong, .report-grid strong, .stat-row strong';

interface Counter {
  current: number;
  written: string;
  tween?: gsap.core.Tween;
}

const NUMBER = /-?\d[\d,]*(?:\.\d+)?/;

function parse(text: string) {
  const match = NUMBER.exec(text);
  if (!match) return null;
  const raw = match[0];
  return {
    value: parseFloat(raw.replace(/,/g, '')),
    decimals: raw.includes('.') ? raw.split('.')[1].length : 0,
    grouped: raw.includes(','),
    prefix: text.slice(0, match.index),
    suffix: text.slice(match.index + raw.length),
  };
}

/**
 * Animates every KPI figure under `root` from its previous value to the new one
 * whenever Angular re-renders it (company switch, period switch, new invoice/voucher...).
 * Purely observational: no template changes needed. Returns a disposer.
 */
export function startCountUp(root: HTMLElement): () => void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const counters = new WeakMap<Text, Counter>();

  const run = (node: Text) => {
    const el = node.parentElement;
    if (!el || !el.matches(SELECTOR) || el.childNodes.length !== 1) return;
    const text = node.nodeValue ?? '';
    const state = counters.get(node);
    if (state && text === state.written) return; // our own frame write
    const parsed = parse(text);
    if (!parsed) {
      state?.tween?.kill();
      counters.delete(node);
      return;
    }
    const from = state ? state.current : 0;
    state?.tween?.kill();
    if (from === parsed.value) {
      counters.set(node, { current: parsed.value, written: text });
      return;
    }
    const format = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: parsed.decimals,
      maximumFractionDigits: parsed.decimals,
      useGrouping: parsed.grouped,
    });
    const next: Counter = { current: from, written: text };
    const proxy = { v: from };
    next.tween = gsap.to(proxy, {
      v: parsed.value,
      duration: 0.9,
      ease: 'power3.out',
      onUpdate: () => {
        next.current = proxy.v;
        next.written = parsed.prefix + format.format(proxy.v) + parsed.suffix;
        node.nodeValue = next.written;
      },
      onComplete: () => {
        next.current = parsed.value;
        next.written = text;
        node.nodeValue = text;
      },
    });
    counters.set(node, next);
    // paint the starting frame immediately to avoid a flash of the final value
    next.written = parsed.prefix + format.format(from) + parsed.suffix;
    node.nodeValue = next.written;
  };

  const scan = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) return run(node as Text);
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const targets = el.matches(SELECTOR) ? [el] : [];
    targets.push(...Array.from(el.querySelectorAll(SELECTOR)));
    targets.forEach((t) => {
      if (t.childNodes.length === 1 && t.firstChild?.nodeType === Node.TEXT_NODE)
        run(t.firstChild as Text);
    });
  };

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') run(m.target as Text);
      else m.addedNodes.forEach(scan);
    }
  });
  observer.observe(root, { subtree: true, childList: true, characterData: true });
  return () => observer.disconnect();
}
