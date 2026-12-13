import {useState} from 'react';
import {directGrants,registerDirect,type DirectGrant} from './direct-source';
import {matches,type Track} from './model';
export function DirectSources({query,online,onPlay,onChange}:{query:string;online:boolean;onPlay:(track:Track,queue:Track[])=>void;onChange:()=>void}){
 const [grants,setGrants]=useState(directGrants),[url,setUrl]=useState(''),[title,setTitle]=useState(''),[artist,setArtist]=useState(''),[album,setAlbum]=useState(''),[duration,setDuration]=useState(''),[isrc,setIsrc]=useState(''),[evidence,setEvidence]=useState(''),[authorized,setAuthorized]=useState(false),[error,setError]=useState('');
 const visible=grants.filter(g=>!query.trim()||matches(g.track,query));
 const play=(grant:DirectGrant,items:DirectGrant[])=>onPlay(grant.track,items.map(g=>g.track));
 return <section className="panel" aria-label="Audio directo autorizado"><h2>Audio directo autorizado</h2><p>Archivos propios o fuentes con permiso expreso de streaming directo en Lanzo Music. El permiso declarado y las fuentes se conservan solo en esta sesión; sin descarga, historial ni reproducción offline o en segundo plano. La autorización declarada no equivale a una verificación independiente.</p>
 <details><summary>Añadir fuente directa</summary><form className="direct-source-form" onSubmit={e=>{e.preventDefault();setError('');try{
  const grant=registerDirect({url,title,artist,album,duration:duration?Number(duration):undefined,isrc,evidence,authorized},location.origin);const all=directGrants();setGrants(all);onChange();setUrl('');setTitle('');setArtist('');setAlbum('');setDuration('');setIsrc('');setEvidence('');setAuthorized(false);if(online)play(grant,all);
 }catch(err){setError(err instanceof Error?err.message:'No se pudo registrar la fuente.');}}}>
 <label>URL directa de audio<input type="text" required value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://mi-servidor.com/audio.mp3"/></label>
 <label>Título de la grabación<input required value={title} onChange={e=>setTitle(e.target.value)}/></label>
 <label>Artista de la grabación<input required value={artist} onChange={e=>setArtist(e.target.value)}/></label>
 <label>Álbum (opcional)<input value={album} onChange={e=>setAlbum(e.target.value)}/></label>
 <label>Duración en segundos (opcional)<input type="number" min="1" step="1" value={duration} onChange={e=>setDuration(e.target.value)}/></label>
 <label>ISRC (opcional)<input value={isrc} onChange={e=>setIsrc(e.target.value)}/></label>
 <label>Fundamento del permiso<input required value={evidence} onChange={e=>setEvidence(e.target.value)} placeholder="Obra propia, licencia o autorización del titular"/></label>
 <label className="direct-consent"><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)} required/> Tengo autorización para reproducir esta fuente de audio directa en Lanzo Music. No es un enlace extraído de otra plataforma.</label>
 <button type="submit" className="primary" disabled={!online||!authorized}>Añadir y reproducir audio directo</button>
 </form></details>{error&&<p role="alert">{error}</p>}{!online&&<p role="status">Las fuentes directas requieren conexión.</p>}
 {visible.map(g=><article key={g.track.id} className="track"><button className="track-main" disabled={!online} onClick={()=>play(g,visible)} aria-label={'Reproducir audio directo '+g.track.title}><span className="track-copy"><strong>{g.track.title}</strong><small>{g.track.artist}{g.track.album?' · '+g.track.album:''}</small><small>Audio directo · Permiso declarado</small></span></button></article>)}
 </section>;
}
