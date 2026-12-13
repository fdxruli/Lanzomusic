import { registerSW } from 'virtual:pwa-register';
export function setupPwa(onReady:()=>void,onUpdate:()=>void,onError:()=>void){return registerSW({immediate:true,onOfflineReady:onReady,onNeedRefresh:onUpdate,onRegisterError:onError});}
