import { supportedTimezone } from './us-timezone';
import { resolveLocalPickup } from './communication-rules';

/** Florida counties fully on Central time (Gulf County is split, so it is never assumed). */
export const FL_CENTRAL_COUNTIES = ['escambia','santa rosa','okaloosa','walton','holmes','washington','bay','jackson','calhoun'];
export const FL_SPLIT_COUNTIES = ['gulf'];
export const FL_CENTRAL_CITIES = ['pensacola','milton','gulf breeze','navarre','pace','cantonment','century','crestview','fort walton beach','destin','niceville','valparaiso','mary esther','shalimar','defuniak springs','freeport','miramar beach','santa rosa beach','bonifay','chipley','panama city','panama city beach','lynn haven','callaway','springfield','parker','mexico beach','marianna','graceville','sneads','blountstown','wewahitchka'];
export const FL_SPLIT_CITIES: string[] = [];

export type ZoneEvidence = { zone: string | null; source: 'recorded' | 'communication' | 'locality' | 'none'; ambiguous: boolean };
type Loc = { pickup_timezone?: string | null; communication_timezone?: string | null; pickup_state?: string | null; pickup_city?: string | null; pickup_county?: string | null };
const norm = (v?: string | null) => (v ?? '').toLowerCase().replace(/\s+county$/, '').replace(/[^a-z ]/g, '').trim();

/** Recorded zone first, then the trip's communication zone, then Florida pickup locality. Only genuinely ambiguous trips return no zone. */
export function resolveTripTimezone(t: Loc): ZoneEvidence {
  if (t.pickup_timezone && supportedTimezone(t.pickup_timezone)) return { zone: t.pickup_timezone, source: 'recorded', ambiguous: false };
  if (t.communication_timezone && supportedTimezone(t.communication_timezone)) return { zone: t.communication_timezone, source: 'communication', ambiguous: false };
  const state = (t.pickup_state ?? '').toUpperCase().trim();
  if (state === 'FL' || state === 'FLORIDA') {
    const county = norm(t.pickup_county), city = norm(t.pickup_city);
    if (county && FL_SPLIT_COUNTIES.includes(county) && !FL_CENTRAL_CITIES.includes(city)) return { zone: null, source: 'none', ambiguous: true };
    if (FL_CENTRAL_COUNTIES.includes(county) || FL_CENTRAL_CITIES.includes(city)) return { zone: 'America/Chicago', source: 'locality', ambiguous: false };
    if (county || city) return { zone: 'America/New_York', source: 'locality', ambiguous: false };
  }
  return { zone: null, source: 'none', ambiguous: true };
}

const nextDay = (d: string) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
/** Absolute interval for a local start/end on a service date; an end at or before the start crosses midnight. */
export function localInterval(date: string, start: string, end: string | null, zone: string, durationSeconds?: number | null) {
  const s = resolveLocalPickup(date, start.slice(0, 5), zone);
  if (s === null) return null;
  let e: number | null = null;
  if (end) e = resolveLocalPickup(end.slice(0, 5) <= start.slice(0, 5) ? nextDay(date) : date, end.slice(0, 5), zone);
  else if (durationSeconds && durationSeconds > 0) e = s + durationSeconds * 1000;
  return e !== null && e > s ? { start: s, end: e } : null;
}
