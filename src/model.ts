export type ProviderId = 'local'|'audius'|'jamendo'|'direct'|'navidrome'|'resolver'|'youtube';
export interface Track { id:string; source:ProviderId; remoteId:string; title:string; artist:string; album:string; duration:number; artwork?:string; stream?:string; license?:string; downloadable:boolean; full:boolean; isrc?:string; artistCredits?:string[]; localAvailable?:boolean; navidromeCoverId?:string; navidromeFormat?:string; }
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
export const normalize=(s:string)=>s.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
export type SearchMode='tracks'|'artists'|'albums';
const tokens=(s:string)=>normalize(s).split(' ').filter(Boolean);
export function closeWord(a:string,b:string){if(a===b)return true;if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1)return false;if(a.length===b.length){const d=[...a].map((x,i)=>x===b[i]?-1:i).filter(i=>i>=0);return d.length===1||(d.length===2&&d[1]===d[0]+1&&a[d[0]]===b[d[1]]&&a[d[1]]===b[d[0]]);}const [s,l]=a.length<b.length?[a,b]:[b,a];let i=0,j=0,edits=0;while(i<s.length&&j<l.length){if(s[i]===l[j]){i++;j++;}else{edits++;j++;if(edits>1)return false;}}return true;}
function wordScore(q:string,field:string){const a=tokens(q),b=tokens(field);if(!a.length||!b.length)return 0;if(normalize(q)===normalize(field))return 100;const used=new Set<number>();let edits=0,exact=0;for(const w of a){let i=b.findIndex((v,j)=>!used.has(j)&&v===w);if(i>=0)exact++;else if(edits===0){i=b.findIndex((v,j)=>!used.has(j)&&closeWord(w,v));if(i>=0)edits++;}if(i<0)return 0;used.add(i);}return edits?(a.length>1&&exact===0?0:30):70;}
export function artistNames(t:Track){return [...new Set([t.artist,...(t.artistCredits??[]),...t.artist.split(/\s+(?:feat\.?|ft\.?|featuring|con|y)\s+|[,;&+]/i)].map(x=>x.trim()).filter(Boolean))];}
export function versionOf(title:string){const t=normalize(title);return [/\b(en vivo|live|desde el|desde la|desde las)\b/.test(t)?'live':'',/\b(remix|remaster|remasterizado|acustico|acoustic|karaoke|instrumental|cover|demo|version|radio edit|medley)\b/.exec(t)?.[0]??''].filter(Boolean).join('+');}
export function searchScore(t:Track,q:string,mode:SearchMode='tracks'){const a=Math.max(wordScore(q,t.artist),...artistNames(t).map(x=>Math.max(0,wordScore(q,x)-5))),title=wordScore(q,t.title),album=wordScore(q,t.album);if(mode==='artists')return a;if(mode==='albums')return album;const joint=wordScore(q,artistNames(t).join(' ')+' '+t.title);return Math.max(a?a+20:0,title?title+10:0,album?album:0,joint?joint+5:0);}
export const matches=(t:Track,q:string,mode:SearchMode='tracks')=>searchScore(t,q,mode)>0;
export function sameRecording(a:Track,b:Track){if(a.id===b.id)return true;return a.source!==b.source&&!!a.isrc&&a.isrc===b.isrc&&normalize(a.title)===normalize(b.title)&&versionOf(a.title)===versionOf(b.title)&&a.duration>0&&b.duration>0&&Math.abs(a.duration-b.duration)<=2;}
export function rankTracks(items:Track[],q:string,mode:SearchMode='tracks'){const unique=new Map<string,Track>();for(const t of items){const old=unique.get(t.id);unique.set(t.id,old?{...old,...t,album:t.album||old.album,localAvailable:old.localAvailable||t.localAvailable}:t);}const ranked=[...unique.values()].map(t=>({t,score:searchScore(t,q,mode)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||Number(!!b.t.localAvailable)-Number(!!a.t.localAvailable)||Number(b.t.full)-Number(a.t.full)||Number(b.t.downloadable)-Number(a.t.downloadable)||a.t.id.localeCompare(b.t.id));const out:Track[]=[];for(const {t} of ranked){const prior=out.findIndex(x=>sameRecording(x,t));if(prior<0)out.push(t);else if(!out[prior].localAvailable&&(t.localAvailable||(!out[prior].downloadable&&t.downloadable&&t.full)))out[prior]=t;}return out;}
export function validIsrc(v:unknown){const s=typeof v==='string'?v.toUpperCase().replace(/[- ]/g,''):'';return /^[A-Z]{2}[A-Z0-9]{3}[0-9]{7}$/.test(s)?s:undefined;}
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
