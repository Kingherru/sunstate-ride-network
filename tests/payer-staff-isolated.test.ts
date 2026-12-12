import {PGlite} from '@electric-sql/pglite';
import {it,expect} from 'vitest';
import {submitPayer} from '../src/lib/payer-save-flow';
it('existing staff payer submit persists contact readback in an ephemeral database without a rate write',async()=>{
 const db=new PGlite();try{await db.exec("CREATE TABLE payers(id text PRIMARY KEY,name text,phone text,notes text);INSERT INTO payers VALUES('synthetic-payer','Before','1','old')");let rateCalls=0;
 await submitPayer({savedId:'synthetic-payer',payload:{name:'After',phone:'5555555555',notes:'Staff saved'},rate:{allowed:false,read:'pending',enabled:false,loadedEnabled:false},overrides:()=>{throw Error('Rates must not be read');},update:async({data})=>{await db.query('UPDATE payers SET name=$2,phone=$3,notes=$4 WHERE id=$1',[data.id,data.name,data.phone,data.notes]);return {ok:true};},create:async()=>{throw Error('Must not insert');},saveRate:async()=>{rateCalls++;},remember:()=>{}});
 expect((await db.query('SELECT * FROM payers')).rows).toEqual([{id:'synthetic-payer',name:'After',phone:'5555555555',notes:'Staff saved'}]);expect(rateCalls).toBe(0);
 }finally{await db.close();}
});
