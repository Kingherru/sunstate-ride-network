/** Marketplace discovery shows ranges only: one-hour windows anchored on the preceding half hour and five-mile bands. Mirrors the database functions. */
export type TimeWindow = { start: string; end: string; endsNextDay: boolean; nextDay: boolean };
export type MilesBand = { min: number; max: number };
const minutes = (t: string | null | undefined) => { const m = /^(\d{1,2}):(\d{2})/.exec((t ?? '').trim()); if (!m) return null; const v = Number(m[1]) * 60 + Number(m[2]); return Number(m[1]) < 24 && Number(m[2]) < 60 ? v : null; };
const hhmm = (v: number) => `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
/** `after` is the same leg's pickup time: an earlier drop-off clock time means the drop-off falls on the next day. */
export function timeWindow(time: string | null | undefined, after?: string | null): TimeWindow | null {
  const t = minutes(time); if (t == null) return null;
  const s = Math.floor(t / 30) * 30, a = minutes(after);
  return { start: hhmm(s), end: hhmm((s + 60) % 1440), endsNextDay: s + 60 >= 1440, nextDay: a != null && t < a };
}
export function milesBand(miles: number | null | undefined): MilesBand | null {
  if (miles == null || !Number.isFinite(miles) || miles < 0) return null;
  const min = Math.floor(Math.round(miles * 10) / 10 / 5) * 5; return { min, max: min + 5 };
}
const part = (t: string) => { const v = minutes(t) ?? 0, h = Math.floor(v / 60); return { text: `${h % 12 || 12}:${String(v % 60).padStart(2, '0')}`, half: h < 12 ? 'AM' : 'PM' }; };
export function windowLabel(w: TimeWindow | null | undefined, missing = 'Time not recorded') {
  if (!w) return missing;
  const a = part(w.start), b = part(w.end);
  return `${a.text}${a.half === b.half ? '' : ` ${a.half}`}–${b.text} ${b.half}${w.nextDay ? ' next day' : w.endsNextDay ? ' (ends next day)' : ''}`;
}
export const bandLabel = (b: MilesBand | null | undefined, missing = 'Not recorded') => b ? `${b.min}–${b.max} mi` : missing;
