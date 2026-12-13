import {useEffect,useLayoutEffect,useRef} from 'react';
import {bindExternal,externalReady,externalState,externalTime,isCurrentExternal,resumeExternal,suspendExternal,type ExternalSession,type ExternalStatus} from './playback-coordinator';

type YTInstance={destroy:()=>void;playVideo:()=>void;pauseVideo:()=>void;seekTo:(seconds:number,allowSeekAhead:boolean)=>void;getCurrentTime:()=>number;getDuration:()=>number};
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
const states:Record<number,{kind:ExternalStatus;message:string}>={
 [-1]:{kind:'ready',message:'Listo. Pulsa reproducir.'},
 0:{kind:'ended',message:'Reproducción finalizada.'},
 1:{kind:'playing',message:'Reproducción activa · YouTube'},
 2:{kind:'paused',message:'Pausado'},
 3:{kind:'buffering',message:'Cargando medios…'},
 5:{kind:'ready',message:'Video preparado. Pulsa reproducir.'}
};
function Frame({session}:{session:ExternalSession}){
 const host=useRef<HTMLDivElement>(null);
 // A token identifies one physical iframe. Position updates never remount it.
 const {token,media,autoplay}=session;
 useEffect(()=>{
  const container=host.current;if(!container||!isCurrentExternal(token))return;
  let disposed=false,player:YTInstance|undefined,confirmed=false,ready=false;
  const frame=document.createElement('iframe');
  const url=new URL(media.embed);
  if(media.provider==='youtube'){url.searchParams.set('enablejsapi','1');url.searchParams.set('origin',location.origin);}
  frame.title='Reproductor oficial de '+media.provider;
  frame.src=url.href;frame.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.className='external-frame'+(media.provider==='youtube'?' youtube-frame':'');
  const report=(kind:ExternalStatus,message:string)=>{if(!disposed)externalState(token,kind,message);};
  const sample=()=>{if(!disposed&&ready&&player){try{externalTime(token,player.getCurrentTime(),player.getDuration());}catch{/* SDK has not supplied time yet */}}};
  const visible=()=>{
   if(document.visibilityState==='hidden')return false;
   if(document.fullscreenElement===frame)return true;
   const rect=frame.getBoundingClientRect(),bounds=container.closest('main')?.getBoundingClientRect();
   return rect.width>=200&&rect.height>=200&&rect.top>=-2&&rect.bottom<=window.innerHeight+2&&(!bounds||rect.top>=bounds.top-2&&rect.bottom<=bounds.bottom+2);
  };
  const suspend=(message:string)=>{if(!disposed)suspendExternal(token,message);};
  const play=()=>{if(!visible()){suspend('Video fuera del área visible. Amplía la ventana o gira el dispositivo y vuelve a abrirlo.');return;}player?.playVideo();};
  frame.onload=()=>{if(!confirmed)report('unverified','Marco abierto; reproducción no confirmada. Usa los controles del proveedor.');};
  frame.onerror=()=>report('error','No se pudo cargar el marco del proveedor.');
  const timeout=setTimeout(()=>{if(!confirmed)report('unverified','Estado del proveedor no confirmado. Usa sus controles o el enlace oficial.');},15000);
  const interval=setInterval(sample,500);
  const hidden=()=>{if(document.visibilityState==='hidden')suspend('Reproductor detenido al salir de la aplicación.');};
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.intersectionRatio<0.95)&&document.fullscreenElement!==frame)suspend('Video fuera del área visible. Amplía la ventana o gira el dispositivo y vuelve a abrirlo.');
  },{threshold:[0,0.95,1]});
  const dispose=()=>{
   if(disposed)return;disposed=true;clearTimeout(timeout);clearInterval(interval);observer.disconnect();document.removeEventListener('visibilitychange',hidden);frame.onload=null;frame.onerror=null;
   try{player?.destroy();}catch{/* provider cleanup */}finally{container.replaceChildren();}
  };
  const unregister=bindExternal(token,{dispose,play,pause:()=>player?.pauseVideo(),seek:seconds=>{player?.seekTo(seconds,true);sample();}});
  if(disposed)return unregister;
  container.append(frame);observer.observe(frame);document.addEventListener('visibilitychange',hidden);
  if(document.visibilityState==='hidden'){hidden();return unregister;}
  if(media.provider==='youtube')void youtubeApi().then(api=>{
   if(disposed)return;
   player=new api.Player(frame,{events:{
    onReady:()=>{if(disposed)return;confirmed=true;ready=true;clearTimeout(timeout);externalReady(token);sample();if(autoplay)play();},
    onStateChange:event=>{const next=states[event.data];if(!disposed&&next){confirmed=true;clearTimeout(timeout);if(event.data===1&&!visible()){suspend('Reproductor detenido: el video debe permanecer visible.');return;}sample();report(next.kind,next.message);}},
    onError:event=>{confirmed=true;clearTimeout(timeout);report('error','YouTube · Error '+event.data+': '+errorText(event.data));},
    onAutoplayBlocked:()=>{confirmed=true;clearTimeout(timeout);report('ready','El navegador bloqueó el inicio automático. Pulsa reproducir.');}
   }});
  }).catch(()=>{if(!confirmed)report('unverified','Diagnóstico de YouTube no disponible. Usa los controles del video o el enlace oficial.');});
  return unregister;
 },[token,media,autoplay]);
 return <div ref={host} className="external-frame-host"/>;
}
export function ExternalPlayer({session,online,covered,onClose}:{session:ExternalSession;online:boolean;covered:boolean;onClose:()=>void}){
 const panel=useRef<HTMLElement>(null);
 const {media,token,status}=session;
 useLayoutEffect(()=>{panel.current?.focus({preventScroll:true});},[]);
 useLayoutEffect(()=>{if(!online||covered)suspendExternal(token,!online?'Sin conexión. El reproductor externo se ha detenido.':'Reproductor detenido mientras hay un diálogo abierto.');},[online,covered,token]);
 const provider=media.provider==='youtube'?'YouTube':'Audiomack';
 return <section ref={panel} tabIndex={-1} id="external-player" className="panel external-player unified-external" aria-label="Reproductor externo activo">
  <div className="external-player-heading"><strong>{provider} · reproductor oficial</strong><div className="external-panel-actions"><a href={media.url} target="_blank" rel="noreferrer" aria-label="Abrir en el sitio oficial si no está disponible aquí">Abrir en {provider}</a><button className="secondary" onClick={onClose}>Cerrar reproductor externo</button></div></div>
  {!online||covered||status==='suspended'?<div className="external-suspended">{online&&!covered&&<button className="primary" onClick={()=>resumeExternal()}>Volver a abrir reproductor</button>}</div>:<Frame key={token} session={session}/>}
 </section>;
}
