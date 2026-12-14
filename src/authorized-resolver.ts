import {matches,record,type Track,type SearchMode} from './model';
import {clearYoutubeAuthorizations,setYoutubeAuthorizations} from './youtube-native';
const registry=[
  {
    "id": "goldberg-01",
    "title": "Goldberg Variations, BWV 988 — Variatio 1",
    "duration": 116,
    "file": "Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations,_BWV_988_(Piano)_-_02_Variatio_1_a_1_Clav.mp3",
    "dir": "6/6c",
    "artist": "Kimiko Ishizaka",
    "album": "The Open Goldberg Variations",
    "license": "https://creativecommons.org/publicdomain/zero/1.0/",
    "url": "https://upload.wikimedia.org/wikipedia/commons/6/6c/Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations%2C_BWV_988_(Piano)_-_02_Variatio_1_a_1_Clav.mp3",
    "evidence": "https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations%2C_BWV_988_(Piano)_-_02_Variatio_1_a_1_Clav.mp3"
  },
  {
    "id": "goldberg-02",
    "title": "Goldberg Variations, BWV 988 — Variatio 2",
    "duration": 124,
    "file": "Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations,_BWV_988_(Piano)_-_03_Variatio_2_a_1_Clav.mp3",
    "dir": "a/a9",
    "artist": "Kimiko Ishizaka",
    "album": "The Open Goldberg Variations",
    "license": "https://creativecommons.org/publicdomain/zero/1.0/",
    "url": "https://upload.wikimedia.org/wikipedia/commons/a/a9/Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations%2C_BWV_988_(Piano)_-_03_Variatio_2_a_1_Clav.mp3",
    "evidence": "https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations%2C_BWV_988_(Piano)_-_03_Variatio_2_a_1_Clav.mp3"
  }
] as const;
const idFor=(id:string)=>'resolver:commons:'+id;
const makeTrack=(s:typeof registry[number]):Track=>({id:idFor(s.id),remoteId:s.id,source:'resolver',title:s.title,artist:s.artist,album:s.album,duration:s.duration,license:s.license,full:true,downloadable:false});
export const resolverTracks=()=>registry.map(makeTrack);
export const resolverTrack=(id:string)=>resolverTracks().find(t=>t.id===id);
export function resolverAllowed(host:string){return host==='localhost'||host==='127.0.0.1'||/^lanzo-music-[a-z0-9-]+-fdxrulis-projects\.vercel\.app$/.test(host);}
let enabled=false,epoch=0;
const cache=new Map<string,{url:string;deadline:number}>();
export const resolverEnabled=()=>enabled;
export function disconnectResolver(){enabled=false;epoch++;cache.clear();clearYoutubeAuthorizations();}
export function invalidateResolver(id:string){cache.delete(id);}
async function request(body:object,signal:AbortSignal){
 const s=AbortSignal.any([signal,AbortSignal.timeout(12000)]);
 const response=await fetch('/api/authorized-resolver',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:s,credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(!response.ok){
  let data:Record<string,unknown>={};try{data=record(await response.json());}catch{/* non-JSON error */}
  throw Error('Resolución autorizada: '+(typeof data.error==='string'?data.error:'HTTP '+response.status));
 }
 const data=record(await response.json());
 signal.throwIfAborted();return data;
}
export async function connectResolver(signal:AbortSignal,host=location.hostname){
 if(!resolverAllowed(host))throw Error('Proveedor disponible únicamente en Preview autorizado.');
 const seq=++epoch,start=performance.now(),r=await request({action:'status'},signal);
 if(seq!==epoch||r.available!==true||r.version!=='2026.12.12'||r.stream!==true||r.download!==false)throw Error('Resolver no disponible.');
 setYoutubeAuthorizations(Array.isArray(r.youtubeVideos)?r.youtubeVideos:[],r.youtubePersonal===true);
 enabled=true;return {version:String(r.version),latency:Math.round(performance.now()-start)};
}
export async function searchResolver(q:string,signal:AbortSignal,mode:SearchMode='tracks'){
 signal.throwIfAborted();return enabled?resolverTracks().filter(t=>matches(t,q,mode)):[];
}
export function accreditedResolver(t:Track){
 const canonical=resolverTrack(t.id);
 return !!canonical&&t.source==='resolver'&&t.remoteId===canonical.remoteId&&t.title===canonical.title&&t.artist===canonical.artist&&t.album===canonical.album&&Math.abs(t.duration-canonical.duration)<=2;
}
export function resolverEvidence(t:Track){return enabled&&accreditedResolver(t)?registry.find(s=>s.id===t.remoteId)?.evidence:undefined;}
export async function resolveAuthorized(t:Track,signal:AbortSignal){
 const seq=epoch;signal.throwIfAborted();
 if(!enabled||!accreditedResolver(t))throw Error('Grabación no autorizada o proveedor desconectado.');
 const cached=cache.get(t.id);
 if(cached&&cached.deadline>performance.now())return cached.url;
 cache.delete(t.id);
 const r=await request({id:t.remoteId},signal);
 // The resolver can be disconnected while the request is in flight; do not cache its late response.
 if(!enabled||seq!==epoch)throw Error('Proveedor desconectado.');
 const source=registry.find(s=>s.id===t.remoteId);
 if(!source||r.id!==source.id||r.url!==source.url||r.format!=='mp3'||r.version!=='2026.12.12'||typeof r.ttlMs!=='number'||!Number.isFinite(r.ttlMs)||r.ttlMs<=0||r.ttlMs>60000)throw Error('Respuesta multimedia no autorizada.');
 cache.set(t.id,{url:source.url,deadline:performance.now()+r.ttlMs});
 return source.url;
}
