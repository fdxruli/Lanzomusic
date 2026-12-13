import {record,clean} from './model';
import {parseMusicPage,type MusicPage,type MusicMode} from './youtube-catalog';
export type ExternalMedia={provider:'audiomack'|'youtube';url:string;embed:string;title:string;artist?:string;artwork?:string};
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
export const disabledMusicMessage=(reason:MusicPage['reason'])=>reason==='PROVIDER_DISABLED'?'Proveedor externo deshabilitado por configuración interna.':reason==='ACCESS_NOT_AUTHORIZED'?'Acceso al proveedor no acreditado; no se realizó ninguna consulta.':'Backend musical no disponible.';
export class YoutubeSearchError extends Error{
 constructor(message:string,public readonly code:string,public readonly status:number){super(message);}
}
export async function youtubeSearch(q:string,signal:AbortSignal,mode:MusicMode='song',pageToken?:string,ownerToken?:string):Promise<MusicPage>{
 const params=new URLSearchParams({q,mode,...(pageToken?{pageToken}:{})});
 let response:Response;
 try{
  // Preserve the current origin's deployment authentication; never forward owner credentials to redirects.
  response=await fetch('/api/youtube-search?'+params,{signal,credentials:'same-origin',redirect:'manual',cache:'no-store',...(ownerToken?{headers:{Authorization:'Bearer '+ownerToken}}:{})});
 }catch(e){
  if(signal.aborted)throw e;
  throw new YoutubeSearchError('No se pudo conectar con el servidor de Lanzo Music. Comprueba tu conexión y vuelve a abrir la aplicación; si usas un Preview protegido, verifica tu sesión de Vercel.','NETWORK_ERROR',0);
 }
 if(response.type==='opaqueredirect'||(response.status>=300&&response.status<400))throw new YoutubeSearchError('El servidor redirigió la consulta. Abre nuevamente este mismo sitio y verifica tu sesión de Vercel si es un Preview protegido.','BACKEND_REDIRECT',response.status);
 const json=response.headers.get('content-type')?.includes('application/json');
 if(!json&&(response.status===401||response.status===403))throw new YoutubeSearchError('El servidor rechazó el acceso (HTTP '+response.status+'). Si usas un Preview protegido, inicia sesión en Vercel en este mismo sitio.','BACKEND_ACCESS_DENIED',response.status);
 if(response.status===404||(response.ok&&!json))return {enabled:false,items:[],suggestions:[],nextPageToken:null,reason:'BACKEND_UNAVAILABLE'};
 if(!json)throw new YoutubeSearchError('El servidor musical no respondió con los datos esperados (HTTP '+response.status+').','BACKEND_ERROR',response.status);
 const data=await response.json().catch(()=>null);
 if(signal.aborted)signal.throwIfAborted();
 if(!response.ok)throw new YoutubeSearchError(clean(record(data).error,'YouTube Music no disponible (HTTP '+response.status+').'),clean(record(data).code,'BACKEND_ERROR'),response.status);
 return parseMusicPage(data);
}
