import {test,expect} from '@playwright/test';
import {request as httpRequest} from 'node:http';

function postResolverHarness(payload:string){
 const host='lanzo-music-ci-fdxrulis-projects.vercel.app';
 return new Promise<{status:number;body:Record<string,unknown>}>((resolve,reject)=>{
  const req=httpRequest({hostname:'127.0.0.1',port:4181,path:'/',method:'POST',headers:{
   Host:host,Origin:'https://'+host,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json',
   'Content-Length':Buffer.byteLength(payload)
  }},response=>{
   const chunks:Buffer[]=[];response.on('data',chunk=>chunks.push(Buffer.from(chunk)));
   response.on('end',()=>{try{resolve({status:response.statusCode??0,body:JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string,unknown>});}catch(error){reject(error);}});
  });
  req.on('error',reject);req.end(payload);
 });
}

test('CC0 music: actual Python yt-dlp resolver and real native audio',async({page})=>{
 test.skip(process.env.LM_RESOLVER_LIVE!=='1','Opt-in live CC0 test');
 test.setTimeout(75000);
 const evidence:unknown[]=[];
 await page.route('**/api/authorized-resolver',async route=>{
  const {status,body}=await postResolverHarness(route.request().postData()??'{}');evidence.push({http:status,id:body.id,version:body.version,resolutionMs:body.resolutionMs,format:body.format,cached:body.cached,error:body.error});
  console.log('CC0 RESOLVER HTTP',JSON.stringify(evidence.at(-1)));
  await route.fulfill({status,json:body});
 });
 await page.route('**/api/youtube-search?*',r=>r.fulfill({json:{enabled:false,items:[],suggestions:[],nextPageToken:null}}));
 await page.addInitScript(()=>{const A=window.Audio;window.Audio=new Proxy(A,{construct(target,args){const a=Reflect.construct(target,args) as HTMLAudioElement;(window as unknown as {qaAudio:HTMLAudioElement}).qaAudio=a;return a;}});});
 await page.goto('/');
 await page.getByRole('button',{name:'Ajustes',exact:true}).filter({visible:true}).click();
 await page.getByRole('button',{name:'Conectar resolver autorizado'}).click();
 await expect(page.getByRole('region',{name:'Resolver autorizado'})).toContainText('Estado: Conectado');
 await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const input=page.getByRole('textbox',{name:'Buscar música'});await input.fill('Kimiko Ishizaka');
 await page.locator('form.search').filter({has:input}).getByRole('button',{name:'Buscar',exact:true}).click();
 const first=page.getByRole('button',{name:'Reproducir Goldberg Variations, BWV 988 — Variatio 1',exact:true});
 await expect(first).toBeVisible();
 const footer=page.locator('footer.player'),state=footer.locator('[data-playback-state]'),slider=footer.getByRole('slider',{name:'Posición de reproducción'});
 const response=page.waitForResponse(r=>r.url().startsWith('https://upload.wikimedia.org/')&&[200,206].includes(r.status()),{timeout:25000});
 const started=performance.now();await first.click();const media=await response;
 await expect(state).toHaveAttribute('data-playback-state','playing',{timeout:25000});
 console.log('CC0 PLAYING',JSON.stringify({ms:Math.round(performance.now()-started),http:media.status(),type:media.headers()['content-type'],range:media.headers()['content-range'],duration:await slider.getAttribute('max')}));
 await expect.poll(()=>page.evaluate(()=> (window as unknown as {qaAudio:HTMLAudioElement}).qaAudio.currentTime)).toBeGreaterThan(0.2);
 await expect(page.locator('iframe')).toHaveCount(0);
 await footer.getByRole('button',{name:'Pausar',exact:true}).click();await expect(state).toHaveAttribute('data-playback-state','paused');
 await slider.fill('20');await expect.poll(()=>page.evaluate(()=> (window as unknown as {qaAudio:HTMLAudioElement}).qaAudio.currentTime)).toBeGreaterThanOrEqual(19);
 await footer.getByRole('button',{name:'Reproducir',exact:true}).click();await expect(state).toHaveAttribute('data-playback-state','playing');
 await footer.getByRole('button',{name:'Siguiente',exact:true}).click();
 await expect(footer.getByText('Goldberg Variations, BWV 988 — Variatio 2',{exact:true})).toBeVisible();
 await expect(state).toHaveAttribute('data-playback-state','playing',{timeout:25000});
 await expect(page.locator('iframe')).toHaveCount(0);
 await page.getByRole('button',{name:'Ajustes',exact:true}).filter({visible:true}).click();await expect(page.getByRole('region',{name:'Resolver autorizado'})).toContainText('Selección hasta playing:');
 await page.getByRole('button',{name:'Desconectar resolver'}).click();
 await expect(state).toHaveAttribute('data-playback-state','error');
});
