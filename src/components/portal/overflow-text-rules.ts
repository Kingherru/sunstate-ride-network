export const CELL_SELECTOR = ':is(td,th,[role="cell"],[role="gridcell"],[role="columnheader"],[role="rowheader"]):not(:has(table,[role="grid"],[role="table"],form,textarea,[contenteditable="true"]))';

export const COMPACT_TEXT_SELECTOR = [
  CELL_SELECTOR,
  ':is(' + CELL_SELECTOR + ') :is(a[href],[data-text-wrap],p,dd)',
  '[data-overflow-text]', '.portal-tab-label', '.portal-tab-badge', '.portal-money',
  '.portal-sidebar a > span', '.portal-drawer a > span',
  '.portal-identity p', 'select', 'button', 'a.portal-btn-primary', 'a.portal-btn-secondary',
  '[class*="font-mono"]', '.truncate',
  'button[role="combobox"] > span', '[data-compact-badge]',
].join(',');
export function isMultilineText(label: string) {
  return /address|instructions?|handling|description|notes?|policy|explanation|warning|safety|message body|validation/i.test(label);
}
export function isTextClipped(scrollWidth: number, clientWidth: number) {
  return clientWidth > 0 && scrollWidth > clientWidth + 1;
}

export function cellTooltipPosition(top: number, bottom: number, height: number) {
  const above = Math.max(0, top - 14);
  const below = Math.max(0, height - bottom - 14);
  const useAbove = above >= Math.min(96, below);
  return {
    above: useAbove,
    y: useAbove ? Math.min(height - 8, top - 6) : Math.max(8, bottom + 6),
    maxHeight: Math.max(1, useAbove ? above : below),
  };
}

/** Only visible text already rendered in the cell can be disclosed. */
export function visibleCellText(node: HTMLElement) {
  const excluded = '[hidden],[aria-hidden="true"],.sr-only,[data-redacted],[class*="blur-"],svg,script,style,select,textarea,[role="tooltip"]';
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const parts: string[] = [];
  while (walker.nextNode()) {
    const textNode = walker.currentNode;
    const owner = textNode.parentElement;
    const value = textNode.textContent?.trim();
    if (!owner || !value || owner.closest(excluded)) continue;
    range.selectNodeContents(textNode);
    if (!range.getClientRects().length) continue;
    const popup = owner.closest('dialog,[role="dialog"],[role="menu"],[role="listbox"]');
    if (popup && node.contains(popup)) continue;
    if (getComputedStyle(owner).visibility !== 'visible') continue;
    let painted = owner;
    while (getComputedStyle(painted).display === 'contents' && painted.parentElement) painted = painted.parentElement;
    if (painted.checkVisibility && !painted.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    parts.push(value);
  }
  return parts.join(' ').replace(/\s+([,.;)])/g, '$1');
}
