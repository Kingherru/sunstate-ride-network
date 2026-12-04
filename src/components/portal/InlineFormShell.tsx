import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

/** Same form content as an inline Fleet-style panel (scrolled into view) or the original overlay dialog. */
export function InlineFormShell({ inline, title, onClose, busy, wide, children }: { inline?: boolean; title: string; onClose: () => void; busy?: boolean; wide?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (inline) ref.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, [inline]);
  if (!inline) return <Dialog open onOpenChange={o => { if (!o && !busy) onClose(); }}><DialogContent className={`theme-portal max-h-[90dvh] overflow-y-auto ${wide ? "!max-w-2xl" : "!max-w-2xl"}`}><DialogTitle className="uppercase text-ds-primary">{title}</DialogTitle>{children}</DialogContent></Dialog>;
  return <section ref={ref} aria-label={title} className="portal-business-section portal-fleet-inline-form min-w-0">
    <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <h3 className="ds-label truncate uppercase text-ds-primary">{title}</h3>
      <button type="button" onClick={onClose} disabled={busy} aria-label="Close form" className="fleet-btn"><X className="h-3.5 w-3.5" aria-hidden /> Close</button>
    </div>
    {children}
  </section>;
}
