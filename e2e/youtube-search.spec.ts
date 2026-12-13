import {test,expect} from '@playwright/test';
test('catálogo integrado, filtros, sugerencias y error controlado (red simulada)',async({page})=>{
 const item=(id:string,title:string,artist:string,kind='song')=>({id,provider:'youtube',kind,title,artists:[artist],album:null,albumId:null,duration:157,channel:null});
 const token='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 await page.route('**/api/youtube-search?*',route=>{
  const u=new URL(route.request().url()),q=u.searchParams.get('q'),mode=u.searchParams.get('mode');
  if(mode==='suggestions')return route.fulfill({json:{enabled:true,items:[],suggestions:['Elías Medina'],nextPageToken:null}});
  if(q==='fallo')return route.fulfill({status:403,json:{code:'ACCESS_BLOCKED',error:'Acceso bloqueado.'}});
  const items=mode==='artist'?[item('UC_artist_01','Elías Medina','','artist')]:mode==='album'?[item('MPREb_album1','Elías Medina en vivo','Elías Medina','album')]:u.searchParams.has('pageToken')?[item('bbbbbbbbbbb','No Discutamos','Elías Medina')]:[item('aaaaaaaaaaa','Mi Soldadita','Elías Medina'),item('ccccccccccc','Umar Guzre Gi Imtehan Mein Kya | Jaun Elia','Tehzeeb')];
  return route.fulfill({json:{enabled:true,items,suggestions:[],nextPageToken:mode==='song'&&!u.searchParams.has('pageToken')?token:null}});
 });
 await page.route('https://www.youtube.com/embed/**',r=>r.fulfill({contentType:'text/html',body:'<html>Simulación</html>'}));
 await page.goto('/');await page.getByRole('button',{name:'Buscar',exact:true}).filter({visible:true}).click();
 const input=page.getByRole('textbox',{name:'Buscar música'});
 await input.fill('Elias Med');await page.getByRole('button',{name:'Elías Medina',exact:true}).click();
 const external=page.getByRole('region',{name:'Resultados externos de YouTube'});
 await expect(external.getByText('Mi Soldadita',{exact:true})).toBeVisible();await expect(external.getByText(/Umar Guzre/)).toHaveCount(0);
 await expect(external.getByRole('button',{name:/Descargar|Reproducir Mi Soldadita/})).toHaveCount(0);
 await external.getByRole('button',{name:'Más resultados de YouTube'}).click();await expect(external.getByText('No Discutamos',{exact:true})).toBeVisible();
 await external.getByRole('button',{name:'Abrir reproductor de YouTube'}).first().click();await expect(page.getByTitle('Reproductor oficial de youtube')).toHaveAttribute('src','https://www.youtube.com/embed/aaaaaaaaaaa');await page.getByRole('button',{name:'Cerrar reproductor externo'}).click();
 await page.getByRole('button',{name:'Artistas',exact:true}).click();await expect(external.getByRole('link',{name:'Ver artista en YouTube Music'})).toBeVisible();
 await page.getByRole('button',{name:'Álbumes',exact:true}).click();await expect(external.getByRole('link',{name:'Ver álbum en YouTube Music'})).toBeVisible();
 await page.getByRole('button',{name:'Canciones',exact:true}).click();await expect(external.getByText('Mi Soldadita',{exact:true})).toBeVisible();
 await input.fill('fallo');await page.locator('form.search').filter({has:input}).getByRole('button',{name:'Buscar',exact:true}).click();await expect(external.getByText('Acceso bloqueado.')).toBeVisible();
});

test('versión instalada y prueba privada manual sin guardar credencial (red simulada)',async({page})=>{
 const secret='a'.repeat(64);
 let calls=0;
 await page.route('**/api/youtube-search?*',async route=>{
  calls++;expect(route.request().headers().authorization).toBe('Bearer '+secret);
  expect(route.request().url()).not.toContain(secret);
  await route.fulfill({json:{enabled:false,items:[],suggestions:[],nextPageToken:null,reason:'ACCESS_NOT_AUTHORIZED'}});
 });
 await page.goto('/');
 await page.getByRole('button',{name:'Ajustes',exact:true}).filter({visible:true}).click();
 await expect(page.getByText(/Lanzo Music v0\.2\.0 · Build frontend: [a-f0-9]{16}/)).toBeVisible();
 await expect(page.getByRole('button',{name:'Buscar actualizaciones',exact:true})).toBeVisible();
 await page.getByText('Prueba experimental del propietario',{exact:true}).click();
 expect(calls).toBe(0);
 await page.getByLabel('Credencial privada').fill(secret);
 await page.getByRole('button',{name:'Ejecutar prueba privada'}).click();
 await expect(page.getByText(/Acceso al proveedor no acreditado; no se realizó ninguna consulta/)).toBeVisible();
 await expect(page.getByLabel('Credencial privada')).toHaveValue('');
 expect(calls).toBe(1);
});

test('comprobación manual sin actualización frontend pendiente',async({page})=>{
 await page.goto('/');
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.getByRole('button',{name:'Ajustes',exact:true}).filter({visible:true}).click();
 await page.getByRole('button',{name:'Buscar actualizaciones',exact:true}).click();
 await expect(page.getByText('No hay una actualización del frontend pendiente.',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Actualizar ahora',exact:true})).toHaveCount(0);
});
