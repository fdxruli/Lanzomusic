import {test,expect} from '@playwright/test';
function wav(){
 const rate=8000,samples=rate*30,b=Buffer.alloc(44+samples*2);
 b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(samples*2,40);
 for(let i=0;i<samples;i++)b.writeInt16LE(Math.round(Math.sin(2*Math.PI*440*i/rate)*1000),44+i*2);return b;
}
test('reproductor persistente, estados SDK y exclusión local (proveedor simulado)',async({page,context},testInfo)=>{
 const items=['Mi Soldadita','No Discutamos','Pajarillo (En Vivo)',...Array.from({length:17},(_,i)=>'Canción QA '+i)].map((title,i)=>({id:String(i).padStart(11,'a'),provider:'youtube',kind:'song',title,artists:['Elías Medina'],album:null,albumId:null,duration:180,channel:null}));
 await page.route('**/api/youtube-search?*',r=>r.fulfill({json:{enabled:true,items,suggestions:[],nextPageToken:null}}));
 await page.route('https://www.youtube.com/embed/**',r=>r.fulfill({contentType:'text/html',body:'<html><body>Marco simulado; sin audio real</body></html>'}));
 await page.route('https://www.youtube.com/iframe_api',r=>r.fulfill({contentType:'application/javascript',body:
  "window.YT={Player:class{constructor(frame,options){this.frame=frame;this.events=options.events;window.qaYT=this;setTimeout(()=>this.events.onReady(),0)}destroy(){this.frame.remove()}pauseVideo(){this.events.onStateChange({target:this,data:2})}}};window.onYouTubeIframeAPIReady?.();"
 }));
 await page.goto('/');
 await page.locator('input[type=file]').first().setInputFiles({name:'Tono exclusivo QA.wav',mimeType:'audio/wav',buffer:wav()});
 await page.getByRole('button',{name:'Reproducir Tono exclusivo QA',exact:true}).click();
 await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const input=page.getByRole('textbox',{name:'Buscar música'});
 await input.fill('Elías Medina');await page.locator('form.search').filter({has:input}).getByRole('button',{name:'Buscar',exact:true}).click();
 const results=page.getByRole('region',{name:'Resultados externos de YouTube'});
 const panel=page.getByRole('region',{name:'Reproductor externo activo'});
 await results.getByRole('button',{name:'Abrir reproductor de YouTube: Mi Soldadita'}).click();
 await expect(panel).toBeInViewport();await expect(panel.getByRole('heading',{name:'Mi Soldadita'})).toBeVisible();
 await expect(panel.locator('[data-playback-state]')).toHaveAttribute('data-playback-state','ready');
 await expect(page.getByRole('button',{name:'Pausar',exact:true})).toHaveCount(0);
 const frame=panel.locator('iframe');await expect(frame).toBeVisible();
 const size=await frame.boundingBox();expect(size?.width).toBeGreaterThanOrEqual(200);expect(size?.height).toBeGreaterThanOrEqual(200);
 await frame.evaluate(el=>el.setAttribute('data-qa-persistent','yes'));
 await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();
 await expect(frame).toHaveAttribute('data-qa-persistent','yes');
 await page.getByRole('button',{name:'Reproducir Tono exclusivo QA',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('Cierra el reproductor externo');
 await expect(page.getByRole('button',{name:'Pausar',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 await results.getByRole('button',{name:'Abrir reproductor de YouTube: No Discutamos'}).click();
 await expect(panel.getByRole('heading',{name:'No Discutamos'})).toBeVisible();
 await expect(panel.locator('[data-playback-state]')).toHaveAttribute('data-playback-state','ready');
 const emit=async(event:string,data?:number)=>page.evaluate(({event,data})=>{const instance=(window as unknown as {qaYT:{events:Record<string,(value:{data?:number})=>void>}}).qaYT;instance.events[event]({data});},{event,data});
 await emit('onStateChange',1);await expect(panel.locator('[data-playback-state]')).toHaveAttribute('data-playback-state','playing');
 await emit('onStateChange',2);await expect(panel.locator('[data-playback-state]')).toHaveAttribute('data-playback-state','paused');
 await emit('onError',150);await expect(panel.getByRole('status')).toContainText('Error 150');
 await expect(panel.getByRole('link',{name:/Abrir en el sitio oficial/})).toBeVisible();
 await results.getByRole('button',{name:'Abrir reproductor de YouTube: Pajarillo (En Vivo)'}).click();
 await expect(panel.getByRole('heading',{name:'Pajarillo (En Vivo)'})).toBeVisible();
 await expect(panel.locator('[data-playback-state]')).toHaveAttribute('data-playback-state','ready');
 await emit('onAutoplayBlocked');await expect(panel.getByRole('status')).toContainText('bloqueó el inicio automático');
 await testInfo.attach('reproductor-simulado',{body:await page.screenshot(),contentType:'image/png'});
 await context.setOffline(true);await expect(panel.getByRole('status')).toContainText('Sin conexión');await expect(frame).toHaveCount(0);
 await context.setOffline(false);await panel.getByRole('button',{name:'Volver a abrir reproductor'}).click();await expect(frame).toBeVisible();
 await panel.getByRole('button',{name:'Cerrar reproductor externo'}).click();await expect(panel).toHaveCount(0);
 await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();
 await page.getByRole('button',{name:'Reproducir Tono exclusivo QA',exact:true}).click();await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeVisible();
});
test('SDK no disponible no equivale a reproducción (red simulada)',async({page})=>{
 await page.route('https://www.youtube.com/iframe_api',r=>r.abort('failed'));
 await page.route('https://www.youtube.com/embed/**',r=>r.fulfill({contentType:'text/html',body:'<html>Marco simulado</html>'}));
 await page.goto('/');await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 await page.getByRole('textbox',{name:'Enlace de canción o video'}).fill('https://www.youtube.com/watch?v=aaaaaaaaaaa');
 await page.getByRole('button',{name:'Abrir reproductor',exact:true}).click();
 const panel=page.getByRole('region',{name:'Reproductor externo activo'});
 await expect(panel.locator('[data-playback-state]')).toHaveAttribute('data-playback-state','unverified');
 await expect(panel.getByRole('link',{name:/Abrir en el sitio oficial/})).toBeVisible();
});
