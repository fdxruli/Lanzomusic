import {array,record,clean,searchScore,type Track} from './model';
export type ExternalMedia={provider:'audiomack'|'youtube';url:string;embed:string;title:string;artist?:string};
const slug=/^[a-zA-Z0-9_-]{1,180}$/;
const video=/^[a-zA-Z0-9_-]{11}$/;
export const youtubeEnabled=!!import.meta.env.VITE_YOUTUBE_API_KEY?.trim();
export function externalMedia(value:string):ExternalMedia|undefined{
 try{const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password||u.port)return;
 const host=u.hostname.toLowerCase(),p=u.pathname.split('/').filter(Boolean);
 if(host==='audiomack.com'||host==='www.audiomack.com'){
  let a='',s='';if(p.length===3&&p[1]==='song')[a,s]=[p[0],p[2]];else if(p.length===4&&p[0]==='embed'&&p[1]==='song')[a,s]=[p[2],p[3]];else if(p.length===4&&p[0]==='embed'&&p[2]==='song')[a,s]=[p[1],p[3]];
  if(!slug.test(a)||!slug.test(s))return;
  return {provider:'audiomack',url:'https://audiomack.com/'+a+'/song/'+s,embed:'https://audiomack.com/embed/song/'+a+'/'+s,title:'Enlace de Audiomack'};
 }
 let id='';if(host==='youtu.be'&&p.length===1)id=p[0];else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(host)){if(u.pathname==='/watch')id=u.searchParams.get('v')??'';else if(p.length===2&&p[0]==='embed')id=p[1];}
 if(!video.test(id))return;return {provider:'youtube',url:'https://www.youtube.com/watch?v='+id,embed:'https://www.youtube.com/embed/'+id,title:'Enlace de YouTube'};
 }catch{/* invalid URL */}
}
export async function youtubeSearch(q:string,signal:AbortSignal):Promise<ExternalMedia[]>{const key=import.meta.env.VITE_YOUTUBE_API_KEY?.trim();if(!key)throw Error('Configura una clave propia de YouTube Data API.');const params=new URLSearchParams({part:'snippet',q,type:'video',videoEmbeddable:'true',videoCategoryId:'10',maxResults:'15',key});const response=await fetch('https://www.googleapis.com/youtube/v3/search?'+params,{signal,referrerPolicy:'strict-origin-when-cross-origin',credentials:'omit',cache:'no-store'});if(!response.ok)throw Error('YouTube Data API: HTTP '+response.status);const data=record(await response.json());if(!Array.isArray(data.items))throw Error('Respuesta de YouTube no válida.');return array(data.items).flatMap(item=>{const r=record(item),id=record(r.id).videoId,s=record(r.snippet);if(typeof id!=='string'||!video.test(id))return [];const media=externalMedia('https://www.youtube.com/watch?v='+id);if(!media)return [];const title=clean(s.title),artist=clean(s.channelTitle);const score=searchScore({title,artist,album:''} as Track,q);return score?[{...media,title,artist,score}]:[];}).sort((a,b)=>b.score-a.score);}
