import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {ExternalMedia} from './external';

type YTInstance={destroy:()=>void;pauseVideo:()=>void};
type YTEvent={target:YTInstance;data:number};
type YTApi={Player:new (element:HTMLIFrameElement,options:{events:{onReady:()=>void;onStateChange:(event:YTEvent)=>void;onError:(event:YTEvent)=>void;onAutoplayBlocked:()=>void}})=>YTInstance};
type YTWindow=Window&{YT?:YTApi;onYouTubeIframeAPIReady?:()=>void};
let apiRequest:Promise<YTApi>|undefined;
function youtubeApi():Promise<YTApi>{
 const w=window as YTWindow;
 if(w.YT?.Player)return Promise.resolve(w.YT);
 if(apiRequest)return apiRequest;
 const request=new Promise<YTApi>((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;
  const prior=w.onYouTubeIframeAPIReady;
  const cleanup=()=>{clearTimeout(timer);script.onerror=null;if(w.onYouTubeIframeAPIReady===ready)w.onYouTubeIframeAPIReady=prior;};
  const fail=()=>{cleanup();script.remove();reject(new Error('SDK de YouTube no disponible'));};
  const ready=()=>{cleanup();if(w.YT?.Player)resolve(w.YT);else reject(new Error('SDK incompleto'));prior?.();};
  const timer=setTimeout(fail,12000);
  w.onYouTubeIframeAPIReady=ready;script.onerror=fail;document.head.append(script);
 });
 apiRequest=request;
 void request.catch(()=>{if(apiRequest===request)apiRequest=undefined;});
 return request;
}
const errorText=(code:number)=>({
 2:'Referencia de video inválida.',
 5:'El reproductor HTML5 no pudo reproducir el video.',
 100:'Video eliminado, privado o no disponible.',
 101:'El propietario no permite reproducir este video fuera de YouTube.',
 150:'El propietario no permite reproducir este video fuera de YouTube.',
 153:'YouTube no pudo identificar el sitio de origen.'
 } as Record<number,string>)[code]??'YouTube informó un error de reproducción.';
type FrameStatus={kind:'loading'|'unverified'|'ready'|'playing'|'paused'|'buffering'|'ended'|'error';message:string};
const loading:FrameStatus={kind:'loading',message:'Cargando reproductor externo…'};
const unverified:FrameStatus={kind:'unverified',message:'Marco abierto; reproducción no confirmada. Usa los controles del proveedor.'};
const states:Record<number,FrameStatus>={
 [-1]:{kind:'ready',message:'Reproductor listo. Pulsa reproducir en el video.'},
 0:{kind:'ended',message:'Reproducción finalizada.'},
 1:{kind:'playing',message:'YouTube informa reproducción activa.'},
 2:{kind:'paused',message:'Reproducción pausada.'},
 3:{kind:'buffering',message:'Cargando medios…'},
 5:{kind:'ready',message:'Video preparado. Pulsa reproducir en el video.'}
};
function Frame({media,onSuspend}:{media:ExternalMedia;onSuspend:()=>void}){
 const host=useRef<HTMLDivElement>(null);
 const suspend=useRef(onSuspend);suspend.current=onSuspend;
 const [status,setStatus]=useState<FrameStatus>(loading);
 useEffect(()=>{
  const container=host.current;if(!container)return;
  let disposed=false,player:YTInstance|undefined,confirmed=false;
  const frame=document.createElement('iframe');
  const url=new URL(media.embed);
  if(media.provider==='youtube'){url.searchParams.set('enablejsapi','1');url.searchParams.set('origin',location.origin);}
  frame.title='Reproductor oficial de '+media.provider;
  frame.src=url.href;frame.allow='encrypted-media; fullscreen; picture-in-picture';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.className='external-frame'+(media.provider==='youtube'?' youtube-frame':'');
  const report=(value:FrameStatus)=>{if(!disposed)setStatus(value);};
  frame.onload=()=>{if(!confirmed)report(unverified);};
  frame.onerror=()=>report({kind:'error',message:'No se pudo cargar el marco del proveedor.'});
  container.append(frame);
  const timeout=setTimeout(()=>{if(!confirmed)report({kind:'unverified',message:'No se pudo confirmar el estado del proveedor. Prueba sus controles o abre el sitio oficial.'});},15000);
  if(media.provider==='youtube')void youtubeApi().then(api=>{
   if(disposed)return;
   player=new api.Player(frame,{events:{
    onReady:()=>{confirmed=true;clearTimeout(timeout);report(states[-1]);},
    onStateChange:event=>{const next=states[event.data];if(next){confirmed=true;clearTimeout(timeout);report(next);}},
    onError:event=>{confirmed=true;clearTimeout(timeout);report({kind:'error',message:'YouTube · Error '+event.data+': '+errorText(event.data)});},
    onAutoplayBlocked:()=>{confirmed=true;clearTimeout(timeout);report({kind:'ready',message:'El navegador bloqueó el inicio automático. Pulsa reproducir en el video.'});}
   }});
  }).catch(()=>{if(!confirmed)report({kind:'unverified',message:'Diagnóstico de YouTube no disponible. Usa los controles del video o el enlace oficial.'});});
  // Never continue a hidden external player in a background tab.
  const hidden=()=>{if(document.visibilityState==='hidden'){try{player?.pauseVideo();}finally{suspend.current();}}};
  document.addEventListener('visibilitychange',hidden);
  return()=>{disposed=true;clearTimeout(timeout);document.removeEventListener('visibilitychange',hidden);frame.onload=null;frame.onerror=null;try{player?.destroy();}catch{/* provider cleanup */}finally{container.replaceChildren();}};
 },[media]);
 return <><p role="status" data-playback-state={status.kind}>{status.message}</p><div ref={host} className="external-frame-host"/></>;
}
export function ExternalPlayer({media,online,covered,onClose}:{media:ExternalMedia;online:boolean;covered:boolean;onClose:()=>void}){
 const panel=useRef<HTMLElement>(null);
 const [suspended,setSuspended]=useState(false),[revision,setRevision]=useState(0);
 useLayoutEffect(()=>{panel.current?.focus({preventScroll:true});panel.current?.scrollIntoView({block:'start'});},[]);
 useEffect(()=>{if(!online||covered)setSuspended(true);},[online,covered]);
 const provider=media.provider==='youtube'?'YouTube':'Audiomack';
 return <section ref={panel} tabIndex={-1} className="panel external-player" aria-label="Reproductor externo activo">
  <div className="external-player-heading"><div><h2>{media.title}</h2><p>{media.artist?media.artist+' · ':''}{provider} · Reproductor externo</p></div><button className="secondary" onClick={onClose}>Cerrar reproductor externo</button></div>
  <p>Usa los controles del reproductor oficial. El audio local permanece detenido mientras esté abierto.</p>
  {!online?<p role="status">Sin conexión. El reproductor externo se ha detenido.</p>:covered?<p role="status">Reproductor detenido mientras hay un diálogo abierto.</p>:suspended?<><p role="status">Reproductor detenido. Pulsa para abrirlo de nuevo.</p><button className="primary" onClick={()=>{setSuspended(false);setRevision(n=>n+1);}}>Volver a abrir reproductor</button></>:<Frame key={revision} media={media} onSuspend={()=>setSuspended(true)}/>}
  <p><a href={media.url} target="_blank" rel="noreferrer">Abrir en el sitio oficial si no está disponible aquí</a></p>
 </section>;
}
