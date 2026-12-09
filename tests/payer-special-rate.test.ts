import {describe,it,expect} from 'vitest';
import {mergeSpecialRates,specialOverrides} from '../src/lib/payer-special-rate';
import {calculateCustomerQuote,customerRatesFromLegacy,customerQuoteInput} from '../src/lib/provider-customer-pricing';
import {applicableRate} from '../src/lib/payer-rate-selection';
const defaults=customerRatesFromLegacy({base_pickup:25,per_mile:2});
const blank=()=>specialOverrides.parse(Object.fromEntries(Object.keys(defaults).map(k=>[k,{base_cents:null,minimum_cents:null,per_mile_cents:null,wait_cents:null}])));
describe('optional special payer rates',()=>{
 it('unset inherits defaults; explicit zero remains zero',()=>{const v=blank();v.ambulatory.base_cents=0;const r=mergeSpecialRates(defaults,v);expect(r.ambulatory.base_cents).toBe(0);expect(r.ambulatory.per_mile_cents).toBe(200);expect(defaults.ambulatory.base_cents).toBe(2500);});
 it('rejects negative and fractional cents',()=>{const v=blank();v.ambulatory.base_cents=-1;expect(()=>mergeSpecialRates(defaults,specialOverrides.parse(v))).toThrow();v.ambulatory.base_cents=0.5;expect(()=>specialOverrides.parse(v)).toThrow();});
 it('disabled newest agreement restores provider rate without resurrecting an old special rate',()=>{const rows=[{payer_id:'payer-a',version:1,effective_at:'2026-12-01',agreement_active:true},{payer_id:'payer-a',version:2,effective_at:'2026-12-09',agreement_active:false},{payer_id:null,version:1,effective_at:'2026-12-01',agreement_active:true}];const selected=applicableRate(rows,'payer-a','2026-12-10')??applicableRate(rows,null,'2026-12-10');expect(selected?.payer_id).toBeNull();expect(applicableRate(rows,'payer-b','2026-12-10')).toBeNull();});
 it('new quote uses special rate; issued snapshot and explicit adjustments are not mutated',()=>{const old=structuredClone(defaults);const v=blank();v.ambulatory.base_cents=1000;const trip=customerQuoteInput.parse({service:'ambulatory',miles:3,pickupDate:'2026-12-10',pickupTime:'12:00'});expect(calculateCustomerQuote(mergeSpecialRates(defaults,v),trip).totalCents).toBe(1600);expect(calculateCustomerQuote(old,trip).totalCents).toBe(3100);expect(old.ambulatory.base_cents).toBe(2500);});
});

it('special editor preserves existing agreement supplements and blank falls back to default',()=>{const prior=structuredClone(defaults);prior.ambulatory.holiday_cents=500;prior.ambulatory.base_cents=4500;const rates=mergeSpecialRates(defaults,blank(),prior);expect(rates.ambulatory.holiday_cents).toBe(500);expect(rates.ambulatory.base_cents).toBe(2500);});
