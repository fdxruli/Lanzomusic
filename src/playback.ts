import { create } from 'zustand';
import { type Track,type Repeat,nextIndex } from './model';
import { localAudio } from './storage';
import { providerFor } from './providers';
import { remember } from './db';
interface Player {track?:Track;queue:Track[];index:number;playing:boolean;loading:boolean;position:number;duration:number;shuffle:boolean;repeat:Repeat;error:string;}
export const usePlayer=create<Player>(()=>({queue:[],index:-1,playing:false,loading:false,position:0,duration:0,shuffle:false,repeat:'off',error:''}));
const set=usePlayer.setState,get=usePlayer.getState;
const audio=new Audio();audio.preload='metadata';let generation=0,controller:AbortController|undefined,objectUrl:string|undefined,recorded=false;
function unload(){audio.pause();audio.removeAttribute('src');audio.load();if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl=undefined;}}
function media(){if(!('mediaSession' in navigator))return;const t=get().track;try{navigator.mediaSession.metadata=t?new MediaMetadata({title:t.title,artist:t.artist,album:t.album,artwork:t.artwork?[{src:t.artwork}]:[]}):null;}catch{/* unsupported metadata */}}
async function playCurrent(){try{await audio.play();}catch(e){if(e instanceof DOMException&&e.name==='AbortError')return;set({error:'No se pudo iniciar el audio. Pulsa reproducir o verifica el formato.',playing:false});}}
export async function start(t:Track,queue:Track[]=[t],index=queue.findIndex(x=>x.id===t.id)){const seq=++generation;controller?.abort();const c=new AbortController();controller=c;unload();recorded=false;set({track:t,queue,index,playing:false,loading:true,error:'',position:0,duration:t.duration});media();try{const blob=await localAudio(t);if(seq!==generation)return;let src:string;if(blob){objectUrl=URL.createObjectURL(blob);src=objectUrl;}else{if(!navigator.onLine)throw Error('No hay una copia local válida y estás sin conexión.');if(t.source==='local')throw Error('Archivo local ausente o dañado.');src=await providerFor(t).resolve(t,c.signal);}if(seq!==generation)return;audio.src=src;set({loading:false});await playCurrent();}catch(e){if(seq===generation)set({loading:false,error:e instanceof Error?e.message:'Error de reproducción'});}}
export function toggle(){if(get().loading||!get().track)return;if(!audio.getAttribute('src')){void start(get().track!,get().queue,get().index);return;}if(audio.paused)void playCurrent();else audio.pause();}
export function seek(value:number){if(Number.isFinite(audio.duration)&&Number.isFinite(value))audio.currentTime=Math.min(audio.duration,Math.max(0,value));}
export function enqueue(t:Track){set(s=>({queue:[...s.queue,t]}));}
export function next(automatic=false){const s=get(),i=nextIndex(s.queue.length,s.index,s.repeat,s.shuffle,automatic);if(i>=0)void start(s.queue[i],s.queue,i);else if(automatic)set({playing:false});}
export function previous(){const s=get();if(audio.currentTime>3){seek(0);return;}if(s.index>0)void start(s.queue[s.index-1],s.queue,s.index-1);else seek(0);}
export function cycleRepeat(){set(s=>({repeat:s.repeat==='off'?'all':s.repeat==='all'?'one':'off'}));}
export function toggleShuffle(){set(s=>({shuffle:!s.shuffle}));}
audio.addEventListener('playing',()=>{set({playing:true,error:''});const t=get().track;if(t&&!recorded){recorded=true;void remember(t).catch(()=>set({error:'No se pudo guardar el historial.'}));}});
audio.addEventListener('pause',()=>set({playing:false}));audio.addEventListener('timeupdate',()=>set({position:audio.currentTime}));audio.addEventListener('durationchange',()=>{if(Number.isFinite(audio.duration))set({duration:audio.duration});});audio.addEventListener('ended',()=>next(true));audio.addEventListener('error',()=>{if(audio.getAttribute('src'))set({playing:false,loading:false,error:'El navegador o proveedor no pudo reproducir esta fuente.'});});
if('mediaSession' in navigator){const handlers:Partial<Record<MediaSessionAction,MediaSessionActionHandler>>={play:()=>void playCurrent(),pause:()=>audio.pause(),nexttrack:()=>next(),previoustrack:previous,seekto:d=>{if(d.seekTime!==undefined)seek(d.seekTime);}};for(const [name,fn] of Object.entries(handlers)){try{navigator.mediaSession.setActionHandler(name as MediaSessionAction,fn);}catch{/* unsupported action */}}usePlayer.subscribe(s=>{try{navigator.mediaSession.playbackState=s.playing?'playing':s.track?'paused':'none';if(s.duration>0&&s.position<=s.duration)navigator.mediaSession.setPositionState({duration:s.duration,position:s.position,playbackRate:1});}catch{/* unsupported */}});}
