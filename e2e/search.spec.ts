import {test,expect} from '@playwright/test';
test('búsqueda filtra resultados irrelevantes incluso si el proveedor los devuelve (mock)',async({page})=>{
 const raw=(id:string,title:string,artist:string)=>({id,title,user:{name:artist},duration:160,is_streamable:true});
 const rows=[raw('wrong1','Ganwai Kis Ki Tamanna Mein Zindagi Meine | Jaun Elia','Tehzeeb'),raw('wrong2','Umar Guzre Gi Imtehan Mein Kya | Jaun Elia','Tehzeeb'),raw('right','Mi Soldadita','Elías Medina')];
 await page.route('https://api.audius.co/v1/**',r=>r.fulfill({json:{data:r.request().url().includes('tracks/search')?rows:[]},headers:{'access-control-allow-origin':'*'}}));
 await page.goto('/');await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const search=async(q:string)=>{await page.getByRole('textbox',{name:'Buscar música'}).fill(q);await page.locator('form.search').filter({has:page.getByRole('textbox',{name:'Buscar música'})}).getByRole('button',{name:'Buscar',exact:true}).click();await expect(page.getByText('Buscando fuentes disponibles…',{exact:false})).toHaveCount(0);};
 for(const q of ['Elias Medina','Elías Medina','Elías Medina Mi Soldadita','Elías Mednia']){await search(q);await expect(page.locator('article.track')).toHaveCount(1);await expect(page.getByRole('button',{name:'Reproducir Mi Soldadita'})).toBeVisible();}
 await search('Jaun Elia');await expect(page.locator('article.track')).toHaveCount(2);await search('zzz inexistente');await expect(page.getByText('Sin coincidencias válidas',{exact:false})).toBeVisible();
});
test('reproductor externo: URL validada, sin cola ni descarga (red simulada)',async({page})=>{
 await page.route('https://audiomack.com/embed/**',r=>r.fulfill({contentType:'text/html',body:'<html><title>Proveedor simulado</title></html>'}));
 await page.goto('/');await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const input=page.getByRole('textbox',{name:'Enlace de canción o video'});await input.fill('https://audiomack.com.evil.test/a/song/b');await page.getByRole('button',{name:'Abrir reproductor',exact:true}).click();await expect(page.getByText('Introduce un enlace HTTPS válido',{exact:false})).toBeVisible();
 await input.fill('https://audiomack.com/eliasgmedina/song/mi-soldadita');await page.getByRole('button',{name:'Abrir reproductor',exact:true}).click();await expect(page.locator('iframe')).toHaveAttribute('src','https://audiomack.com/embed/song/eliasgmedina/mi-soldadita');await expect(page.getByRole('button',{name:/Descargar /})).toHaveCount(0);await page.getByRole('button',{name:'Cerrar reproductor externo'}).click();await expect(page.locator('iframe')).toHaveCount(0);
});
