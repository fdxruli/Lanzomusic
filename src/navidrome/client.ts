import {array,clean,record,seconds,validIsrc,type Track,type SearchMode} from '../model';
export const DEMO_ORIGIN='https://demo.navidrome.org';
const SCOPE='official-demo:demo';
const safeId=(value:unknown)=>typeof value==='string'&&/^[A-Za-z0-9_.:-]{1,128}$/.test(value)?value:'';
export const demoTrackId=(id:string)=>'navidrome:'+SCOPE+':'+id;
export function demoAllowed(host:string){return host==='localhost'||host==='127.0.0.1'||/^lanzo-music-[a-z0-9-]+-fdxrulis-projects\.vercel\.app$/.test(host);}
type Method='ping'|'getOpenSubsonicExtensions'|'search3'|'getSong'|'getArtist'|'getAlbum'|'getCoverArt'|'stream';
function endpoint(method:Method,params:Record<string,string>={}){
 const u=new URL('/rest/'+method+'.view',DEMO_ORIGIN);
 // Public demo credentials only; never use this transport for private servers.
 u.search=new URLSearchParams({u:'demo',p:'enc:64656d6f',v:'1.16.1',c:'LanzoMusic',f:'json',...params}).toString();
 return u.href;
}
export async function demoCall(method:Exclude<Method,'stream'|'getCoverArt'>,params:Record<string,string>,signal:AbortSignal){
 const r=await fetch(endpoint(method,params),{signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer'});
 if(!r.ok)throw Error('Navidrome HTTP '+r.status);
 const body=record(record(await r.json())['subsonic-response']);
 if(body.status!=='ok')throw Error('Navidrome rechazó la solicitud (código '+clean(String(record(body.error).code??'desconocido'))+').');
 signal.throwIfAborted();return body;
}
export function demoTrack(raw:unknown):Track|undefined{
 const s=record(raw),id=safeId(s.id),title=clean(s.title),artist=clean(s.displayArtist)||clean(s.artist),suffix=clean(s.suffix).toLowerCase(),duration=seconds(s.duration);
 if(!id||!title||!artist||s.isDir===true||(s.type&&s.type!=='music'))return;
 const full=duration>0&&['mp3','m4a','aac','flac','ogg','opus','wav'].includes(suffix);
 const credits=array(s.artists).map(x=>clean(record(x).name)).filter(Boolean);
 return {id:demoTrackId(id),remoteId:id,source:'navidrome',title,artist,album:clean(s.album),duration,full,downloadable:false,navidromeCoverId:safeId(s.coverArt)||undefined,navidromeFormat:suffix,artistCredits:credits.length?credits:undefined,isrc:validIsrc(s.isrc)};
}
let enabled=false,epoch=0;
export const demoEnabled=()=>enabled;
export async function connectDemo(signal:AbortSignal,host=location.hostname){
 if(!demoAllowed(host))throw Error('Demo disponible solo en Preview autorizado o desarrollo local.');
 const seq=++epoch;
 const ping=await demoCall('ping',{},signal);
 if(ping.type!=='navidrome')throw Error('El servidor no se identificó como Navidrome.');
 const extensions=await demoCall('getOpenSubsonicExtensions',{},signal);
 if(seq!==epoch)throw Error('Conexión cancelada.');
 enabled=true;
 return {version:clean(ping.serverVersion,clean(ping.version)),extensions:array(extensions.openSubsonicExtensions).map(x=>clean(record(x).name)).filter(Boolean)};
}
export function disconnectDemo(){enabled=false;epoch++;}
function assertSession(seq:number,signal:AbortSignal){signal.throwIfAborted();if(!enabled||seq!==epoch)throw Error('Navidrome desconectado.');}
export function demoArtwork(t:Pick<Track,'source'|'navidromeCoverId'>){return enabled&&t.source==='navidrome'&&safeId(t.navidromeCoverId)?endpoint('getCoverArt',{id:t.navidromeCoverId!,size:'300'}):undefined;}
export async function searchDemo(q:string,signal:AbortSignal,mode:SearchMode='tracks'){
 const seq=epoch;assertSession(seq,signal);const out=new Map<string,Track>();
 const add=(items:unknown)=>{for(const raw of array(items)){const t=demoTrack(raw);if(t)out.set(t.id,t);}};
 const size=mode==='tracks'?30:3;
 for(let page=0;page<(mode==='tracks'?2:1);page++){
  const r=record((await demoCall('search3',{query:q.trim().slice(0,160),songCount:mode==='tracks'?String(size):'0',songOffset:String(page*size),artistCount:mode==='artists'?String(size):'0',albumCount:mode==='albums'?String(size):'0'},signal)).searchResult3);
  assertSession(seq,signal);
  if(mode==='tracks'){add(r.song);if(array(r.song).length<size)break;}
  else if(mode==='albums'){for(const a of array(r.album).slice(0,3)){const id=safeId(record(a).id);if(id){add(record((await demoCall('getAlbum',{id},signal)).album).song);assertSession(seq,signal);}}}
  else {for(const a of array(r.artist).slice(0,3)){const id=safeId(record(a).id);if(!id)continue;const artist=record((await demoCall('getArtist',{id},signal)).artist);assertSession(seq,signal);for(const album of array(artist.album).slice(0,2)){const albumId=safeId(record(album).id);if(albumId){add(record((await demoCall('getAlbum',{id:albumId},signal)).album).song);assertSession(seq,signal);}}}}
 }
 assertSession(seq,signal);return [...out.values()];
}
export async function resolveDemo(t:Track,signal:AbortSignal){
 const seq=epoch;assertSession(seq,signal);
 if(t.source!=='navidrome'||!safeId(t.remoteId)||t.id!==demoTrackId(t.remoteId))throw Error('Identificador Navidrome inválido.');
 const fresh=demoTrack((await demoCall('getSong',{id:t.remoteId},signal)).song);assertSession(seq,signal);
 if(!fresh?.full||fresh.id!==t.id||fresh.title!==t.title||fresh.artist!==t.artist||fresh.album!==t.album||Math.abs(fresh.duration-t.duration)>2||(fresh.isrc&&t.isrc&&fresh.isrc!==t.isrc))throw Error('La grabación Navidrome no está disponible o cambió de identidad.');
 return endpoint('stream',{id:t.remoteId,format:'raw'});
}
export async function downloadDemo(t:Track,signal:AbortSignal):Promise<{url:string;license:string}>{signal.throwIfAborted();if(t.source!=='navidrome')throw Error('Proveedor incorrecto.');throw Error('Descargas de la demo no autorizadas.');}
