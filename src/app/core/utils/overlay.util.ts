export interface OverlayBox {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

/** Returns the top-level overlay container appended directly to `document.body`. */
export function getOverlayRoot(): HTMLElement {
  let root = document.getElementById('overlay-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'overlay-root';
    document.body.appendChild(root);
  }
  return root;
}

/**
 * Computes pure viewport coordinates (`position: fixed`) from `trigger.getBoundingClientRect()`.
 * Never adds `window.scrollY`. Auto-flips upward when below space is tighter than the menu,
 * and clamps horizontally within `[8, window.innerWidth - width - 8]` in RTL.
 */
export function computeOverlayPosition(
  trigger: HTMLElement,
  minWidth: number,
  measuredHeight: number,
): OverlayBox {
  const rect = trigger.getBoundingClientRect();
  const maxAllowed = 260;
  const width = Math.min(Math.max(rect.width, minWidth), window.innerWidth - 16);
  const desired = Math.min(measuredHeight || maxAllowed, maxAllowed);
  const spaceBelow = window.innerHeight - rect.bottom - 8;
  const spaceAbove = rect.top - 8;
  const flipUp = spaceBelow < Math.min(desired, maxAllowed) && spaceAbove > spaceBelow;

  let maxHeight: number;
  let top: number;
  if (flipUp) {
    maxHeight = Math.max(140, Math.min(maxAllowed, spaceAbove - 6));
    top = Math.max(8, rect.top - Math.min(measuredHeight || maxHeight, maxHeight) - 6);
  } else {
    maxHeight = Math.max(140, Math.min(maxAllowed, spaceBelow - 6));
    top = Math.min(rect.bottom + 6, Math.max(8, window.innerHeight - 148));
  }

  const isRtl = document.documentElement.dir !== 'ltr';
  let left = isRtl ? rect.right - width : rect.left;
  left = Math.max(8, Math.min(left, window.innerWidth - width - 8));

  return { left: Math.round(left), top: Math.round(top), width: Math.round(width), maxHeight: Math.round(maxHeight) };
}
