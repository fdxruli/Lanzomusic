export type ProviderId = 'local'|'audius'|'jamendo';
export interface Track { id:string; source:ProviderId; remoteId:string; title:string; artist:string; album:string; duration:number; artwork?:string; stream?:string; license?:string; downloadable:boolean; full:boolean; }
export interface AudioFile { trackId:string; key:string; backend:'opfs'|'idb'; size:number; mime:string; digest:string; blob?:Blob; }
export interface Playlist { id:string; name:string; tracks:string[]; }
export interface HistoryEntry { id?:number; trackId:string; playedAt:number; }
export type Repeat = 'off'|'all'|'one';
export const clean=(v:unknown,fallback='')=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,240)||fallback:fallback;
export function https(v:unknown):string|undefined {try {if(typeof v!=='string')return;const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href;}catch{/* invalid */}}
export const record=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
export const array=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
export const seconds=(v:unknown)=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
export function ccLicense(v:unknown):string|undefined{ if(typeof v!=='string')return;try{const u=new URL(v);if(['https:','http:'].includes(u.protocol)&&u.hostname==='creativecommons.org'&&/^\/licenses\/(by|by-sa|by-nd|by-nc|by-nc-sa|by-nc-nd)\/(1\.0|2\.0|2\.5|3\.0|4\.0)\/?$/.test(u.pathname))return 'https://creativecommons.org'+u.pathname;}catch{/* invalid */}}
export function nextIndex(length:number,index:number,repeat:Repeat,shuffle:boolean,automatic:boolean,random=Math.random):number {if(length===0)return -1;if(automatic&&repeat==='one'&&index>=0)return index;if(shuffle&&length>1){if(index<0)return Math.floor(random()*length);const n=Math.floor(random()*(length-1));return n>=index?n+1:n;}if(index+1<length)return index+1;return repeat==='all'?0:-1;}
export const normalize=(s:string)=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
export const matches=(t:Track,q:string)=>normalize(q).trim().split(/\s+/).every(x=>normalize([t.title,t.artist,t.album].join(' ')).includes(x));
export const formatTime=(n:number)=>`${Math.floor((Number.isFinite(n)?Math.max(0,n):0)/60)}:${String(Math.floor((Number.isFinite(n)?Math.max(0,n):0)%60)).padStart(2,'0')}`;

export interface ShuffleCycle { past:number[]; cursor:number; remaining:number[] }
export function shuffled(length:number,index:number,random=Math.random):ShuffleCycle {
 const remaining=Array.from({length},(_,i)=>i).filter(i=>i!==index);
 for(let i=remaining.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[remaining[i],remaining[j]]=[remaining[j],remaining[i]];}
 return {past:index>=0?[index]:[],cursor:index>=0?0:-1,remaining};
}
export function stepShuffle(c:ShuffleCycle,length:number,repeat:Repeat,random=Math.random):{index:number;cycle:ShuffleCycle}{
 if(c.cursor+1<c.past.length)return {index:c.past[c.cursor+1],cycle:{...c,cursor:c.cursor+1}};
 if(!c.remaining.length){if(repeat!=='all'||!length)return {index:-1,cycle:c};const last=c.past[c.cursor]??-1;const fresh=shuffled(length,-1,random);if(length>1&&fresh.remaining[0]===last)[fresh.remaining[0],fresh.remaining[1]]=[fresh.remaining[1],fresh.remaining[0]];return stepShuffle({...fresh,past:c.past.slice(-1000),cursor:Math.min(c.past.length,1000)-1},length,'off',random);}
 const [index,...remaining]=c.remaining;return {index,cycle:{past:[...c.past,index],cursor:c.past.length,remaining}};
}
export interface PlayerSnapshot {id:'player';queue:Track[];index:number;position:number;volume:number;shuffle:boolean;repeat:Repeat;cycle:ShuffleCycle}
