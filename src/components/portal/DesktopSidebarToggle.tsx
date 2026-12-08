import { useEffect, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { DsButton } from '@/components/ds/controls';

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

export function DesktopSidebarToggle({ collapsed, onToggle, controls }: { collapsed: boolean; onToggle: () => void; controls: string }) {
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return <DsButton variant="ghost" size="sm" onClick={onToggle} aria-label={label} title={label} aria-expanded={!collapsed} aria-controls={controls}
    className="size-10 shrink-0 p-0 text-ds-on-primary hover:bg-ds-primary-hover hover:text-ds-accent">
    <Icon className="size-5" aria-hidden />
  </DsButton>;
}