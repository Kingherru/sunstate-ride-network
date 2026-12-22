import {useEffect,useState} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {usePortalQuery} from './preview-data';
import {readPayerSpecialRate,payerRateAccess} from '@/lib/payer-special-rate.functions';
import {CUSTOMER_SERVICES} from '@/lib/provider-customer-pricing';
import {SPECIAL_FIELDS,specialOverrides} from '@/lib/payer-special-rate';
import type {RateState} from '@/lib/payer-save-flow';
export function usePayerSpecialRate(payerId?:string){
 const access=useServerFn(payerRateAccess),read=useServerFn(readPayerSpecialRate);
 const a=usePortalQuery({queryKey:['payer-rate-access',payerId??'new'],queryFn:()=>access({data:payerId?{payerId}:{}})});
 const allowed=!!a.data&&!Array.isArray(a.data)&&(a.data as any).allowed===true;
 // Privileged rate read runs only after the capability check grants it.
 const q=usePortalQuery({queryKey:['payer-special-rate',payerId],queryFn:()=>read({data:{payerId:payerId??''}}),enabled:!!payerId&&allowed});
 const [enabled,setEnabled]=useState(false),[values,setValues]=useState<Record<string,Record<string,string>>>({});
 useEffect(()=>{if(q.data&&!Array.isArray(q.data)){setEnabled(q.data.enabled);setValues(Object.fromEntries((['ambulatory','wheelchair','stretcher','medical_delivery'] as const).map(service=>[service,Object.fromEntries(SPECIAL_FIELDS.map(k=>[k,String(q.data.rates[service][k]/100)]))])));}},[q.data]);
 const overrides=()=>specialOverrides.parse(Object.fromEntries(Object.keys(CUSTOMER_SERVICES).map(service=>[service,Object.fromEntries(SPECIAL_FIELDS.map(k=>[k,values[service]?.[k]?.trim()?Math.round(Number(values[service]?.[k])*100):null]))])));
 const readState=!payerId?'ready':q.isError?'error':q.data&&!Array.isArray(q.data)?'ready':'pending';
 const busy=!!payerId&&readState!=='ready';
 const field=allowed?<section className="sm:col-span-2 space-y-3"><label className="flex items-center gap-2 ds-label"><input type="checkbox" checked={enabled} disabled={busy} onChange={e=>setEnabled(e.target.checked)}/>Use a special rate for this payer</label>{q.isError&&<p role="alert" className="ds-support">Special rate could not load. Other payer details still save; the existing rate stays unchanged.</p>}{enabled&&<><p className="ds-support">Blank uses the provider default; 0 is a free amount. Changes apply only to new quotes. Issued invoices and explicit prices are unchanged.</p><div className="grid gap-3 sm:grid-cols-2">{Object.entries(CUSTOMER_SERVICES).map(([service,label])=><fieldset key={service} className="space-y-2"><legend className="ds-label">{label}</legend>{SPECIAL_FIELDS.map(k=><label key={k} className="flex flex-col gap-1 ds-support">{k.replace('_cents','').replaceAll('_',' ')} ($)<input className="portal-input" type="number" min="0" step=".01" value={values[service]?.[k]??''} onChange={e=>setValues(v=>({...v,[service]:{...v[service],[k]:e.target.value}}))}/></label>)}</fieldset>)}</div></>}</section>:null;
 const state:RateState={allowed,read:readState,enabled,loadedEnabled:(q.data as any)?.enabled===true};
 return {overrides,field,state};
}
