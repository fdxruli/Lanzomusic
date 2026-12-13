import {test,expect} from '@playwright/test';
test('Audius real: consulta, reproducción y descarga pública',async({page})=>{
 test.skip(process.env.LM_LIVE_AUDIO_TESTS!=='1','Prueba externa explícita; no sustituye pruebas locales.');
 test.setTimeout(90000);
 await page.goto('/');
 await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 await page.getByRole('textbox',{name:'Buscar música'}).fill('instrumental');
 await page.locator('form.search').getByRole('button',{name:'Buscar',exact:true}).click();
 const rows=page.locator('article.track').filter({has:page.getByRole('button',{name:/Descargar /})}).filter({hasNotText:'Acceso por verificar'});
 await expect(rows.first()).toBeVisible({timeout:20000});
 const row=rows.first();const play=row.getByRole('button',{name:/Reproducir /});const name=await play.getAttribute('aria-label');
 await play.click();await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeVisible({timeout:20000});
 await page.getByRole('button',{name:'Pausar',exact:true}).click();
 await row.getByRole('button',{name:/Descargar /}).click();
 await expect(page.getByRole('status').filter({hasText:'Audio guardado para uso offline.'})).toBeVisible({timeout:60000});
 await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();
 await page.getByRole('button',{name:'Offline',exact:true}).click();
 await expect(page.getByRole('button',{name:name!})).toBeVisible();
});
