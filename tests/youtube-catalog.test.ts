import {describe,it,expect,vi} from 'vitest';
import {durationSeconds,parseYoutubePage} from '../src/youtube-catalog';
import {searchYoutubeCatalog} from '../server/youtube';
import {GET} from '../api/youtube-search';
const ids=['aaaaaaaaaaa','bbbbbbbbbbb','ccccccccccc'];
const details=(id:string,title:string,channelTitle:string,embeddable=true)=>({id,snippet:{title,channelTitle,categoryId:'10',liveBroadcastContent:'none',thumbnails:{high:{url:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'}}},status:{embeddable,privacyStatus:'public'},contentDetails:{duration:'PT2M37S'}});
describe('YouTube Data API (simulación, no evidencia de cobertura)',()=>{
 it('normaliza duración y no inventa metadatos',()=>{expect(durationSeconds('PT1H2M3S')).toBe(3723);expect(durationSeconds('PT0S')).toBeNull();expect(durationSeconds('bad')).toBeNull();});
 it('consulta endpoints oficiales, filtra falsos positivos y no integrables, conserva paginación y metadatos',async()=>{
  const mocked=vi.fn(async(input:URL|RequestInfo)=>{const u=new URL(String(input));expect(u.hostname).toBe('www.googleapis.com');expect(u.searchParams.get('key')).toBe('test-only');if(u.pathname.endsWith('/search')){expect(u.searchParams.get('videoEmbeddable')).toBe('true');expect(u.searchParams.get('pageToken')).toBe('page1');return Response.json({items:ids.map(videoId=>({id:{videoId}})),nextPageToken:'page2'});}expect(u.searchParams.get('id')).toBe(ids.join(','));return Response.json({items:[details(ids[1],'Ganwai Kis Ki Tamanna Mein Zindagi Meine | Jaun Elia','Tehzeeb'),details(ids[0],'Mi Soldadita','Elías Medina'),details(ids[2],'Mi Soldadita','Elías Medina',false)]});});
  const page=await searchYoutubeCatalog('Elías Medina','page1','test-only',new AbortController().signal,mocked);
  expect(page.nextPageToken).toBe('page2');expect(page.items).toEqual([{id:ids[0],provider:'youtube',title:'Mi Soldadita',channel:'Elías Medina',artist:null,album:null,duration:157,artwork:'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg'}]);expect(mocked).toHaveBeenCalledTimes(2);
  expect(parseYoutubePage(page)).toEqual(page);
 });
 it('deshabilita sin clave sin consumir red; distingue cuota de catálogo vacío',async()=>{
  const mocked=vi.fn(async()=>Response.json({error:{errors:[{reason:'quotaExceeded'}]}},{status:403}));
  expect(await searchYoutubeCatalog('Elías Medina',null,'',new AbortController().signal,mocked)).toEqual({enabled:false,items:[],nextPageToken:null});expect(mocked).not.toHaveBeenCalled();
  await expect(searchYoutubeCatalog('Elías Medina',null,'test-only',new AbortController().signal,mocked)).rejects.toMatchObject({status:429});
 });
 it('propaga cancelación y no consulta detalles después de abortar',async()=>{
  const c=new AbortController();
  const mocked=vi.fn(async(_input:URL|RequestInfo,init?:RequestInit)=>{
   expect(init?.signal).toBe(c.signal);
   c.abort();
   throw c.signal.reason;
  });
  await expect(searchYoutubeCatalog('Elías Medina',null,'test-only',c.signal,mocked)).rejects.toMatchObject({name:'AbortError'});
  expect(mocked).toHaveBeenCalledTimes(1);
 });
 it('ruta inactiva por defecto y rechazo de origen cruzado',async()=>{
  const previous=process.env.YOUTUBE_SEARCH_ENABLED;process.env.YOUTUBE_SEARCH_ENABLED='0';
  try{const r=await GET(new Request('https://example.test/api/youtube-search?q=Elias'));expect(await r.json()).toEqual({enabled:false,items:[],nextPageToken:null});expect(r.headers.get('cache-control')).toBe('no-store');expect((await GET(new Request('https://example.test/api/youtube-search?q=Elias',{headers:{'sec-fetch-site':'cross-site'}}))).status).toBe(403);}finally{if(previous===undefined)delete process.env.YOUTUBE_SEARCH_ENABLED;else process.env.YOUTUBE_SEARCH_ENABLED=previous;}
 });
});
