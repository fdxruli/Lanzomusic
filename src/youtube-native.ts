import {clean,matches,record,type SearchMode,type Track} from './model';
import {validVideoId,type MusicResult} from './youtube-catalog';

export interface AuthorizedYoutubeVideo {
 id:string;title:string;artist:string;album:string;duration:number;
}

const sources=new Map<string,AuthorizedYoutubeVideo>();
const cache=new Map<string,{url:string;deadline:number}>();
const registryError='El registro local de videos autorizados no es válido.';
let authorizationRevision=0;

function parseSource(value:unknown):AuthorizedYoutubeVideo|undefined{
 const r=record(value),id=r.id,title=clean(r.title),artist=clean(r.artist),album=clean(r.album),duration=r.duration;
 if(Object.keys(r).some(key=>!['id','title','artist','album','duration'].includes(key))||
    !validVideoId(id)||!title||!artist||typeof r.album!=='string'||
    typeof duration!=='number'||!Number.isSafeInteger(duration)||duration<=0||duration>86400)return;
 return {id,title,artist,album,duration};
}

export function setYoutubeAuthorizations(values:unknown){
 if(!Array.isArray(values)||values.length>100)throw Error(registryError);
 const next=new Map<string,AuthorizedYoutubeVideo>();
 for(const value of values){const source=parseSource(value);if(!source||next.has(source.id))throw Error(registryError);next.set(source.id,source);}
 authorizationRevision++;sources.clear();cache.clear();for(const [id,source] of next)sources.set(id,source);
}

export function clearYoutubeAuthorizations(){authorizationRevision++;sources.clear();cache.clear();}
export const youtubeAuthorizations=()=>[...sources.values()];
export const youtubeAuthorization=(id:string)=>sources.get(id);

function makeTrack(source:AuthorizedYoutubeVideo,artwork?:string):Track{
 return {id:'youtube:'+source.id,remoteId:source.id,source:'youtube',title:source.title,artist:source.artist,album:source.album,duration:source.duration,artwork,full:true,downloadable:false};
}

export function authorizedYoutubeTrack(result:MusicResult):Track|undefined{
 if(result.kind!=='song'&&result.kind!=='video')return;
 const source=sources.get(result.id);return source?makeTrack(source,result.artwork):undefined;
}

export function registeredYoutubeTracks(){return [...sources.values()].map(source=>makeTrack(source));}

export async function searchAuthorizedYoutube(query:string,signal:AbortSignal,mode:SearchMode='tracks'){
 signal.throwIfAborted();return registeredYoutubeTracks().filter(track=>matches(track,query,mode));
}

function accredited(track:Track){
 const source=sources.get(track.remoteId);
 return !!source&&track.source==='youtube'&&track.id==='youtube:'+source.id&&track.title===source.title&&track.artist===source.artist&&track.album===source.album&&track.duration===source.duration&&!track.downloadable;
}

function approvedMediaUrl(value:unknown,expiresAt:unknown){
 if(typeof value!=='string'||typeof expiresAt!=='number'||!Number.isSafeInteger(expiresAt)||expiresAt<=Math.floor(Date.now()/1000)+5)return;
 try{
  const u=new URL(value),host=u.hostname.toLowerCase(),queryExpiry=Number(u.searchParams.get('expire'));
  if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&(host==='googlevideo.com'||host.endsWith('.googlevideo.com'))&&u.pathname==='/videoplayback'&&queryExpiry===expiresAt)return u.href;
 }catch{/* invalid URL */}
}

export function invalidateYoutubeAudio(id:string){cache.delete(id);}

export async function resolveAuthorizedYoutube(track:Track,signal:AbortSignal){
 signal.throwIfAborted();const revision=authorizationRevision;
 if(!accredited(track))throw Error('Video de YouTube no registrado o registro desconectado.');
 const cached=cache.get(track.remoteId);
 if(cached&&cached.deadline>performance.now()+500)return cached.url;
 cache.delete(track.remoteId);
 const requestSignal=AbortSignal.any([signal,AbortSignal.timeout(12000)]);
 const response=await fetch('/api/authorized-resolver',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({youtubeId:track.remoteId}),signal:requestSignal,credentials:'same-origin',cache:'no-store',redirect:'error'});
 signal.throwIfAborted();
 if(revision!==authorizationRevision||!accredited(track))throw Error('La autorización de YouTube se revocó durante la resolución.');
 if(!response.ok){
  let errorData:Record<string,unknown>={};try{errorData=record(await response.json());}catch{/* non-JSON error */}
  const reason=typeof errorData.error==='string'?errorData.error:'';
  const errors:Record<string,string>={YOUTUBE_VIDEO_NOT_REGISTERED:'El video ya no figura en el registro local de autorizaciones.',YOUTUBE_RESOURCE_EXPIRED:'El recurso temporal expiró antes de iniciar. Vuelve a reproducir para resolverlo de nuevo.',NO_COMPATIBLE_AUDIO:'No se encontró audio AAC/M4A compatible para este video.',YOUTUBE_UNAVAILABLE:'YouTube no entregó un recurso reproducible. Revisa la disponibilidad y autorización del video.',RESOLUTION_TIMEOUT:'La resolución de audio agotó el tiempo de espera.',VERSION_MISMATCH:'La versión local de yt-dlp no coincide con la requerida.'};
  throw Error(errors[reason]??'Resolución de YouTube no disponible ('+(reason||'HTTP '+response.status)+').');
 }
 let data:Record<string,unknown>;
 try{data=record(await response.json());}catch{throw Error('El resolver devolvió una respuesta no válida.');}
 signal.throwIfAborted();
 if(revision!==authorizationRevision||!accredited(track))throw Error('La autorización de YouTube se revocó durante la resolución.');
 const url=approvedMediaUrl(data.url,data.expiresAt),ttl=data.ttlMs,format=data.format,formatId=data.formatId;
 if(data.videoId!==track.remoteId||!url||(format!=='m4a'&&format!=='aac')||typeof formatId!=='string'||!formatId||typeof ttl!=='number'||!Number.isFinite(ttl)||ttl<=2000||ttl>60000||data.version!=='2026.12.12')throw Error('El resolver devolvió audio no aprobado o vencido.');
 cache.set(track.remoteId,{url,deadline:performance.now()+ttl-2000});
 return url;
}
