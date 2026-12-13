import {searchYoutubeCatalog,YoutubeFailure} from '../server/youtube';
import {validPageToken,type YoutubePage} from '../src/youtube-catalog';

const ttl=5*60_000,maxCache=80,maxPerMinute=12,maxInFlight=3;
const cache=new Map<string,{expires:number;page:YoutubePage}>();
let windowStart=0,requests=0,inFlight=0;
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(req:Request):Promise<Response>{
 const site=req.headers.get('sec-fetch-site');
 if(site&&site!=='same-origin'&&site!=='none')return reply({error:'Origen no permitido.'},403);
 const key=process.env.YOUTUBE_API_KEY?.trim()??'';
 if(process.env.YOUTUBE_SEARCH_ENABLED!=='1'||!key)return reply({enabled:false,items:[],nextPageToken:null});
 const url=new URL(req.url),q=(url.searchParams.get('q')??'').trim().replace(/\s+/g,' '),token=url.searchParams.get('pageToken');
 if(q.length<2||q.length>160||/[\u0000-\u001f\u007f]/.test(q)||(token!==null&&!validPageToken(token)))return reply({error:'Consulta de YouTube inválida.'},400);
 const now=Date.now(),cacheKey=JSON.stringify([q,token]);
 for(const [k,v] of cache)if(v.expires<=now)cache.delete(k);
 const found=cache.get(cacheKey);
 if(found)return reply(found.page);
 if(now-windowStart>=60_000){windowStart=now;requests=0;}
 if(requests>=maxPerMinute||inFlight>=maxInFlight)return reply({error:'Límite temporal de consultas de YouTube. Intenta más tarde.'},429);
 requests++;inFlight++;
 try{
  const signal=AbortSignal.any([req.signal,AbortSignal.timeout(9000)]);
  const page=await searchYoutubeCatalog(q,token,key,signal);
  if(cache.size>=maxCache)cache.delete(cache.keys().next().value!);
  cache.set(cacheKey,{expires:Date.now()+ttl,page});
  return reply(page);
 }catch(e){
  if(e instanceof YoutubeFailure)return reply({error:e.message},e.status);
  return reply({error:'YouTube no disponible o tiempo de espera agotado.'},502);
 }finally{inFlight--;}
}
