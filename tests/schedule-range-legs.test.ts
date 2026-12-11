import {describe,it,expect} from 'vitest';
import {rangeLegs,legOverlaps} from '../src/lib/schedule-legs';
import {reservationSectionFor} from '../src/components/portal/provider-trip-navigation';
const trip={id:'t1',round_trip:true,pickup_date:'2026-12-14',pickup_time:'07:30',assignment_end_time:'08:30',return_date:'2026-12-15',return_pickup_time:'09:15',return_dropoff_time:'10:00',driver_id:'dA',vehicle_id:'vA',status:'scheduled',patient_first_name:'Sam',pickup_city:'Orlando',dropoff_city:'Winter Park'};
const rows=[{id:'l1',trip_id:'t1',leg_key:'outbound',leg_date:'2026-12-14',driver_id:'dA',vehicle_id:'vA',start_time:'07:30',end_time:'08:30',status:'completed' as const},{id:'l2',trip_id:'t1',leg_key:'return',leg_date:'2026-12-15',driver_id:'dB',vehicle_id:'vB',start_time:'09:15',end_time:'10:00',status:'scheduled' as const}];
describe('week/month individual legs',()=>{
 it('split round trip keeps each leg driver, vehicle, status and date',()=>{const l=rangeLegs([trip],rows,[],'2026-12-14','2026-12-20');expect(l.map(x=>[x.key,x.date,x.driverId,x.vehicleId,x.status])).toEqual([['outbound','2026-12-14','dA','vA','completed'],['return','2026-12-15','dB','vB','scheduled']]);});
 it('cross-date return alone is shown when only its date is in range',()=>{expect(rangeLegs([trip],rows,[],'2026-12-15','2026-12-15').map(x=>x.key)).toEqual(['return']);});
 it('legacy booking without leg rows falls back once, not duplicated',()=>{const l=rangeLegs([trip,trip],[],[],'2026-12-14','2026-12-20');expect(l).toHaveLength(2);expect(l.every(x=>x.driverId==='dA'&&!x.persisted)).toBe(true);});
 it('partner-assigned legs appear only for bookings not already visible',()=>{const p={id:'p1',trip_id:'t9',leg_key:'outbound',seq:0,leg_count:1,leg_date:'2026-12-16',start_time:'10:00',end_time:'11:00',driver_id:'dP',vehicle_id:null,status:'scheduled' as const,from_address:null,from_city:'A',to_address:null,to_city:'B',payout_cents:null,payout_kind:null,referral_amount_cents:null,patient:'P.',booking_ref:null};const l=rangeLegs([trip],rows,[p,{...p,trip_id:'t1'}],'2026-12-14','2026-12-20');expect(l.map(x=>x.tripId)).toEqual(['t1','t1','t9']);});
 it('reassigned return no longer conflicts with original driver',()=>{const other={...trip,id:'t2',round_trip:false,pickup_date:'2026-12-15',pickup_time:'09:30',assignment_end_time:'10:30'};const l=rangeLegs([trip,other],rows,[],'2026-12-14','2026-12-20');expect(legOverlaps(l).size).toBe(0);});
});
describe('provider reservations default',()=>{
 it('opens on Unconfirmed & Drafts; explicit links keep sections',()=>{expect(reservationSectionFor(null)).toBe('pending');expect(reservationSectionFor('booked')).toBe('booked');expect(reservationSectionFor('past')).toBe('past');expect(reservationSectionFor('history')).toBe('history');});
});
