import { describe, expect, it } from 'vitest';
import { patientBooking, invoiceWaitFacts, waitRateText } from '../src/lib/patient-itinerary';
import { itineraryWorkbook, itineraryPdf, BOOKING_HEADERS } from '../src/lib/patient-itinerary-export';
import { waitLineCents, type TripWaitTerms } from '../src/lib/trip-wait-terms';
import * as XLSX from 'xlsx';
const row = { id: 'r1', display_id: 'T-1', pickup_date: '2026-12-18', pickup_time: '08:00', status: 'Confirmed', pickup_timezone: 'America/New_York', wait_minutes: 999 };
const confirmed = (terms: TripWaitTerms | null, transport = 10000) => {
  const wait = terms ? waitLineCents(terms) : 0;
  const lines = [{ label: 'Pickup / loading', cents: transport, quantity: 1, rateCents: transport }, ...(wait ? [{ label: 'Wait time', cents: wait, quantity: 1, rateCents: terms!.rateCents }] : [])];
  return patientBooking(row, [], { lines, totalCents: transport + wait }, terms ? { waitTerms: terms, waitMinutes: terms.minutes } : { waitMinutes: 0 });
};
describe('Pass 8 itinerary wait amounts come from the confirmed invoice', () => {
  it('a confirmed invoice with no wait line is an explicit $0 wait with full transportation', () => {
    const b = confirmed(null);
    expect([b.waitChargeCents, b.billableWaitMinutes, b.approvedWaitMinutes, b.transportCents, b.totalCents]).toEqual([0, 0, 0, 10000, 10000]);
    expect(b.waitRateCents).toBeNull();
  });
  it('$40/hour x 30 min is $20; with the one-hour minimum it is $40 on 60 billable minutes', () => {
    const plain = confirmed({ minutes: 30, rateCents: 4000, unit: 'hour', oneHourMinimum: false });
    expect([plain.waitChargeCents, plain.approvedWaitMinutes, plain.billableWaitMinutes, plain.waitRateHour, plain.waitMinimum, plain.transportCents, plain.totalCents]).toEqual([2000, 30, 30, 40, false, 10000, 12000]);
    const min = confirmed({ minutes: 30, rateCents: 4000, unit: 'hour', oneHourMinimum: true });
    expect([min.waitChargeCents, min.approvedWaitMinutes, min.billableWaitMinutes, min.waitMinimum, min.transportCents, min.totalCents]).toEqual([4000, 30, 60, true, 10000, 14000]);
  });
  it('shows the selected unit rate and its hourly equivalent', () => {
    const b = confirmed({ minutes: 30, rateCents: 1000, unit: 'quarter_hour', oneHourMinimum: false });
    expect([b.waitChargeCents, b.waitRateCents, b.waitUnitMinutes, b.waitRateHour, waitRateText(b)]).toEqual([2000, 1000, 15, 40, '$10.00 per 15 minutes']);
  });
  it('an older invoice wait line keeps its recorded rate and whole units; an unknown unit stays unknown', () => {
    const line = [{ label: 'Wait time', cents: 5000, quantity: 2, rateCents: 2500 }];
    expect(invoiceWaitFacts(line, { waitMinutes: 90, savedUnit: 'hour' })).toMatchObject({ chargeCents: 5000, billableMinutes: 120, approvedMinutes: 90, hourlyCents: 2500, minimum: null });
    expect(invoiceWaitFacts(line, null)).toMatchObject({ chargeCents: 5000, billableMinutes: null, unitMinutes: null, hourlyCents: null });
  });
  it('without a confirmed invoice nothing is reconstructed or promoted', () => {
    const b = patientBooking({ ...row, cost_total: 120, series_evidence: { providerWaitTerms: { minutes: 30, rateCents: 4000, unit: 'hour', oneHourMinimum: false } } });
    expect([b.waitChargeCents, b.transportCents, b.waitRateCents, b.waitRateHour, b.approvedWaitMinutes]).toEqual([null, null, null, null, null]);
    expect(b.totalCents).toBe(12000);
  });
  it('exports carry the same amounts once and never driver pay', () => {
    const a = confirmed(null), b = { ...confirmed({ minutes: 30, rateCents: 4000, unit: 'hour', oneHourMinimum: true }), id: 'r2', reference: 'T-2' };
    const sh = itineraryWorkbook([a, b]).Sheets['Bookings']!;
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sh, { range: 5 });
    expect(rows.map(r => [r['Transport fare'], r['Wait charge'], r['Booking total'], r['Billable wait (min)'], r['Wait rate / hour']])).toEqual([[100, 0, 100, 0, undefined], [100, 40, 140, 60, 40]]);
    expect(rows[1]?.['One-hour minimum']).toBe('Yes');
    expect(BOOKING_HEADERS.join(' ')).not.toMatch(/payout|driver pay/i);
    expect(itineraryPdf([a, b]).getNumberOfPages()).toBe(2);
  });
});
