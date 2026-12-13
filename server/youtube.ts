import {array,record} from '../src/model';
import {normalizeYoutubeVideo,validVideoId,validPageToken,youtubeRelevant,type YoutubePage} from '../src/youtube-catalog';

export class YoutubeFailure extends Error {
 constructor(public readonly status:number,message:string){super(message);}
}
async function google(path:'search'|'videos',params:Record<string,string>,key:string,signal:AbortSignal,fetcher:typeof fetch){
 const u=new URL('https://www.googleapis.com/youtube/v3/'+path);
 u.search=new URLSearchParams({...params,key}).toString();
 let response:Response;
 try{response=await fetcher(u,{signal,cache:'no-store',redirect:'error'});}catch(e){
  if(signal.aborted)throw e;
  throw new YoutubeFailure(502,'YouTube no disponible.');
 }
 if(!response.ok){
  const body=record(await response.json().catch(()=>null));
  const reasons=array(record(body.error).errors).map(e=>record(e).reason);
  if(response.status===429||reasons.some(r=>['quotaExceeded','dailyLimitExceeded','rateLimitExceeded','userRateLimitExceeded'].includes(String(r))))throw new YoutubeFailure(429,'Cuota de YouTube agotada o limitada.');
  if(response.status===401||response.status===403||reasons.includes('keyInvalid'))throw new YoutubeFailure(503,'YouTube: verifica la clave y permisos del proyecto.');
  throw new YoutubeFailure(502,'YouTube Data API no disponible.');
 }
 const result=record(await response.json());
 if(!Array.isArray(result.items))throw new YoutubeFailure(502,'Respuesta de YouTube no válida.');
 return result;
}
export async function searchYoutubeCatalog(q:string,token:string|null,key:string,signal:AbortSignal,fetcher:typeof fetch=fetch):Promise<YoutubePage>{
 if(!key.trim())return {enabled:false,items:[],nextPageToken:null};
 const search=await google('search',{part:'snippet',q,type:'video',videoCategoryId:'10',videoEmbeddable:'true',maxResults:'15',safeSearch:'moderate',...(token?{pageToken:token}:{})},key,signal,fetcher);
 const ids=[...new Set(array(search.items).map(r=>record(record(r).id).videoId).filter(validVideoId))].slice(0,15);
 const nextPageToken=validPageToken(search.nextPageToken)&&search.nextPageToken!==token?search.nextPageToken:null;
 if(!ids.length)return {enabled:true,items:[],nextPageToken};
 const details=await google('videos',{part:'snippet,contentDetails,status',id:ids.join(',')},key,signal,fetcher);
 const byId=new Map(array(details.items).flatMap(r=>{const v=normalizeYoutubeVideo(r);return v?[[v.id,v] as const]:[];}));
 // Preserve the provider's relative ordering; discard only unrelated or non-integrable candidates.
 const items=ids.flatMap(id=>{const v=byId.get(id);return v&&youtubeRelevant(v,q)?[v]:[];});
 return {enabled:true,items,nextPageToken};
}
