import {clean,validIsrc,type Track} from './model';

// Explicit grants are session-only. URLs and permission evidence never enter the library.
export interface DirectGrant {track:Track;url:string;evidence:string;permission:'authorized-stream'}
const grants=new Map<string,DirectGrant>();
const services=['youtube.com','youtu.be','googlevideo.com','youtube-nocookie.com','ytimg.com','spotify.com','scdn.co','apple.com','mzstatic.com','audiomack.com','audiomack.io','soundcloud.com','sndcdn.com','deezer.com','dzcdn.net','tidal.com','audius.co','jamendo.com','amazon.com','amazonaws.com'];
export function directUrl(input:string,origin:string):string|undefined{
 try{
  const u=new URL(input.trim(),origin),same=u.origin===new URL(origin).origin;
  // Allow the same-origin authored asset in the local CI HTTP preview only.
  if(u.protocol!=='https:'&&!(same&&['localhost','127.0.0.1'].includes(u.hostname)&&u.pathname.startsWith('/authorized-audio/')))return;
  if(u.username||u.password||u.search||u.hash||(!same&&u.port)||!(/\.(wav|mp3|m4a|aac|ogg|opus|flac|webm)$/i.test(u.pathname)))return;
  if(services.some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))return;
  if(!same&&(!u.hostname.includes('.')||/^(\d+\.){3}\d+$/.test(u.hostname)||u.hostname.endsWith('.local')||u.hostname.endsWith('.internal')))return;
  return u.href;
 }catch{return;}
}
export function registerDirect(input:{url:string;title:string;artist:string;album:string;duration?:number;isrc?:string;evidence:string;authorized:boolean},origin:string):DirectGrant{
 const url=directUrl(input.url,origin),title=clean(input.title),artist=clean(input.artist),evidence=clean(input.evidence);
 if(!url)throw Error('Introduce una URL directa de audio HTTPS pública, sin credenciales ni parámetros. No se aceptan enlaces de plataformas musicales.');
 if(!input.authorized||!evidence||!title||!artist)throw Error('Indica título, artista y fundamento del permiso de reproducción directa.');
 if(input.isrc?.trim()&&!validIsrc(input.isrc))throw Error('ISRC inválido.');
 const remoteId=crypto.randomUUID();
 const track:Track={id:'direct:'+remoteId,remoteId,source:'direct',title,artist,album:clean(input.album),duration:input.duration&&Number.isFinite(input.duration)&&input.duration>0?input.duration:0,isrc:validIsrc(input.isrc),full:true,downloadable:false};
 const grant:DirectGrant={track,url,evidence,permission:'authorized-stream'};
 grants.set(track.id,grant);return grant;
}
export const directGrants=()=>[...grants.values()];
export async function resolveDirect(track:Track,signal:AbortSignal){
 signal.throwIfAborted();
 const grant=grants.get(track.id);
 if(!grant||grant.track.remoteId!==track.remoteId||grant.permission!=='authorized-stream')throw Error('La autorización de audio directo ya no está disponible en esta sesión.');
 return grant.url;
}
