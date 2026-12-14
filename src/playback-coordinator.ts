import {create} from 'zustand';
import type {ExternalMedia} from './external';
import {nextIndex,shuffled,stepShuffle,type Repeat,type ShuffleCycle,type Track} from './model';
import * as native from './playback';

export type ExternalStatus='loading'|'unverified'|'ready'|'playing'|'paused'|'buffering'|'ended'|'error'|'suspended';
export interface ExternalSession {
 token:number;media:ExternalMedia;queue:ExternalMedia[];index:number;shuffle:boolean;repeat:Repeat;cycle:ShuffleCycle;
 status:ExternalStatus;message:string;ready:boolean;position:number;duration:number;autoplay:boolean;
}
export interface ExternalAdapter {dispose:()=>void;play:()=>void;pause:()=>void;seek:(seconds:number)=>void}
export const useExternalPlayback=create<{session?:ExternalSession}>(()=>({}));
const current=()=>useExternalPlayback.getState().session;
const set=(session:ExternalSession|undefined)=>useExternalPlayback.setState({session});
let sequence=0;
let binding:{token:number;adapter:ExternalAdapter}|undefined;
export const isCurrentExternal=(token:number)=>current()?.token===token;
function update(token:number,patch:Partial<ExternalSession>){const s=current();if(s?.token===token)set({...s,...patch});}
function disposeAdapter(){const old=binding;binding=undefined;old?.adapter.dispose();}
export function bindExternal(token:number,adapter:ExternalAdapter){
 if(!isCurrentExternal(token)){adapter.dispose();return ()=>{};}
 disposeAdapter();binding={token,adapter};
 return ()=>{if(binding?.adapter===adapter)binding=undefined;adapter.dispose();};
}
function fresh(s:ExternalSession,autoplay:boolean):ExternalSession{
 return {...s,token:++sequence,status:'loading',message:'Cargando reproductor externo…',ready:false,position:0,duration:0,autoplay};
}
export function openExternal(media:ExternalMedia,items:ExternalMedia[]=[media]){
 if(!navigator.onLine)return 'Sin conexión. Conéctate a Internet para abrir el reproductor externo.';
 const queue=[...new Map(items.filter(t=>t.provider===media.provider).map(t=>[t.url,t])).values()];
 if(!queue.some(t=>t.url===media.url))queue.unshift(media);
 const index=queue.findIndex(t=>t.url===media.url);
 native.setExternalPlaybackBlocked(true);
 disposeAdapter();
 set(fresh({token:0,media,queue,index,shuffle:false,repeat:'off',cycle:shuffled(queue.length,index),status:'loading',message:'',ready:false,position:0,duration:0,autoplay:false},false));
}
export function closeExternal(){
 // Destroy the actual iframe before releasing the native transport lock.
 disposeAdapter();set(undefined);native.setExternalPlaybackBlocked(false);
}
export function suspendExternal(token:number,message:string){
 if(!isCurrentExternal(token))return;
 disposeAdapter();update(token,{status:'suspended',message,ready:false,autoplay:false});
}
export function resumeExternal(autoplay=false){
 const s=current();if(!s||s.status!=='suspended'||!navigator.onLine)return;
 set(fresh(s,autoplay));
}
export function externalReady(token:number){
 const s=current();if(s?.token!==token)return;
 update(token,{ready:true,...(s.status==='loading'||s.status==='unverified'?{status:'ready' as const,message:'Listo. Pulsa reproducir.'}:{})});
}
export function externalState(token:number,status:ExternalStatus,message:string){
 const s=current();if(s?.token!==token||s.status==='suspended')return;
 if(s.status==='ended'&&status==='ended')return;
 update(token,{status,message,...(status==='error'?{ready:false}:{})});
 if(status==='ended')advanceExternal(true);
}
export function externalTime(token:number,position:number,duration:number){
 const s=current();if(s?.token!==token||!s.ready)return;
 const d=Number.isFinite(duration)&&duration>0?duration:s.duration;
 const p=Number.isFinite(position)&&position>=0?(d?Math.min(position,d):position):s.position;
 if(d!==s.duration||p!==s.position)update(token,{duration:d,position:p});
}
function command(s:ExternalSession,action:(a:ExternalAdapter)=>void){
 if(binding?.token!==s.token||!s.ready||s.media.provider!=='youtube')return;
 try{action(binding.adapter);}catch{externalState(s.token,'unverified','No se pudo controlar YouTube. Usa los controles del video.');update(s.token,{ready:false});}
}
export function selectExternalIndex(index:number,cycle?:ShuffleCycle,autoplay=true){
 const s=current();if(!s||s.media.provider!=='youtube'||!navigator.onLine||!s.queue[index])return;
 disposeAdapter();set(fresh({...s,index,media:s.queue[index],cycle:cycle??shuffled(s.queue.length,index)},autoplay));
}
function advanceExternal(automatic=false){
 const s=current();if(!s||s.media.provider!=='youtube'||!navigator.onLine)return;
 if(automatic&&s.repeat==='one'){selectExternalIndex(s.index,s.cycle);return;}
 if(s.shuffle){const step=stepShuffle(s.cycle,s.queue.length,s.repeat);if(step.index>=0)selectExternalIndex(step.index,step.cycle);return;}
 const i=nextIndex(s.queue.length,s.index,s.repeat,false,automatic);
 if(i>=0)selectExternalIndex(i);
}
function externalPrevious(){
 const s=current();if(!s)return;
 if(s.position>3){command(s,a=>a.seek(0));return;}
 if(s.shuffle&&s.cycle.cursor>0){const cycle={...s.cycle,cursor:s.cycle.cursor-1};selectExternalIndex(cycle.past[cycle.cursor],cycle);}
 else if(!s.shuffle&&s.index>0)selectExternalIndex(s.index-1);
 else command(s,a=>a.seek(0));
}
export const playbackActions={
 startNative(t:Track,queue:Track[],index:number){if(current())closeExternal();void native.start(t,queue,index);},
 toggle(){const s=current();if(!s){native.toggle();return;}if(s.status==='suspended'){resumeExternal(true);return;}command(s,a=>s.status==='playing'||s.status==='buffering'?a.pause():a.play());},
 seek(value:number){const s=current();if(!s){native.seek(value);return;}if(Number.isFinite(value)&&s.duration>0)command(s,a=>a.seek(Math.min(s.duration,Math.max(0,value))));},
 next(){if(current())advanceExternal();else native.next();},
 previous(){if(current())externalPrevious();else native.previous();},
 shuffle(){const s=current();if(!s){native.toggleShuffle();return;}if(s.media.provider==='youtube'&&s.queue.length>1)update(s.token,{shuffle:!s.shuffle,cycle:shuffled(s.queue.length,s.index)});},
 repeat(){const s=current();if(!s){native.cycleRepeat();return;}if(s.media.provider==='youtube')update(s.token,{repeat:s.repeat==='off'?'all':s.repeat==='all'?'one':'off'});}
};
export function playbackView(p:ReturnType<typeof native.usePlayer.getState>,s:ExternalSession|undefined,online:boolean){
 if(!s)return {track:p.track,source:p.track?(p.track.source==='local'?'Local':p.track.source==='audius'?'Audius':p.track.source==='direct'?'Audio directo':p.track.source==='navidrome'?'Navidrome':p.track.source==='resolver'?'Audio CC0 · yt-dlp':p.track.source==='youtube'?'YouTube · yt-dlp':'Jamendo'):'',position:p.position,duration:p.duration,playing:p.playing,shuffle:p.shuffle,repeat:p.repeat,canToggle:!!p.track&&!p.loading,canSeek:!!p.track,canNext:true,canPrevious:true,canShuffle:true,canRepeat:true};
 const yt=s.media.provider==='youtube',queue=yt&&online,ready=yt&&s.ready&&online;
 return {track:s.media,source:yt?'YouTube':'Audiomack',position:s.position,duration:s.duration,playing:s.status==='playing'||s.status==='buffering',shuffle:s.shuffle,repeat:s.repeat,canToggle:ready||yt&&online&&s.status==='suspended',canSeek:ready&&s.duration>0,canNext:queue&&(s.shuffle?s.cycle.cursor+1<s.cycle.past.length||s.cycle.remaining.length>0||s.repeat==='all':s.index+1<s.queue.length||s.repeat==='all'),canPrevious:queue&&(ready||s.index>0||s.cycle.cursor>0),canShuffle:queue&&s.queue.length>1,canRepeat:queue};
}
