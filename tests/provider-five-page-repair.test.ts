import { describe, expect, it } from 'vitest';
import { bindRepresentativeOffer, directPendingReferral, inProgressReferral, type NetworkReferralRow } from '../src/lib/network-referrals';
import type { NetworkOffer, NetworkActivity, ReferralLeg } from '../src/lib/trip-network.functions';
import { fleetRows } from '../src/lib/fleet-table';
const leg = (number: number): ReferralLeg => ({id:`leg-${number}`,key:`stop-${number}`,sequence:number,number,legCount:4,date:'2026-12-28',pickupTime:'09:00',appointmentTime:null,estimatedDropoffTime:null,estimatedMiles:null,pickup:{street:null,city:'Tampa',state:'FL',zip:null,unit:null,building:null,accessCode:null},dropoff:{street:null,city:'Orlando',state:'FL',zip:null,unit:null,building:null,accessCode:null}});
const offer = {id:'offer-2-4',status:'sent',referral_mode:'directed',amount_cents:12500,referral_legs:[leg(2),leg(4)]} as NetworkOffer;
const row = (direction:'received'|'sent',status='sent'): NetworkReferralRow => ({key:'row',direction,offer:{...offer,status},status,providerWorkspaceId:'owner-A'});
describe('provider five-page repair rules', () => {
 it('Received contains direct pending offers only',()=>{expect(directPendingReferral(row('received'))).toBe(true);expect(directPendingReferral({...row('received'),offer:{...offer,referral_mode:'broad'}})).toBe(false);expect(directPendingReferral(row('sent'))).toBe(false);expect(directPendingReferral(row('received','accepted'))).toBe(false);});
 it('In progress combines sent and active received negotiations, not closed records',()=>{expect(inProgressReferral(row('sent'))).toBe(true);expect(inProgressReferral(row('received','countered'))).toBe(true);expect(inProgressReferral(row('received','accepted'))).toBe(true);expect(inProgressReferral(row('received'))).toBe(false);expect(inProgressReferral(row('sent','completed'))).toBe(false);});
 it('amount and legs bind to the actual selected offer, not all distribution legs',()=>{const r={...row('sent'),offer:{...offer,amount_cents:90000,referral_legs:[leg(1),leg(2),leg(3),leg(4)]},activity:{offers:[offer]} as NetworkActivity};const bound=bindRepresentativeOffer(r);expect(bound.offer.id).toBe('offer-2-4');expect(bound.offer.amount_cents).toBe(12500);expect(bound.offer.referral_legs?.map(l=>l.id)).toEqual(['leg-2','leg-4']);expect(bound.offer.referral_legs?.some(l=>l.id==='leg-1')).toBe(false);});
 it('a sent offer row without its own leg projection keeps the distribution\'s selected legs so the sender can respond',()=>{const {referral_legs:ignored,...without}=offer;void ignored;const bound=bindRepresentativeOffer({...row('sent'),activity:{offers:[without]} as NetworkActivity});expect(bound.offer.referral_legs?.map(l=>l.id)).toEqual(['leg-2','leg-4']);});
 it('vehicle assignment display follows authoritative driver pointers without duplicating a vehicle',()=>{const d={id:'driver',first_name:'Synthetic',last_name:'Driver',primary_vehicle_id:'v1'};expect(fleetRows([d],[{id:'v1',name:'Van',assigned_driver_id:'driver'}])[0]?.vehicles).toHaveLength(1);expect(fleetRows([{...d,primary_vehicle_id:null}],[{id:'v1',name:'Van',assigned_driver_id:null}])[0]?.vehicles).toEqual([]);});
});

import { patientBooking } from '../src/lib/patient-itinerary';
import { readFileSync } from 'node:fs';
it('new saved-patient bookings retain original return/multi identities and split address fields',()=>{
 const b=patientBooking({id:'new-trip',saved_patient_id:'patient-A',pickup_date:'2026-12-28',pickup_time:'09:00',round_trip:true,return_date:'2026-12-28',return_pickup_time:'12:00',pickup_address:'1 Synthetic Road',pickup_unit:'B',pickup_city:'Tampa',pickup_state:'FL',pickup_zip:'33602',dropoff_address:'2 Synthetic Clinic',dropoff_city:'Orlando',dropoff_state:'FL',dropoff_zip:'32801'});
 expect(b.legs.map(l=>l.key)).toEqual(['outbound','return']);expect(b.legs[0]?.pickup).toMatchObject({street:'1 Synthetic Road',unit:'B',city:'Tampa',state:'FL',zip:'33602'});expect(b.legs[1]?.pickup.street).toBe('2 Synthetic Clinic');
});
it('New Trip success refreshes the same authorized patient itinerary cache used by People',()=>{
 const source=readFileSync('src/components/requests/RequestForm.tsx','utf8');expect(source).toContain('invalidateQueries({ queryKey: ["provider-patient-itinerary"] })');
 const reader=readFileSync('src/lib/itinerary-read.server.ts','utf8');expect(reader).toContain(".eq('saved_patient_id',patient.id)");expect(reader).toContain(".eq('workspace_id',patient.workspace_id)");
});
