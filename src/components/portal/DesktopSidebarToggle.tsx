import { useEffect, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';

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

/** One desktop collapse/expand control for every portal, placed immediately beside the wordmark. Phones keep their drawer. */
export function DesktopSidebarToggle({ collapsed, onToggle, controls }: { collapsed: boolean; onToggle: () => void; controls: string }) {
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return <button type="button" onClick={onToggle} aria-label={label} title={label} aria-expanded={!collapsed} aria-controls={controls}
    data-testid="sidebar-edge-toggle"
    className="hidden size-10 shrink-0 items-center justify-center rounded-ds-sm text-ds-on-primary ds-transition hover:bg-ds-primary-hover focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-ds-focus lg:inline-flex">
    <Icon className="size-5" aria-hidden />
  </button>;
}
