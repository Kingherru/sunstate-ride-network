import type { RecordColumn } from '@/components/portal/RecordTable';
import { clockTime } from './schedule-planning';

/** One leg presentation for every portal trip and leg table: Network, Driver Schedule, Trips and Reservations. */
export type LegClock = '12' | '24';
export type LegPlace = { street?: string | null; city?: string | null; state?: string | null; zip?: string | null; unit?: string | null; building?: string | null; accessCode?: string | null } | null | undefined;
export type LegPart = 'street' | 'city' | 'state' | 'zip';
export type LegView = {
  /** The booking's own leg position, e.g. "Leg 2 of 2 · Return"; never recomputed from the rows shown. */
  label?: string | null; order?: number | null;
  pickupDate?: string | null; pickupTime?: string | null; appointmentTime?: string | null;
  dropoffDate?: string | null; dropoffTime?: string | null;
  pickup?: LegPlace; dropoff?: LegPlace;
  /** True when exact parts were withheld by the server for this viewer (pending referral, former assignment). */
  withheld?: boolean;
  /** Wording for a withheld part when acceptance is not the reason (e.g. a former assignment). */
  withheldLabel?: string;
};
export const LEG_UNKNOWN = 'Not recorded', LEG_WITHHELD = 'Shared after acceptance';

/** Date-only value as MM/DD/YY read straight from its text, so it never shifts to another day. */
export function legDateText(value: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return m ? `${m[2]}/${m[3]}/${m[1]!.slice(2)}` : LEG_UNKNOWN;
}
/** Stored local wall time: 12-hour unless the viewer saved the 24-hour preference. */
export function legTimeText(value: string | null | undefined, clock: LegClock = '12'): string {
  return value && /^\d{1,2}:\d{2}/.test(value) ? clockTime(value, clock) || LEG_UNKNOWN : LEG_UNKNOWN;
}
/** Drop-off day: the pickup day, or the next day when the recorded drop-off time is earlier than the pickup time. Unknown without a recorded drop-off time. */
export function legDropoffDate(pickupDate: string | null | undefined, pickupTime: string | null | undefined, dropoffTime: string | null | undefined): string | null {
  if (!pickupDate || !dropoffTime || !/^\d{4}-\d{2}-\d{2}/.test(pickupDate)) return null;
  if (!pickupTime || dropoffTime.slice(0, 5) >= pickupTime.slice(0, 5)) return pickupDate.slice(0, 10);
  const d = new Date(`${pickupDate.slice(0, 10)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10);
}
/** One address component. Locality is shown when recorded; street and ZIP read "Shared after acceptance" only when the server withheld them. */
export function legPlacePart(place: LegPlace, part: LegPart, withheld = false, label = LEG_WITHHELD): string {
  const value = place?.[part]?.toString().trim();
  if (value) return value;
  return withheld && (part === 'street' || part === 'zip') ? label : LEG_UNKNOWN;
}
/** Unit, building and entry code exactly as released; nothing is shown for a withheld endpoint. */
export function legPlaceAccess(place: LegPlace, withheld = false, label = LEG_WITHHELD): string {
  if (withheld && !place?.street) return label;
  return [place?.unit && `Unit ${place.unit}`, place?.building && `Building ${place.building}`, place?.accessCode && `Access code ${place.accessCode}`].filter(Boolean).join(' · ') || LEG_UNKNOWN;
}
const PART_LABEL: Record<LegPart, string> = { street: 'street', city: 'city', state: 'state', zip: 'ZIP' };
const PART_WIDTH: Record<LegPart, number> = { street: 180, city: 120, state: 70, zip: 80 };
const real = (text: string, l: LegView) => text === LEG_UNKNOWN || text === LEG_WITHHELD || text === l.withheldLabel ? null : text;

export type LegColumnOptions = {
  clock?: LegClock; parts?: LegPart[];
  /** Original leg position column. */ leg?: boolean;
  appointment?: boolean; dropoffTime?: boolean;
  /** Unit, building and entry-code columns for viewers the server already released them to. */ access?: boolean | 'hidden';
  hideable?: boolean; sortable?: boolean;
};
/** Leg | pickup date, time, street, city, state, ZIP | appointment | drop-off street, city, state, ZIP, date, estimated time. */
export function legColumns<T>(view: (row: T) => LegView | null | undefined, options: LegColumnOptions = {}): RecordColumn<T>[] {
  const { clock = '12', parts = ['street', 'city', 'state', 'zip'], leg = true, appointment = true, dropoffTime = true, access = false, hideable = true, sortable = true } = options;
  const column = (id: string, label: string, width: number, text: (l: LegView) => string, sort?: (l: LegView) => string | number | null | undefined, fixed = false): RecordColumn<T> => ({
    id: `leg_${id}`, label, width, minWidth: Math.min(width, 70), hideable: hideable && !fixed,
    render: row => { const l = view(row); return l ? text(l) : LEG_UNKNOWN; },
    ...(sortable ? { sortValue: (row: T) => { const l = view(row); return l ? (sort ? sort(l) : real(text(l), l)) : null; } } : {}),
  });
  const place = (side: 'pickup' | 'dropoff', title: string) => parts.map(part => column(`${side}_${part}`, `${title} ${PART_LABEL[part]}`, PART_WIDTH[part], l => legPlacePart(l[side], part, l.withheld, l.withheldLabel)));
  const dropDate = (l: LegView) => l.dropoffDate ?? legDropoffDate(l.pickupDate, l.pickupTime, l.dropoffTime);
  return [
    ...(leg ? [column('number', 'Leg', 150, l => l.label || LEG_UNKNOWN, l => l.order ?? l.label, true)] : []),
    column('pickup_date', 'Pickup date', 100, l => legDateText(l.pickupDate), l => l.pickupDate),
    column('pickup_time', 'Pickup time', 100, l => legTimeText(l.pickupTime, clock), l => l.pickupTime?.slice(0, 5)),
    ...place('pickup', 'Pickup'),
    ...(access ? [{ ...column('pickup_access', 'Pickup unit / access', 170, l => legPlaceAccess(l.pickup, l.withheld, l.withheldLabel)) }] : []),
    ...(appointment ? [column('appointment', 'Appointment time', 120, l => legTimeText(l.appointmentTime, clock), l => l.appointmentTime?.slice(0, 5))] : []),
    ...place('dropoff', 'Drop-off'),
    ...(access ? [{ ...column('dropoff_access', 'Drop-off unit / access', 170, l => legPlaceAccess(l.dropoff, l.withheld, l.withheldLabel)) }] : []),
    ...(dropoffTime ? [
      column('dropoff_date', 'Drop-off date', 105, l => legDateText(dropDate(l)), l => dropDate(l)),
      column('dropoff_time', 'Est. drop-off time', 125, l => legTimeText(l.dropoffTime, clock), l => l.dropoffTime?.slice(0, 5)),
    ] : []),
  ];
}
/** Ids of the unit / access columns, for tables that keep them unselected until chosen. */
export const LEG_ACCESS_COLUMN_IDS = ['leg_pickup_access', 'leg_dropoff_access'];
