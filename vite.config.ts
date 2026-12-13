import { defineConfig,loadEnv } from 'vite';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
// Frontend inputs only: a backend-only commit must not manufacture a PWA update.
function frontendBuild(mode:string){
 const hash=createHash('sha256');
 function add(path:string){
  if(statSync(path).isDirectory()){for(const entry of readdirSync(path).sort())add(join(path,entry));return;}
  hash.update(path+'\0').update(readFileSync(path)).update('\0');
 }
 for(const path of ['src','public','index.html','vite.config.ts','package.json','package-lock.json','tsconfig.json'])add(path);
 hash.update(JSON.stringify(Object.entries(loadEnv(mode,process.cwd(),'VITE_')).sort(([a],[b])=>a.localeCompare(b))));
 return hash.digest('hex').slice(0,16);
}
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig(({mode})=>({define:{'import.meta.env.VITE_LANZO_BUILD':JSON.stringify(frontendBuild(mode)),'import.meta.env.VITE_LANZO_VERSION':JSON.stringify(JSON.parse(readFileSync('package.json','utf8')).version)},plugins:[react(),tailwind(),VitePWA({registerType:'prompt',injectRegister:null,includeAssets:['icon-192.png','icon-512.png','icon-maskable.png'],manifest:{id:'/',name:'Lanzo Music',short_name:'Lanzo Music',lang:'es',description:'Tu música, en tu dispositivo.',start_url:'/',scope:'/',display:'standalone',theme_color:'#0b1214',background_color:'#0b1214',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png'},{src:'/icon-512.png',sizes:'512x512',type:'image/png'},{src:'/icon-maskable.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]},workbox:{globPatterns:['**/*.{js,css,html,png,svg,woff2}'],navigateFallback:'/index.html',cleanupOutdatedCaches:true,skipWaiting:false,clientsClaim:true,maximumFileSizeToCacheInBytes:5*1024*1024}})]}));
