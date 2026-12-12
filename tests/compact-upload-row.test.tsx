import React from 'react';
import {act,create,type ReactTestRenderer} from 'react-test-renderer';
import {expect,it,vi} from 'vitest';
vi.mock('../src/components/ds/controls',()=>({DsButton:({children,...p}:any)=><button {...p}>{children}</button>}));
vi.mock('../src/components/ui/dialog',()=>({Dialog:({open,children}:any)=>open?children:null,DialogContent:({children}:any)=><section>{children}</section>,DialogTitle:({children}:any)=><h2>{children}</h2>,DialogDescription:({children}:any)=><p>{children}</p>}));
vi.mock('sonner',()=>({toast:{error:vi.fn()}}));
import {CompactUploadRow} from '../src/components/portal/CompactUploadRow';
const file=(name:string)=>new File(['%PDF-1.4\nsynthetic'],name,{type:'application/pdf'});
function buttons(root:ReactTestRenderer){return root.root.findAllByType('button');}
function named(root:ReactTestRenderer,name:string){const b=buttons(root).find(x=>x.children.join('')===name);if(!b)throw Error(`Missing ${name}`);return b;}
it('closed row uploads, opens, replaces with retry, and cancel/confirm delete restores Upload',async()=>{
 (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;let renderer:ReactTestRenderer;let name:string|null=null,opened=0,deleted=0,fail=true;
 const upload=vi.fn(async(f:File)=>{if(f.name==='replacement.pdf'&&fail){fail=false;throw Error('synthetic save failure');}name=f.name;});
 const props=()=>({label:'Driver’s license',fileName:name,onOpen:async()=>{opened++;},onUpload:upload,onDelete:async()=>{deleted++;name=null;}});
 await act(async()=>{renderer=create(<CompactUploadRow {...props()}/>);});
 named(renderer!,'Upload');await act(async()=>{renderer!.root.findByType('input').props.onChange({target:{files:[file('license.pdf')]}});});
 await act(async()=>renderer!.update(<CompactUploadRow {...props()}/>));expect(name).toBe('license.pdf');
 await act(async()=>{await named(renderer!,'license.pdf').props.onClick();});expect(opened).toBe(1);
 await act(async()=>{named(renderer!,'Edit').props.onClick();});named(renderer!,'Replace file');named(renderer!,'Delete');
 await act(async()=>{named(renderer!,'Delete').props.onClick();});await act(async()=>{named(renderer!,'Cancel').props.onClick();});expect(deleted).toBe(0);
 await act(async()=>{renderer!.root.findByType('input').props.onChange({target:{files:[file('replacement.pdf')]}});});expect(name).toBe('license.pdf');named(renderer!,'Replace file');
 await act(async()=>{renderer!.root.findByType('input').props.onChange({target:{files:[file('replacement.pdf')]}});});await act(async()=>renderer!.update(<CompactUploadRow {...props()}/>));expect(name).toBe('replacement.pdf');expect(upload).toHaveBeenCalledTimes(3);
 await act(async()=>{named(renderer!,'Edit').props.onClick();});await act(async()=>{named(renderer!,'Delete').props.onClick();});await act(async()=>{await named(renderer!,'Confirm delete').props.onClick();});await act(async()=>renderer!.update(<CompactUploadRow {...props()}/>));expect(deleted).toBe(1);named(renderer!,'Upload');
 await act(async()=>renderer!.unmount());
});
