import {describe,it,expect,vi} from 'vitest';
import {publicAudiusDownload,providers,searchAll} from '../src/providers';
describe('permiso público Audius',()=>{it('requiere autorización explícita',()=>{expect(publicAudiusDownload({})).toBe(false);expect(publicAudiusDownload({is_downloadable:true})).toBe(true);});it('rechaza restricciones',()=>{expect(publicAudiusDownload({is_downloadable:true,is_download_gated:true})).toBe(false);expect(publicAudiusDownload({is_downloadable:true,download_conditions:{purchase:{}}})).toBe(false);expect(publicAudiusDownload({is_downloadable:true,allowed_api_keys:['restricted']})).toBe(false);});});

describe('búsqueda principal exclusivamente local',()=>{
 it('no invoca Audius ni Jamendo aunque estén disponibles',async()=>{
  const local=providers.find(p=>p.id==='local')!,audius=providers.find(p=>p.id==='audius')!,jamendo=providers.find(p=>p.id==='jamendo')!;
  const a=vi.spyOn(local,'search').mockResolvedValue([]),b=vi.spyOn(audius,'search').mockResolvedValue([]),c=vi.spyOn(jamendo,'search').mockResolvedValue([]);
  try{for(const online of [true,false])expect(await searchAll('Elías Medina',new AbortController().signal,online)).toEqual({tracks:[],errors:[]});expect(a).toHaveBeenCalledTimes(2);expect(b).not.toHaveBeenCalled();expect(c).not.toHaveBeenCalled();}
  finally{a.mockRestore();b.mockRestore();c.mockRestore();}
 });
 it('cancela la consulta local sin bloquear',async()=>{
  const local=providers.find(p=>p.id==='local')!,a=vi.spyOn(local,'search').mockReturnValue(new Promise(()=>{}));
  try{const controller=new AbortController();const result=searchAll('QA',controller.signal,true);controller.abort();expect(await result).toEqual({tracks:[],errors:[]});}finally{a.mockRestore();}
 });
});
describe('búsqueda oficial Audius por entidades (red simulada)',()=>{
 it('consulta usuarios y su catálogo, y descarta el falso positivo',async()=>{
  const {searchAudius}=await import('../src/providers');
  const user={id:'artist1',name:'Elías Medina'};
  const raw={id:'song1',title:'Mi Soldadita',user,duration:157,is_streamable:true};
  const fetcher=vi.spyOn(globalThis,'fetch').mockImplementation(async(input)=>{
   const path=new URL(String(input)).pathname;
   const data=path.endsWith('/users/search')?[user]:path.endsWith('/users/artist1/tracks')?[raw]:path.endsWith('/tracks/search')?[{...raw,id:'wrong',title:'Umar Guzre Gi Imtehan Mein Kya | Jaun Elia',user:{name:'Tehzeeb'}}]:[];
   return new Response(JSON.stringify({data}),{status:200});
  });
  try{const result=await searchAudius('Elías Medina',new AbortController().signal,'artists');expect(result.map(t=>t.id)).toEqual(['audius:song1']);expect(fetcher.mock.calls.some(c=>String(c[0]).includes('/users/artist1/tracks'))).toBe(true);}finally{fetcher.mockRestore();}
 });
 it('recupera únicamente álbumes declarados y conserva resultados ante fallos secundarios',async()=>{
  const {searchAudius}=await import('../src/providers');
  const fetcher=vi.spyOn(globalThis,'fetch').mockImplementation(async(input)=>{
   const path=new URL(String(input)).pathname;
   if(path.endsWith('/tracks/search'))return new Response('',{status:503});
   const data=path.endsWith('/playlists/search')?[{id:'album1',playlist_name:'Corridos En Vivo',is_album:true},{id:'playlist1',playlist_name:'Corridos En Vivo',is_album:false}]:path.endsWith('/playlists/album1/tracks')?[{id:'song2',title:'Ejemplo',user:{name:'Artista'},duration:157,is_streamable:true}]:[];
   return new Response(JSON.stringify({data}),{status:200});
  });
  try{const warn=vi.fn();const result=await searchAudius('Corridos En Vivo',new AbortController().signal,'albums',warn);expect(result[0]?.album).toBe('Corridos En Vivo');expect(warn).toHaveBeenCalled();expect(fetcher.mock.calls.some(c=>String(c[0]).includes('/playlists/playlist1/tracks'))).toBe(false);}finally{fetcher.mockRestore();}
 });
 it('sin conexión no invoca proveedores remotos',async()=>{const local=providers.find(p=>p.id==='local')!,audius=providers.find(p=>p.id==='audius')!;const a=vi.spyOn(local,'search').mockResolvedValue([]),b=vi.spyOn(audius,'search').mockResolvedValue([]);try{await searchAll('Elias Medina',new AbortController().signal,false);expect(a).toHaveBeenCalled();expect(b).not.toHaveBeenCalled();}finally{a.mockRestore();b.mockRestore();}});
});
