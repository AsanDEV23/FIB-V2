// Orga-Portal · Service Worker (App-Installation + Offline-Fallback)
// Immer zuerst das Netz – so kommen neue Versionen sofort an. Nur wenn keine
// Verbindung besteht, wird die zuletzt geladene Fassung aus dem Cache gezeigt.
const CACHE='orga-portal-v1';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==location.origin)return; // Firebase, Google Sheets, Discord: nie cachen
  e.respondWith(fetch(req).then(res=>{
    if(res&&res.ok&&res.type==='basic'){const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy)).catch(()=>{});}
    return res;
  }).catch(()=>caches.match(req).then(hit=>hit||(req.mode==='navigate'?caches.match('./',{ignoreSearch:true}).then(h=>h||caches.match('index.html',{ignoreSearch:true})):undefined))
    .then(r=>r||new Response('Offline',{status:503,statusText:'Offline'}))));
});
// Tipp auf eine Benachrichtigung: offenes Portal-Fenster nach vorne holen, sonst öffnen
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const url=(e.notification.data&&e.notification.data.url)||self.registration.scope;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    const hit=list.find(c=>c.url.startsWith(self.registration.scope));
    if(hit){return hit.focus().then(c=>(c&&c.navigate&&hit.url!==url)?c.navigate(url).catch(()=>c):c);}
    return self.clients.openWindow(url);
  }));
});
