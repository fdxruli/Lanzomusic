import {useEffect,useRef,useState} from 'react';
import {disabledMusicMessage,externalMedia,youtubeSearch,type ExternalMedia} from './external';
import {formatTime,type Track} from './model';
import {resolveRecording,type SourceCandidate} from './recording-resolution';
import {RecordingAssociation} from './RecordingAssociation';
import {musicRelevant,type MusicResult,type MusicMode} from './youtube-catalog';
import {authorizedYoutubeTrack,youtubeAuthorization,youtubePersonalEnabled} from './youtube-native';

export interface ExternalSearchRequest {query:string;kind:string;signal:AbortSignal}
export function ExternalPlayers({query,request,online,onOpen,candidates,onNative}:{query:string;request:ExternalSearchRequest|null;online:boolean;onOpen:(media:ExternalMedia,queue?:ExternalMedia[])=>string|undefined;candidates:SourceCandidate[];onNative:(track:Track,queue:Track[])=>void}){
 const modeFor=(kind:string):MusicMode=>kind==='Artistas'?'artist':kind==='Álbumes'?'album':'song';
 const [link,setLink]=useState(''),[videos,setVideos]=useState<MusicResult[]>([]),[error,setError]=useState(''),[searchError,setSearchError]=useState(''),[busy,setBusy]=useState(false),[enabled,setEnabled]=useState<boolean>(),[reason,setReason]=useState<import('./youtube-catalog').MusicPage['reason']>(),[next,setNext]=useState<string|null>(null),[pages,setPages]=useState(0);
 const ctrl=useRef<AbortController|null>(null);const [,setBindingRevision]=useState(0);
 const open=(media:ExternalMedia,queue?:ExternalMedia[])=>{setError(onOpen(media,queue)??'');};
 const asMedia=(v:MusicResult):ExternalMedia|undefined=>{
  if(v.kind!=='song'&&v.kind!=='video')return;
  const media=externalMedia('https://www.youtube.com/watch?v='+v.id);
  return media?{...media,title:v.title,artist:v.artists.join(', '),artwork:v.artwork}:undefined;
 };
 const availabilityFor=(v:MusicResult)=>{
  const authorized=online?authorizedYoutubeTrack(v):undefined;
  const registered=!!youtubeAuthorization(v.id);
  return authorized?{kind:'remote' as const,track:authorized,identity:registered?'authorized-video' as const:'personal-preview' as const,permission:registered?'Video registrado por ID con autorización independiente':'Modo personal experimental; disponibilidad sujeta a la fuente',capabilities:{stream:true as const,offline:false as const,download:false as const,background:true as const}}:resolveRecording(v,candidates,online);
 };
 async function load(r:ExternalSearchRequest,token?:string){
  if(r.signal.aborted)return;
  ctrl.current?.abort();const c=new AbortController();ctrl.current=c;
  const abort=()=>c.abort(r.signal.reason);r.signal.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(()=>c.abort(new Error('Tiempo de espera agotado')),12000);
  setBusy(true);setSearchError('');
  try{
   const result=await youtubeSearch(r.query,c.signal,modeFor(r.kind),token);
   if(c.signal.aborted||ctrl.current!==c)return;
   setEnabled(result.enabled);setReason(result.reason);setNext(result.nextPageToken);
   const matches=result.items.filter(v=>musicRelevant(v,r.query,modeFor(r.kind)));
   setVideos(old=>token?[...new Map([...old,...matches].map(v=>[v.kind+':'+v.id,v])).values()]:matches);
   setPages(old=>token?old+1:1);
  }catch(e){if(ctrl.current===c&&!r.signal.aborted&&(!c.signal.aborted||c.signal.reason instanceof Error))setSearchError(c.signal.aborted?'Tiempo de espera agotado.':e instanceof Error?e.message:'YouTube no disponible.');}
  finally{clearTimeout(timer);r.signal.removeEventListener('abort',abort);if(ctrl.current===c)setBusy(false);}
 }
 useEffect(()=>{
  ctrl.current?.abort();ctrl.current=null;setVideos([]);setNext(null);setPages(0);setBusy(false);setSearchError('');setEnabled(undefined);setReason(undefined);
  if(request&&online&&request.query.trim().length>=2)void load(request);
  return()=>{ctrl.current?.abort();ctrl.current=null;};
 },[request,online]);
 const cancel=()=>{ctrl.current?.abort();ctrl.current=null;setBusy(false);};
 return <section className="panel" aria-label="Fuentes externas"><h2>{youtubePersonalEnabled()?'YouTube Music · modo personal':'Reproductores externos'}</h2><p>{youtubePersonalEnabled()?'La selección musical intenta reproducir audio nativo. ':'Audio o video mediante el reproductor oficial. '} La disponibilidad depende de la fuente, región y permisos. Cola externa temporal para YouTube; sin descarga ni reproducción offline.</p>
 <form className="search" onSubmit={e=>{e.preventDefault();const media=externalMedia(link);if(media)open(media);else setError('Introduce un enlace HTTPS válido de una canción de Audiomack o un video de YouTube.');}}><input aria-label="Enlace de canción o video" placeholder="Pegar enlace de Audiomack o YouTube" value={link} onChange={e=>setLink(e.target.value)}/><button className="secondary">Abrir reproductor</button></form>
 {error&&<p role="alert">{error}</p>}
 {query.trim()&&online&&<p><a href={'https://www.youtube.com/results?search_query='+encodeURIComponent(query)} target="_blank" rel="noreferrer">Buscar en YouTube (sitio oficial)</a>{' · '}<a href={'https://musicbrainz.org/search?type=recording&query='+encodeURIComponent(query)} target="_blank" rel="noreferrer">Consultar MusicBrainz (solo metadatos)</a></p>}
 {request&&online&&<section aria-label="Resultados externos de YouTube">
 <h3>YouTube Music · {request.kind}</h3>
 <p>Metadatos del catálogo externo. La identidad de grabación y la disponibilidad del reproductor no están verificadas. Cola temporal de resultados seleccionables; sin descarga ni offline.</p>
 <p><a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">Condiciones de YouTube</a>{' · '}<a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Privacidad de Google</a>.</p>
 {enabled===false&&<p>{disabledMusicMessage(reason)} Los enlaces directos siguen disponibles.</p>}
 {busy&&<p role="status">Buscando en YouTube Music… <button type="button" onClick={cancel}>Cancelar YouTube</button></p>}
 {searchError&&<p role="status">{searchError}</p>}
 {enabled===true&&!busy&&!searchError&&videos.length>0&&<p>Proveedor disponible en esta consulta.</p>}
 {enabled===true&&!busy&&!searchError&&!videos.length&&<p>Sin coincidencias musicales en las páginas consultadas.</p>}
 {videos.map(v=>{const availability=availabilityFor(v);return <article key={v.kind+':'+v.id} data-youtube-id={v.id} aria-label="Resultado externo de YouTube">
 {v.artwork&&<img src={v.artwork} alt="" width={120} loading="lazy" referrerPolicy="no-referrer"/>}<strong>{v.title}</strong><p>{v.kind==='song'?'Canción':v.kind==='video'?'Video (canal, no crédito de artista)':v.kind==='artist'?'Artista':'Álbum'} · YouTube Music</p>
 {v.artists.length>0&&<p>{v.artists.join(', ')}</p>}{v.channel&&<p>{v.channel}</p>}{v.album&&<p>{v.album}</p>}{(v.kind==='song'||v.kind==='video')&&<p>{v.duration===null?'Duración no disponible':formatTime(v.duration)}{v.version?' · '+v.version:''}</p>}
 {(v.kind==='song'||v.kind==='video')&&<p className="source">{availability.kind==='local'?'Copia local · '+(availability.identity==='owner'?'asociación declarada':'identidad acreditada'):availability.kind==='remote'?availability.track.source==='youtube'?(availability.identity==='personal-preview'?'YouTube nativo · modo personal experimental':'YouTube nativo · autorización registrada por videoId'):(availability.track.source==='navidrome'?'Navidrome · ':availability.track.source==='resolver'?'Audio CC0 · ':'Audio directo · ')+(availability.identity==='owner'?'asociación y permiso declarados':'identidad acreditada'):availability.kind==='external'?'Sin audio nativo acreditado · alternativa externa':availability.reason}</p>}
 {availability.kind==='local'||availability.kind==='remote'?<button className="primary external-play-action" aria-label={'Reproducir en Lanzo Music: '+v.title} onClick={()=>{const queue=videos.flatMap(item=>{const resolved=availabilityFor(item);return resolved.kind==='local'||resolved.kind==='remote'?[resolved.track]:[];});onNative(availability.track,queue);}}>Reproducir en Lanzo Music</button>:null}
 {availability.kind==='external'?<RecordingAssociation result={v} candidates={candidates} onChange={()=>setBindingRevision(x=>x+1)}/>:null}
 {(v.kind==='song'||v.kind==='video')&&online&&!(availability.kind==='remote'&&(availability.track.source==='navidrome'||availability.track.source==='resolver'||availability.track.source==='youtube'))&&!(availability.kind==='local'&&(availability.track.source==='navidrome'||availability.track.source==='resolver'))?<button className="primary external-play-action" aria-label={'Abrir reproductor de YouTube: '+v.title} onClick={()=>{const media=asMedia(v);if(media)open(media,videos.flatMap(item=>{const source=asMedia(item);return source?[source]:[];}));else setError('La referencia de YouTube no es válida.');}}>▶ Abrir reproductor de YouTube</button>:v.kind==='artist'||v.kind==='album'?<a href={'https://music.youtube.com/browse/'+encodeURIComponent(v.id)} target="_blank" rel="noreferrer">Ver {v.kind==='artist'?'artista':'álbum'} en YouTube Music</a>:null}</article>;})}
 {next&&pages<3&&<button type="button" className="secondary" disabled={busy||request.signal.aborted} onClick={()=>void load(request,next)}>Más resultados de YouTube</button>}
 </section>}
  </section>;
}

// Explicit, single-query owner diagnostic. Credentials remain in this component's memory only.
export function OwnerYoutubeTest({online}:{online:boolean}){
 const [secret,setSecret]=useState(''),[query,setQuery]=useState('Elías Medina'),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[items,setItems]=useState<MusicResult[]>([]);
 const ctrl=useRef<AbortController|null>(null);
 useEffect(()=>()=>ctrl.current?.abort(),[]);
 async function run(){
  if(!online||busy||ctrl.current||secret.length<32)return;
  const c=new AbortController();ctrl.current=c;const credential=secret;setSecret('');setBusy(true);setStatus('');setItems([]);
  const start=performance.now(),timer=setTimeout(()=>c.abort(new DOMException('Timeout','TimeoutError')),12000);
  try{
   const result=await youtubeSearch(query,c.signal,'song',undefined,credential);
   if(c.signal.aborted)return;
   setItems(result.items);
   setStatus((result.enabled?(result.items.length?'Proveedor disponible: '+result.items.length+' resultado(s).':'Sin resultados en la primera página.'):disabledMusicMessage(result.reason))+' · '+Math.round(performance.now()-start)+' ms');
  }catch(e){if(ctrl.current===c)setStatus((c.signal.aborted?'Tiempo de espera agotado.':e instanceof Error?e.message:'Error de consulta.')+' · '+Math.round(performance.now()-start)+' ms');}
  finally{clearTimeout(timer);if(ctrl.current===c){ctrl.current=null;setBusy(false);}}
 }
 return <section className="panel"><h2>Diagnóstico privado de YouTube Music</h2><details><summary>Prueba experimental del propietario</summary><p>Requiere habilitación en el servidor, credencial propia de Lanzo Music y acceso automatizado acreditado por el proveedor. No activa la búsqueda pública ni guarda la credencial.</p><form onSubmit={e=>{e.preventDefault();void run();}}><label>Consulta <select value={query} onChange={e=>setQuery(e.target.value)} disabled={busy}><option>Elías Medina</option><option>Elías Medina Mi Soldadita</option><option>Elías Medina No Discutamos</option></select></label><label>Credencial privada <input type="password" autoComplete="off" value={secret} onChange={e=>setSecret(e.target.value)} minLength={32} maxLength={256} required disabled={busy}/></label><button type="submit" className="secondary" disabled={!online||busy||secret.length<32}>{busy?'Consultando…':'Ejecutar prueba privada'}</button></form>{status&&<p role="status">{status}</p>}{items.map(v=><article key={v.kind+':'+v.id}>{v.artwork&&<img src={v.artwork} alt="" width={80} referrerPolicy="no-referrer"/>}<strong>{v.title}</strong><p>{v.artists.join(', ')} · {v.album??'Álbum no disponible'} · {v.duration===null?'Duración no disponible':formatTime(v.duration)} · ID musical: {v.id}</p></article>)}</details></section>;
}
