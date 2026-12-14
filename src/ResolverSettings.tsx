import {useEffect,useRef,useState} from 'react';
import {connectResolver,disconnectResolver,resolverAllowed,resolverTracks} from './authorized-resolver';
import {youtubeAuthorizations,youtubePersonalEnabled} from './youtube-native';
import {usePlayer} from './playback';
export function ResolverSettings({online,connected,onChange}:{online:boolean;connected:boolean;onChange:(connected:boolean)=>void}){
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const c=useRef<AbortController|null>(null);
 const resolutionMs=usePlayer(s=>s.resolverMs),playingMs=usePlayer(s=>s.resolverPlayingMs);
 const playerError=usePlayer(s=>s.track?.source==='resolver'||s.track?.source==='youtube'?s.error:'');
 const youtubeVideos=youtubeAuthorizations();
 useEffect(()=>()=>{c.current?.abort();c.current=null;},[]);
 if(!resolverAllowed(location.hostname))return null;
 async function connect(){
  if(c.current||!online)return;
  const ctrl=new AbortController();c.current=ctrl;setBusy(true);setMessage('');
  try{const r=await connectResolver(ctrl.signal);if(ctrl.signal.aborted)return;onChange(true);setMessage('yt-dlp '+r.version+' · comprobación '+r.latency+' ms');}
  catch(e){if(!ctrl.signal.aborted)setMessage(e instanceof Error?e.message:'Error de conexión.');}
  finally{if(c.current===ctrl)c.current=null;setBusy(false);}
 }
 return <section className="panel" aria-label="Resolver autorizado"><h2>Resolución dinámica · yt-dlp</h2>
 <p>Estado: {connected?'Conectado · yt-dlp 2026.12.12':'Desconectado'} · {resolverTracks().length} grabaciones CC0 · {youtubeVideos.length} videos autorizados por ID. Streaming nativo; descarga deshabilitada.</p>
 {youtubePersonalEnabled()&&<p role="status">Modo personal experimental activo · reproduce resultados sin registro individual cuando la fuente esté disponible. Sin descarga.</p>}
 {youtubeVideos.length>0?<ul>{youtubeVideos.map(video=><li key={video.id}>{video.title} · {video.artist} · {video.id} · Autorización registrada en el servidor</li>)}</ul>:youtubePersonalEnabled()?null:<p>El registro está vacío. En Vercel Preview configura <code>LANZO_YOUTUBE_AUTHORIZATIONS_JSON</code>; en local puedes usar <code>.vercel/youtube-authorizations.json</code>. Añade solo videos con permiso independiente y abre el Preview después del siguiente despliegue.</p>}
 <p><a href="https://opengoldbergvariations.org/" target="_blank" rel="noreferrer">Open Goldberg Variations</a> · Kimiko Ishizaka · <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">CC0 1.0</a></p>
 {connected?<button className="secondary" onClick={()=>{disconnectResolver();setMessage('Desconectado.');onChange(false);}}>Desconectar resolver</button>:<button className="secondary" disabled={!online||busy} onClick={()=>void connect()}>{busy?'Comprobando…':'Conectar resolver autorizado'}</button>}
 {message&&<p role="status">{message}</p>}{resolutionMs!==undefined&&<p>Última resolución: {resolutionMs} ms</p>}{playingMs!==undefined&&<p>Selección hasta playing: {playingMs} ms</p>}{playerError&&<p role="alert">{playerError}</p>}
 </section>;
}
