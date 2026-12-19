import { useEffect, useState } from 'react';
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarDays, LogOut, Menu, Wallet, X, ArrowLeft, Settings, Network, MessageSquare, Bell, Smartphone } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { BrandName } from '@/components/brand/BrandName';
import { cn } from '@/lib/utils';
import { NotificationIndicator } from '@/components/portal/NotificationIndicator';
import { DesktopSidebarToggle, useDesktopSidebar } from '@/components/portal/DesktopSidebarToggle';

export type DriverTab = 'schedule' | 'earnings' | 'connections' | 'messaging' | 'notifications' | 'app' | 'settings';
export const useDriverTab = (): DriverTab => useRouterState({ select: s => { const tab = (s.location.search as Record<string, unknown>)['tab']; return tab === 'settings' || tab === 'earnings' || tab === 'connections' || tab === 'messaging' || tab === 'notifications' || tab === 'app' ? tab : 'schedule'; } });

const linkCls = 'ds-button-text flex items-center gap-2.5 rounded-ds-sm px-3 py-2.5 uppercase ds-transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus';

/** Presentation-only copy of the portal shell for drivers: no provider menus, queries or permissions. */
export function DriverShell({ providerName, preview, messagingUnread, children }: { providerName?: string | null; preview?: boolean; /** Supplied by the page from the driver's own inbox; the shell runs no queries. */ messagingUnread?: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { collapsed, toggle } = useDesktopSidebar();
  const tab = useDriverTab();
  const pathname = useRouterState({ select: s => s.location.pathname });
  const qc = useQueryClient(); const navigate = useNavigate();
  useEffect(() => setOpen(false), [tab, pathname]);
  async function signOut() { await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); navigate({ to: '/login', replace: true }); }
  const items: { v: DriverTab; label: string; Icon: typeof CalendarDays; disabled?: boolean }[] = [{ v: 'schedule', label: 'Schedule', Icon: CalendarDays }, { v: 'earnings', label: 'Earnings', Icon: Wallet }, { v: 'connections', label: 'Connections', Icon: Network }, { v: 'messaging', label: 'Messaging', Icon: MessageSquare }, { v: 'notifications', label: 'Notifications', Icon: Bell }, { v: 'app', label: 'Driver App', Icon: Smartphone }, { v: 'settings', label: 'Settings', Icon: Settings }];
  const links = <nav aria-label="Driver navigation" className="flex flex-col gap-1 px-3">
    {items.map(({ v, label, Icon, disabled }) => disabled ? <button key={v} type="button" disabled title="Driver-specific messaging is scheduled for pass 2" className={cn(linkCls, 'cursor-not-allowed text-ds-on-primary/50')}><Icon className="size-4 shrink-0" aria-hidden />{label}</button> : <Link key={v} to={pathname as '/driver'} search={{ tab: v } as never} aria-current={tab === v ? 'page' : undefined}
      className={cn(linkCls, tab === v ? 'bg-ds-action text-ds-on-action' : 'text-ds-on-primary/85 hover:bg-ds-primary-hover hover:text-ds-on-primary')}><Icon className="size-4 shrink-0" aria-hidden />{label}{v === 'messaging' && !!messagingUnread && <NotificationIndicator count={messagingUnread} label="unread messages" className="ml-auto" />}</Link>)}
  </nav>;
  const footer = <div className="mx-3 flex flex-col gap-1 border-t border-ds-on-primary/15 pt-3">
    <div className="min-w-0 px-3 pb-2"><p className="ds-support uppercase text-ds-on-primary/85">Driver Portal</p>
      {providerName && <p className="ds-body mt-1 truncate font-semibold text-ds-on-primary">{providerName}</p>}</div>
    {preview ? <Link to="/admin/settings" className={cn(linkCls, 'text-ds-accent hover:bg-ds-primary-hover')}><ArrowLeft className="size-4 shrink-0" aria-hidden />Exit preview</Link>
      : <button onClick={signOut} className={cn(linkCls, 'text-ds-accent hover:bg-ds-primary-hover')}><LogOut className="size-4 shrink-0" aria-hidden />Sign out</button>}
  </div>;
  const iconCls = 'relative inline-flex size-10 items-center justify-center rounded-ds-sm text-ds-on-primary hover:bg-ds-primary-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus';
  // Same top-right shortcuts as the other portals, pointing at this driver's own Notifications and Settings tabs.
  const shortcuts = <div className="ml-auto flex shrink-0 items-center gap-1.5">
    <Link to={pathname as '/driver'} search={{ tab: 'notifications' } as never} aria-label="Notifications" title="Notifications" className={iconCls}><Bell className="size-5" aria-hidden /></Link>
    <Link to={pathname as '/driver'} search={{ tab: 'settings' } as never} aria-label="Settings" title="Settings" className={iconCls}><Settings className="size-5" aria-hidden /></Link>
  </div>;
  return <div className="portal-root theme-portal min-h-screen bg-ds-bg text-ds-on-bg">
    <aside id="driver-desktop-sidebar" className={cn("portal-sidebar fixed inset-y-0 left-0 hidden w-64 flex-col bg-ds-primary py-6", !collapsed && "lg:flex")}>
      <div className="mb-3 ml-6 mr-3 flex items-center justify-between gap-2"><Link to="/" className="min-w-0 rounded-ds-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus"><BrandName on="blue" className="text-lg" /></Link><DesktopSidebarToggle collapsed={collapsed} onToggle={toggle} controls="driver-desktop-sidebar" /></div>
      <div className="min-h-0 flex-1 overflow-y-auto">{links}</div><div className="mt-3">{footer}</div>
    </aside>
    <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-ds-primary ds-glass-blue px-3 py-2.5 lg:hidden">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls="driver-drawer" aria-label={open ? 'Close menu' : 'Open menu'}
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-ds-sm text-ds-on-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus">{open ? <X className="size-6" aria-hidden /> : <Menu className="size-6" aria-hidden />}</button>
      {shortcuts}
    </header>
    {open && <div id="driver-drawer" className="portal-drawer fixed inset-x-0 top-[57px] bottom-0 z-20 flex flex-col overflow-y-auto bg-ds-primary ds-glass-blue pb-6 pt-2 lg:hidden"><div className="flex-1">{links}</div><div className="mt-6">{footer}</div></div>}
    <div className={cn(!collapsed && 'lg:ml-64')}><header className="sticky top-0 z-20 hidden h-14 items-center justify-end gap-3 bg-ds-primary ds-glass-blue px-4 lg:flex lg:px-10">
      {collapsed && <div className="mr-auto flex min-w-0 items-center gap-2"><DesktopSidebarToggle collapsed={collapsed} onToggle={toggle} controls="driver-desktop-sidebar" /><Link to="/" className="min-w-0 rounded-ds-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus"><BrandName on="blue" className="text-lg" /></Link></div>}
      {shortcuts}
    </header></div>
    <main id="main" className={cn("portal-main-canvas ds-canvas-texture min-h-[calc(100dvh-3.5rem)] min-w-0 py-6 sm:py-8", !collapsed && 'lg:ml-64')}>
      <div className="portal-content portal-main-module mx-auto w-full space-y-4">{children}</div>
    </main>
  </div>;
}
