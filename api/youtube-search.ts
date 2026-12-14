import {createHash,timingSafeEqual} from 'node:crypto';
import {accessAuthorized,searchYoutubeCatalog,YoutubeFailure} from '../server/youtube.js';
import {validMode,validPageToken,type MusicPage} from '../src/youtube-catalog.js';

const ttl=3*60_000,maxCache=60,maxPerMinute=15,maxInFlight=3;
const cache=new Map<string,{expires:number;page:MusicPage}>();
let windowStart=0,requests=0,inFlight=0,blockedUntil=0;
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Authorization'}});
const disabled=(reason:'PROVIDER_DISABLED'|'ACCESS_NOT_AUTHORIZED')=>reply({enabled:false,items:[],suggestions:[],nextPageToken:null,reason});
const digest=(value:string)=>createHash('sha256').update(value).digest();
function ownerAuthorized(header:string){
 const secret=process.env.INNERTUBE_OWNER_TOKEN??'';
 return secret.length>=32&&header.length<=1024&&timingSafeEqual(digest(header),digest('Bearer '+secret));
}
export function personalPreviewAllowed(req:Request,env=process.env){
 const u=new URL(req.url);
 return env.LANZO_PERSONAL_YOUTUBE_ENABLED==='1'&&env.VERCEL_ENV==='preview'&&
  env.VERCEL_GIT_COMMIT_REF==='fix/lm-playback-002'&&!!env.VERCEL_URL&&u.protocol==='https:'&&
  (u.host===env.VERCEL_URL||u.host==='lanzo-music-git-fix-lm-playback-002-fdxrulis-projects.vercel.app');
}
export async function GET(req:Request):Promise<Response>{
 const site=req.headers.get('sec-fetch-site');
 if(site&&site!=='same-origin'&&site!=='none')return reply({error:'Origen no permitido.'},403);
 const auth=req.headers.get('authorization');
 const experimental=auth!==null,personal=!experimental&&personalPreviewAllowed(req);
 if(experimental){
  if(process.env.INNERTUBE_EXPERIMENTAL_ENABLED!=='1')return disabled('PROVIDER_DISABLED');
  if(!ownerAuthorized(auth))return reply({code:'OWNER_AUTH_REQUIRED',error:'Credencial privada del propietario inválida o no configurada.'},403);
 }else if(!personal&&process.env.INNERTUBE_PUBLIC_ENABLED!=='1')return disabled('PROVIDER_DISABLED');
 if(!personal&&!accessAuthorized())return disabled('ACCESS_NOT_AUTHORIZED');
 const url=new URL(req.url),q=(url.searchParams.get('q')??'').trim().replace(/\s+/g,' '),token=url.searchParams.get('pageToken'),mode=url.searchParams.get('mode')??'song';
 if(experimental&&token!==null)return reply({error:'La prueba privada admite solo la primera página.'},400);
 if(q.length<(mode==='suggestions'?3:2)||q.length>160||/[\u0000-\u001f\u007f]/.test(q)||!validMode(mode)||(token!==null&&(!validPageToken(token)||mode==='suggestions')))return reply({error:'Consulta musical inválida.'},400);
 const now=Date.now(),cacheKey=JSON.stringify([q,mode]);
 if(now<blockedUntil)return reply({code:'ACCESS_BLOCKED',error:'Acceso temporalmente bloqueado por el proveedor.'},403);
 for(const [k,v] of cache)if(v.expires<=now)cache.delete(k);
 const found=!experimental&&!token?cache.get(cacheKey):undefined;
 if(found)return reply(found.page);
 if(now-windowStart>=60_000){windowStart=now;requests=0;}
 if(requests>=maxPerMinute||inFlight>=maxInFlight)return reply({error:'Límite temporal de consultas musicales.'},429);
 requests++;inFlight++;
 const started=Date.now();
 const report=(code:string,status:number,providerStatus?:number)=>console.info('LM_YOUTUBE '+JSON.stringify({code,status,providerStatus,latencyMs:Date.now()-started,experimental}));
 try{
  const page=await searchYoutubeCatalog(q,mode,token,AbortSignal.any([req.signal,AbortSignal.timeout(9000)]),personal);
  // Do not cache single-use continuation cursors.
  if(!experimental&&!token&&!page.nextPageToken){
   if(cache.size>=maxCache)cache.delete(cache.keys().next().value!);
   cache.set(cacheKey,{expires:Date.now()+ttl,page});
  }
  report(page.enabled?(page.items.length||page.suggestions.length?'AVAILABLE':'NO_RESULTS'):'ACCESS_NOT_AUTHORIZED',200);
  return reply(experimental?{...page,nextPageToken:null}:page);
 }catch(e){
  if(e instanceof YoutubeFailure){if(e.code==='ACCESS_BLOCKED'){blockedUntil=Date.now()+10*60_000;cache.clear();}report(e.code,e.status,e.providerStatus);return reply({error:e.message,code:e.code},e.status);}
  report('PROCESSING_ERROR',502);
  return reply({error:'No fue posible procesar la consulta musical.',code:'PROCESSING_ERROR'},502);
 }finally{inFlight--;}
}
