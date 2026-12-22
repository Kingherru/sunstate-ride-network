import { PublicHeader } from "./PublicHeader";
import { PublicFooter } from "./PublicFooter";

/** Wrapper for rebuilt public pages. Root route hides its temporary bar on these paths. */
export const PUBLIC_SHELL_PATHS = ["/", "/book", "/join", "/services", "/how-it-works", "/for-providers", "/for-facilities", "/florida-coverage", "/privacy", "/terms", "/refund-policy", "/accessibility", "/sitemap", "/resources", "/frequently-asked-questions", "/login", "/create-account", "/forgot-password", "/reset-password", "/portal", "/admin", "/account-setup", "/account-status"];

/** Prefix-aware check so nested public pages (services, coverage, resources) also use their own shell. */
export const usesOwnShell = (path: string) => path === '/why-my-florida-nemt' || path === '/policies' || path === '/invoice-access' || path === '/find-support' || PUBLIC_SHELL_PATHS.includes(path) || ["/services/", "/florida-coverage/", "/resources/", "/training", "/book", "/portal", "/admin", "/learn", "/driver", "/embed/"].some((p) => path.startsWith(p));

export function PublicPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="theme-public flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-ds-sm focus:bg-ds-surface focus:px-4 focus:py-2 focus:text-ds-primary">Skip to content</a>
      <PublicHeader />
      <main id="main" className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
