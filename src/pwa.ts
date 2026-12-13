import { registerSW } from 'virtual:pwa-register';
export const appVersion=String(import.meta.env.VITE_LANZO_VERSION);
export const appBuild=String(import.meta.env.VITE_LANZO_BUILD);
export type UpdateCheck='pending'|'installing'|'current'|'unavailable';
export interface PwaController{
 check():Promise<UpdateCheck>;
 apply(canApply:()=>boolean):Promise<'applied'|'unavailable'|'busy'>;
 dispose():void;
}
export function setupPwa(onReady:()=>void,onUpdate:(pending:boolean)=>void,onError:()=>void):PwaController{
 let disposed=false,registration:ServiceWorkerRegistration|undefined,checking:Promise<UpdateCheck>|undefined,lastAutomatic=0;
 const update=registerSW({immediate:true,onOfflineReady:()=>{if(!disposed)onReady();},onNeedRefresh:()=>{if(!disposed)onUpdate(true);},onRegisteredSW:(_url,reg)=>{registration=reg;},onRegisterError:()=>{if(!disposed)onError();}});
 async function getRegistration(){
  if(!('serviceWorker' in navigator))return;
  return registration??await navigator.serviceWorker.getRegistration();
 }
 function check():Promise<UpdateCheck>{
  if(checking)return checking;
  checking=(async()=>{
   const reg=await getRegistration();
   if(!reg)return 'unavailable';
   if(reg.waiting&&navigator.serviceWorker.controller){if(!disposed)onUpdate(true);return 'pending';}
   await reg.update();
   if(reg.waiting&&navigator.serviceWorker.controller){if(!disposed)onUpdate(true);return 'pending';}
   if(reg.installing)return 'installing';
   if(!disposed)onUpdate(false);
   return navigator.serviceWorker.controller?'current':'unavailable';
  })().finally(()=>{checking=undefined;});
  return checking;
 }
 function automatic(){
  if(disposed||document.visibilityState!=='visible'||!navigator.onLine||Date.now()-lastAutomatic<60_000)return;
  lastAutomatic=Date.now();void check().catch(()=>{/* manual check reports failures */});
 }
 window.addEventListener('focus',automatic);window.addEventListener('online',automatic);document.addEventListener('visibilitychange',automatic);
 return {check,async apply(canApply){
  const reg=await getRegistration();
  if(!reg?.waiting||!navigator.serviceWorker.controller){if(!disposed)onUpdate(false);return 'unavailable';}
  if(!canApply())return 'busy';
  await update(true);return 'applied';
 },dispose(){disposed=true;window.removeEventListener('focus',automatic);window.removeEventListener('online',automatic);document.removeEventListener('visibilitychange',automatic);}};
}
