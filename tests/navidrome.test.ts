import {afterEach,describe,expect,it,vi} from 'vitest';
import {connectDemo,demoAllowed,demoTrack,disconnectDemo,downloadDemo,resolveDemo,searchDemo,demoArtwork} from '../src/navidrome/client';
const song={id:'song1',title:'Recording fixture',artist:'Artist',album:'Album',duration:180,suffix:'mp3',coverArt:'cover1'};
const signal=()=>new AbortController().signal;
const response=(payload:object)=>new Response(JSON.stringify({'subsonic-response':{status:'ok',...payload}}));
afterEach(()=>{disconnectDemo();vi.unstubAllGlobals();});
describe('Navidrome demo contract (mock responses, not live audio)',()=>{
 it('limits activation to preview and refuses download regardless of catalog flags',async()=>{
  expect(demoAllowed('lanzo-music.vercel.app')).toBe(false);
  expect(demoAllowed('lanzo-music-abc-fdxrulis-projects.vercel.app')).toBe(true);
  const t=demoTrack({...song,downloadable:true})!;
  expect(t.downloadable).toBe(false);
  expect(t.artwork).toBeUndefined();
  await expect(downloadDemo(t,signal())).rejects.toThrow('no autorizadas');
 });
 it('connects, maps search and resolves fixed raw stream; disconnect revokes future resolution',async()=>{
  const fetcher=vi.fn(async (url:string)=>{const u=new URL(url);expect(u.origin).toBe('https://demo.navidrome.org');if(u.pathname.includes('ping'))return response({type:'navidrome',serverVersion:'0.65.0'});if(u.pathname.includes('getOpenSubsonicExtensions'))return response({openSubsonicExtensions:[]});if(u.pathname.includes('search3'))return response({searchResult3:{song:[song]}});return response({song});});
  vi.stubGlobal('fetch',fetcher);await connectDemo(signal(),'localhost');
  const [t]=await searchDemo('Artist',signal());expect(t.id).toBe('navidrome:official-demo:demo:song1');expect(demoArtwork(t)).toContain('/rest/getCoverArt.view?');
  const url=new URL(await resolveDemo(t,signal()));expect(url.pathname).toBe('/rest/stream.view');expect(url.searchParams.get('format')).toBe('raw');
  disconnectDemo();await expect(resolveDemo(t,signal())).rejects.toThrow('desconectado');
 });
 it('rejects changed identity, failed Subsonic response and canceled requests',async()=>{
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.includes('ping')?response({type:'navidrome'}):url.includes('getOpenSubsonicExtensions')?response({}):response({song:{...song,title:'Different'}})));
  await connectDemo(signal(),'localhost');await expect(resolveDemo(demoTrack(song)!,signal())).rejects.toThrow('identidad');
  const c=new AbortController();c.abort();await expect(searchDemo('Artist',c.signal)).rejects.toThrow();
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({'subsonic-response':{status:'failed',error:{code:40}}}))));
  await expect(searchDemo('Artist',signal())).rejects.toThrow('40');
 });
});
