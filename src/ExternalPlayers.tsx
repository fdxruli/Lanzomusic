import {useEffect,useRef,useState} from 'react';
import {externalMedia,youtubeSearch,type ExternalMedia} from './external';
import {formatTime} from './model';
import {youtubeRelevant,type YoutubeVideo} from './youtube-catalog';

export interface ExternalSearchRequest {query:string;kind:string;signal:AbortSignal}
export function ExternalPlayers({query,request,online,nativeBusy}:{query:string;request:ExternalSearchRequest|null;online:boolean;nativeBusy:boolean}){
 const [link,setLink]=useState(''),[active,setActive]=useState<ExternalMedia>(),[videos,setVideos]=useState<YoutubeVideo[]>([]),[error,setError]=useState(''),[searchError,setSearchError]=useState(''),[busy,setBusy]=useState(false),[enabled,setEnabled]=useState<boolean>(),[next,setNext]=useState<string|null>(null),[pages,setPages]=useState(0);
 const ctrl=useRef<AbortController|null>(null);
 useEffect(()=>{if(!online||nativeBusy)setActive(undefined);},[online,nativeBusy]);
 const open=(media:ExternalMedia)=>{if(!online||nativeBusy)return;setError('');setActive(media);};
 async function load(r:ExternalSearchRequest,token?:string){
  if(r.signal.aborted)return;
  ctrl.current?.abort();const c=new AbortController();ctrl.current=c;
  const abort=()=>c.abort(r.signal.reason);r.signal.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(()=>c.abort(new Error('Tiempo de espera agotado')),12000);
  setBusy(true);setSearchError('');
  try{
   const result=await youtubeSearch(r.query,c.signal,token);
   if(c.signal.aborted||ctrl.current!==c)return;
   setEnabled(result.enabled);setNext(result.nextPageToken);
   const matches=result.items.filter(v=>youtubeRelevant(v,r.query));
   setVideos(old=>token?[...new Map([...old,...matches].map(v=>[v.id,v])).values()]:matches);
   setPages(old=>token?old+1:1);
  }catch(e){if(ctrl.current===c&&!r.signal.aborted&&(!c.signal.aborted||c.signal.reason instanceof Error))setSearchError(c.signal.aborted?'Tiempo de espera agotado.':e instanceof Error?e.message:'YouTube no disponible.');}
  finally{clearTimeout(timer);r.signal.removeEventListener('abort',abort);if(ctrl.current===c)setBusy(false);}
 }
 useEffect(()=>{
  ctrl.current?.abort();ctrl.current=null;setVideos([]);setNext(null);setPages(0);setBusy(false);setSearchError('');setEnabled(undefined);
  if(request&&online&&request.kind==='Canciones'&&request.query.trim().length>=2)void load(request);
  return()=>{ctrl.current?.abort();ctrl.current=null;};
 },[request,online]);
 const cancel=()=>{ctrl.current?.abort();ctrl.current=null;setBusy(false);};
 return <section className="panel" aria-label="Fuentes externas"><h2>Reproductores externos</h2><p>Audio o video mediante el reproductor oficial. La disponibilidad depende de la fuente, región y permisos. Sin descarga, cola nativa ni reproducción offline.</p>
 <form className="search" onSubmit={e=>{e.preventDefault();const media=externalMedia(link);if(media)open(media);else setError('Introduce un enlace HTTPS válido de una canción de Audiomack o un video de YouTube.');}}><input aria-label="Enlace de canción o video" placeholder="Pegar enlace de Audiomack o YouTube" value={link} onChange={e=>setLink(e.target.value)}/><button className="secondary" disabled={!online||nativeBusy}>Abrir reproductor</button></form>
 {nativeBusy&&<p>Pausa el reproductor de Lanzo Music para abrir uno externo.</p>}
 {query.trim()&&online&&<p><a href={'https://www.youtube.com/results?search_query='+encodeURIComponent(query)} target="_blank" rel="noreferrer">Buscar en YouTube (sitio oficial)</a>{' · '}<a href={'https://musicbrainz.org/search?type=recording&query='+encodeURIComponent(query)} target="_blank" rel="noreferrer">Consultar MusicBrainz (solo metadatos)</a></p>}
 {request&&online&&request.kind!=='Canciones'&&<p>YouTube Data API: solo videos musicales en Canciones; no ofrece aquí artistas o álbumes musicales verificados.</p>}
 {request&&online&&request.kind==='Canciones'&&<section aria-label="Resultados externos de YouTube">
 <h3>Videos musicales · YouTube</h3>
 <p>Los títulos y canales proceden de YouTube. El canal no acredita por sí solo al artista ni la grabación. Álbum no disponible en esta API.</p>
 <p><a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">Condiciones de YouTube</a>{' · '}<a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Privacidad de Google</a>. La consulta se envía a YouTube si el proveedor está habilitado.</p>
 {enabled===false&&<p>Búsqueda automática de YouTube sin configurar o backend no disponible. Los enlaces directos siguen disponibles.</p>}
 {busy&&<p role="status">Buscando videos de YouTube… <button type="button" onClick={cancel}>Cancelar YouTube</button></p>}
 {searchError&&<p role="status">{searchError}</p>}
 {enabled===true&&<a href="https://www.youtube.com/" target="_blank" rel="noreferrer" aria-label="YouTube, fuente de resultados"><span style={{display:'inline-block',position:'relative',overflow:'hidden',width:154,height:37,background:'#fff'}}><img alt="YouTube" src="https://developers.google.com/static/youtube/images/youtube-logos-2x.png" style={{position:'absolute',width:205,height:371,maxWidth:'none',left:-25,top:-34}}/></span></a>}
 {enabled===true&&!busy&&!searchError&&!videos.length&&<p>Sin videos relevantes de YouTube en las páginas consultadas.</p>}
 {videos.map(v=><article key={v.id} data-youtube-id={v.id} aria-label="Video externo de YouTube">
 {v.artwork&&<img src={v.artwork} alt="" width={120} loading="lazy" referrerPolicy="no-referrer"/>}<strong>{v.title}</strong><p>{v.channel} · Canal de YouTube · {v.duration===null?'Duración no disponible':formatTime(v.duration)}</p>
 <button disabled={!online||nativeBusy} className="secondary" onClick={()=>{const media=externalMedia('https://www.youtube.com/watch?v='+v.id);if(media)open({...media,title:v.title});}}>Abrir reproductor de YouTube</button></article>)}
 {next&&pages<3&&<button type="button" className="secondary" disabled={busy||request.signal.aborted} onClick={()=>void load(request,next)}>Más videos de YouTube</button>}
 {next&&pages>=3&&<p>Límite de tres páginas por búsqueda para proteger la cuota.</p>}
 </section>}
 {error&&<p role="status">{error}</p>}
 {active&&<section aria-label="Reproductor externo activo"><p>{active.title} · {active.provider==='audiomack'?'Audiomack':'YouTube'}</p><button className="secondary" onClick={()=>setActive(undefined)}>Cerrar reproductor externo</button><iframe title={'Reproductor oficial de '+active.provider} src={active.embed} width="100%" height={active.provider==='youtube'?315:252} allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/><p><a href={active.url} target="_blank" rel="noreferrer">Abrir en el sitio oficial si no está disponible aquí</a></p></section>}
 </section>;
}
