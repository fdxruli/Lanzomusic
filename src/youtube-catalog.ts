import {array,clean,normalize,record,searchScore,versionOf,type Track} from './model.js';

export type MusicKind='song'|'video'|'artist'|'album';
export type MusicMode='song'|'artist'|'album'|'suggestions';
export interface MusicResult {
 id:string; provider:'youtube'; kind:MusicKind; title:string;
 artists:string[]; album:string|null; albumId:string|null; duration:number|null;
 artwork?:string; version:string; channel:string|null;
}
export interface MusicPage {enabled:boolean;items:MusicResult[];suggestions:string[];nextPageToken:string|null;reason?:'PROVIDER_DISABLED'|'ACCESS_NOT_AUTHORIZED'|'BACKEND_UNAVAILABLE'}
export const validVideoId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{11}$/.test(v);
export const validBrowseId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{8,160}$/.test(v);
export const validPageToken=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
export const validMode=(v:unknown):v is MusicMode=>v==='song'||v==='artist'||v==='album'||v==='suggestions';
const names=(v:unknown)=>[...new Set(array(v).map(x=>clean(x)).filter(Boolean))].slice(0,12);
export function artworkUrl(v:unknown):string|undefined{
 try{if(typeof v!=='string')return;const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['i.ytimg.com','img.youtube.com','lh3.googleusercontent.com','yt3.googleusercontent.com','yt3.ggpht.com'].includes(u.hostname))return u.href;}catch{/* invalid */}
}
export function musicalVersion(title:string){
 const t=normalize(title),base=versionOf(title);
 return [...new Set([base,/\b(lofi|lo fi)\b/.test(t)?'lofi':'',/\b(slowed|reverb|sped up)\b/.test(t)?'modified':''].filter(Boolean))].join('+');
}
export function musicRelevant(v:MusicResult,q:string,mode:MusicMode){
 if(mode==='suggestions')return false;
 if(mode==='artist')return v.kind==='artist'&&searchScore({title:'',artist:v.title,album:''} as Track,q,'artists')>0;
 if(mode==='album')return v.kind==='album'&&searchScore({title:v.title,artist:v.artists.join(' '),artistCredits:v.artists,album:v.title} as Track,q)>0;
 if(v.kind!=='song'&&v.kind!=='video')return false;
 // A video author's channel is not a song credit. It may help find videos, never prove a recording.
 const credits=v.kind==='video'?v.channel??'':v.artists.join(' ');
 return searchScore({title:v.title,artist:credits,artistCredits:v.artists,album:v.album??''} as Track,q)>0;
}
export function parseMusicResult(raw:unknown):MusicResult|undefined{
 const r=record(raw),kind=r.kind,title=clean(r.title);
 if(r.provider!=='youtube'||!title||(kind!=='song'&&kind!=='video'&&kind!=='artist'&&kind!=='album'))return;
 if(!(kind==='song'||kind==='video'?validVideoId(r.id):validBrowseId(r.id)))return;
 const duration=typeof r.duration==='number'&&Number.isFinite(r.duration)&&r.duration>0?Math.floor(r.duration):null;
 return {id:String(r.id),provider:'youtube',kind,title,artists:kind==='artist'||kind==='video'?[]:names(r.artists),album:kind==='song'?clean(r.album)||null:null,albumId:kind==='song'&&validBrowseId(r.albumId)?r.albumId:null,duration:kind==='song'||kind==='video'?duration:null,artwork:artworkUrl(r.artwork),version:kind==='song'||kind==='video'?musicalVersion(title):'',channel:kind==='video'?clean(r.channel)||null:null};
}
export function parseMusicPage(raw:unknown):MusicPage{
 const r=record(raw);if(typeof r.enabled!=='boolean'||!Array.isArray(r.items)||!Array.isArray(r.suggestions))throw Error('Respuesta de catálogo musical no válida.');
 return {enabled:r.enabled,items:r.enabled?array(r.items).flatMap(x=>{const v=parseMusicResult(x);return v?[v]:[];}):[],suggestions:r.enabled?names(r.suggestions).slice(0,5):[],nextPageToken:r.enabled&&validPageToken(r.nextPageToken)?r.nextPageToken:null,reason:r.reason==='PROVIDER_DISABLED'||r.reason==='ACCESS_NOT_AUTHORIZED'||r.reason==='BACKEND_UNAVAILABLE'?r.reason:undefined};
}
