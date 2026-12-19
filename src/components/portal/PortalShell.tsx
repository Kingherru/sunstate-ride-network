import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useRouteContext, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Menu, X, History, LogOut, Settings, Bell, IdCard,
  LayoutDashboard, Car, CalendarDays, Truck, Users, GraduationCap, UserCircle2,
  PlusCircle, ListChecks, Upload, Search, Star, Contact2, Wallet, Network,
  ShieldCheck, MessageSquare, DollarSign, Banknote, Plug, UserCog, Circle, FileText,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BrandName } from "@/components/brand/BrandName";
import { cn } from "@/lib/utils";
import { countUnreadFrontendContacts } from "@/lib/admin-contacts.functions";
import { useChangelogIndicator } from "@/components/portal/changelog-state";
import { usePortalQuery } from "@/components/portal/preview-data";
import { listMyNotifications } from "@/lib/notifications.functions";
import { getMessagingUnreadCount } from "@/lib/workspace-messages.functions";
import { getUnreadMessageCount } from "@/lib/messages.functions";
import { RequestDetailProvider } from './RequestDetailOverlay';
import { TrainingCartIcon } from '@/components/training/TrainingCart';
import { getPortalPreferences } from '@/lib/portal-preferences.functions';
import { getActivityIndicators, ACTIVITY_KEYS } from '@/lib/indicators.functions';
import { markTabViewed } from '@/lib/unread.functions';
import { useMediaExpiryAlerts } from './MediaExpiryAlerts';
import {getAccountProfileVerification} from '@/lib/account-profile-verification.functions';

import { NotificationIndicator, notificationIndicatorTone } from './NotificationIndicator';
import { OverflowText } from './OverflowText';
import { DesktopSidebarToggle, useDesktopSidebar } from './DesktopSidebarToggle';

type Indicator = "none" | "update" | "important";
const URGENT_TYPES = /cancel|urgent|alert|fail|declin|suspend|important|needs attention/i;
/** Static dot: green = ordinary unread update, red = important. Never pulses. */
function Dot({ kind, className }: { kind: Indicator; className?: string }) {
  if (kind === "none") return null;
  return <NotificationIndicator tone={notificationIndicatorTone(kind)} label={kind === 'important' ? 'Important update' : 'New update'} className={className} />;
}

export type NavItem = { to: string; label: string; exact?: boolean; search?: Record<string, string>; iconFor?: string };
export type ShellIdentity = { name: string; mfnId: string | null; label: string };

/** One icon per nav destination so the sidebar stays scannable. Keyed by
 *  longest-matching path prefix; unmatched items fall back to a plain dot. */
const NAV_ICONS: [string, React.ComponentType<{ className?: string }>][] = [
  ["/portal/requests/new", PlusCircle],
  ["/portal/requests", ListChecks],
  ["/portal/upload-csv", Upload],
  ["/portal/find-providers", Search],
  ["/portal/saved-providers", Star],
  ["/portal/network", Network],
  ["/portal/connections", Network],
  ["/admin/connections", Network],
  ["/portal/contacts", Contact2],
  ["/portal/media", FileText],
  ["/portal/payers", Wallet],
  ["/portal/notifications", Bell],
  ["/portal/trips", Car],
  ["/portal/schedule", CalendarDays],
  ["/portal/fleet", Truck],
  ["/portal/drivers", Users],
  ["/portal/earnings", Banknote],
  ["/portal/training", GraduationCap],
  ["/portal/messaging", MessageSquare],
  ["/portal/account", UserCircle2],
  ["/portal", LayoutDashboard],
  ["/admin/people", Users],
  ["/admin/requests", ListChecks],
  ["/admin/on-behalf", PlusCircle],
  ["/admin/messaging", MessageSquare],
  ["/admin/pricing", DollarSign],
  ["/admin/payouts", Banknote],
  ["/admin/integrations", Plug],
  ["/admin/notifications", Bell],
  ["/admin/admins", UserCog],
  ["/admin/security", ShieldCheck],
  ["/admin/settings", Settings],
  ["/admin", LayoutDashboard],
  ["/learn", GraduationCap],
];
function iconFor(to: string) {
  const hit = NAV_ICONS.filter(([p]) => to === p || to.startsWith(p + "/")).sort((a, b) => b[0].length - a[0].length)[0];
  return hit?.[1] ?? Circle;
}

/** Quiet portal/admin frame: blue sidebar, slim blue top header, pale-gray
 *  page, white workspace. No public header/footer. */
export function PortalShell({ nav, area, identity, changelogTo, settingsTo, notificationsTo, title, children }: {
  nav: NavItem[]; area: string; identity?: ShellIdentity; changelogTo: "/portal/changelog" | "/admin/changelog";
  settingsTo?: string; notificationsTo?: string; title?: string; children: React.ReactNode;
}) {
  const driverPortal = !!(useRouteContext({ strict: false }) as { access?: { driverPortal?: boolean } }).access?.driverPortal;
  const [open, setOpen] = useState(false);
  const { collapsed, toggle } = useDesktopSidebar();
  const prefs = usePortalQuery({ queryKey: ['portal-preferences'], queryFn: () => getPortalPreferences() });
  const accountEvidence=usePortalQuery({queryKey:['account-profile-verification'],queryFn:()=>getAccountProfileVerification(),staleTime:0,gcTime:0});
  const density = (prefs.data as { interface_density?: string } | undefined)?.interface_density ?? 'standard';
  const highContrast = prefs.data?.high_contrast ?? false;
  useEffect(() => {
    // Portalled dialogs inherit these on their body-level theme wrapper too.
    document.body.dataset.portalDensity = density;
    document.body.dataset.portalContrast = String(highContrast);
    return () => { delete document.body.dataset.portalDensity; delete document.body.dataset.portalContrast; };
  }, [density, highContrast]);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const qc = useQueryClient();
  const navigate = useNavigate();
  const menuBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); menuBtn.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }

  const search = useRouterState({ select: (s) => s.location.search as Record<string, unknown> });
  const isActive = (i: NavItem) => i.search
    ? pathname === i.to && Object.entries(i.search).every(([k, v]) => String(search[k] ?? (k === "page" ? "overview" : k === "accountType" ? "general_facility" : "")) === v)
    : (i.exact ? pathname === i.to || pathname === i.to + "/" : pathname === i.to || pathname.startsWith(i.to + "/"));

  const msgUnread = usePortalQuery({
    queryKey: ["messaging-unread"], staleTime: 60_000,
    queryFn: () => getMessagingUnreadCount(),
  });
  const directUnread = usePortalQuery({ queryKey: ["msg-unread-total"], staleTime: 30_000, queryFn: () => getUnreadMessageCount() });
  const hasAdminMessaging = nav.some((i) => i.to === "/admin/messaging");
  const contactUnread = usePortalQuery({ queryKey: ["frontend-contacts-unread"], enabled: hasAdminMessaging, staleTime: 60_000, queryFn: () => countUnreadFrontendContacts() });
  const activity = usePortalQuery({ queryKey: ["activity-indicators"], staleTime: 60_000, queryFn: () => getActivityIndicators() });
  const act = activity.data as { network?: number; platformRequests?: number; adminPlatformRequests?: number } | undefined;
  const platformUnread = hasAdminMessaging ? Number(act?.adminPlatformRequests ?? 0) : Number(act?.platformRequests ?? 0);
  // One shared unread source for sidebar Messages, Network and the header bell.
  const combinedUnread = Number(msgUnread.data ?? 0) + Number(directUnread.data?.count ?? 0) + Number(contactUnread.data?.count ?? 0) + (hasAdminMessaging ? platformUnread : 0);
  const networkUnread = Number(act?.network ?? 0);
  useEffect(() => {
    const key = pathname.startsWith("/portal/network") ? ACTIVITY_KEYS.network : pathname.startsWith("/admin/messaging") ? ACTIVITY_KEYS.adminPlatformRequests : null;
    if (!key || (key === ACTIVITY_KEYS.network ? networkUnread : platformUnread) === 0) return;
    markTabViewed({ data: { tab_key: key } }).then(() => qc.invalidateQueries({ queryKey: ["activity-indicators"] })).catch(() => {});
  }, [pathname, networkUnread, platformUnread]); // eslint-disable-line react-hooks/exhaustive-deps
  const links = (
    <nav aria-label={`${area} navigation`} className="flex flex-col gap-1 px-3">
      {nav.map((i) => {
        const Icon = iconFor(i.iconFor ?? i.to);
        const showMsgDot = (["/portal/messaging", "/admin/messaging"].includes(i.iconFor ?? i.to) && combinedUnread > 0) || (i.to === "/portal/network" && networkUnread > 0);
        return (
          <Link key={i.to + JSON.stringify(i.search ?? {})} to={i.to as "/portal"} search={i.search as any} activeOptions={{ exact: i.exact, includeSearch: !!i.search }} activeProps={{ 'aria-current': isActive(i) ? 'page' : undefined }} aria-current={isActive(i) ? "page" : undefined}
            className={cn("ds-button-text flex items-center gap-2.5 rounded-ds-sm px-3 py-2.5 uppercase ds-transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus",
              isActive(i) ? "bg-ds-action text-ds-on-action" : "text-ds-on-primary/85 hover:bg-ds-primary-hover hover:text-ds-on-primary")}>
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{i.label}</span>
            {showMsgDot && <Dot kind="update" className="ml-auto" />}
          </Link>
        );
      })}
    </nav>
  );
  const footCls = "ds-button-text flex items-center gap-2 rounded-ds-sm px-3 py-2.5 text-left uppercase ds-transition focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus";
  const unread = usePortalQuery({
    queryKey: ["notifications", "shell-unread"], enabled: !!notificationsTo, staleTime: 60_000,
    queryFn: () => listMyNotifications({ data: { filter: "unread", limit: 20, offset: 0 } }),
  });
  const unreadRows = (unread.data as { rows?: { type: string; title: string }[] } | undefined)?.rows ?? [];
  const expiredDocs = useMediaExpiryAlerts().alerts.length;
  const bellLabel = expiredDocs ? `Notifications, ${expiredDocs} expired ${expiredDocs === 1 ? "document" : "documents"}` : "Notifications";
  const notifIndicator: Indicator = expiredDocs > 0 || unreadRows.some((r) => URGENT_TYPES.test(r.type + " " + r.title)) ? "important" : (unreadRows.length > 0 || combinedUnread > 0 || networkUnread > 0) ? "update" : "none";
  const indicator = useChangelogIndicator(changelogTo === "/admin/changelog", pathname === changelogTo);
  const footer = (
    <div className="mx-3 flex flex-col gap-1 border-t border-ds-on-primary/15 pt-3">
      {identity && <div className="portal-identity min-w-0 px-3 pb-2">
        {identity.name && <p className="ds-body font-semibold text-ds-on-primary"><OverflowText>{identity.name}</OverflowText></p>}
        <p className="ds-support mt-1 uppercase text-ds-on-primary/85"><OverflowText>{identity.label}</OverflowText></p>
        {identity.mfnId && <p className="ds-support mt-1 font-mono text-ds-on-primary/80"><OverflowText>{identity.mfnId}</OverflowText></p>}
        {accountEvidence.data?.some(e=>e.status==='verified') && <p className="ds-support mt-2 flex items-center gap-1.5 text-ds-on-primary"><ShieldCheck className="size-4 text-ds-success" aria-hidden />Verified account profile</p>}
      </div>}
      <Link to={changelogTo} aria-current={pathname === changelogTo ? "page" : undefined}
        className={cn(footCls, "text-ds-accent hover:bg-ds-primary-hover")}>
        <History className="size-4 shrink-0" aria-hidden />Change log
        <Dot kind={indicator} className="ml-auto" />
      </Link>
      {driverPortal && <Link to="/driver" className={cn(footCls, "text-ds-accent hover:bg-ds-primary-hover")}>
        <Car className="size-4 shrink-0" aria-hidden />Driver Portal
      </Link>}
      <button onClick={signOut} className={cn(footCls, "text-ds-accent hover:bg-ds-primary-hover")}>
        <LogOut className="size-4 shrink-0" aria-hidden />Sign out
      </button>
    </div>
  );

  const topHeader = (
    <header className="sticky top-0 z-20 hidden h-14 items-center justify-end gap-3 bg-ds-primary ds-glass-blue px-4 sm:px-6 lg:flex lg:px-10">
      {collapsed && <div className="mr-auto flex min-w-0 items-center gap-2"><DesktopSidebarToggle collapsed={collapsed} onToggle={toggle} controls="portal-desktop-sidebar" /><Link to="/" className="min-w-0 rounded-ds-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus"><BrandName on="blue" className="text-lg" /></Link></div>}
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        <TrainingCartIcon />
        {notificationsTo && (
          <Link to={notificationsTo as "/portal/notifications"} aria-label={bellLabel} title={bellLabel} data-expired-documents={expiredDocs || undefined}
            className="relative inline-flex size-10 items-center justify-center rounded-ds-sm text-ds-on-primary hover:bg-ds-primary-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus">
            <Bell className="size-5" aria-hidden /><Dot kind={notifIndicator} className="absolute right-2 top-2" />
          </Link>
        )}
        {settingsTo && (
          <Link to={settingsTo as "/portal/account"} aria-label="Settings" title="Settings"
            className="inline-flex size-10 items-center justify-center rounded-ds-sm text-ds-on-primary hover:bg-ds-primary-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus">
            <Settings className="size-5" aria-hidden />
          </Link>
        )}
      </div>
    </header>
  );

  return (
    <div className="portal-root theme-portal min-h-screen bg-ds-bg text-ds-on-bg" data-density={density} data-high-contrast={highContrast}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-ds-sm focus:bg-ds-surface focus:px-4 focus:py-2">Skip to content</a>

      {/* Desktop sidebar */}
      <aside id="portal-desktop-sidebar" className={cn("portal-sidebar fixed inset-y-0 left-0 hidden w-64 flex-col bg-ds-primary py-6", !collapsed && "lg:flex")}>
        <div className="mb-3 ml-6 mr-3 flex items-center justify-between gap-2"><Link to="/" className="min-w-0 rounded-ds-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus"><BrandName on="blue" className="text-lg" /></Link><DesktopSidebarToggle collapsed={collapsed} onToggle={toggle} controls="portal-desktop-sidebar" /></div>
        <div className="min-h-0 flex-1 overflow-y-auto">{links}</div>
        <div className="mt-3">{footer}</div>
      </aside>

      {/* Phone/tablet top bar + drawer */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-ds-primary ds-glass-blue px-3 py-2.5 lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <button ref={menuBtn} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="portal-drawer" aria-label={open ? "Close menu" : "Open menu"}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-ds-sm text-ds-on-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus">
            {open ? <X className="size-6" aria-hidden /> : <Menu className="size-6" aria-hidden />}
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <TrainingCartIcon />
          {notificationsTo && (
            <Link to={notificationsTo as "/portal/notifications"} aria-label={bellLabel} title={bellLabel} data-expired-documents={expiredDocs || undefined}
              className="relative inline-flex size-10 items-center justify-center rounded-ds-sm text-ds-on-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus">
              <Bell className="size-5" aria-hidden /><Dot kind={notifIndicator} className="absolute right-2 top-2" />
            </Link>
          )}
          {settingsTo && (
            <Link to={settingsTo as "/portal/account"} aria-label="Settings" title="Settings"
              className="inline-flex size-10 items-center justify-center rounded-ds-sm text-ds-on-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus">
              <Settings className="size-5" aria-hidden />
            </Link>
          )}
        </div>
      </header>
      {open && (
        <div id="portal-drawer" className="portal-drawer fixed inset-x-0 top-[57px] bottom-0 z-20 flex flex-col overflow-y-auto bg-ds-primary ds-glass-blue pb-6 pt-2 lg:hidden">
            <div className="flex-1">{links}</div>
          <div className="mt-6">{footer}</div>
        </div>
      )}

      <div className={cn(!collapsed && "lg:ml-64")}>{topHeader}</div>
      <main id="main" className={cn("portal-main-canvas ds-canvas-texture min-h-[calc(100dvh-3.5rem)] min-w-0 py-6 sm:py-8 lg:py-8", !collapsed && "lg:ml-64")}>
        {/* Contacts pages get a modestly wider shared white panel; columns stay balanced. */}
        <div className="portal-content portal-main-module portal-enter mx-auto w-full"><RequestDetailProvider>{children}</RequestDetailProvider></div>
      </main>
    </div>
  );
}

export function PageHead({ title, action, children }: { title: string; action?: React.ReactNode; children?: React.ReactNode }) {
  const heading = <h1 className="sr-only">{title}</h1>;
  if (!action && !children) return heading;
  return (
    <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4 sm:flex sm:flex-wrap sm:justify-between">
      <div className={children ? "min-w-0" : "sr-only"}>
        {heading}
        {children && <div className="ds-body mt-1 text-ds-text-2">{children}</div>}
      </div>
      {action}
    </div>
  );
}

export const actionCls = "ds-button-text inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-ds-sm bg-ds-action px-4 uppercase text-ds-on-action ds-transition hover:bg-ds-action-hover focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ds-focus";
export const panelCls = "rounded-ds bg-ds-surface shadow-[var(--ds-shadow)]";
