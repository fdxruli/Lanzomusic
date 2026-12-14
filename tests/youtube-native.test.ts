import {afterEach,describe,expect,it,vi} from 'vitest';
import {authorizedYoutubeTrack,clearYoutubeAuthorizations,invalidateYoutubeAudio,resolveAuthorizedYoutube,setYoutubeAuthorizations} from '../src/youtube-native';
import type {MusicResult} from '../src/youtube-catalog';

const video={id:'azI6hwG-bzY',title:'Synthetic recording',artist:'Fixture artist',album:'Fixture album',duration:6};
const result:MusicResult={id:video.id,provider:'youtube',kind:'song',title:'Catalog title',artists:['Catalog artist'],album:'Catalog album',albumId:null,duration:6,version:'',channel:null};
const response=(body:object,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const media=(url=`https://rr1---fixture.googlevideo.com/videoplayback?expire=${Math.floor(Date.now()/1000)+300}&id=synthetic`)=>({videoId:video.id,url,format:'m4a',formatId:'140',expiresAt:Number(new URL(url).searchParams.get('expire')),ttlMs:60000,version:'2026.12.12'});
const signal=()=>new AbortController().signal;

afterEach(()=>{clearYoutubeAuthorizations();vi.unstubAllGlobals();vi.restoreAllMocks();});

describe('YouTube nativo con registro de autorización',()=>{
 it('asocia exclusivamente por videoId y usa metadatos del registro',()=>{
  setYoutubeAuthorizations([video]);
  expect(authorizedYoutubeTrack(result)).toMatchObject({id:'youtube:'+video.id,source:'youtube',remoteId:video.id,title:video.title,artist:video.artist,album:video.album,duration:6,downloadable:false});
  expect(authorizedYoutubeTrack({...result,id:'bbbbbbbbbbb'})).toBeUndefined();
  expect(authorizedYoutubeTrack({...result,kind:'artist'})).toBeUndefined();
 });

 it('permite resultados sin registro únicamente en modo personal y se revoca al desconectar',async()=>{
  expect(authorizedYoutubeTrack(result)).toBeUndefined();
  setYoutubeAuthorizations([],true);
  const track=authorizedYoutubeTrack(result)!;
  expect(track).toMatchObject({remoteId:result.id,title:result.title,artist:'Catalog artist',downloadable:false});
  expect(authorizedYoutubeTrack({...result,kind:'album'})).toBeUndefined();
  expect(authorizedYoutubeTrack({...result,id:'invalid'})).toBeUndefined();
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response(media())));
  await expect(resolveAuthorizedYoutube(track,signal())).resolves.toContain('googlevideo.com/videoplayback');
  clearYoutubeAuthorizations();
  await expect(resolveAuthorizedYoutube(track,signal())).rejects.toThrow('no registrado');
 });

 it('resuelve solo AAC/M4A en googlevideo y mantiene la URL en caché temporal de memoria',async()=>{
  setYoutubeAuthorizations([video]);const track=authorizedYoutubeTrack(result)!;
  const fn=vi.fn().mockResolvedValueOnce(response(media())).mockResolvedValueOnce(response(media('https://evil.example/audio.m4a')));
  vi.stubGlobal('fetch',fn);
  const url=await resolveAuthorizedYoutube(track,signal());
  expect(url).toContain('googlevideo.com/videoplayback');
  expect(fn).toHaveBeenCalledWith('/api/authorized-resolver',expect.objectContaining({body:JSON.stringify({youtubeId:video.id})}));
  expect(await resolveAuthorizedYoutube(track,signal())).toBe(url);expect(fn).toHaveBeenCalledTimes(1);
  invalidateYoutubeAudio(video.id);await expect(resolveAuthorizedYoutube(track,signal())).rejects.toThrow('no aprobado');
 });

 it('rechaza videos ausentes, recursos vencidos y solicitudes canceladas',async()=>{
  setYoutubeAuthorizations([video]);const track=authorizedYoutubeTrack(result)!;
  const expired=`https://rr1---fixture.googlevideo.com/videoplayback?expire=${Math.floor(Date.now()/1000)-10}`;
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(response(media(expired))));
  await expect(resolveAuthorizedYoutube(track,signal())).rejects.toThrow('no aprobado');
  clearYoutubeAuthorizations();await expect(resolveAuthorizedYoutube(track,signal())).rejects.toThrow('no registrado');
  const c=new AbortController();c.abort();await expect(resolveAuthorizedYoutube(track,c.signal)).rejects.toThrow();
 });

 it('descarta metadatos de autorización inválidos y borra el registro al desconectar',()=>{
  expect(()=>setYoutubeAuthorizations([{...video,id:'not-a-video-id'}])).toThrow('no es válido');
  setYoutubeAuthorizations([video]);expect(authorizedYoutubeTrack(result)).toBeDefined();
  clearYoutubeAuthorizations();expect(authorizedYoutubeTrack(result)).toBeUndefined();
 });

 it('descarta una respuesta tardía cuando el registro se revoca durante la resolución',async()=>{
  setYoutubeAuthorizations([video]);const track=authorizedYoutubeTrack(result)!;
  let complete!:(response:Response)=>void;
  vi.stubGlobal('fetch',vi.fn(()=>new Promise<Response>(resolve=>{complete=resolve;})));
  const pending=resolveAuthorizedYoutube(track,signal());
  clearYoutubeAuthorizations();complete(response(media()));
  await expect(pending).rejects.toThrow('se revocó durante la resolución');
 });
});
