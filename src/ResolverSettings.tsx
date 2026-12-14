import {useEffect,useRef,useState} from 'react';
import {connectResolver,disconnectResolver,resolverAllowed,resolverEnabled,resolverTracks} from './authorized-resolver';
import {youtubeAuthorizations} from './youtube-native';
import {usePlayer} from './playback';
export function ResolverSettings({online,onChange}:{online:boolean;onChange:(connected:boolean)=>void}){
 const [connected,setConnected]=useState(resolverEnabled),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const c=useRef<AbortController|null>(null);
 const resolutionMs=usePlayer(s=>s.resolverMs),playingMs=usePlayer(s=>s.resolverPlayingMs);
 const playerError=usePlayer(s=>s.track?.source==='resolver'||s.track?.source==='youtube'?s.error:'');
 const youtubeVideos=youtubeAuthorizations();
 useEffect(()=>()=>{c.current?.abort();c.current=null;},[]);
 if(!resolverAllowed(location.hostname))return null;
 async function connect(){
  if(c.current||!online)return;
  const ctrl=new AbortController();c.current=ctrl;setBusy(true);setMessage('');
  try{const r=await connectResolver(ctrl.signal);if(ctrl.signal.aborted)return;setConnected(true);onChange(true);setMessage('yt-dlp '+r.version+' · comprobación '+r.latency+' ms');}
  catch(e){if(!ctrl.signal.aborted)setMessage(e instanceof Error?e.message:'Error de conexión.');}
  finally{if(c.current===ctrl)c.current=null;setBusy(false);}
 }
 return <section className="panel" aria-label="Resolver autorizado"><h2>Resolución dinámica · yt-dlp</h2>
 <p>Estado: {connected?'Conectado · yt-dlp 2026.12.12':'Desconectado'} · {resolverTracks().length} grabaciones CC0 · {youtubeVideos.length} videos autorizados por ID. Streaming nativo; descarga deshabilitada.</p>
 {youtubeVideos.length>0?<ul>{youtubeVideos.map(video=><li key={video.id}>{video.title} · {video.artist} · {video.id} · <a href={video.evidence} target="_blank" rel="noreferrer">Evidencia de autorización</a></li>)}</ul>:<p>El registro local está vacío. Añade solo videos con permiso independiente en <code>.vercel/youtube-authorizations.json</code> y vuelve a conectar el resolver.</p>}
 <p><a href="https://opengoldbergvariations.org/" target="_blank" rel="noreferrer">Open Goldberg Variations</a> · Kimiko Ishizaka · <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">CC0 1.0</a></p>
 {connected?<button className="secondary" onClick={()=>{disconnectResolver();setConnected(false);setMessage('Desconectado.');onChange(false);}}>Desconectar resolver</button>:<button className="secondary" disabled={!online||busy} onClick={()=>void connect()}>{busy?'Comprobando…':'Conectar resolver autorizado'}</button>}
 {message&&<p role="status">{message}</p>}{resolutionMs!==undefined&&<p>Última resolución: {resolutionMs} ms</p>}{playingMs!==undefined&&<p>Selección hasta playing: {playingMs} ms</p>}{playerError&&<p role="alert">{playerError}</p>}
 </section>;
}
