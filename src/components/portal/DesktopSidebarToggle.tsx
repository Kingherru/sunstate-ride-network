import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const preferenceKey = 'mfn-desktop-sidebar-collapsed';
const preferenceEvent = 'mfn-sidebar-preference';

/** Only a display preference is stored; mobile drawers keep independent state. */
export function useDesktopSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    const read = () => {
      try { setCollapsed(localStorage.getItem(preferenceKey) === 'true'); } catch { /* Storage may be disabled. */ }
    };
    read();
    window.addEventListener('storage', read);
    window.addEventListener(preferenceEvent, read);
    return () => {
      window.removeEventListener('storage', read);
      window.removeEventListener(preferenceEvent, read);
    };
  }, []);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(preferenceKey, String(next));
      window.dispatchEvent(new Event(preferenceEvent));
    } catch { /* The current layout still toggles without storage. */ }
  };
  return { collapsed, toggle };
}

/** Small chevron anchored on the sidebar/content seam at the vertical midpoint (desktop only). */
export function DesktopSidebarToggle({ collapsed, onToggle, controls }: { collapsed: boolean; onToggle: () => void; controls: string }) {
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const Icon = collapsed ? ChevronRight : ChevronLeft;
  return <button type="button" onClick={onToggle} aria-label={label} title={label} aria-expanded={!collapsed} aria-controls={controls}
    data-testid="sidebar-edge-toggle"
    className={`fixed top-1/2 z-40 hidden size-7 -translate-y-1/2 items-center justify-center rounded-full border border-ds-border bg-ds-surface text-ds-primary shadow-sm hover:text-ds-accent focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-ds-focus lg:inline-flex ${collapsed ? 'left-1' : 'left-64 -translate-x-1/2'}`}>
    <Icon className="size-4" aria-hidden />
  </button>;
}
