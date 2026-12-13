import {test,expect} from '@playwright/test';
import {normalize} from '../src/model';
import {musicalVersion} from '../src/youtube-catalog';
import {accessAuthorized,searchYoutubeCatalog,YoutubeFailure} from '../server/youtube';
// Original 14 expectations, not a catalog source.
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
test('LM-SEARCH-001: cobertura InnerTube con acceso acreditado',async({},testInfo)=>{
 test.skip(process.env.LM_LIVE_CATALOG_TESTS!=='1','Medición independiente de regresiones.');
 test.setTimeout(300000);
 let blocked=!accessAuthorized();
 const falseHits:string[]=[];
 const queries=['Elias Medina','Elías Medina','Elías Medina Mi Soldadita','Elías Mednia'];
 for(const q of queries){
  if(blocked){console.log('LM_QUERY '+JSON.stringify({query:q,status:'ACCESS_BLOCKED',reason:'Acceso no acreditado o rechazado'}));continue;}
  try{const page=await searchYoutubeCatalog(q,'song',null,AbortSignal.timeout(9000));falseHits.push(...page.items.filter(v=>/Ganwai Kis Ki Tamanna|Umar Guzre Gi Imtehan/i.test(v.title)).map(v=>v.title));console.log('LM_QUERY '+JSON.stringify({query:q,status:page.enabled?'OBSERVED':'ACCESS_BLOCKED',count:page.items.length}));}
  catch(e){if(e instanceof YoutubeFailure&&e.code==='ACCESS_BLOCKED')blocked=true;console.log('LM_QUERY '+JSON.stringify({query:q,status:blocked?'ACCESS_BLOCKED':'PROVIDER_ERROR'}));}
 }
 const report=[];
 for(const [title,credits,duration] of dataset){
  if(blocked){report.push({title,credits,duration,status:'ACCESS_BLOCKED',playback:'NOT_VERIFIED'});continue;}
  try{
   const page=await searchYoutubeCatalog('Elias Medina '+title,'song',null,AbortSignal.timeout(9000));
   const wanted=credits.split('|').map(normalize);
   const candidates=page.items.map(v=>({...v,titleMatches:normalize(v.title)===normalize(title),creditsMatch:wanted.every(n=>v.artists.map(normalize).includes(n)),versionMatches:v.version===musicalVersion(title),durationDelta:v.duration===null?null:v.duration-duration}));
   const compatible=candidates.filter(v=>v.kind==='song'&&v.titleMatches&&v.creditsMatch&&v.versionMatches&&v.durationDelta!==null&&Math.abs(v.durationDelta)<=2);
   report.push({title,credits,duration,status:compatible.length?'METADATA_COMPATIBLE_IDENTITY_UNVERIFIED':'NOT_FOUND_ON_FIRST_PAGE',candidates,playback:'NOT_VERIFIED'});
  }catch(e){if(e instanceof YoutubeFailure&&e.code==='ACCESS_BLOCKED')blocked=true;report.push({title,credits,duration,status:blocked?'ACCESS_BLOCKED':'PROVIDER_ERROR',playback:'NOT_VERIFIED'});}
 }
 expect(report).toHaveLength(14);for(const row of report)console.log('LM_INNERTUBE_COVERAGE '+JSON.stringify(row));
 console.log('LM_INNERTUBE_SUMMARY '+JSON.stringify({previousNative:0,total:14,compatible:report.filter(r=>r.status==='METADATA_COMPATIBLE_IDENTITY_UNVERIFIED').length,blocked:report.filter(r=>r.status==='ACCESS_BLOCKED').length,errors:report.filter(r=>r.status==='PROVIDER_ERROR').length,verifiedRecordings:0}));
 await testInfo.attach('lm-innertube-coverage',{body:JSON.stringify(report,null,2),contentType:'application/json'});
 expect(falseHits,'No se admiten los falsos positivos anteriores').toEqual([]);
});
