import {useEffect,useRef,useState} from 'react';
import {connectDemo,demoAllowed,demoEnabled,disconnectDemo} from './navidrome/client';
export function NavidromeSettings({online,onChange}:{online:boolean;onChange:(connected:boolean)=>void}){
 const [connected,setConnected]=useState(demoEnabled),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const ctrl=useRef<AbortController|null>(null);
 useEffect(()=>()=>{ctrl.current?.abort();},[]);
 if(!demoAllowed(location.hostname))return null;
 async function connect(){
  if(ctrl.current||!online)return;
  const c=new AbortController();ctrl.current=c;setBusy(true);setMessage('');
  const timer=setTimeout(()=>c.abort(new Error('Tiempo de espera agotado')),10000);
  const start=performance.now();
  try{const r=await connectDemo(c.signal);setConnected(true);onChange(true);setMessage('Conectado · '+r.version+' · '+Math.round(performance.now()-start)+' ms · '+r.extensions.length+' extensiones.');}
  catch(e){if(!c.signal.aborted||c.signal.reason instanceof Error)setMessage('No se pudo conectar: '+(e instanceof Error?e.message:'Error de conexión'));}
  finally{clearTimeout(timer);ctrl.current=null;if(!c.signal.aborted||c.signal.reason instanceof Error)setBusy(false);}
 }
 return <section className="panel" aria-label="Navidrome piloto"><h2>Navidrome · Demo oficial</h2><p>https://demo.navidrome.org · Solo pruebas de streaming. Descargas deshabilitadas.</p><p>Estado: {connected?'Conectado':'Desconectado'}</p>{connected?<button className="secondary" onClick={()=>{disconnectDemo();setConnected(false);setMessage('Desconectado.');onChange(false);}}>Desconectar Navidrome</button>:<button className="secondary" disabled={!online||busy} onClick={()=>void connect()}>{busy?'Conectando…':'Conectar Navidrome demo'}</button>}{message&&<p role="status">{message}</p>}</section>;
}
