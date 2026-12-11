export type RateReadState='pending'|'error'|'ready';
export type RateState={allowed:boolean;read:RateReadState;enabled:boolean;loadedEnabled:boolean};
/** Rate writes happen only for authorized managers whose existing rate loaded (or a new payer); otherwise the stored rate stays untouched. */
export function shouldWriteRate(s:RateState,hasExisting:boolean){
 if(!s.allowed)return false;
 if(hasExisting&&s.read!=='ready')return false;
 return s.enabled||s.loadedEnabled;
}
export async function submitPayer(o:{savedId?:string;payload:any;rate:RateState;overrides:()=>unknown;update:(d:any)=>Promise<any>;create:(d:any)=>Promise<any>;saveRate:(d:any)=>Promise<unknown>;remember:(id:string)=>void}){
 const r=o.savedId?await o.update({data:{...o.payload,id:o.savedId}}):await o.create({data:o.payload});
 if(r&&'error'in r)throw new Error(r.error);
 const id=o.savedId??(r&&typeof r.id==='string'?r.id:null);
 if(id)o.remember(id);
 if(id&&shouldWriteRate(o.rate,!!o.savedId))await o.saveRate({data:{payerId:id,enabled:o.rate.enabled,overrides:o.overrides()}});
 return {id,rateSkipped:o.rate.allowed&&!!o.savedId&&o.rate.read!=='ready'};
}
