// Build 2026-12-06: força a atualização do Service Worker após a correção do morteiro.
importScripts('assets.js');
const CN='voxel-strike-'+self.ASSETS_VER;
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('voxel-strike-')&&k!==CN)await caches.delete(k);await self.clients.claim()})()));
/* Arquivos do jogo (html/js pequenos): rede primeiro, para sempre pegar a versão nova. Modelos/skins pesados: cache primeiro. */
const FRESH=u=>{const p=u.pathname;if(p.startsWith('/tz/g/')||p.endsWith('/tz/att.js')||p.endsWith('/tz/index.js'))return false;return p.endsWith('/')||/\.(html|js|webmanifest)$/.test(p)};
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);if(u.origin!==location.origin&&r.url!==self.THREE_URL)return;
 e.respondWith((async()=>{const c=await caches.open(CN);
  if(u.origin===location.origin&&FRESH(u)){try{const n=await fetch(r.mode==='navigate'?r:new Request(r.url,{cache:'no-cache'}));if(n&&n.ok){c.put(r,n.clone());return n}}catch(err){}
   const m=await c.match(r,{ignoreSearch:true});if(m)return m;if(r.mode==='navigate'){const i=await c.match('index.html',{ignoreSearch:true})||await c.match('./',{ignoreSearch:true});if(i)return i}return new Response('offline',{status:503})}
  let m=await c.match(r,{ignoreSearch:true});if(m)return m;
  try{const n=await fetch(r);if(n&&n.ok)c.put(r,n.clone());return n}catch(err){return new Response('offline',{status:503})}})())});
