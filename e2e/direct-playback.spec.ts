import {test,expect} from '@playwright/test';
test('audio propio HTTP real: transporte nativo, seek, pausa, fin y error',async({page,context})=>{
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
 await add('/authorized-audio/qa-tone.wav','Tono directo QA');expect((await responsePromise).ok()).toBe(true);
 await expect(footer.getByText('Tono directo QA',{exact:true})).toBeVisible();
 const state=footer.locator('[data-playback-state]'),slider=footer.getByRole('slider',{name:'Posición de reproducción'});
 await expect(state).toHaveAttribute('data-playback-state','playing');await expect(page.locator('iframe')).toHaveCount(0);
 await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThan(0);
 await footer.getByRole('button',{name:'Pausar',exact:true}).click();await expect(state).toHaveAttribute('data-playback-state','paused');
 await slider.fill('2');await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThanOrEqual(1.9);
 await footer.getByRole('button',{name:'Reproducir',exact:true}).click();await expect(state).toHaveAttribute('data-playback-state','playing');
 await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();await expect(state).toHaveAttribute('data-playback-state','playing');
 await expect(footer.getByText('Tono directo QA',{exact:true})).toBeVisible();await slider.fill('5');
 await expect(state).toHaveAttribute('data-playback-state','ended');await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThanOrEqual(5.8);
 await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();await section.getByText('Añadir fuente directa',{exact:true}).click();
 await add('/authorized-audio/no-existe.wav','Audio inválido QA');await expect(footer.locator('[role=alert]')).toContainText('MediaError');
 await section.getByRole('button',{name:'Reproducir audio directo Tono directo QA'}).click();await expect(state).toHaveAttribute('data-playback-state','playing');
 await context.setOffline(true);await expect(footer.locator('[role=alert]')).toContainText('Sin conexión');await expect(state).toHaveAttribute('data-playback-state','error');
 await context.setOffline(false);await page.reload();await expect(footer.getByText('Tono directo QA',{exact:true})).toHaveCount(0);
});
