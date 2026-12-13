import {useState} from 'react';
import {associateRecording,compatibleRecording,recordingIdentity,type SourceCandidate} from './recording-resolution';
import type {MusicResult} from './youtube-catalog';
export function RecordingAssociation({result,candidates,onChange}:{result:MusicResult;candidates:SourceCandidate[];onChange:()=>void}){
 const [id,setId]=useState(''),[evidence,setEvidence]=useState(''),[confirmed,setConfirmed]=useState(false),[error,setError]=useState('');
 const eligible=result.kind==='song'?candidates.filter(c=>(c.localValid||(c.directAuthorized||c.navidromeAuthorized||c.resolverAuthorized)&&c.permissionEvidence)&&compatibleRecording(recordingIdentity(result),c.track)):[];
 if(!eligible.length)return null;
 return <details><summary>Asociar una copia o fuente exacta</summary><form className="direct-source-form" onSubmit={e=>{e.preventDefault();setError('');try{const candidate=eligible.find(c=>c.track.id===id);if(!candidate)throw Error('Selecciona una fuente.');associateRecording(result,candidate,evidence,confirmed);onChange();}catch(err){setError(err instanceof Error?err.message:'Asociación no disponible.');}}}>
 <p>Coincidir en metadatos no demuestra identidad. Solo asocia si has comprobado independientemente que es la misma grabación y cuentas con permiso. La asociación es temporal y no se certifica automáticamente.</p>
 <label>Fuente exacta<select required value={id} onChange={e=>setId(e.target.value)}><option value="">Selecciona</option>{eligible.map(c=><option key={c.track.id} value={c.track.id}>{c.track.title} · {c.track.artist} · {c.track.album} · {c.track.duration}s · {c.localValid?'Local':c.navidromeAuthorized?'Navidrome':c.resolverAuthorized?'Audio CC0':'Directa'}</option>)}</select></label>
 <label>Evidencia de identidad independiente<input required value={evidence} onChange={e=>setEvidence(e.target.value)} placeholder="Referencia de publicación, ISRC o documento del titular"/></label>
 <label className="direct-consent"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required/> Confirmo que es exactamente la misma grabación, versión y créditos, no una sustitución por similitud.</label>
 <button className="secondary" type="submit" disabled={!confirmed||!id}>Confirmar asociación temporal</button>
 </form>{error&&<p role="alert">{error}</p>}</details>;
}
