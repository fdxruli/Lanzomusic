import {test,expect} from '@playwright/test';
test('búsqueda principal no llama APIs oficiales de catálogo',async({page})=>{
 const official:string[]=[];
 await page.route(/https:\/\/(?:api\.audius\.co|api\.jamendo\.com|www\.googleapis\.com|api\.spotify\.com)\//,r=>{official.push(r.request().url());return r.abort();});
 await page.route('**/api/youtube-search?*',r=>r.fulfill({json:{enabled:false,items:[],suggestions:[],nextPageToken:null,reason:new URL(r.request().url()).searchParams.get('q')==='Sin acreditación'?'ACCESS_NOT_AUTHORIZED':'PROVIDER_DISABLED'}}));
 await page.goto('/');await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 await page.getByRole('textbox',{name:'Buscar música'}).fill('Elias Medina');
 await page.locator('form.search').filter({has:page.getByRole('textbox',{name:'Buscar música'})}).getByRole('button',{name:'Buscar',exact:true}).click();
 const external=page.getByRole('region',{name:'Resultados externos de YouTube'});
 await expect(external.getByText('Proveedor externo deshabilitado por configuración interna. Los enlaces directos siguen disponibles.',{exact:true})).toBeVisible();
 await page.getByRole('textbox',{name:'Buscar música'}).fill('Sin acreditación');
 await page.locator('form.search').filter({has:page.getByRole('textbox',{name:'Buscar música'})}).getByRole('button',{name:'Buscar',exact:true}).click();
 await expect(external.getByText('Acceso al proveedor no acreditado; no se realizó ninguna consulta. Los enlaces directos siguen disponibles.',{exact:true})).toBeVisible();
 expect(official).toEqual([]);
});
test('reproductor externo: URL validada, sin cola ni descarga (red simulada)',async({page})=>{
 await page.route('https://audiomack.com/embed/**',r=>r.fulfill({contentType:'text/html',body:'<html><title>Proveedor simulado</title></html>'}));
 await page.goto('/');await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const input=page.getByRole('textbox',{name:'Enlace de canción o video'});await input.fill('https://audiomack.com.evil.test/a/song/b');await page.getByRole('button',{name:'Abrir reproductor',exact:true}).click();await expect(page.getByText('Introduce un enlace HTTPS válido',{exact:false})).toBeVisible();
 await input.fill('https://audiomack.com/eliasgmedina/song/mi-soldadita');await page.getByRole('button',{name:'Abrir reproductor',exact:true}).click();await expect(page.locator('iframe')).toHaveAttribute('src','https://audiomack.com/embed/song/eliasgmedina/mi-soldadita');await expect(page.getByRole('button',{name:/Descargar /})).toHaveCount(0);await page.getByRole('button',{name:'Cerrar reproductor externo'}).click();await expect(page.locator('iframe')).toHaveCount(0);
});
