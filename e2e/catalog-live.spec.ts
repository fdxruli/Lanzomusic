import {test,expect} from '@playwright/test';
import {normalize} from '../src/model';
// Acceptance data transcribed from the public playlist's official Spotify embed.
// These entries are test expectations only, never a runtime search source.
const dataset=[
 ['Mi Soldadita','Elias Medina',157],
 ['A Pesar de Todo','Elias Medina|Mariachi Estrella de Monterrey',202],
 ['No Discutamos','Elias Medina',214],
 ['Y Nos Dieron Las Diez','Elias Medina',316],
 ['Perro De Rancho - En Vivo','Elias Medina',168],
 ['Cosas Del Ayer - En Vivo','Elias Medina|Akilatados',177],
 ['Las Tres Mujeres - En Vivo','Elias Medina|Akilatados',176],
 ['Laurita Garza - En Vivo','Elias Medina|Akilatados',190],
 ['Sabor De Engaño','Akilatados|Elias Medina',186],
 ['Entre Hierba, Polvo Y Plomo - En Vivo','Elias Medina|Akilatados',170],
 ['Hay Unos Ojos','Elias Medina|Los Palominos',186],
 ['Me Llamas / Pajarillo','Akilatados|Elias Medina',392],
 ['El Disgusto','Elias Medina|Los Palominos',220],
 ['El Asesino - En Vivo','Elias Medina|Akilatados',148]
] as const;
test('LM-SEARCH-001: cobertura real, sin catálogo simulado',async({page,context},testInfo)=>{
 test.skip(process.env.LM_LIVE_CATALOG_TESTS!=='1','Observación de catálogo real independiente de la regresión simulada.');
 test.setTimeout(360000);
 const openSearch=async()=>{await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();};
 const search=async(q:string)=>{await page.getByRole('textbox',{name:'Buscar música'}).fill(q);await page.locator('form.search').filter({has:page.getByRole('textbox',{name:'Buscar música'})}).getByRole('button',{name:'Buscar',exact:true}).click();await expect(page.getByText('Buscando fuentes disponibles…',{exact:false})).toHaveCount(0,{timeout:18000});};
 await page.goto('/');await openSearch();
 for(const q of ['Elias Medina','Elías Medina','Elías Medina Mi Soldadita','Elías Mednia']){
  await search(q);const titles=await page.locator('article.track .track-copy strong').allTextContents();expect(titles.filter(t=>/Ganwai Kis Ki Tamanna|Umar Guzre Gi Imtehan/i.test(t))).toEqual([]);
  console.log('LM_QUERY '+JSON.stringify({query:q,titles,errors:await page.locator('p.error').allTextContents()}));
 }
 const report=[];
 for(const [title,credits,duration] of dataset){
  await search('Elias Medina '+title);
  const rows=page.locator('article.track');const candidates=await rows.evaluateAll(els=>els.map(e=>({title:e.querySelector('.track-copy strong')?.textContent??'',credits:e.querySelector('.track-copy small')?.textContent??'',capability:e.querySelector('.source')?.textContent??'',duration:e.querySelector('.duration')?.textContent??''})));
  const expected=credits.split('|').map(normalize);
  const matches=candidates.map((x,i)=>({x,i})).filter(({x})=>{const d=x.duration.split(':').map(Number);const secs=d.length===2?d[0]*60+d[1]:0;const artist=normalize(x.credits.split(' · ')[0]);return normalize(x.title)===normalize(title)&&expected.every(n=>(' '+artist+' ').includes(' '+n+' '))&&Math.abs(secs-duration)<=2;});
  const errors=await page.locator('p.error').allTextContents();
  const result={title,credits,duration,candidates:candidates.length,matching:matches.length,status:matches.length?'METADATA_COMPATIBLE':errors.length?'BLOCKED_OR_PARTIAL':'NOT_FOUND',online:'NOT_TESTED',download:'NOT_TESTED',offline:'NOT_TESTED',errors,candidate:matches[0]?.x??null};
  const chosen=matches.find(m=>m.x.capability.includes('Streaming')||m.x.capability.includes('Copia local'))??matches[0];
  if(chosen){
   const row=rows.nth(chosen.i),play=row.getByRole('button',{name:/^Reproducir /});
   if(await play.count()){
    try{await play.click({timeout:3000});await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeVisible({timeout:10000});const pos=page.getByRole('slider',{name:'Posición de reproducción'});const start=Number(await pos.inputValue());await expect.poll(async()=>Number(await pos.inputValue()),{timeout:6000}).toBeGreaterThan(start+0.5);result.online='PASS';}catch{result.online='BLOCKED_OR_FAILED';}
    const pause=page.getByRole('button',{name:'Pausar',exact:true});if(await pause.count())await pause.click();
   }else result.online='NOT_AVAILABLE';
   const dl=row.getByRole('button',{name:/^Descargar /});
   if(await dl.count()){
    try{await dl.click({timeout:3000});await expect(page.getByRole('status').filter({hasText:'Audio guardado para uso offline.'})).toBeVisible({timeout:25000});result.download='PASS';
     await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller),{timeout:10000}).toBe(true);
     await context.setOffline(true);await page.reload();await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();await page.getByRole('button',{name:'Offline',exact:true}).click();
     await page.getByRole('button',{name:'Reproducir '+chosen.x.title,exact:true}).click();await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeVisible({timeout:10000});const pos=page.getByRole('slider',{name:'Posición de reproducción'});const start=Number(await pos.inputValue());await expect.poll(async()=>Number(await pos.inputValue()),{timeout:6000}).toBeGreaterThan(start+0.5);result.offline='PASS';await page.getByRole('button',{name:'Pausar',exact:true}).click();
    }catch{if(result.download==='PASS')result.offline='BLOCKED_OR_FAILED';else result.download='BLOCKED_OR_FAILED';}
    finally{await context.setOffline(false);await page.reload();await openSearch();}
   }else result.download='NOT_OFFERED';
  }
  report.push(result);console.log('LM_COVERAGE '+JSON.stringify(result));
 }
 expect(report).toHaveLength(14);await testInfo.attach('lm-search-coverage',{body:JSON.stringify(report,null,2),contentType:'application/json'});
});
test('LM-SEARCH-001: observación de reproductores oficiales, sin mocks',async({page},testInfo)=>{
 test.skip(process.env.LM_LIVE_CATALOG_TESTS!=='1','Observación externa independiente.');
 test.setTimeout(120000);
 await page.goto('/');await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const links=[['audiomack','https://audiomack.com/eliasgmedina/song/mi-soldadita'],['youtube','https://www.youtube.com/watch?v=6ECUy20BLZE']] as const;
 const report=[];
 for(const [provider,url] of links){
  const input=page.getByRole('textbox',{name:'Enlace de canción o video'});await input.fill(url);await page.getByRole('button',{name:'Abrir reproductor',exact:true}).click();
  const iframe=page.getByTitle('Reproductor oficial de '+provider);await expect(iframe).toBeVisible();
  const frame=page.frameLocator('iframe[title="Reproductor oficial de '+provider+'"]');
  let status='NOT_VERIFIED',reason='No se observó avance de audio/video en el reproductor oficial.';
  try{
   const button=frame.getByRole('button',{name:/^(play|reproducir)( video)?$/i}).first();
   if(await button.count()===0)await button.waitFor({state:'visible',timeout:12000});
   await button.click({timeout:5000});
   const media=frame.locator('audio,video').first();await expect.poll(()=>media.evaluate(el=>(el as HTMLMediaElement).currentTime,{timeout:2000}),{timeout:10000}).toBeGreaterThan(1);
   status='PLAYBACK_PASS';reason='Avance efectivo de posición del elemento multimedia.';
  }catch{
   const text=(await frame.locator('body').innerText({timeout:3000}).catch(()=>'' )).slice(0,250);
   if(text)reason=text;
  }
  const result={provider,url,status,reason};report.push(result);console.log('LM_EMBED '+JSON.stringify(result));await page.getByRole('button',{name:'Cerrar reproductor externo'}).click();
 }
 await testInfo.attach('lm-external-players',{body:JSON.stringify(report,null,2),contentType:'application/json'});
});
