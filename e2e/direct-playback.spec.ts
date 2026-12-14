import {test,expect} from '@playwright/test';
test('audio propio HTTP real: transporte nativo, seek, pausa, fin y error',async({page,context},testInfo)=>{
 await page.addInitScript(()=>{
  // Observe the real HTMLAudioElement, without simulating its media behavior.
  const NativeAudio=window.Audio;
  window.Audio=new Proxy(NativeAudio,{construct(target,args){const audio=Reflect.construct(target,args) as HTMLAudioElement;const w=window as unknown as {qaAudio?:HTMLAudioElement;qaAudioEvents?:string[]};w.qaAudio=audio;w.qaAudioEvents=[];for(const name of ['playing','pause','seeked','ended','error'])audio.addEventListener(name,()=>w.qaAudioEvents!.push(name));return audio;}});
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const section=page.getByRole('region',{name:'Audio directo autorizado'}),footer=page.locator('footer.player');
 await section.getByText('Añadir fuente directa',{exact:true}).click();
 async function add(path:string,title:string){
  await section.getByLabel('URL directa de audio').fill(path);
  await section.getByLabel('Título de la grabación').fill(title);
  await section.getByLabel('Artista de la grabación').fill('Lanzo QA');
  await section.getByLabel('Fundamento del permiso').fill('Tono sintético propio generado para QA');
  await section.getByRole('checkbox').check();
  await section.getByRole('button',{name:'Añadir y reproducir audio directo'}).click();
 }
 const responsePromise=page.waitForResponse(r=>r.url().endsWith('/authorized-audio/qa-tone.wav')&&(r.status()===200||r.status()===206));
 const startedAt=performance.now();await add('/authorized-audio/qa-tone.wav','Tono directo QA');const response=await responsePromise;expect(response.ok()).toBe(true);
 await expect(footer.getByText('Tono directo QA',{exact:true})).toBeVisible();
 const state=footer.locator('[data-playback-state]'),slider=footer.getByRole('slider',{name:'Posición de reproducción'});
 await expect(state).toHaveAttribute('data-playback-state','playing');const elapsed=Math.round(performance.now()-startedAt);await expect(page.locator('iframe')).toHaveCount(0);
 await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThan(0);console.log('LM-PB003 '+JSON.stringify({profile:testInfo.project.name,source:'same-origin own WAV',httpStatus:response.status(),formToPlayingMs:elapsed,position:Number(await slider.inputValue()),duration:await slider.getAttribute('max')}));
 await footer.getByRole('button',{name:'Pausar',exact:true}).click();await expect(state).toHaveAttribute('data-playback-state','paused');
 await slider.fill('2');
 await expect.poll(()=>page.evaluate(()=>{const a=(window as unknown as {qaAudio:HTMLAudioElement}).qaAudio;return a.seeking?-1:a.currentTime;})).toBeGreaterThanOrEqual(1.9);
 await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThanOrEqual(1.9);
 await footer.getByRole('button',{name:'Reproducir',exact:true}).click();await expect(state).toHaveAttribute('data-playback-state','playing');
 await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();await expect(state).toHaveAttribute('data-playback-state','playing');
 await expect(footer.getByText('Tono directo QA',{exact:true})).toBeVisible();await slider.fill('5');
 await expect(state).toHaveAttribute('data-playback-state','ended');await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThanOrEqual(5.8);
 await expect.poll(()=>page.evaluate(()=> (window as unknown as {qaAudioEvents:string[]}).qaAudioEvents)).toEqual(expect.arrayContaining(['playing','pause','seeked','ended']));
 await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();await section.getByText('Añadir fuente directa',{exact:true}).click();
 await add('/authorized-audio/no-existe.wav','Audio inválido QA');await expect(footer.locator('[role=alert]')).toContainText('MediaError');console.log('LM-PB003 ERROR '+testInfo.project.name+' '+await footer.locator('[role=alert]').innerText());await expect.poll(()=>page.evaluate(()=> (window as unknown as {qaAudioEvents:string[]}).qaAudioEvents)).toContain('error');
 await section.getByRole('button',{name:'Reproducir audio directo Tono directo QA'}).click();await expect(state).toHaveAttribute('data-playback-state','playing');
 await context.setOffline(true);await expect(footer.locator('[role=alert]')).toContainText('Sin conexión');await expect(state).toHaveAttribute('data-playback-state','error');
 await context.setOffline(false);await page.reload();await expect(footer.getByText('Tono directo QA',{exact:true})).toHaveCount(0);
});

test('asociación exacta: descubrimiento simulado, archivo propio HTTP real y sin historial temporal',async({page})=>{
 const qa={id:'aaaaaaaaaaa',provider:'youtube',kind:'song',title:'Grabación QA (En Vivo)',artists:['Lanzo QA'],album:'Álbum QA',albumId:'MPREb_album1',duration:6,artwork:'https://i.ytimg.com/vi/aaaaaaaaaaa/hqdefault.jpg',channel:null};
 const other={...qa,id:'bbbbbbbbbbb',title:'Grabación QA',duration:6};
 await page.route('**/api/youtube-search?*',r=>r.fulfill({json:{enabled:true,items:[qa,other],suggestions:[],nextPageToken:null}}));
 await page.route('https://i.ytimg.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="teal"/></svg>'}));
 await page.route('https://www.youtube.com/embed/**',r=>r.fulfill({contentType:'text/html',body:'<html>Alternativa externa simulada</html>'}));
 await page.route('https://www.youtube.com/iframe_api',r=>r.abort('failed'));
 await page.goto('/');await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const input=page.getByRole('textbox',{name:'Buscar música'});await input.fill('Grabación QA');await page.locator('form.search').filter({has:input}).getByRole('button',{name:'Buscar',exact:true}).click();
 const result=page.locator('[data-youtube-id="aaaaaaaaaaa"]'),different=page.locator('[data-youtube-id="bbbbbbbbbbb"]');
 await expect(result.getByText(/Sin audio nativo acreditado/)).toBeVisible();await expect(result.getByRole('button',{name:/Reproducir en Lanzo Music/})).toHaveCount(0);
 const source=page.getByRole('region',{name:'Audio directo autorizado'});await source.getByText('Añadir fuente directa',{exact:true}).click();
 await source.getByLabel('URL directa de audio').fill('/authorized-audio/qa-tone.wav');await source.getByLabel('Título de la grabación').fill(qa.title);await source.getByLabel('Artista de la grabación').fill('Lanzo QA');await source.getByLabel('Álbum (opcional)').fill('Álbum QA');await source.getByLabel('Duración en segundos (opcional)').fill('6');await source.getByLabel('Fundamento del permiso').fill('QA audio sintético propio');await source.getByRole('checkbox').check();await source.getByRole('button',{name:'Añadir y reproducir audio directo'}).click();
 const footer=page.locator('footer.player'),state=footer.locator('[data-playback-state]');
 await expect(state).toHaveAttribute('data-playback-state','playing');await footer.getByRole('button',{name:'Pausar',exact:true}).click();
 await expect(result.getByText(/Sin audio nativo acreditado/)).toBeVisible();await expect(different.getByText('Asociar una copia o fuente exacta')).toHaveCount(0);
 await result.getByText('Asociar una copia o fuente exacta',{exact:true}).click();await result.getByLabel('Fuente exacta').selectOption({index:1});await result.getByLabel('Evidencia de identidad independiente').fill('Fixture: la identidad corresponde exclusivamente al WAV sintético propio');await result.getByRole('checkbox').check();await result.getByRole('button',{name:'Confirmar asociación temporal'}).click();
 await expect(result.getByText(/Audio directo · asociación y permiso declarados/)).toBeVisible();await expect(different.getByRole('button',{name:/Reproducir en Lanzo Music/})).toHaveCount(0);
 await result.getByRole('button',{name:/Abrir reproductor de YouTube/}).click();await expect(page.getByRole('region',{name:'Reproductor externo activo'}).locator('iframe')).toBeVisible();
 await result.getByRole('button',{name:'Reproducir en Lanzo Music: Grabación QA (En Vivo)'}).click();
 await expect(page.locator('iframe')).toHaveCount(0);await expect(state).toHaveAttribute('data-playback-state','playing');await expect(footer.getByText(qa.title,{exact:true})).toBeVisible();await expect(footer.locator('.cover img')).toBeVisible();
 await expect.poll(async()=>Number(await footer.getByRole('slider',{name:'Posición de reproducción'}).inputValue())).toBeGreaterThan(0);
 const counts=await page.evaluate(()=>new Promise<{tracks:number;history:number;settings:number}>((resolve,reject)=>{
  const request=indexedDB.open('lanzo-music');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction(['tracks','history','settings'],'readonly'),tracks=tx.objectStore('tracks').count(),history=tx.objectStore('history').count(),settings=tx.objectStore('settings').count();tx.oncomplete=()=>{db.close();resolve({tracks:tracks.result,history:history.result,settings:settings.result});};tx.onerror=()=>reject(tx.error);};
 }));
 expect(counts.tracks).toBe(0);expect(counts.history).toBe(0);
 await page.reload();await expect(footer.getByText(qa.title,{exact:true})).toHaveCount(0);
});
