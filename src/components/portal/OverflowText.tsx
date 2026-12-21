import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { CELL_SELECTOR, COMPACT_TEXT_SELECTOR, cellTooltipPosition, isMultilineText, isTextClipped, visibleCellText } from './overflow-text-rules';

/** Explicit opt-in for compact strings; legacy targets use the same controller. */
export function OverflowText({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <span data-overflow-text className={`portal-overflow-text ${className}`}>{children}</span>;
}

type Disclosure = { node: HTMLElement; text: string; x: number; y: number; parent: HTMLElement; above?: boolean; maxHeight?: number };
/** Presentation-only: preserves DOM children, event handlers and control semantics. */
export function PortalOverflowTooltips() {
  const id = useId();
  const [shown, setShown] = useState<Disclosure | null>(null);
  useEffect(() => {
    const tracked = new Map<HTMLElement, { tab: string | null; addedTab: boolean }>();
    let frame = 0;
    let mounted = true;
    let leaveTimer: number | undefined;
    let active: HTMLElement | null = null;
    let described: HTMLElement | null = null;
    let previousDescription: string | null = null;
    const text = (node: HTMLElement) => node instanceof HTMLSelectElement ? node.selectedOptions[0]?.textContent?.trim() ?? '' : node.textContent?.trim() ?? '';
    const control = (node: HTMLElement) => node.closest<HTMLElement>('button:not(:disabled),a[href],select:not(:disabled),input:not(:disabled),summary,[role="tab"],[role="button"]') ?? node;
    const restoreDescription = () => {
      if (described) {
        if (previousDescription === null) described.removeAttribute('aria-describedby');
        else described.setAttribute('aria-describedby', previousDescription);
      }
      described = null;
    };
    const close = () => { window.clearTimeout(leaveTimer); active = null; restoreDescription(); setShown(null); };
    const show = (node: HTMLElement) => {
      if (node.dataset.overflowClipped !== 'true') return;
      const cell = node.closest(CELL_SELECTOR);
      const label = cell && !(node instanceof HTMLSelectElement) ? visibleCellText(node) : text(node);
      if (!label) { close(); return; }
      window.clearTimeout(leaveTimer);
      restoreDescription(); active = node;
      described = control(node); previousDescription = described.getAttribute('aria-describedby');
      described.setAttribute('aria-describedby', [previousDescription, id].filter(Boolean).join(' '));
      const r = node.getBoundingClientRect();
      const position = cell ? cellTooltipPosition(r.top, r.bottom, innerHeight) : { y: Math.max(8, Math.min(r.bottom + 6, innerHeight - 110)) };
      setShown({ node, text: label, x: Math.max(8, Math.min(r.left, innerWidth - Math.min(360, innerWidth - 16) - 8)), ...position, parent: node.closest<HTMLElement>('dialog[open],[role="dialog"]') ?? document.body });
    };
    const resize = new ResizeObserver(() => schedule());
    const scan = () => {
      frame = 0;
      document.querySelectorAll<HTMLElement>('.theme-portal .portal-overflow-text').forEach(node => {
        if (!node.matches(COMPACT_TEXT_SELECTOR) || (node.hasAttribute('data-single-line-cell') && !node.matches(CELL_SELECTOR)) || (node.closest('[data-text-wrap]') && !node.closest(CELL_SELECTOR))) {
          node.classList.remove('portal-overflow-text'); delete node.dataset.overflowClipped; delete node.dataset.singleLineCell;
          const state = tracked.get(node);
          if (state?.addedTab) { if (state.tab === null) node.removeAttribute('tabindex'); else node.setAttribute('tabindex', state.tab); }
          resize.unobserve(node); tracked.delete(node);
          if (active === node) close();
        }
      });
      for (const [node, state] of tracked) if (!node.isConnected) { resize.unobserve(node); tracked.delete(node); if (active === node) close(); }
      document.querySelectorAll<HTMLElement>('.theme-portal').forEach(root => root.querySelectorAll<HTMLElement>(COMPACT_TEXT_SELECTOR).forEach(node => {
        const cell = node.closest(CELL_SELECTOR);
        const isCell = node === cell;
        if (node.closest('[data-overflow-tooltip],textarea,[role="alert"],.sr-only,[hidden],[aria-hidden="true"]') || (!cell && node.closest('[data-text-wrap]')) || node.matches('input,textarea,button.h-auto') || !text(node)) return;
        // Preserve multiline prose outside data columns.
        const fieldLabel = node.tagName === 'DD' ? node.previousElementSibling?.textContent ?? node.parentElement?.querySelector('dt')?.textContent ?? '' : '';
        if (!cell && (isMultilineText(fieldLabel) || node.matches('p.ds-label') && (isMultilineText(text(node)) || node.hasAttribute('role')))) return;
        // Never clip containers holding other controls or multiline content.
        if (!isCell && (node.querySelector('input,textarea,select,button,a[href],p,ul,ol,dl') || node.querySelector('[data-overflow-text]') && !node.hasAttribute('data-overflow-text'))) return;
        if (isCell) node.dataset.singleLineCell = node.querySelector('input,textarea,select,button,a[href],[role="button"],[role="separator"],[contenteditable="true"]') ? 'interactive' : 'text';
        node.classList.add('portal-overflow-text');
        if (!tracked.has(node)) { tracked.set(node, {tab: node.getAttribute('tabindex'), addedTab: false}); resize.observe(node); }
      }));
      for (const [node, state] of tracked) {
        let clipped = isTextClipped(node.scrollWidth, node.clientWidth);
        if (node instanceof HTMLSelectElement && node.clientWidth) {
          const style = getComputedStyle(node); const canvas = document.createElement('canvas'); const ctx = canvas.getContext('2d');
          if (ctx) { ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`; clipped = ctx.measureText(text(node)).width > node.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight); }
        }
        node.dataset.overflowClipped = String(clipped);
        if (clipped && control(node) === node && !node.matches('button:not(:disabled),a[href],select:not(:disabled),[tabindex]')) { node.tabIndex = 0; state.addedTab = true; }
        else if (!clipped && state.addedTab) { if (state.tab === null) node.removeAttribute('tabindex'); else node.setAttribute('tabindex',state.tab); state.addedTab = false; }
        if (active === node) { if (clipped) show(node); else close(); }
      }
    };
    function schedule() { if (mounted && !frame) frame = requestAnimationFrame(scan); }
    const target = (event: Event) => {
      if (!(event.target instanceof Element)) return null;
      if (event.target.closest('.portal-column-resizer,[role="separator"],[data-overflow-tooltip]')) return null;
      const cell = event.target.closest<HTMLElement>(CELL_SELECTOR);
      if (cell?.dataset.singleLineCell === 'text' && cell.dataset.overflowClipped === 'true') return cell;
      const closest = event.target.closest<HTMLElement>('[data-overflow-clipped="true"]');
      if (closest) return closest;
      return event.target.closest('button,a[href],[role="tab"]')?.querySelector<HTMLElement>('[data-overflow-clipped="true"]') ?? null;
    };
    const enter = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('[data-overflow-tooltip]')) { window.clearTimeout(leaveTimer); return; }
      const node = target(event);
      if (node) show(node);
    };
    const touch = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || !(event.target instanceof Element)) return;
      if (event.target.closest('[data-overflow-tooltip]')) return;
      const node = target(event);
      if (node && !event.target.closest('button,a[href],input,textarea,select,[role="button"],[role="separator"]')) show(node);
      else close();
    };
    const leave = (event: Event) => {
      const related = (event as MouseEvent | FocusEvent).relatedTarget;
      if (related instanceof Element && related.closest('[data-overflow-tooltip]')) return;
      if (active && related instanceof Node && control(active).contains(related)) return;
      if (event.type === 'mouseout' && active && control(active).contains(document.activeElement)) return;
      if (active?.closest(CELL_SELECTOR) && event.type === 'mouseout') {
        window.clearTimeout(leaveTimer);
        leaveTimer = window.setTimeout(close, 180);
      } else close();
    };
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    const observer = new MutationObserver(mutations => { if (mutations.some(m => !(m.target instanceof Element && m.target.closest('[data-overflow-tooltip]')))) schedule(); });
    observer.observe(document.body, {childList:true,subtree:true,characterData:true});
    document.addEventListener('mouseover',enter); document.addEventListener('focusin',enter);
    document.addEventListener('mouseout',leave); document.addEventListener('focusout',leave);
    document.addEventListener('change',schedule); document.addEventListener('keydown',key);
    const scroll = (event: Event) => { if (!(event.target instanceof Element && event.target.closest('[data-overflow-tooltip]'))) close(); };
    document.addEventListener('pointerup', touch);
    window.addEventListener('resize',schedule); window.addEventListener('scroll',scroll,true);
    document.fonts.ready.then(schedule); schedule();
    return () => {
      mounted = false; observer.disconnect(); resize.disconnect(); cancelAnimationFrame(frame); window.clearTimeout(leaveTimer); restoreDescription();
      document.removeEventListener('mouseover',enter); document.removeEventListener('focusin',enter); document.removeEventListener('mouseout',leave); document.removeEventListener('focusout',leave); document.removeEventListener('change',schedule); document.removeEventListener('keydown',key);
      document.removeEventListener('pointerup',touch); window.removeEventListener('resize',schedule); window.removeEventListener('scroll',scroll,true);
      for (const [node,state] of tracked) { node.classList.remove('portal-overflow-text'); delete node.dataset.overflowClipped; delete node.dataset.singleLineCell; if (state.addedTab) { if (state.tab === null) node.removeAttribute('tabindex'); else node.setAttribute('tabindex',state.tab); } }
    };
  }, [id]);
  return shown ? createPortal(<div id={id} role="tooltip" data-overflow-tooltip data-cell-tooltip={shown.maxHeight === undefined ? undefined : true} className="portal-overflow-tooltip" style={{left:shown.x,top:shown.y,maxHeight:shown.maxHeight,transform:shown.above ? 'translateY(-100%)' : undefined}}>{shown.text}</div>, shown.parent) : null;
}
