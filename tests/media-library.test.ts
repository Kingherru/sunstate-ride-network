import {expect,it} from 'vitest';
import {filterMedia,mediaStatus,mediaInput,type MediaRow} from '../src/lib/media-library-rules';
const rows:MediaRow[]=[{id:'1',name:'Identification.pdf',type:'application/pdf',category:'Driver Identification',uploadedAt:'2026-12-12',expiresOn:null,source:'driver'},{id:'2',name:'Van.png',type:'image/png',category:'Fleet',uploadedAt:'2026-12-12',expiresOn:'2026-12-11',source:'library'}];
it('initial all-files selection includes both documents and images',()=>expect(filterMedia(rows,'all','all','')).toHaveLength(2));
it('Documents and Images filter the same reference list without copying files',()=>{expect(filterMedia(rows,'documents','all','').map(r=>r.id)).toEqual(['1']);expect(filterMedia(rows,'images','all','').map(r=>r.id)).toEqual(['2']);});
it('category and search intersect',()=>{expect(filterMedia(rows,'all','Fleet','van').map(r=>r.id)).toEqual(['2']);expect(filterMedia(rows,'all','Fleet','Identification')).toEqual([]);});
it('expiration is optional and current through its date',()=>{expect(mediaStatus(null,'2026-12-12')).toBe('No expiration');expect(mediaStatus('2026-12-12','2026-12-12')).toBe('Good');expect(mediaStatus('2026-12-11','2026-12-12')).toBe('Expired');});
it('upload metadata rejects a non-provider identifier and invalid category',()=>{expect(mediaInput.safeParse({workspaceId:'customer',category:'General'}).success).toBe(false);expect(mediaInput.safeParse({workspaceId:'00000000-0000-4000-8000-000000000001',category:'Patients'}).success).toBe(false);});
