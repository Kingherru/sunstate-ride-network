import { bookingLegs, type LegRow } from './schedule-legs';
import { legDropoffDate } from './leg-columns';
import { requestedWait, waitStopLabel } from './requested-wait';
import { tripWaitTerms, billedWaitMinutes, WAIT_UNITS } from './trip-wait-terms';
export const NOT_RECORDED = 'Not recorded';
export type ItineraryAddress = { street:string; unit:string; city:string; state:string; zip:string; code:string };
export type ItineraryLeg = { key:string; number:number; name:string; date:string; pickupTime:string; arrivalDate:string; arrivalTime:string; appointmentDate:string; appointmentTime:string; pickup:ItineraryAddress; dropoff:ItineraryAddress; miles:number|null; fareCents:number|null; requestedWaitMinutes:number|null; status:string; driver:string; vehicle:string; timezone:string };
export type PatientBooking = { id:string; reference:string; patient:string; date:string; type:string; service:string; status:string; timezone:string; provider:string; providerPhone:string; bookedBy:string; contactEmail:string; contactPhone:string; pickupOptions:string; mobility:string; totalCents:number|null; transportCents:number|null; waitChargeCents:number|null; billableWaitMinutes:number|null; approvedWaitMinutes:number|null; waitRateCents:number|null; waitUnitMinutes:number|null; waitMinimum:boolean|null; waitRateHour:number|null; requestedWaitMinutes:number|null; waitLocation:string; legs:ItineraryLeg[] };
export const text = (v:unknown) => typeof v==='string'?v:'';
const hhmm=(v:unknown)=>text(v).slice(0,5);
/** True when Schedule moved this leg away from the booking's own date or times. Rows without the booking's recorded values (older bookings) are never treated as moved. */
export function legRescheduled(row:LegRow|undefined):boolean{
 if(!row||row.retired_at||!row.booking_date)return false;
 return text(row.leg_date).slice(0,10)!==text(row.booking_date).slice(0,10)||hhmm(row.start_time)!==hhmm(row.booking_start)||hhmm(row.end_time)!==hhmm(row.booking_end);
}
const num = (v:unknown) => v!==null && v!==undefined && v!=='' && Number.isFinite(Number(v))?Number(v):null;
const moneyCents=(v:unknown)=>{const n=num(v);return n===null?null:Math.round(n*100);};
export const itineraryMoney=(n:number|null)=>n===null?NOT_RECORDED:(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
export const itineraryDate=(s:string)=>/^\d{4}-\d{2}-\d{2}/.test(s)?`${s.slice(5,7)}/${s.slice(8,10)}/${s.slice(0,4)}`:NOT_RECORDED;
export const itineraryTime=(s:string)=>{const m=/^(\d{2}):(\d{2})/.exec(s);if(!m)return NOT_RECORDED;const h=Number(m[1]);return `${h%12||12}:${m[2]} ${h>=12?'PM':'AM'}`;};
export const addressText=(a:ItineraryAddress)=>[a.street,a.unit,[a.city,a.state,a.zip].filter(Boolean).join(', '),a.code?`Code ${a.code}`:''].filter(Boolean).join(', ')||NOT_RECORDED;
function endpoint(r:Record<string,unknown>,prefix:string):ItineraryAddress {
 return {street:text(r[`${prefix}_address`]??r['address']),unit:text(r[`${prefix}_unit`]??r[`${prefix}_suite`]??r['suite']??r['unit']??(prefix==='pickup'?r['pickup_address_details']:null)),city:text(r[`${prefix}_city`]??r['city']),state:text(r[`${prefix}_state`]??r['state']),zip:text(r[`${prefix}_zip`]??r['zip']),code:text(r[`${prefix}_access_code`]??r[`${prefix}_building`]??r['building']??r['accessCode'])};
}
function localParts(v:unknown,zone:string):{date:string;time:string}{
 const s=text(v);if(!s)return {date:'',time:''};
 if(!zone)return {date:'',time:''};
 try {const p=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(s));const get=(k:string)=>p.find(x=>x.type===k)?.value??'';return {date:`${get('year')}-${get('month')}-${get('day')}`,time:`${get('hour')}:${get('minute')}`};}catch{return {date:'',time:''};}
}
/** Allowlisted facts of one confirmed quote snapshot; nothing else of the snapshot leaves the server. */
export type QuoteWait = { waitTerms?: unknown; waitMinutes?: unknown; savedUnit?: unknown };
export type WaitFacts = { chargeCents:number|null; billableMinutes:number|null; approvedMinutes:number|null; rateCents:number|null; unitMinutes:number|null; hourlyCents:number|null; minimum:boolean|null };
const UNKNOWN_WAIT:WaitFacts={chargeCents:null,billableMinutes:null,approvedMinutes:null,rateCents:null,unitMinutes:null,hourlyCents:null,minimum:null};
/** Wait facts of a confirmed invoice. Its lines are authoritative: no wait line means an explicit $0 wait; current provider defaults are never consulted. */
export function invoiceWaitFacts(lines:Record<string,unknown>[],quote:QuoteWait|null):WaitFacts {
 const waitLines=lines.filter(l=>/wait/i.test(text(l['label'])||text(l['kind'])));
 const charge=waitLines.reduce((s,l)=>s+(num(l['cents'])??moneyCents(l['amount'])??0),0);
 const terms=tripWaitTerms.safeParse(quote?.waitTerms);
 if(terms.success){const unit=WAIT_UNITS[terms.data.unit],rate=terms.data.rateCents;return {chargeCents:charge,billableMinutes:billedWaitMinutes(terms.data),approvedMinutes:terms.data.minutes,rateCents:rate,unitMinutes:unit,hourlyCents:rate===null?null:Math.round(rate*60/unit),minimum:terms.data.oneHourMinimum};}
 const approved=num(quote?.waitMinutes);
 if(!waitLines.length)return {...UNKNOWN_WAIT,chargeCents:0,billableMinutes:0,approvedMinutes:approved??0};
 const line=waitLines.length===1?waitLines[0]:undefined;const rate=num(line?.['rateCents']),quantity=num(line?.['quantity']);
 const unit=quote?.savedUnit==='minute'?1:quote?.savedUnit==='half_hour'?30:quote?.savedUnit==='hour'?60:null;
 return {chargeCents:charge,billableMinutes:unit!==null&&quantity!==null?quantity*unit:null,approvedMinutes:approved,rateCents:rate,unitMinutes:unit,hourlyCents:rate!==null&&unit!==null?Math.round(rate*60/unit):null,minimum:null};
}
export const waitRateText=(b:{waitRateCents:number|null;waitUnitMinutes:number|null})=>b.waitRateCents===null?NOT_RECORDED:`${itineraryMoney(b.waitRateCents)} ${b.waitUnitMinutes===null?'per billed unit':b.waitUnitMinutes===60?'per 1 hour':b.waitUnitMinutes===1?'per minute':`per ${b.waitUnitMinutes} minutes`}`;
/** Pure allowlist. Never calculates fares or uses schedule's invented duration fallback. */
export function patientBooking(r:Record<string,unknown>,rows:LegRow[]=[],invoice:Record<string,unknown>|null=null,quote:QuoteWait|null=null):PatientBooking {
 const stops=Array.isArray(r['additional_stops'])?r['additional_stops'] as Record<string,unknown>[]:[];
 const zone=text(r['pickup_timezone']);const asked=requestedWait(r);const pickup=endpoint(r,'pickup'),dropoff=endpoint(r,'dropoff');
 // A confirmed invoice is the only source of confirmed wait; without one, recorded trip lines are used and anything else stays unknown.
 const confirmed=Array.isArray(invoice?.['lines']);const legacyLines=!confirmed&&Array.isArray(r['cost_breakdown'])?r['cost_breakdown'] as Record<string,unknown>[]:null;
 const wait:WaitFacts=confirmed?invoiceWaitFacts(invoice!['lines'] as Record<string,unknown>[],quote):legacyLines?.some(l=>/wait/i.test(text(l['label'])||text(l['kind'])))?{...UNKNOWN_WAIT,chargeCents:invoiceWaitFacts(legacyLines,null).chargeCents,billableMinutes:num(r['wait_minutes'])}:{...UNKNOWN_WAIT,billableMinutes:num(r['wait_minutes'])};
 const waitCharge=wait.chargeCents;
 const total=num(invoice?.['totalCents'])??moneyCents(r['cost_total']);
 const transport=total!==null&&waitCharge!==null?total-waitCharge:null;
 const miles=Array.isArray(r['leg_miles'])?r['leg_miles']:[];const fares=Array.isArray(r['leg_fares_cents'])?r['leg_fares_cents']:[];
 const topologyId=text(r['trip_identity']??r['id']);
 const topology=bookingLegs({...r,id:topologyId,round_trip:r['round_trip']===true||r['trip_type']==='round_trip'},rows);
 const legs=topology.map((l,i):ItineraryLeg=>{
  const j=l.key.startsWith('stop-')?Number(l.key.slice(5)):-1;const stop=j>=0?stops[j]:undefined;
  const from=l.key==='return'?{...dropoff,unit:text(r['return_pickup_suite'])||dropoff.unit,code:text(r['return_pickup_building'])||dropoff.code}:j===0?dropoff:j>0?endpoint(stops[j-1]??{},''):pickup;
  const to=l.key==='return'?pickup:stop?endpoint(stop,''):dropoff;
  const date=l.date;const legRow=rows.find(x=>x.trip_id===topologyId&&x.leg_key===l.key&&!x.retired_at);
  // A leg rescheduled on Schedule no longer matches the booking's saved estimate, so its own recorded end is used and rolls past midnight when earlier than the pickup.
  const moved=legRescheduled(legRow);
  const arr=moved?{date:'',time:''}:localParts(l.key==='return'?r['return_dropoff_at']:j<0?r['estimated_dropoff_at']:stop?.['estimatedDropoffAt'],zone);
  const arrivalTime=moved?text(legRow?.end_time).slice(0,5):arr.time||text(l.key==='return'?r['return_dropoff_time']:j<0?r['estimated_dropoff_time']:stop?.['estimatedDropoffTime'])||text(legRow?.end_time);
  const appt=text(l.key==='outbound'?r['appointment_time']:stop?.['appointmentTime']);
  const assignment=(Array.isArray(r['patient_assignments'])?r['patient_assignments'] as Record<string,unknown>[]:[]).find(x=>x['key']===l.key);
  return {key:l.key,number:i+1,name:l.type==='round_trip'?(l.key==='outbound'?'Outbound':'Return'):l.type==='multi'?`Leg ${i+1}`:'One Way',date,pickupTime:l.start??'',arrivalDate:arr.date||(arrivalTime?legDropoffDate(date,l.start,arrivalTime)??date:''),arrivalTime,appointmentDate:appt?text(stop?.['appointmentDate'])||date:'',appointmentTime:appt,pickup:from,dropoff:to,miles:num(miles[i]),fareCents:num(fares[i]),requestedWaitMinutes:asked?.legKey===l.key?asked.minutes:null,status:legRow?.status??text(r['status']),driver:text(assignment?.['driver']),vehicle:text(assignment?.['vehicle']),timezone:zone};
 });
 return {id:text(r['id']),reference:text(r['display_id']??r['mfn_id']),patient:[text(r['patient_first_name']),text(r['patient_last_name'])].filter(Boolean).join(' '),date:text(r['pickup_date']),type:stops.length?'Multi Trip':r['round_trip']===true||r['trip_type']==='round_trip'?'Round Trip':'One Way',service:({ambulatory:'Ambulatory',wheelchair:'Wheelchair',gurney:'Stretcher'} as Record<string,string>)[text(r['transport_type'])]??text(r['transport_type']),status:text(r['status']),timezone:zone,provider:text(invoice?.['providerName']??r['provider_name']),providerPhone:text(invoice?.['providerPhone']??r['provider_phone']),bookedBy:text(r['trip_billing_first_name'])+' '+text(r['trip_billing_last_name']),contactEmail:text(r['trip_billing_email']),contactPhone:text(r['trip_billing_phone']),pickupOptions:text(r['service_level']).replaceAll('_',' '),mobility:r['needs_wheelchair']===true?'Wheelchair Required':text(r['mobility_notes']),totalCents:total,transportCents:transport,waitChargeCents:waitCharge,billableWaitMinutes:wait.billableMinutes,approvedWaitMinutes:wait.approvedMinutes,waitRateCents:wait.rateCents,waitUnitMinutes:wait.unitMinutes,waitMinimum:wait.minimum,waitRateHour:wait.hourlyCents===null?null:wait.hourlyCents/100,requestedWaitMinutes:asked?.minutes??null,waitLocation:asked?waitStopLabel(asked):'',legs};
}
export function upcomingBookings(bookings:PatientBooking[],now=new Date()):PatientBooking[]{return bookings.filter(b=>!['canceled','cancelled','declined'].includes(b.status.toLowerCase())&&b.legs.some(l=>{let today='';try{today=new Intl.DateTimeFormat('en-CA',{timeZone:l.timezone||'UTC',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}catch{return false;}return !['completed','canceled','cancelled'].includes(l.status.toLowerCase())&&(!l.date||l.date>=today);})).sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));}
/** Individually selected legs for a download: a partly selected booking keeps only those legs, priced from their own recorded fares; booking-level wait charges are not attributed to single legs. */
export const legSelectionKey=(b:PatientBooking,l:ItineraryLeg)=>`${b.id}:${l.key}`;
export function selectItineraryLegs(bookings:PatientBooking[],keys:readonly string[]):PatientBooking[]{const want=new Set(keys);return bookings.flatMap(b=>{const legs=b.legs.filter(l=>want.has(legSelectionKey(b,l)));if(!legs.length)return [];if(legs.length===b.legs.length)return [b];const fares=legs.some(l=>l.fareCents===null)?null:legs.reduce((s,l)=>s+(l.fareCents??0),0);return [{...b,legs,transportCents:fares,totalCents:b.waitChargeCents?null:fares,waitChargeCents:null,billableWaitMinutes:null}];});}
export function itinerarySelection(bookings:PatientBooking[],ids:readonly string[]){const wanted=new Set(ids);const rows=bookings.filter(b=>wanted.has(b.id));return {rows,count:rows.length,legs:rows.reduce((s,b)=>s+b.legs.length,0),totalCents:rows.some(b=>b.totalCents===null)?null:rows.reduce((s,b)=>s+(b.totalCents??0),0)};}
