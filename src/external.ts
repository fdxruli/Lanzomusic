import {record,clean} from './model';
import {parseYoutubePage,type YoutubePage} from './youtube-catalog';
export type ExternalMedia={provider:'audiomack'|'youtube';url:string;embed:string;title:string;artist?:string};
const slug=/^[a-zA-Z0-9_-]{1,180}$/;
const video=/^[a-zA-Z0-9_-]{11}$/;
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
export async function youtubeSearch(q:string,signal:AbortSignal,pageToken?:string):Promise<YoutubePage>{
 const params=new URLSearchParams({q,...(pageToken?{pageToken}:{})});
 const response=await fetch('/api/youtube-search?'+params,{signal,credentials:'omit',cache:'no-store'});
 // Static Vite preview/dev has no function runtime. The native sources still work.
 if(response.status===404||(response.ok&&!response.headers.get('content-type')?.includes('application/json')))return {enabled:false,items:[],nextPageToken:null};
 const data=await response.json().catch(()=>null);
 if(!response.ok)throw Error(clean(record(data).error,'YouTube no disponible (HTTP '+response.status+').'));
 return parseYoutubePage(data);
}
