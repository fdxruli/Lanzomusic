import {test,expect} from '@playwright/test';
test.skip('Audius real: descarga pública persistente y reproducción offline sin audio remoto (búsqueda oficial retirada)',async({page,context})=>{
 test.skip(process.env.LM_LIVE_AUDIO_TESTS!=='1','Prueba externa explícita; no sustituye pruebas locales.');
 test.setTimeout(150000);
 await page.goto('/');
 const openOffline=async(p:typeof page)=>{await p.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();await p.getByRole('button',{name:'Offline',exact:true}).click();};
 await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 await page.getByRole('textbox',{name:'Buscar música'}).fill('instrumental');
 await page.locator('form.search').getByRole('button',{name:'Buscar',exact:true}).click();
 const rows=page.locator('article.track').filter({has:page.getByRole('button',{name:/Descargar /})}).filter({has:page.locator('.source').filter({hasText:/^Audius/})}).filter({has:page.getByRole('button',{name:/^Reproducir /})});
 await expect(rows.first()).toBeVisible({timeout:20000});
 const row=rows.first();const play=row.getByRole('button',{name:/Reproducir /});const name=await play.getAttribute('aria-label');
 if(!name)throw Error('Resultado real de Audius sin nombre accesible.');
 await test.step('Reproducción online y descarga oficial autorizada',async()=>{
  await play.click();await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeVisible({timeout:20000});
  await page.getByRole('button',{name:'Pausar',exact:true}).click();
 });
 const observer=await context.newPage();
 await observer.goto('/');await openOffline(observer);
 await expect(observer.getByRole('button',{name,exact:true})).toHaveCount(0);
 await row.getByRole('button',{name:/Descargar /}).click();
 await expect(page.getByRole('status').filter({hasText:'Audio guardado para uso offline.'})).toBeVisible({timeout:60000});
 await test.step('La descarga se refleja en otra pestaña sin recarga',async()=>{
  await expect(observer.getByRole('button',{name,exact:true})).toBeVisible();
  await expect(observer.locator('article.track .source')).toContainText('Copia local');
 });
 await observer.close();
 await test.step('La copia persiste tras recargar',async()=>{
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller),{timeout:20000}).toBe(true);
  await page.reload();await openOffline(page);
  await expect(page.getByRole('button',{name,exact:true})).toBeVisible();
  await expect(page.locator('article.track .source')).toContainText('Copia local');
 });
 const origin=new URL(page.url()).origin;
 const remoteAudioRequests:string[]=[];
 const onRequest=(request:import('@playwright/test').Request)=>{
  const url=new URL(request.url());
  if(!['http:','https:'].includes(url.protocol)||url.origin===origin)return;
  if(['media','fetch','xhr'].includes(request.resourceType())||/\/(stream|download)(\/|$)/i.test(url.pathname))remoteAudioRequests.push(request.resourceType()+' '+url.origin+url.pathname);
 };
 context.on('request',onRequest);
 try{
  await test.step('Recarga y reproducción real con el contexto sin red',async()=>{
   await context.setOffline(true);
   await page.reload();
   await expect.poll(()=>page.evaluate(()=>navigator.onLine)).toBe(false);
   await openOffline(page);
   const local=page.getByRole('button',{name,exact:true});
   await expect(local).toBeVisible();
   await expect(page.locator('article.track .source')).toContainText('Copia local');
   await expect(page.getByRole('button',{name:'Pausar',exact:true})).toHaveCount(0);
   await local.click();
   await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeVisible({timeout:20000});
   const position=page.getByRole('slider',{name:'Posición de reproducción'});
   const initial=Number(await position.inputValue());
   await expect.poll(async()=>Number(await position.inputValue()),{timeout:15000}).toBeGreaterThan(initial+1);
   await page.getByRole('button',{name:'Pausar',exact:true}).click();
   expect(remoteAudioRequests,'No debe intentar obtener audio ni consultar proveedores remotos offline').toEqual([]);
  });
 }finally{context.off('request',onRequest);await context.setOffline(false);}
});
