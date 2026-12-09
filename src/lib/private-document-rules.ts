export const PRIVATE_DOCUMENT_LIMIT=10*1024*1024;
export const PRIVATE_DOCUMENT_TYPES=['application/pdf','image/png','image/jpeg','image/webp'] as const;
export function validatePrivateDocument(type:string,bytes:Uint8Array){
 if(!bytes.length||bytes.length>PRIVATE_DOCUMENT_LIMIT)throw new Error('Files must be nonempty and 10 MB or smaller.');
 const ascii=(start:number,end:number)=>String.fromCharCode(...bytes.slice(start,end));
 const valid=type==='application/pdf'?ascii(0,5)==='%PDF-':type==='image/png'?bytes[0]===137&&ascii(1,4)==='PNG':type==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:type==='image/webp'?ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP':false;
 if(!valid)throw new Error('Use a valid PDF, PNG, JPEG or WebP file.');
}
export function dropboxDocumentPath(workspaceId:string,driverId:string,storagePath:string){
 if(!/^[a-f0-9-]{36}$/i.test(workspaceId)||!storagePath.startsWith(`${driverId}/dropbox-`)||!/^[-a-zA-Z0-9_./]+$/.test(storagePath)||storagePath.includes('..')||storagePath.split('/').length!==2)throw new Error('Document unavailable.');
 return `/providers/${workspaceId}/driver-employee-docs/${storagePath}`;
}
