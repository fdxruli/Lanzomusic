import {randomUUID} from 'node:crypto';
import {Innertube} from 'youtubei.js';
import {array,clean,normalize,record} from '../src/model.js';
import {artworkUrl,musicRelevant,parseMusicResult,type MusicMode,type MusicPage,type MusicResult} from '../src/youtube-catalog.js';

export class YoutubeFailure extends Error {
 constructor(public readonly status:number,public readonly code:'ACCESS_BLOCKED'|'PROVIDER_ERROR'|'INITIALIZATION_ERROR'|'PROCESSING_ERROR'|'TIMEOUT'|'REQUEST_CANCELLED'|'CURSOR_EXPIRED',message:string,public readonly providerStatus?:number){super(message);}
}
export const accessAuthorized=()=>process.env.INNERTUBE_ACCESS_AUTHORIZED==='1';
const disabled=():MusicPage=>({enabled:false,items:[],suggestions:[],nextPageToken:null,reason:'ACCESS_NOT_AUTHORIZED'});
interface SearchResult {contents?:unknown;has_continuation:boolean;getContinuation():Promise<SearchResult>}
interface Transport {signal:AbortSignal;denied:YoutubeFailure|null;httpStatus?:number;}
interface Cursor {query:string;mode:MusicMode;result:SearchResult;transport:Transport;expires:number;depth:number;}
const cursors=new Map<string,Cursor>();
const ttl=3*60_000,maxCursors=40;
export function clearExpiredCursors(now=Date.now()){for(const [k,v] of cursors)if(v.expires<=now)cursors.delete(k);}
function cursorFor(query:string,mode:MusicMode,result:SearchResult,transport:Transport,depth:number){
 if(!result.has_continuation||depth>=3)return null;
 clearExpiredCursors();
 while(cursors.size>=maxCursors)cursors.delete(cursors.keys().next().value!);
 const id=randomUUID();cursors.set(id,{query,mode,result,transport,expires:Date.now()+ttl,depth});return id;
}
function rows(result:SearchResult):unknown[]{
 const contents=result.contents;
 if(Array.isArray(contents))return contents.flatMap(s=>array(record(s).contents));
 return array(record(contents).contents);
}
const names=(v:unknown)=>array(v).map(x=>clean(record(x).name)).filter(Boolean);
export function normalizeMusicItem(raw:unknown):MusicResult|undefined {
 const r=record(raw),kind=r.item_type;
 if(kind!=='song'&&kind!=='video'&&kind!=='artist'&&kind!=='album')return;
 const thumbs=array(r.thumbnails).map(record).map(t=>({url:artworkUrl(t.url),width:typeof t.width==='number'?t.width:0})).filter(t=>t.url).sort((a,b)=>b.width-a.width);
 const artists=kind==='song'?names(r.artists):kind==='album'?[clean(record(r.author).name)].filter(Boolean):[];
 return parseMusicResult({id:r.id,provider:'youtube',kind,title:kind==='artist'?r.name:r.title,artists,album:record(r.album).name,albumId:record(r.album).id,duration:record(r.duration).seconds,artwork:thumbs[0]?.url,channel:kind==='video'?names(r.authors).join(', '):null});
}
export function normalizeMusicRows(raw:unknown[],query:string,mode:MusicMode){
 const found=new Map<string,MusicResult>();
 for(const row of raw){const v=normalizeMusicItem(row);if(v&&musicRelevant(v,query,mode)&&!found.has(v.kind+':'+v.id))found.set(v.kind+':'+v.id,v);}
 return [...found.values()].slice(0,50);
}
export function normalizeSuggestions(sections:unknown,query:string){
 const found=new Map<string,string>();
 for(const section of array(sections))for(const raw of array(record(section).contents)){
  const value=record(raw).suggestion;
  const text=clean(typeof value==='string'?value:typeof record(value).toString==='function'?String(value):'');
  const key=normalize(text);if(key&&key!==normalize(query)&&text!=='[object Object]'&&!found.has(key))found.set(key,text);
 }
 return [...found.values()].slice(0,5);
}
async function connect(transport:Transport){
 const guarded:typeof fetch=async(input,init)=>{
  if(transport.denied)throw transport.denied;
  transport.signal.throwIfAborted();
  const signal=init?.signal?AbortSignal.any([transport.signal,init.signal]):transport.signal;
  const response=await fetch(input,{...init,signal,redirect:'error'});
  if(!response.ok)transport.httpStatus=response.status;
  // Stop even if a library initialization path catches the HTTP rejection internally.
  if([401,403,429,451].includes(response.status)){
   transport.denied=new YoutubeFailure(403,'ACCESS_BLOCKED','YouTube Music rechazó o limitó el acceso. No se reintentará mediante mecanismos alternativos.',response.status);
   throw transport.denied;
  }
  return response;
 };
 const yt=await Innertube.create({lang:'es',location:'MX',retrieve_player:false,fetch:guarded,enable_safety_mode:true});
 if(transport.denied)throw transport.denied;
 transport.signal.throwIfAborted();
 return yt;
}
function providerError(e:unknown,transport:Transport,phase:'initialization'|'request'|'processing'):never{
 if(transport.denied)throw transport.denied;
 if(e instanceof YoutubeFailure)throw e;
 if(transport.signal.aborted){
  const timedOut=transport.signal.reason instanceof Error&&transport.signal.reason.name==='TimeoutError';
  throw new YoutubeFailure(timedOut?504:499,timedOut?'TIMEOUT':'REQUEST_CANCELLED',timedOut?'Tiempo de espera agotado.':'Consulta cancelada.',transport.httpStatus);
 }
 // No raw provider body, endpoint URL, session details or user identifiers in logs/responses.
 const msg=e instanceof Error?e.message:'';
 if(/\b(?:401|403|429|451)\b|sign in|login required|captcha|bot|consent required|not available in your country/i.test(msg))throw new YoutubeFailure(403,'ACCESS_BLOCKED','YouTube Music no permite esta consulta.',transport.httpStatus);
 if(phase==='initialization')throw new YoutubeFailure(502,'INITIALIZATION_ERROR','No fue posible inicializar YouTube Music.',transport.httpStatus);
 if(phase==='processing')throw new YoutubeFailure(502,'PROCESSING_ERROR','No fue posible procesar la respuesta musical.',transport.httpStatus);
 throw new YoutubeFailure(502,'PROVIDER_ERROR','YouTube Music no respondió correctamente.',transport.httpStatus);
}
export async function searchYoutubeCatalog(query:string,mode:MusicMode,token:string|null,signal:AbortSignal,personalPreview=false):Promise<MusicPage>{
 if(!accessAuthorized()&&!personalPreview)return disabled();
 let transport:Transport={signal,denied:null};
 let phase:'initialization'|'request'|'processing'='initialization';
 try{
  signal.throwIfAborted();
  if(token){
   clearExpiredCursors();
   const cursor=cursors.get(token);
   if(!cursor||cursor.query!==query||cursor.mode!==mode)throw new YoutubeFailure(410,'CURSOR_EXPIRED','La página expiró. Realiza nuevamente la búsqueda.');
   // Single-use cursor prevents concurrent calls into the same library session.
   cursors.delete(token);transport=cursor.transport;transport.signal=signal;transport.httpStatus=undefined;phase='request';
   const result=await cursor.result.getContinuation();
   if(transport.denied)throw transport.denied;
   signal.throwIfAborted();
   phase='processing';
   return {enabled:true,items:normalizeMusicRows(rows(result),query,mode),suggestions:[],nextPageToken:cursorFor(query,mode,result,transport,cursor.depth+1)};
  }
  const yt=await connect(transport);phase='request';
  if(mode==='suggestions'){
   const sections=await yt.music.getSearchSuggestions(query);
   if(transport.denied)throw transport.denied;signal.throwIfAborted();
   phase='processing';
   return {enabled:true,items:[],suggestions:normalizeSuggestions(sections,query),nextPageToken:null};
  }
  // Library music search with its typed filters, no manually encoded private parameters.
  const result=await yt.music.search(query,{type:mode});
  if(transport.denied)throw transport.denied;signal.throwIfAborted();
  phase='processing';
  return {enabled:true,items:normalizeMusicRows(rows(result),query,mode),suggestions:[],nextPageToken:cursorFor(query,mode,result,transport,1)};
 }catch(e){return providerError(e,transport,phase);}
}
