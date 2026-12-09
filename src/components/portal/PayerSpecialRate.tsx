import {useEffect,useState} from 'react';
import {useServerFn} from '@tanstack/react-start';
import {usePortalQuery} from './preview-data';
import {readPayerSpecialRate} from '@/lib/payer-special-rate.functions';
import {CUSTOMER_SERVICES} from '@/lib/provider-customer-pricing';
import {SPECIAL_FIELDS,specialOverrides} from '@/lib/payer-special-rate';
export function usePayerSpecialRate(payerId?:string){
 const read=useServerFn(readPayerSpecialRate);const q=usePortalQuery({queryKey:['payer-special-rate',payerId],queryFn:()=>read({data:{payerId:payerId??''}}),enabled:!!payerId});
 const [enabled,setEnabled]=useState(false),[values,setValues]=useState<Record<string,Record<string,string>>>({});
 useEffect(()=>{if(q.data&&!Array.isArray(q.data)){setEnabled(q.data.enabled);setValues(Object.fromEntries(Object.entries(q.data.rates).map(([service,r])=>[service,Object.fromEntries(SPECIAL_FIELDS.map(k=>[k,String(r[k]/100)]))])));}},[q.data]);
 const overrides=()=>specialOverrides.parse(Object.fromEntries(Object.keys(CUSTOMER_SERVICES).map(service=>[service,Object.fromEntries(SPECIAL_FIELDS.map(k=>[k,values[service]?.[k]?.trim()?Math.round(Number(values[service]?.[k])*100):null]))])));
 const field=<section className="sm:col-span-2 space-y-3"><label className="flex items-center gap-2 ds-label"><input type="checkbox" checked={enabled} disabled={!!payerId&&(q.isLoading||q.isError)} onChange={e=>setEnabled(e.target.checked)}/>Use a special rate for this payer</label>{q.isError&&<p role="alert" className="ds-support">Special rate could not load. Do not save rate changes until it is available.</p>}{enabled&&<><p className="ds-support">Blank uses the provider default; 0 is a free amount. Changes apply only to new quotes. Issued invoices and explicit prices are unchanged.</p><div className="grid gap-3 sm:grid-cols-2">{Object.entries(CUSTOMER_SERVICES).map(([service,label])=><fieldset key={service} className="space-y-2"><legend className="ds-label">{label}</legend>{SPECIAL_FIELDS.map(k=><label key={k} className="flex flex-col gap-1 ds-support">{k.replace('_cents','').replaceAll('_',' ')} ($)<input className="portal-input" type="number" min="0" step=".01" value={values[service]?.[k]??''} onChange={e=>setValues(v=>({...v,[service]:{...v[service],[k]:e.target.value}}))}/></label>)}</fieldset>)}</div></>}</section>;
 return {enabled,overrides,field,needsSave:enabled||q.data?.enabled===true,blocked:!!payerId&&(q.isLoading||q.isError)};
}
