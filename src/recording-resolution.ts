import {normalize,sameRecording,validIsrc,type Track} from './model';
import {musicalVersion,validVideoId,type MusicResult} from './youtube-catalog';
export interface RecordingIdentity {discovery:'youtube';id:string;title:string;credits:string[];album:string;albumId:string|null;duration:number;version:string;isrc?:string}
export function recordingIdentity(v:MusicResult):RecordingIdentity{
 return {discovery:'youtube',id:v.id,title:v.title,credits:v.artists,album:v.album??'',albumId:v.albumId,duration:v.duration??0,version:v.version};
}
export interface RecordingBinding {discoveryId:string;trackId:string;evidence:string;trust:'curated'|'owner'}
export interface SourceCandidate {track:Track;localValid:boolean;directAuthorized:boolean;navidromeAuthorized?:boolean;resolverAuthorized?:boolean;permissionEvidence?:string}
const curated:readonly RecordingBinding[]=[]; // No commercial audio has been licensed/linked yet.
const ownerBindings=new Map<string,RecordingBinding>();
export const recordingBindings=()=>[...curated,...ownerBindings.values()];
const credits=(items:string[])=>[...new Set(items.map(normalize).filter(Boolean))].sort().join('|');
export function compatibleRecording(identity:RecordingIdentity,track:Track):boolean{
 const a=credits(identity.credits),b=credits(track.artistCredits?.length?track.artistCredits:[track.artist]),isrc=validIsrc(identity.isrc),other=validIsrc(track.isrc);
 return !!a&&a===b&&normalize(identity.title)===normalize(track.title)&&!!identity.album&&normalize(identity.album)===normalize(track.album)
 &&identity.version===musicalVersion(track.title)&&identity.duration>0&&track.duration>0&&Math.abs(identity.duration-track.duration)<=2&&(!isrc||!other||isrc===other);
}
export function associateRecording(result:MusicResult,candidate:SourceCandidate,evidence:string,confirmed:boolean){
 if(!confirmed||!evidence.trim()||result.kind!=='song'||!validVideoId(result.id)||!compatibleRecording(recordingIdentity(result),candidate.track)||(!candidate.localValid&&(!(candidate.directAuthorized||candidate.navidromeAuthorized||candidate.resolverAuthorized)||!candidate.permissionEvidence)))throw Error('No se puede acreditar la asociación. Comprueba los créditos, álbum, versión, duración y autorización.');
 ownerBindings.set(result.id+':'+candidate.track.id,{discoveryId:result.id,trackId:candidate.track.id,evidence:evidence.trim().slice(0,240),trust:'owner'});
}
type NoCapabilities={stream:false;offline:false;download:false;background:false};
export type PlaybackAvailability =
 | {kind:'local';track:Track;permission:string;identity:'curated'|'owner';capabilities:{stream:false;offline:true;download:false;background:true}}
 | {kind:'remote';track:Track;permission:string;identity:'curated'|'owner'|'authorized-video'|'personal-preview';capabilities:{stream:true;offline:false;download:false;background:boolean}}
 | {kind:'external'|'unavailable';reason:string;capabilities:NoCapabilities};
const none={stream:false,offline:false,download:false,background:false} as const;
export function resolveRecording(result:MusicResult,candidates:readonly SourceCandidate[],online:boolean,bindings:readonly RecordingBinding[]=recordingBindings()):PlaybackAvailability{
 if(result.kind!=='song'&&result.kind!=='video')return {kind:'unavailable',reason:'Referencia de catálogo, no una grabación reproducible.',capabilities:none};
 const identity=recordingIdentity(result);
 // A channel is not an artist credit. No fuzzy match, no automatic title/artist substitution.
 const proven=result.kind==='song'?candidates.flatMap(c=>{
  if(!compatibleRecording(identity,c.track))return [];
  const binding=bindings.find(b=>b.discoveryId===identity.id&&b.trackId===c.track.id&&b.evidence.trim());
  // Reuse the existing strong ISRC predicate when a future authorized identity adapter supplies an ISRC.
  const strong=identity.isrc&&sameRecording({id:'youtube:'+identity.id,source:'direct',remoteId:identity.id,title:identity.title,artist:identity.credits.join(', '),album:identity.album,duration:identity.duration,isrc:identity.isrc,full:false,downloadable:false},c.track);
  return binding||strong?[{...c,identity:binding?.trust??'curated' as const}]:[];
 }):[];
 const local=proven.find(c=>c.localValid);
 if(local)return {kind:'local',track:{...local.track,localAvailable:true},identity:local.identity,permission:'Copia local; integridad comprobada al reproducir',capabilities:{stream:false,offline:true,download:false,background:true}};
 const remote=online?(proven.find(c=>c.navidromeAuthorized&&!!c.permissionEvidence)??proven.find(c=>c.resolverAuthorized&&!!c.permissionEvidence)??proven.find(c=>c.directAuthorized&&!!c.permissionEvidence)):undefined;
 if(remote)return {kind:'remote',track:{...remote.track,artwork:remote.track.artwork??result.artwork},identity:remote.identity,permission:remote.permissionEvidence!,capabilities:{stream:true,offline:false,download:false,background:remote.track.source==='navidrome'||remote.track.source==='resolver'}};
 if(online&&validVideoId(result.id))return {kind:'external',reason:'Sin audio directo autorizado ni copia local con identidad acreditada. Alternativa externa sujeta a permisos.',capabilities:none};
 return {kind:'unavailable',reason:'No hay fuente reproducible disponible en esta conexión.',capabilities:none};
}
