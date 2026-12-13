import {describe,it,expect,vi} from 'vitest';
import {publicAudiusDownload,providers,searchAll} from '../src/providers';
describe('permiso público Audius',()=>{it('requiere autorización explícita',()=>{expect(publicAudiusDownload({})).toBe(false);expect(publicAudiusDownload({is_downloadable:true})).toBe(true);});it('rechaza restricciones',()=>{expect(publicAudiusDownload({is_downloadable:true,is_download_gated:true})).toBe(false);expect(publicAudiusDownload({is_downloadable:true,download_conditions:{purchase:{}}})).toBe(false);expect(publicAudiusDownload({is_downloadable:true,allowed_api_keys:['restricted']})).toBe(false);});});

describe('búsqueda federada (adaptadores simulados)',()=>{
 it('publica resultado local antes de que termine el proveedor remoto y aísla su error',async()=>{
  const local=providers.find(p=>p.id==='local')!,audius=providers.find(p=>p.id==='audius')!;
  const t={id:'local:qa',source:'local' as const,remoteId:'qa',title:'QA',artist:'QA',album:'',duration:1,full:true,downloadable:false};
  let fail!:(e:Error)=>void;const pending=new Promise<never>((_,reject)=>{fail=reject;});
  const a=vi.spyOn(local,'search').mockResolvedValue([t]),b=vi.spyOn(audius,'search').mockReturnValue(pending);
  try{const cb=vi.fn();const request=searchAll('QA',new AbortController().signal,true,cb);
   await vi.waitFor(()=>expect(cb).toHaveBeenCalledWith({tracks:[t],errors:[]}));
   fail(new Error('proveedor no disponible'));const result=await request;expect(result.tracks).toEqual([t]);expect(result.errors).toEqual(['audius: proveedor no disponible']);
  }finally{a.mockRestore();b.mockRestore();}
 });
 it('cancela una consulta incluso si el adaptador ignora la señal',async()=>{
  const local=providers.find(p=>p.id==='local')!,audius=providers.find(p=>p.id==='audius')!;
  const a=vi.spyOn(local,'search').mockResolvedValue([]),b=vi.spyOn(audius,'search').mockReturnValue(new Promise(()=>{}));
  try{const controller=new AbortController();const result=searchAll('QA',controller.signal,true);controller.abort();expect(await result).toEqual({tracks:[],errors:[]});}finally{a.mockRestore();b.mockRestore();}
 });
});
