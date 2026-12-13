import {test,expect} from '@playwright/test';
test('YouTube integrado automáticamente, paginación, filtro de capacidad y fallo aislado (simulado)',async({page})=>{
 const item=(id:string,title:string,channel:string)=>({id,provider:'youtube',title,channel,artist:null,album:null,duration:157});
 let calls=0;
 await page.route('**/api/youtube-search?*',route=>{calls++;const u=new URL(route.request().url());const q=u.searchParams.get('q');if(q==='fallo')return route.fulfill({status:429,json:{error:'Cuota de YouTube agotada.'}});return route.fulfill({json:{enabled:true,items:u.searchParams.has('pageToken')?[item('bbbbbbbbbbb','Elías Medina - No Discutamos','Elías Medina')]:[item('aaaaaaaaaaa','Mi Soldadita','Elías Medina'),item('ccccccccccc','Umar Guzre Gi Imtehan Mein Kya | Jaun Elia','Tehzeeb')],nextPageToken:u.searchParams.has('pageToken')?null:'page2'}});});
 await page.route('https://api.audius.co/v1/**',r=>r.fulfill({json:{data:r.request().url().includes('tracks/search')?[{id:'localtest',title:'fallo',user:{name:'Prueba'},duration:100,is_streamable:true}]:[]},headers:{'access-control-allow-origin':'*'}}));
 await page.route('https://www.youtube.com/embed/**',r=>r.fulfill({contentType:'text/html',body:'<html>Simulación</html>'}));
 await page.goto('/');await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const search=async(q:string)=>{await page.getByRole('textbox',{name:'Buscar música'}).fill(q);await page.locator('form.search').filter({has:page.getByRole('textbox',{name:'Buscar música'})}).getByRole('button',{name:'Buscar',exact:true}).click();};
 await search('Elías Medina');const external=page.getByRole('region',{name:'Resultados externos de YouTube'});
 await expect(external.getByText('Mi Soldadita',{exact:true})).toBeVisible();await expect(external.getByText(/Umar Guzre/)).toHaveCount(0);
 await expect(external.getByRole('button',{name:/Descargar|Reproducir Mi Soldadita/})).toHaveCount(0);
 await external.getByRole('button',{name:'Más videos de YouTube'}).click();await expect(external.getByText('Elías Medina - No Discutamos',{exact:true})).toBeVisible();
 await external.getByRole('button',{name:'Abrir reproductor de YouTube'}).first().click();await expect(page.getByTitle('Reproductor oficial de youtube')).toHaveAttribute('src','https://www.youtube.com/embed/aaaaaaaaaaa');await page.getByRole('button',{name:'Cerrar reproductor externo'}).click();
 await page.getByRole('button',{name:'Álbumes',exact:true}).click();await expect(external).toHaveCount(0);expect(calls).toBe(2);
 await page.getByRole('button',{name:'Canciones',exact:true}).click();await expect(external.getByText('Mi Soldadita',{exact:true})).toBeVisible();
 await search('fallo');await expect(external.getByText('Cuota de YouTube agotada.')).toBeVisible();await expect(page.getByRole('button',{name:'Reproducir fallo'})).toBeVisible();
});
