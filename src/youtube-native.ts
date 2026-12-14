import {clean,matches,record,type SearchMode,type Track} from './model';
import {validVideoId,type MusicResult} from './youtube-catalog';

export interface AuthorizedYoutubeVideo {
 id:string;title:string;artist:string;album:string;duration:number;
}

const sources=new Map<string,AuthorizedYoutubeVideo>();
const cache=new Map<string,{url:string;deadline:number}>();
const registryError='El registro local de videos autorizados no es válido.';
let authorizationRevision=0,personalEnabled=false;

function parseSource(value:unknown):AuthorizedYoutubeVideo|undefined{
 const r=record(value),id=r.id,title=clean(r.title),artist=clean(r.artist),album=clean(r.album),duration=r.duration;
 if(Object.keys(r).some(key=>!['id','title','artist','album','duration'].includes(key))||
    !validVideoId(id)||!title||!artist||typeof r.album!=='string'||
    typeof duration!=='number'||!Number.isSafeInteger(duration)||duration<=0||duration>86400)return;
 return {id,title,artist,album,duration};
}

export function setYoutubeAuthorizations(values:unknown,personal=false){
 if(!Array.isArray(values)||values.length>100)throw Error(registryError);
 const next=new Map<string,AuthorizedYoutubeVideo>();
 for(const value of values){const source=parseSource(value);if(!source||next.has(source.id))throw Error(registryError);next.set(source.id,source);}
 authorizationRevision++;personalEnabled=personal;sources.clear();cache.clear();for(const [id,source] of next)sources.set(id,source);
}

export function clearYoutubeAuthorizations(){authorizationRevision++;personalEnabled=false;sources.clear();cache.clear();}
export const youtubePersonalEnabled=()=>personalEnabled;
export const youtubeNativeEnabled=()=>personalEnabled||sources.size>0;
export const youtubeAuthorizations=()=>[...sources.values()];
export const youtubeAuthorization=(id:string)=>sources.get(id);

function makeTrack(source:AuthorizedYoutubeVideo,artwork?:string):Track{
 return {id:'youtube:'+source.id,remoteId:source.id,source:'youtube',title:source.title,artist:source.artist,album:source.album,duration:source.duration,artwork,full:true,downloadable:false};
}

export function authorizedYoutubeTrack(result:MusicResult):Track|undefined{
 if(result.kind!=='song'&&result.kind!=='video')return;
 const source=sources.get(result.id);
 if(source)return makeTrack(source,result.artwork);
 if(!personalEnabled||!validVideoId(result.id))return;
 const title=clean(result.title),artist=clean(result.artists.join(', '),clean(result.channel,'Artista no disponible'));
 const duration=result.duration??0;
 if(!title||!Number.isSafeInteger(duration)||duration<0||duration>86400)return;
 return makeTrack({id:result.id,title,artist,album:clean(result.album),duration},result.artwork);
}

export function registeredYoutubeTracks(){return [...sources.values()].map(source=>makeTrack(source));}

export async function searchAuthorizedYoutube(query:string,signal:AbortSignal,mode:SearchMode='tracks'){
 signal.throwIfAborted();return registeredYoutubeTracks().filter(track=>matches(track,query,mode));
}

function accredited(track:Track){
 const source=sources.get(track.remoteId);
 if(track.source!=='youtube'||!validVideoId(track.remoteId)||track.id!=='youtube:'+track.remoteId||track.downloadable)return false;
 if(source)return track.title===source.title&&track.artist===source.artist&&track.album===source.album&&track.duration===source.duration;
 return personalEnabled&&!!clean(track.title)&&!!clean(track.artist)&&Number.isSafeInteger(track.duration)&&track.duration>=0&&track.duration<=86400;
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
 if(!accredited(track))throw Error('Video de YouTube no registrado o modo nativo desconectado.');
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
  const errors:Record<string,string>={YOUTUBE_VIDEO_NOT_REGISTERED:'El video ya no figura en el registro local de autorizaciones.',YOUTUBE_RESOURCE_EXPIRED:'El recurso temporal expiró antes de iniciar. Vuelve a reproducir para resolverlo de nuevo.',NO_COMPATIBLE_AUDIO:'No se encontró audio AAC/M4A compatible para este video.',YOUTUBE_ACCESS_REJECTED:'YouTube rechazó el acceso al audio desde el servidor (YOUTUBE_ACCESS_REJECTED).',YOUTUBE_TRANSPORT_REJECTED:'El resolver rechazó una solicitud de transporte no permitida (YOUTUBE_TRANSPORT_REJECTED).',YOUTUBE_WORKER_ERROR:'Falló el entorno de ejecución de yt-dlp (YOUTUBE_WORKER_ERROR).',YOUTUBE_NETWORK_ERROR:'Falló la conexión del servidor con la fuente (YOUTUBE_NETWORK_ERROR).',YOUTUBE_VIDEO_UNAVAILABLE:'El video no está disponible para el extractor (YOUTUBE_VIDEO_UNAVAILABLE).',YOUTUBE_UNAVAILABLE:'El extractor no entregó audio; causa no clasificada (YOUTUBE_UNAVAILABLE).',RESOLUTION_TIMEOUT:'La resolución de audio agotó el tiempo de espera.',VERSION_MISMATCH:'La versión local de yt-dlp no coincide con la requerida.'};
  throw Error(errors[reason]??'Resolución de YouTube no disponible ('+(reason||'HTTP '+response.status)+').');
 }
 let data:Record<string,unknown>;
 try{data=record(await response.json());}catch{throw Error('El resolver devolvió una respuesta no válida.');}
 signal.throwIfAborted();
 if(revision!==authorizationRevision||!accredited(track))throw Error('La autorización de YouTube se revocó durante la resolución.');
 const url=approvedMediaUrl(data.url,data.expiresAt),ttl=data.ttlMs,format=data.format,formatId=data.formatId;
 if(data.videoId!==track.remoteId||!url||(format!=='m4a'&&format!=='aac')||typeof formatId!=='string'||!formatId||typeof ttl!=='number'||!Number.isFinite(ttl)||ttl<=2000||ttl>60000||data.version!=='2026.12.12')throw Error('El resolver devolvió audio no aprobado o vencido.');
 for(const [id,entry] of cache)if(entry.deadline<=performance.now())cache.delete(id);
 if(cache.size>=100){const first=cache.keys().next().value;if(first!==undefined)cache.delete(first);}
 cache.set(track.remoteId,{url,deadline:performance.now()+ttl-2000});
 return url;
}
