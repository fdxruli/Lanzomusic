import { create } from 'zustand';
import { type Track,type Repeat,type ShuffleCycle,type PlayerSnapshot,nextIndex,shuffled,stepShuffle } from './model';
import { localAudio } from './storage';
import { providerFor } from './providers';
import { db,remember } from './db';
interface Player {track?:Track;queue:Track[];index:number;playing:boolean;loading:boolean;position:number;duration:number;volume:number;shuffle:boolean;repeat:Repeat;cycle:ShuffleCycle;error:string;}
export const usePlayer=create<Player>(()=>({queue:[],index:-1,playing:false,loading:false,position:0,duration:0,volume:1,shuffle:false,repeat:'off',cycle:shuffled(0,-1),error:''}));
const set=usePlayer.setState,get=usePlayer.getState;
const audio=new Audio();audio.preload='metadata';
let generation=0,controller:AbortController|undefined,objectUrl:string|undefined,recorded=false,sourceGeneration=-1,restored=false,init:Promise<void>|undefined,pendingPosition=0;
let timer:ReturnType<typeof setTimeout>|undefined;
let writes=Promise.resolve();
let externalBlocked=false;
export const isExternalPlaybackBlocked=()=>externalBlocked;
const externalMessage='Cierra el reproductor externo para reproducir audio de tu biblioteca.';
function nativeAllowed(){if(!externalBlocked)return true;set({error:externalMessage});return false;}
// Acquire synchronously before mounting an iframe; invalidate even a pending native resolve.
export function setExternalPlaybackBlocked(blocked:boolean){if(blocked===externalBlocked)return;externalBlocked=blocked;if(blocked){if(generation>0)generation++;controller?.abort();controller=undefined;unload();pendingPosition=0;set({playing:false,loading:false,error:''});}else if(get().error===externalMessage)set({error:''});syncMediaHandlers();media();updateMediaState(get());}
function snapshot():PlayerSnapshot{const {queue,index,position,volume,shuffle,repeat,cycle}=get();return {id:'player',queue,index,position,volume,shuffle,repeat,cycle};}
function persist(){if(!restored)return;const value=snapshot();writes=writes.catch(()=>{}).then(async()=>{await db.settings.put(value);}).catch(()=>{set({error:'No se pudo guardar el estado del reproductor.'});});}
function deferPersist(){if(!restored||timer)return;timer=setTimeout(()=>{timer=undefined;persist();},1000);}
export function initPlayer(){return init??= (async()=>{const seq=generation;try{const s=await db.settings.get('player');if(s&&seq===generation){const track=s.queue[s.index];audio.volume=Math.min(1,Math.max(0,s.volume));set({queue:s.queue,index:s.index,track,position:Math.max(0,s.position),duration:track?.duration||0,volume:audio.volume,shuffle:s.shuffle,repeat:s.repeat,cycle:s.cycle,playing:false,loading:false});media();}}catch{set({error:'No se pudo restaurar el reproductor.'});}finally{restored=true;}})();}
usePlayer.subscribe((s,p)=>{if(s.queue!==p.queue||s.index!==p.index||s.volume!==p.volume||s.repeat!==p.repeat||s.shuffle!==p.shuffle||s.cycle!==p.cycle||s.playing!==p.playing)persist();else if(s.position!==p.position)deferPersist();});
window.addEventListener('pagehide',()=>persist());
function unload(){sourceGeneration=-1;audio.pause();audio.removeAttribute('src');audio.load();if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=undefined;}}
function media(){if(!('mediaSession' in navigator))return;const t=get().track;try{navigator.mediaSession.metadata=!externalBlocked&&t?new MediaMetadata({title:t.title,artist:t.artist,album:t.album,artwork:t.artwork?[{src:t.artwork}]:[]}):null;}catch{/* unsupported */}}
const current=()=>sourceGeneration===generation&&!!audio.getAttribute('src');
async function playCurrent(seq=generation){if(!nativeAllowed()||seq!==generation)return;try{await audio.play();}catch(e){if(seq!==generation||(e instanceof DOMException&&e.name==='AbortError'))return;set({error:'No se pudo iniciar el audio. Pulsa reproducir o verifica el formato.',playing:false});}}
export async function start(t:Track,queue:Track[]=[t],index=queue.findIndex(x=>x.id===t.id),cycle?:ShuffleCycle,position=0){if(!nativeAllowed())return;const seq=++generation;await initPlayer();if(seq!==generation)return;const unique=[...new Map(queue.map(x=>[x.id,x])).values()];if(unique.length!==queue.length){queue=unique;index=queue.findIndex(x=>x.id===t.id);cycle=undefined;}controller?.abort();const c=new AbortController();controller=c;unload();recorded=false;pendingPosition=position;const old=get();const same=queue.length===old.queue.length&&queue.every((x,i)=>x.id===old.queue[i]?.id);set({track:t,queue,index,cycle:cycle??(same&&index===old.index?old.cycle:shuffled(queue.length,index)),playing:false,loading:true,error:'',position,duration:t.duration});media();try{const blob=await localAudio(t);if(seq!==generation)return;let src:string;if(blob){objectUrl=URL.createObjectURL(blob);src=objectUrl;}else{if(!navigator.onLine)throw Error('No hay una copia local válida y estás sin conexión.');if(t.source==='local')throw Error('Archivo local ausente o dañado.');src=await providerFor(t).resolve(t,c.signal);}if(seq!==generation)return;sourceGeneration=seq;audio.src=src;set({loading:false});await playCurrent(seq);}catch(e){if(seq===generation){unload();set({loading:false,error:e instanceof Error?e.message:'Error de reproducción'});}}}
export function toggle(){if(!nativeAllowed())return;const s=get();if(s.loading||!s.track)return;if(!current()){void start(s.track,s.queue,s.index,s.cycle,s.position);return;}if(audio.paused)void playCurrent();else audio.pause();}
export function seek(value:number){if(!Number.isFinite(value))return;if(current()&&Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,Math.max(0,value));else set({position:Math.min(get().duration,Math.max(0,value))});}
export function setVolume(value:number){if(Number.isFinite(value)){audio.volume=Math.min(1,Math.max(0,value));set({volume:audio.volume});}}
export function enqueue(t:Track){if(get().queue.some(x=>x.id===t.id))return;set(s=>({queue:[...s.queue,t],cycle:{...s.cycle,remaining:[...s.cycle.remaining,s.queue.length]}}));}
export function next(automatic=false){if(!nativeAllowed())return;const s=get();if(automatic&&s.repeat==='one'&&s.track){void start(s.track,s.queue,s.index,s.cycle);return;}if(s.shuffle){const step=stepShuffle(s.cycle,s.queue.length,s.repeat);if(step.index>=0)void start(s.queue[step.index],s.queue,step.index,step.cycle);else if(automatic)set({playing:false});return;}const i=nextIndex(s.queue.length,s.index,s.repeat,false,automatic);if(i>=0)void start(s.queue[i],s.queue,i);else if(automatic)set({playing:false});}
export function previous(){if(!nativeAllowed())return;const s=get();if(s.position>3){seek(0);return;}if(s.shuffle&&s.cycle.cursor>0){const cycle={...s.cycle,cursor:s.cycle.cursor-1};const i=cycle.past[cycle.cursor];void start(s.queue[i],s.queue,i,cycle);}else if(!s.shuffle&&s.index>0)void start(s.queue[s.index-1],s.queue,s.index-1);else seek(0);}
export function cycleRepeat(){set(s=>({repeat:s.repeat==='off'?'all':s.repeat==='all'?'one':'off'}));}
export function toggleShuffle(){set(s=>({shuffle:!s.shuffle,cycle:shuffled(s.queue.length,s.index)}));}
audio.addEventListener('loadedmetadata',()=>{if(!current())return;if(pendingPosition>0&&Number.isFinite(audio.duration)){audio.currentTime=Math.min(audio.duration,pendingPosition);pendingPosition=0;}});
audio.addEventListener('playing',()=>{if(!current()||audio.paused)return;set({playing:true,error:''});const t=get().track;if(t&&!recorded){recorded=true;const seq=generation;void remember(t).catch(()=>{if(seq===generation)set({error:'No se pudo guardar el historial.'});});}});
audio.addEventListener('pause',()=>{if(current()&&audio.paused)set({playing:false});});
audio.addEventListener('timeupdate',()=>{if(current()&&!pendingPosition)set({position:audio.currentTime});});
audio.addEventListener('durationchange',()=>{if(current()&&Number.isFinite(audio.duration))set({duration:audio.duration});});
audio.addEventListener('ended',()=>{if(current()&&audio.ended)next(true);});
audio.addEventListener('error',()=>{if(current()&&audio.error)set({playing:false,loading:false,error:'El navegador o proveedor no pudo reproducir esta fuente.'});});
const handlers:Partial<Record<MediaSessionAction,MediaSessionActionHandler>>={play:()=>{if(!get().playing)toggle();},pause:()=>audio.pause(),nexttrack:()=>next(),previoustrack:previous,seekto:d=>{if(d.seekTime!==undefined)seek(d.seekTime);}};
function syncMediaHandlers(){if(!('mediaSession' in navigator))return;for(const [name,fn] of Object.entries(handlers)){try{navigator.mediaSession.setActionHandler(name as MediaSessionAction,externalBlocked?null:fn);}catch{/* unsupported */}}}
function updateMediaState(s:Player){if(!('mediaSession' in navigator))return;try{navigator.mediaSession.playbackState=externalBlocked?'none':s.playing?'playing':s.track?'paused':'none';if(!externalBlocked&&s.duration>0&&s.position<=s.duration)navigator.mediaSession.setPositionState({duration:s.duration,position:s.position,playbackRate:1});else navigator.mediaSession.setPositionState();}catch{/* unsupported */}}
syncMediaHandlers();
usePlayer.subscribe(updateMediaState);
