import {useEffect,useRef,useState} from 'react';
import {connectResolver,disconnectResolver,resolverAllowed,resolverEnabled,resolverTracks} from './authorized-resolver';
import {usePlayer} from './playback';
export function ResolverSettings({online,onChange}:{online:boolean;onChange:(connected:boolean)=>void}){
 const [connected,setConnected]=useState(resolverEnabled),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const c=useRef<AbortController|null>(null);
 const resolutionMs=usePlayer(s=>s.resolverMs),playingMs=usePlayer(s=>s.resolverPlayingMs);
 const playerError=usePlayer(s=>s.track?.source==='resolver'?s.error:'');
 useEffect(()=>()=>c.current?.abort(),[]);
 if(!resolverAllowed(location.hostname))return null;
 async function connect(){
  if(c.current||!online)return;
  const ctrl=new AbortController();c.current=ctrl;setBusy(true);setMessage('');
  try{const r=await connectResolver(ctrl.signal);if(ctrl.signal.aborted)return;setConnected(true);onChange(true);setMessage('yt-dlp '+r.version+' · comprobación '+r.latency+' ms');}
  catch(e){if(!ctrl.signal.aborted)setMessage(e instanceof Error?e.message:'Error de conexión.');}
  finally{c.current=null;if(!ctrl.signal.aborted)setBusy(false);}
 }
 return <section className="panel" aria-label="Resolver autorizado"><h2>Resolución dinámica · yt-dlp</h2>
 <p>Estado: {connected?'Conectado · yt-dlp 2026.12.12':'Desconectado'} · {resolverTracks().length} grabaciones CC0 registradas. Streaming nativo; descarga deshabilitada durante el piloto.</p>
 <p><a href="https://opengoldbergvariations.org/" target="_blank" rel="noreferrer">Open Goldberg Variations</a> · Kimiko Ishizaka · <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noreferrer">CC0 1.0</a></p>
 {connected?<button className="secondary" onClick={()=>{disconnectResolver();setConnected(false);setMessage('Desconectado.');onChange(false);}}>Desconectar resolver</button>:<button className="secondary" disabled={!online||busy} onClick={()=>void connect()}>{busy?'Comprobando…':'Conectar resolver autorizado'}</button>}
 {message&&<p role="status">{message}</p>}{resolutionMs!==undefined&&<p>Última resolución: {resolutionMs} ms</p>}{playingMs!==undefined&&<p>Selección hasta playing: {playingMs} ms</p>}{playerError&&<p role="alert">{playerError}</p>}
 </section>;
}
