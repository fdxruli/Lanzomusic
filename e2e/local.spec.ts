import {test,expect} from '@playwright/test';
import {Buffer} from 'node:buffer';
function wav(hz=440){const frames=16000,b=Buffer.alloc(44+frames*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(frames*2,40);for(let i=0;i<frames;i++)b.writeInt16LE(Math.round(2000*Math.sin(2*Math.PI*hz*i/8000)),44+i*2);return b;}
test('importación, persistencia, favorito, reproducción y offline',async({page,context})=>{await page.goto('/');await page.locator('input[type=file]').first().setInputFiles({name:'Tono QA.wav',mimeType:'audio/wav',buffer:wav()});await expect(page.getByRole('button',{name:'Reproducir Tono QA'})).toBeVisible();await page.getByRole('button',{name:'Favorito Tono QA'}).click();await expect(page.getByRole('button',{name:'Favorito Tono QA'})).toHaveAttribute('aria-pressed','true');await page.getByRole('button',{name:'Reproducir Tono QA'}).click();await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeVisible();await page.getByRole('button',{name:'Pausar',exact:true}).click();await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.reload();await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();await expect(page.getByRole('button',{name:'Reproducir Tono QA'})).toBeVisible();await context.setOffline(true);await page.reload();await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();await page.getByRole('button',{name:'Reproducir Tono QA'}).click();await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeVisible();});

test('deduplicación, estado persistido y foco de diálogo',async({page})=>{
 await page.goto('/');
 const input=page.locator('input[type=file]').first();
 await input.setInputFiles([{name:'Uno.wav',mimeType:'audio/wav',buffer:wav()},{name:'Duplicado.wav',mimeType:'audio/wav',buffer:wav()},{name:'Dos.wav',mimeType:'audio/wav',buffer:wav(660)}]);
 await expect(page.locator('article.track')).toHaveCount(2);
 await page.getByRole('button',{name:'Reproducir Uno',exact:true}).click();
 await expect(page.getByRole('button',{name:'Pausar',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Pausar',exact:true}).click();
 await page.getByRole('button',{name:'Aleatorio',exact:true}).click();
 await page.getByRole('button',{name:'Repetición: off',exact:true}).click();
 const trigger=page.getByRole('button',{name:'Abrir reproducción completa'});
 await trigger.click();
 const dialog=page.getByRole('dialog',{name:'Reproducción completa'});
 await expect(dialog).toBeVisible();
 await dialog.getByRole('slider',{name:'Volumen'}).evaluate(el=>{const input=el as HTMLInputElement;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set?.call(input,'0.35');input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));});
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);
 await expect(trigger).toBeFocused();
 await expect.poll(async()=>page.evaluate(()=>new Promise<number>((resolve,reject)=>{const req=indexedDB.open('lanzo-music');req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result;const r=db.transaction('settings').objectStore('settings').get('player');r.onsuccess=()=>{resolve(r.result?.volume??-1);db.close();};r.onerror=()=>{db.close();reject(r.error);};};}))).toBe(0.35);
 await page.reload();
 await expect(page.getByRole('button',{name:'Aleatorio',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:'Repetición: all',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Pausar',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Abrir reproducción completa'}).click();
 await expect(page.getByRole('dialog').getByRole('slider',{name:'Volumen'})).toHaveValue('0.35');
 await page.getByRole('button',{name:'Ver cola'}).click();
 await expect(page.getByRole('dialog',{name:'Cola musical'}).locator('.queue-item')).toHaveCount(2);
});
test('restaurar dos veces conserva playlist e historial únicos',async({page})=>{
 await page.goto('/');
 const t={id:'local:backup',source:'local',remoteId:'backup',title:'Backup QA',artist:'QA',album:'',duration:2,full:false,downloadable:false};
 const b=Buffer.from(JSON.stringify({version:1,tracks:[t],favorites:[],playlists:[{id:'qa-list',name:'Lista QA',tracks:[t.id]}],history:[{trackId:t.id,playedAt:123456789}]}));
 for(let i=0;i<2;i++){await page.locator('input[type=file]').nth(1).setInputFiles({name:'backup.json',mimeType:'application/json',buffer:b});await expect(page.getByRole('status').filter({hasText:'Metadatos recuperados'})).toBeVisible();await page.getByRole('button',{name:'Cerrar aviso'}).click();}
 await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();
 await page.getByRole('button',{name:'Historial',exact:true}).click();
 await expect(page.getByRole('button',{name:'Referencia Backup QA'})).toHaveCount(1);
 await page.getByRole('button',{name:'Playlists',exact:true}).click();
 await expect(page.getByRole('button',{name:'Lista QA (1)',exact:true})).toHaveCount(1);
});

test('dos pestañas no crean copias duplicadas',async({page,context})=>{
 const other=await context.newPage();await Promise.all([page.goto('/'),other.goto('/')]);
 const input={name:'Compartido.wav',mimeType:'audio/wav',buffer:wav()};
 await Promise.all([page.locator('input[type=file]').first().setInputFiles(input),other.locator('input[type=file]').first().setInputFiles(input)]);
 for(const p of [page,other])await expect(p.getByRole('status').filter({hasText:'archivo(s) importado(s)'})).toBeVisible();
 await page.reload();await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();
 await expect(page.getByRole('button',{name:'Reproducir Compartido',exact:true})).toHaveCount(1);
 await other.close();
});
test('migración aditiva conserva biblioteca Dexie v1',async({page})=>{
 await page.route('**/seed-v1',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Seed v1</title>'}));
 await page.goto('/seed-v1');
 await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
  const req=indexedDB.open('lanzo-music',10);req.onerror=()=>reject(req.error);
  req.onupgradeneeded=()=>{
   const db=req.result;
   const tracks=db.createObjectStore('tracks',{keyPath:'id'});tracks.createIndex('source','source');
   const files=db.createObjectStore('files',{keyPath:'trackId'});files.createIndex('key','key');
   const fav=db.createObjectStore('favorites',{keyPath:'trackId'});
   const playlists=db.createObjectStore('playlists',{keyPath:'id'});
   const history=db.createObjectStore('history',{keyPath:'id',autoIncrement:true});history.createIndex('trackId','trackId');history.createIndex('playedAt','playedAt');
   const t={id:'local:legacy',source:'local',remoteId:'legacy',title:'Legado QA',artist:'QA',album:'',duration:2,full:true,downloadable:false};
   tracks.add(t);fav.add({trackId:t.id});playlists.add({id:'legacy-list',name:'Lista anterior',tracks:[t.id]});history.add({trackId:t.id,playedAt:123456789});
  };
  req.onsuccess=()=>{req.result.close();resolve();};
 }));
 await page.goto('/');
 await page.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();
 await page.getByRole('button',{name:'Favoritos',exact:true}).click();await expect(page.getByRole('button',{name:'Referencia Legado QA'})).toBeVisible();
 await page.getByRole('button',{name:'Historial',exact:true}).click();await expect(page.getByRole('button',{name:'Referencia Legado QA'})).toBeVisible();
 await page.getByRole('button',{name:'Playlists',exact:true}).click();await expect(page.getByRole('button',{name:'Lista anterior (1)'})).toBeVisible();
 await expect.poll(async()=>page.evaluate(()=>new Promise<number>((resolve,reject)=>{const req=indexedDB.open('lanzo-music');req.onerror=()=>reject(req.error);req.onsuccess=()=>{resolve(req.result.version);req.result.close();};}))).toBe(20);
});

test('inventario offline reactivo entre pestañas: importar, eliminar y volver a importar sin recarga',async({page,context})=>{
 const other=await context.newPage();
 await Promise.all([page.goto('/'),other.goto('/')]);
 const openOffline=async(p:typeof page)=>{await p.getByRole('button',{name:'Biblioteca',exact:true}).filter({visible:true}).click();await p.getByRole('button',{name:'Offline',exact:true}).click();};
 await openOffline(other);
 const input={name:'Inventario QA.wav',mimeType:'audio/wav',buffer:wav(550)};
 const importInput=page.locator('input[type=file]').first();
 const observed=other.getByRole('button',{name:'Reproducir Inventario QA',exact:true});
 await expect(observed).toHaveCount(0);
 await importInput.setInputFiles(input);
 await expect(page.getByRole('button',{name:'Eliminar copia local Inventario QA'})).toBeVisible();
 await expect(observed).toBeVisible();
 await expect(other.locator('article.track .source')).toContainText('Copia local');
 await other.getByRole('button',{name:'Inicio',exact:true}).filter({visible:true}).click();
 await expect(other.locator('.stats button').filter({hasText:'Offline'}).locator('strong')).toHaveText('1');
 await openOffline(other);
 page.once('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Eliminar copia local Inventario QA'}).click();
 await expect(observed).toHaveCount(0);
 await other.getByRole('button',{name:'Todas',exact:true}).click();
 await expect(other.getByRole('button',{name:'Referencia Inventario QA',exact:true})).toBeVisible(); // deleting a copy must retain metadata
 await expect(other.locator('article.track .source')).not.toContainText('Copia local');
 await other.getByRole('button',{name:'Inicio',exact:true}).filter({visible:true}).click();
 await expect(other.locator('.stats button').filter({hasText:'Offline'}).locator('strong')).toHaveText('0');
 await openOffline(other);
 await importInput.setInputFiles(input);
 await expect(observed).toBeVisible();
 await expect(other.locator('article.track .source')).toContainText('Copia local');
 await expect(observed).toHaveCount(1);
 await other.close();
});
