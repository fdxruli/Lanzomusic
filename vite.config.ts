import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({plugins:[react(),tailwind(),VitePWA({registerType:'prompt',injectRegister:null,includeAssets:['icon-192.png','icon-512.png','icon-maskable.png'],manifest:{id:'/',name:'Lanzo Music',short_name:'Lanzo Music',lang:'es',description:'Tu música, en tu dispositivo.',start_url:'/',scope:'/',display:'standalone',theme_color:'#0b1214',background_color:'#0b1214',icons:[{src:'/icon-192.png',sizes:'192x192',type:'image/png'},{src:'/icon-512.png',sizes:'512x512',type:'image/png'},{src:'/icon-maskable.png',sizes:'512x512',type:'image/png',purpose:'maskable'}]},workbox:{globPatterns:['**/*.{js,css,html,png,svg,woff2}'],navigateFallback:'/index.html',cleanupOutdatedCaches:true,skipWaiting:false,clientsClaim:true,maximumFileSizeToCacheInBytes:5*1024*1024}})]});
