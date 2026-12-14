import {afterEach,describe,expect,it,vi} from 'vitest';
import {connectResolver,disconnectResolver,resolveAuthorized,resolverTracks,searchResolver,resolverAllowed,invalidateResolver} from '../src/authorized-resolver';
const signal=()=>new AbortController().signal;
const status={available:true,version:'2026.12.12',stream:true,download:false};
const url="https://upload.wikimedia.org/wikipedia/commons/6/6c/Kimiko_Ishizaka_-_J.S._Bach-_-Open-_Goldberg_Variations%2C_BWV_988_(Piano)_-_02_Variatio_1_a_1_Clav.mp3";
const valid={id:'goldberg-01',url,format:'mp3',version:'2026.12.12',ttlMs:60000};
const response=(body:object)=>new Response(JSON.stringify(body));
afterEach(()=>{disconnectResolver();vi.unstubAllGlobals();vi.restoreAllMocks();});
describe('authorized resolver client (mock backend)',()=>{
 it('rejects production and unknown identity, exposes only registered music',async()=>{
  expect(resolverAllowed('lanzo-music.vercel.app')).toBe(false);
  vi.stubGlobal('fetch',vi.fn(async()=>response(status)));await connectResolver(signal(),'localhost');
  const results=await searchResolver('Kimiko Ishizaka',signal());expect(results).toHaveLength(2);expect(results.every(t=>!t.downloadable)).toBe(true);
  await expect(resolveAuthorized({...results[0],title:'Different recording'},signal())).rejects.toThrow('no autorizada');
 });
 it('uses bounded lease, invalidates it and rejects arbitrary URL',async()=>{
  const fn=vi.fn().mockResolvedValueOnce(response(status)).mockResolvedValueOnce(response(valid)).mockResolvedValueOnce(response({...valid,url:'https://other.example/file.mp3'}));
  vi.stubGlobal('fetch',fn);await connectResolver(signal(),'localhost');const t=resolverTracks()[0];
  expect(await resolveAuthorized(t,signal())).toBe(url);expect(await resolveAuthorized(t,signal())).toBe(url);expect(fn).toHaveBeenCalledTimes(2);
  invalidateResolver(t.id);await expect(resolveAuthorized(t,signal())).rejects.toThrow('no autorizada');
 });
 it('does not resolve after cancellation or disconnect',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>response(status)));await connectResolver(signal(),'localhost');
  const c=new AbortController();c.abort();await expect(resolveAuthorized(resolverTracks()[0],c.signal)).rejects.toThrow();
  disconnectResolver();await expect(resolveAuthorized(resolverTracks()[0],signal())).rejects.toThrow('desconectado');
 });
});
