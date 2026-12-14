import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';

for(const personal of [false,true])test(`${personal?'Personal mode without registry':'Registered YouTube videoIds'} resolve into the one native player and stay out of IndexedDB`,async({page})=>{
 await page.addInitScript(()=>{
  const NativeAudio=window.Audio;
  window.Audio=new Proxy(NativeAudio,{construct(target,args){const audio=Reflect.construct(target,args) as HTMLAudioElement;(window as unknown as {qaAudio?:HTMLAudioElement}).qaAudio=audio;return audio;}});
 });
 const videos=[
  {id:'azI6hwG-bzY',title:'Synthetic recording one',artist:'Fixture artist',album:'Fixture album',duration:6},
  {id:'bbC6hwG-bzY',title:'Synthetic recording two',artist:'Fixture artist',album:'Fixture album',duration:6}
 ];
 let statusRequests=0;
 const items=[...videos.map((v,i)=>({id:v.id,provider:'youtube',kind:'song',title:'Catalog result '+(i+1),artists:['Catalog artist'],album:'Catalog album',albumId:null,duration:6,artwork:null,channel:null})),{id:'ccccccccccc',provider:'youtube',kind:'song',title:'Catalog result unregistered',artists:['Catalog artist'],album:'Catalog album',albumId:null,duration:6,artwork:null,channel:null}];
 await page.route('**/api/authorized-resolver',async route=>{
  const body=JSON.parse(route.request().postData()||'{}') as {action?:string;youtubeId?:string};
  if(body.action==='status'){statusRequests++;return route.fulfill({json:{available:true,version:'2026.12.12',stream:true,download:false,youtubeVideos:personal?[]:videos,youtubePersonal:personal}});}
  const video=videos.find(v=>v.id===body.youtubeId);
  if(!video)return route.fulfill({status:404,json:{error:'YOUTUBE_VIDEO_NOT_REGISTERED'}});
  const expires=Math.floor(Date.now()/1000)+1800;
  return route.fulfill({json:{videoId:video.id,url:`https://rr1---fixture.googlevideo.com/videoplayback?expire=${expires}&id=synthetic`,format:'m4a',formatId:'140',expiresAt:expires,ttlMs:60000,version:'2026.12.12'}});
 });
 await page.route('**/api/youtube-search?*',route=>route.fulfill({json:{enabled:true,items,suggestions:[],nextPageToken:null}}));
 const wav=readFileSync('public/authorized-audio/qa-tone.wav');
 await page.route('https://**.googlevideo.com/videoplayback*',async route=>{
  const range=route.request().headers().range;
  if(!range)return route.fulfill({status:200,contentType:'audio/wav',body:wav});
  const match=/^bytes=(\d+)-(\d*)$/.exec(range);
  if(!match)return route.fulfill({status:416,headers:{'Content-Range':`bytes */${wav.length}`}});
  const start=Number(match[1]),end=Math.min(Number(match[2]||wav.length-1),wav.length-1),chunk=wav.subarray(start,end+1);
  return route.fulfill({status:206,contentType:'audio/wav',headers:{'Accept-Ranges':'bytes','Content-Range':`bytes ${start}-${end}/${wav.length}`,'Content-Length':String(chunk.length)},body:chunk});
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Ajustes',exact:true}).filter({visible:true}).click();
 await expect(page.getByText(new RegExp((personal?0:2)+' videos autorizados por ID'))).toBeVisible();
 await expect(page.getByText(/Estado: Conectado/)).toBeVisible();
 expect(statusRequests).toBe(1);
 await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const input=page.getByRole('textbox',{name:'Buscar música'});
 await input.fill('Catalog result');await page.locator('form.search').filter({has:input}).getByRole('button',{name:'Buscar',exact:true}).click();
 const first=page.locator('[data-youtube-id="azI6hwG-bzY"]'),unlisted=page.locator('[data-youtube-id="ccccccccccc"]');
 await expect(first.getByRole('button',{name:'Reproducir en Lanzo Music: Catalog result 1'})).toBeVisible();
 await expect(first.getByRole('button',{name:/Abrir reproductor de YouTube/})).toHaveCount(0);
 const footer=page.locator('footer.player'),state=footer.locator('[data-playback-state]');
 await first.getByRole('button',{name:'Reproducir en Lanzo Music: Catalog result 1'}).click();
 await expect(state).toHaveAttribute('data-playback-state','playing');
 await expect(footer.getByText(personal?'Catalog result 1':'Synthetic recording one',{exact:true})).toBeVisible();
 await expect(page.locator('iframe')).toHaveCount(0);
 expect(await page.evaluate(()=>((window as unknown as {qaAudio:HTMLAudioElement}).qaAudio.src))).toContain('googlevideo.com/videoplayback');
 const slider=footer.getByRole('slider',{name:'Posición de reproducción'});
 await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThan(0);
 await footer.getByRole('button',{name:'Pausar',exact:true}).click();await expect(state).toHaveAttribute('data-playback-state','paused');
 await slider.fill('2');await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThanOrEqual(1.9);
 await footer.getByRole('button',{name:'Reproducir',exact:true}).click();await expect(state).toHaveAttribute('data-playback-state','playing');
 await footer.getByRole('button',{name:'Siguiente',exact:true}).click();
 await expect(footer.getByText(personal?'Catalog result 2':'Synthetic recording two',{exact:true})).toBeVisible();await expect(state).toHaveAttribute('data-playback-state','playing');
 await footer.getByRole('button',{name:'Anterior',exact:true}).click();
 await expect(footer.getByText(personal?'Catalog result 1':'Synthetic recording one',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Abrir cola'}).click();
 await expect(page.getByRole('dialog',{name:'Cola musical'}).getByText(personal?/Catalog result 1/:/Synthetic recording one/)).toBeVisible();
 const stored=await page.evaluate(()=>new Promise<{tracks:number;history:number;serialized:string}>((resolve,reject)=>{
  const request=indexedDB.open('lanzo-music');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction(['tracks','history','settings'],'readonly'),tracks=tx.objectStore('tracks').count(),history=tx.objectStore('history').count(),settings=tx.objectStore('settings').get('player');tx.oncomplete=()=>{const serialized=JSON.stringify(settings.result??{});db.close();resolve({tracks:tracks.result,history:history.result,serialized});};tx.onerror=()=>reject(tx.error);};
 }));
 expect(stored.tracks).toBe(0);expect(stored.history).toBe(0);expect(stored.serialized).not.toContain('googlevideo');expect(stored.serialized).not.toContain('azI6hwG-bzY');
 if(personal){
  await expect(unlisted.getByRole('button',{name:/Reproducir en Lanzo Music/})).toBeVisible();
  await expect(unlisted.getByRole('button',{name:/Abrir reproductor de YouTube/})).toHaveCount(0);
 }else await expect(unlisted.getByRole('button',{name:/Abrir reproductor de YouTube/})).toBeVisible();
});
