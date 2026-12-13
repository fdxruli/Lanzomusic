import {describe,it,expect} from 'vitest';
import {rankTracks,searchScore,sameRecording,versionOf,type Track} from '../src/model';
import {externalMedia} from '../src/external';
const track=(id:string,title:string,artist:string,album='',extra:Partial<Track>={}):Track=>({id,remoteId:id,source:'audius',title,artist,album,duration:150,full:true,downloadable:false,...extra});
const falseHits=[track('1','Ganwai Kis Ki Tamanna Mein Zindagi Meine | Jaun Elia','Tehzeeb'),track('2','Umar Guzre Gi Imtehan Mein Kya | Jaun Elia','Tehzeeb')];
const exact=track('3','Mi Soldadita','Elías Medina'),collab=track('4','Cosas Del Ayer - En Vivo','Elias Medina, Akilatados','En Vivo');
describe('LM-SEARCH-001',()=>{
 it('excluye los falsos positivos y mantiene Jaun Elia',()=>{for(const q of ['Elias Medina','Elías Medina','Elías Medina Mi Soldadita','Elías Mednia'])expect(rankTracks(falseHits,q)).toEqual([]);expect(rankTracks(falseHits,'Jaun Elia')).toHaveLength(2);});
 it('normaliza puntuación y acentos, permite un error controlado',()=>{for(const q of ['ELÍAS, MEDINA','Elias Mednia','Elías Medina Mi Soldadita'])expect(searchScore(exact,q)).toBeGreaterThan(0);expect(searchScore(exact,'Elia Med')).toBe(0);expect(searchScore(exact,'Elias Zzz')).toBe(0);});
 it('separa artista, título y álbum y prioriza el exacto',()=>{expect(rankTracks([collab,exact],'Elias Medina','artists')[0].id).toBe('3');expect(searchScore(exact,'Mi Soldadita','artists')).toBe(0);expect(searchScore(collab,'Akilatados','artists')).toBeGreaterThan(0);expect(searchScore(collab,'En Vivo','albums')).toBeGreaterThan(0);expect(versionOf(collab.title)).toBe('live');});
 it('deduplica solo identidad fuerte y conserva versiones',()=>{const x={...exact,isrc:'MXABC2100001'},y={...x,id:'jamendo:1',source:'jamendo' as const};expect(sameRecording(x,y)).toBe(true);expect(rankTracks([x,y],'Elias Medina')).toHaveLength(1);expect(sameRecording(x,{...y,title:'Mi Soldadita - En Vivo'})).toBe(false);expect(sameRecording(x,{...y,isrc:undefined})).toBe(false);expect(sameRecording(x,{...y,duration:200})).toBe(false);expect(rankTracks([x,{...y,localAvailable:true}],'Elias Medina')[0].id).toBe(y.id);});
});
describe('enlaces externos oficiales',()=>{
 it('acepta canciones y videos sin confiar en parámetros ajenos',()=>{expect(externalMedia('https://audiomack.com/eliasgmedina/song/mi-soldadita')?.embed).toBe('https://audiomack.com/embed/song/eliasgmedina/mi-soldadita');expect(externalMedia('https://youtu.be/uQJ-OWRZ1Wk')?.embed).toBe('https://www.youtube.com/embed/uQJ-OWRZ1Wk');});
 it('rechaza hosts parecidos, credenciales, protocolos y rutas arbitrarias',()=>{for(const s of ['https://audiomack.com.evil.test/x/song/y','javascript:alert(1)','https://user@youtube.com/watch?v=uQJ-OWRZ1Wk','https://youtube.com/watch?v=bad','https://audiomack.com/x/album/y','https://youtube.com:8080/watch?v=uQJ-OWRZ1Wk'])expect(externalMedia(s)).toBeUndefined();});
});
