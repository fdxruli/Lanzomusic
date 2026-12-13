import {describe,it,expect,vi} from 'vitest';
import {Innertube} from 'youtubei.js';
import {musicRelevant,parseMusicPage,musicalVersion} from '../src/youtube-catalog';
import {normalizeMusicItem,normalizeMusicRows,normalizeSuggestions,searchYoutubeCatalog} from '../server/youtube';
import {GET} from '../api/youtube-search';
const song=(id:string,title:string,artist:string)=>({id,item_type:'song',title,artists:[{name:artist}],duration:{seconds:157},album:{name:'Disco',id:'MPREb_album1'},thumbnails:[{url:'https://lh3.googleusercontent.com/art',width:300}]});
describe('InnerTube metadata (fixtures propias, no evidencia real)',()=>{
 it('normaliza créditos, duración, álbum y portada sin asumir permisos',()=>{
  const v=normalizeMusicItem(song('aaaaaaaaaaa','Mi Soldadita','Elías Medina'))!;
  expect(v).toMatchObject({id:'aaaaaaaaaaa',kind:'song',provider:'youtube',artists:['Elías Medina'],album:'Disco',duration:157,artwork:'https://lh3.googleusercontent.com/art'});
  expect(v).not.toHaveProperty('stream');expect(v).not.toHaveProperty('downloadable');
  expect(parseMusicPage({enabled:true,items:[v],suggestions:[],nextPageToken:null}).items[0]).toEqual(v);
 });
 it('evita falsos positivos, conserva versiones y separa videos',()=>{
  const rows=[song('aaaaaaaaaaa','Mi Soldadita','Elías Medina'),song('bbbbbbbbbbb','Ganwai Kis Ki Tamanna Mein Zindagi Meine | Jaun Elia','Tehzeeb'),song('ccccccccccc','Umar Guzre Gi Imtehan Mein Kya | Jaun Elia','Tehzeeb'),song('ddddddddddd','Mi Soldadita - En Vivo','Elías Medina')];
  for(const q of ['Elias Medina','Elías Medina','Elías Medina Mi Soldadita','Elías Mednia'])expect(normalizeMusicRows(rows,q,'song').map(v=>v.id)).toEqual(['aaaaaaaaaaa','ddddddddddd']);
  expect(musicalVersion('Mi Soldadita - En Vivo')).toBe('live');expect(musicalVersion('Mi Soldadita (Remix)')).toBe('remix');
  const video=normalizeMusicItem({id:'eeeeeeeeeee',item_type:'video',title:'Mi Soldadita',authors:[{name:'Canal'}]})!;
  expect(video).toMatchObject({kind:'video',artists:[],channel:'Canal',duration:null});
 });
 it('distingue artista, álbum, podcast y sugerencias',()=>{
  const artist=normalizeMusicItem({id:'UC_artist_01',item_type:'artist',name:'Elías Medina'})!;
  const album=normalizeMusicItem({id:'MPREb_album1',item_type:'album',title:'Disco',author:{name:'Elías Medina'}})!;
  expect(musicRelevant(artist,'Elias Medina','artist')).toBe(true);expect(musicRelevant(album,'Disco','album')).toBe(true);expect(musicRelevant(artist,'Elias Medina','song')).toBe(false);
  expect(normalizeMusicItem({id:'aaaaaaaaaaa',item_type:'podcast_show',title:'Podcast'})).toBeUndefined();
  expect(normalizeSuggestions([{contents:[{suggestion:'Elias Medina'},{suggestion:'Elías Medina Mi Soldadita'},{suggestion:'Elias Medina Mi Soldadita'}]}],'Elías Medina')).toEqual(['Elías Medina Mi Soldadita']);
 });
 it('utiliza filtros musicales y continuación de un solo uso, no repite una consulta rechazada',async()=>{
  const old=process.env.INNERTUBE_ACCESS_AUTHORIZED;process.env.INNERTUBE_ACCESS_AUTHORIZED='1';
  const continuation=vi.fn(async()=>({contents:{contents:[song('bbbbbbbbbbb','No Discutamos','Elías Medina')]},has_continuation:false}));
  const search=vi.fn(async()=>({contents:[{contents:[song('aaaaaaaaaaa','Mi Soldadita','Elías Medina')]}],has_continuation:true,getContinuation:continuation}));
  const create=vi.spyOn(Innertube,'create').mockResolvedValue({music:{search}} as unknown as Awaited<ReturnType<typeof Innertube.create>>);
  try{
   const signal=new AbortController().signal;
   const first=await searchYoutubeCatalog('Elías Medina','song',null,signal);
   expect(search).toHaveBeenCalledWith('Elías Medina',{type:'song'});
   expect(create).toHaveBeenCalledWith(expect.objectContaining({lang:'es',location:'MX',retrieve_player:false}));
   expect(first.items.map(v=>v.id)).toEqual(['aaaaaaaaaaa']);expect(first.nextPageToken).not.toBeNull();
   const next=await searchYoutubeCatalog('Elías Medina','song',first.nextPageToken,signal);
   expect(next.items.map(v=>v.id)).toEqual(['bbbbbbbbbbb']);expect(continuation).toHaveBeenCalledTimes(1);
   await expect(searchYoutubeCatalog('Elías Medina','song',first.nextPageToken,signal)).rejects.toMatchObject({status:410,code:'CURSOR_EXPIRED'});
   search.mockRejectedValueOnce(Error('Request failed with status code 403'));
   await expect(searchYoutubeCatalog('otra consulta','song',null,signal)).rejects.toMatchObject({code:'ACCESS_BLOCKED'});
   expect(search).toHaveBeenCalledTimes(2);
  }finally{create.mockRestore();if(old===undefined)delete process.env.INNERTUBE_ACCESS_AUTHORIZED;else process.env.INNERTUBE_ACCESS_AUTHORIZED=old;}
 });
 it('sin autorización acreditada no inicia sesión ni consume red',async()=>{
  const old=process.env.INNERTUBE_ACCESS_AUTHORIZED;process.env.INNERTUBE_ACCESS_AUTHORIZED='0';
  const fetcher=vi.spyOn(globalThis,'fetch').mockRejectedValue(Error('no network'));
  try{const r=await searchYoutubeCatalog('Elías Medina','song',null,new AbortController().signal);expect(r.reason).toBe('ACCESS_NOT_AUTHORIZED');expect(fetcher).not.toHaveBeenCalled();
   const response=await GET(new Request('https://example.test/api/youtube-search?q=Elias'));expect(await response.json()).toMatchObject({enabled:false,reason:'ACCESS_NOT_AUTHORIZED'});expect((await GET(new Request('https://example.test/api/youtube-search?q=Elias',{headers:{'sec-fetch-site':'cross-site'}}))).status).toBe(403);
  }finally{fetcher.mockRestore();if(old===undefined)delete process.env.INNERTUBE_ACCESS_AUTHORIZED;else process.env.INNERTUBE_ACCESS_AUTHORIZED=old;}
 });
});
