import {accessAuthorized,searchYoutubeCatalog,YoutubeFailure} from '../server/youtube.js';
import {validMode,validPageToken,type MusicPage} from '../src/youtube-catalog.js';

const ttl=3*60_000,maxCache=60,maxPerMinute=15,maxInFlight=3;
const cache=new Map<string,{expires:number;page:MusicPage}>();
let windowStart=0,requests=0,inFlight=0,blockedUntil=0;
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:Request):Promise<Response>{
 const site=req.headers.get('sec-fetch-site');
 if(site&&site!=='same-origin'&&site!=='none')return reply({error:'Origen no permitido.'},403);
 if(!accessAuthorized())return reply({enabled:false,items:[],suggestions:[],nextPageToken:null,reason:'ACCESS_NOT_AUTHORIZED'});
 const url=new URL(req.url),q=(url.searchParams.get('q')??'').trim().replace(/\s+/g,' '),token=url.searchParams.get('pageToken'),mode=url.searchParams.get('mode')??'song';
 if(q.length<(mode==='suggestions'?3:2)||q.length>160||/[\u0000-\u001f\u007f]/.test(q)||!validMode(mode)||(token!==null&&(!validPageToken(token)||mode==='suggestions')))return reply({error:'Consulta musical inválida.'},400);
 const now=Date.now(),cacheKey=JSON.stringify([q,mode]);
 if(now<blockedUntil)return reply({code:'ACCESS_BLOCKED',error:'Acceso temporalmente bloqueado por el proveedor.'},403);
 for(const [k,v] of cache)if(v.expires<=now)cache.delete(k);
 const found=!token?cache.get(cacheKey):undefined;
 if(found)return reply(found.page);
 if(now-windowStart>=60_000){windowStart=now;requests=0;}
 if(requests>=maxPerMinute||inFlight>=maxInFlight)return reply({error:'Límite temporal de consultas musicales.'},429);
 requests++;inFlight++;
 try{
  const page=await searchYoutubeCatalog(q,mode,token,AbortSignal.any([req.signal,AbortSignal.timeout(9000)]));
  // Do not cache single-use continuation cursors.
  if(!token&&!page.nextPageToken){
   if(cache.size>=maxCache)cache.delete(cache.keys().next().value!);
   cache.set(cacheKey,{expires:Date.now()+ttl,page});
  }
  return reply(page);
 }catch(e){
  if(e instanceof YoutubeFailure){if(e.code==='ACCESS_BLOCKED'){blockedUntil=Date.now()+10*60_000;cache.clear();}return reply({error:e.message,code:e.code},e.status);}
  return reply({error:'YouTube Music no disponible o tiempo de espera agotado.',code:'PROVIDER_ERROR'},502);
 }finally{inFlight--;}
}
