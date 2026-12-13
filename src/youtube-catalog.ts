import {array,clean,record,searchScore,type Track} from './model';

export interface YoutubeVideo {
 id:string; provider:'youtube'; title:string; channel:string;
 artist:null; album:null; duration:number|null; artwork?:string;
}
export interface YoutubePage { enabled:boolean; items:YoutubeVideo[]; nextPageToken:string|null; }
export const validVideoId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{11}$/.test(v);
export const validPageToken=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_+=/-]{1,512}$/.test(v);
export function durationSeconds(v:unknown):number|null {
 if(typeof v!=='string')return null;
 const m=/^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(v);
 if(!m||!m.slice(1).some(x=>x!==undefined))return null;
 const n=Number(m[1]??0)*86400+Number(m[2]??0)*3600+Number(m[3]??0)*60+Number(m[4]??0);
 return Number.isSafeInteger(n)&&n>0?n:null;
}
function thumbnail(v:unknown):string|undefined {
 try{if(typeof v!=='string')return;const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['i.ytimg.com','img.youtube.com'].includes(u.hostname))return u.href;}catch{/* invalid */}
}
// Channel metadata is only a search clue, never a verified artist credit.
export function youtubeRelevant(v:Pick<YoutubeVideo,'title'|'channel'>,query:string){
 return searchScore({title:v.title,artist:v.channel,album:''} as Track,query)>0;
}
export function normalizeYoutubeVideo(raw:unknown):YoutubeVideo|undefined {
 const r=record(raw),s=record(r.snippet),status=record(r.status);
 if(!validVideoId(r.id)||status.embeddable!==true||status.privacyStatus!=='public'||s.categoryId!=='10'||s.liveBroadcastContent==='live'||s.liveBroadcastContent==='upcoming')return;
 const title=clean(s.title),channel=clean(s.channelTitle);
 if(!title||!channel)return;
 const thumbs=record(s.thumbnails);
 const artwork=['high','medium','default'].map(k=>thumbnail(record(thumbs[k]).url)).find(Boolean);
 return {id:r.id,provider:'youtube',title,channel,artist:null,album:null,duration:durationSeconds(record(r.contentDetails).duration),artwork};
}
export function parseYoutubePage(raw:unknown):YoutubePage {
 const r=record(raw);
 if(typeof r.enabled!=='boolean'||!Array.isArray(r.items))throw Error('Respuesta de catálogo YouTube no válida.');
 const items=array(r.items).flatMap(value=>{
  const v=record(value);
  if(!validVideoId(v.id)||v.provider!=='youtube'||!clean(v.title)||!clean(v.channel))return [];
  const duration=typeof v.duration==='number'&&Number.isSafeInteger(v.duration)&&v.duration>0?v.duration:null;
  return [{id:v.id,provider:'youtube' as const,title:clean(v.title),channel:clean(v.channel),artist:null,album:null,duration,artwork:thumbnail(v.artwork)}];
 });
 return {enabled:r.enabled,items:r.enabled?items:[],nextPageToken:r.enabled&&validPageToken(r.nextPageToken)?r.nextPageToken:null};
}
