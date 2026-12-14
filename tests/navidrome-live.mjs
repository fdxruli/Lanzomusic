// Optional real demo probe: no files saved, no download endpoint or mutations.
const root='https://demo.navidrome.org/rest/';
function url(method,params={}){return root+method+'.view?'+new URLSearchParams({u:'demo',p:'enc:64656d6f',v:'1.16.1',c:'LanzoMusic',f:'json',...params});}
async function call(method,params={}){
 const start=performance.now(),r=await fetch(url(method,params),{signal:AbortSignal.timeout(10000),redirect:'error',headers:{Origin:'https://lanzo-music.vercel.app'}});
 const json=await r.json(),s=json['subsonic-response'];
 console.log(JSON.stringify({method,http:r.status,ms:Math.round(performance.now()-start),status:s?.status,serverVersion:s?.serverVersion,cors:r.headers.get('access-control-allow-origin')}));
 if(!r.ok||s?.status!=='ok')throw Error(method+' did not respond OK');return s;
}
async function probeMedia(method,params,range){
 const start=performance.now();
 const r=await fetch(url(method,params),{signal:AbortSignal.timeout(10000),redirect:'error',headers:{Origin:'https://lanzo-music.vercel.app',...(range?{Range:range}:{})}});
 const type=r.headers.get('content-type');
 console.log(JSON.stringify({method,http:r.status,ms:Math.round(performance.now()-start),type,range:r.headers.get('content-range'),acceptRanges:r.headers.get('accept-ranges'),length:r.headers.get('content-length')}));
 // Only inspect response headers; cancel immediately, do not save any media.
 await r.body?.cancel();
 if(!r.ok||!type?.startsWith(method==='stream'?'audio/':'image/'))throw Error(method+' no expected media response');
}
try{
 await call('ping');await call('getOpenSubsonicExtensions');
 const found=await call('search3',{query:'',songCount:'10',artistCount:'0',albumCount:'0'});
 const track=found.searchResult3?.song?.find(s=>s.duration>0&&['mp3','m4a','aac','flac','ogg','opus','wav'].includes(s.suffix));
 if(!track)throw Error('No compatible track in bounded search');
 const {song}=await call('getSong',{id:track.id});
 console.log(JSON.stringify({title:song.title,artist:song.artist,album:song.album,duration:song.duration,suffix:song.suffix}));
 if(song.albumId)await call('getAlbum',{id:song.albumId});
 if(song.artistId)await call('getArtist',{id:song.artistId});
 if(song.coverArt)await probeMedia('getCoverArt',{id:song.coverArt,size:'100'});
 await probeMedia('stream',{id:song.id,format:'raw'},'bytes=0-1023');
 console.log('NAVIDROME LIVE HTTP PASS (not browser playback)');
}catch(e){console.error('NAVIDROME LIVE HTTP NOT ACCREDITED:',e instanceof Error?e.message:'unknown error');process.exitCode=1;}
