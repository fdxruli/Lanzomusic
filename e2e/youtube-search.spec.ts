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
