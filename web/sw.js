const CACHE="debtpilot-sado-static-v3";
const STATIC=["./","./index.html","./app.css","./app.js","./engine.js","./personal.js","./manifest.webmanifest","./icon-192.png","./icon-512.png"];
self.addEventListener("install",event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(STATIC))));
self.addEventListener("activate",event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("debtpilot-sado-static-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
 const url=new URL(event.request.url);
 const scope=new URL(self.registration.scope);
 const allow=STATIC.map(p=>new URL(p,scope).pathname);
 if(!allow.includes(url.pathname)||url.search)return;
 event.respondWith(fetch(event.request).then(r=>{
  if(r.ok&&r.type==="basic"&&!r.redirected&&r.url===url.href){const copy=r.clone();event.waitUntil(caches.open(CACHE).then(c=>c.put(event.request,copy)));}
  return r;
 }).catch(async()=>{const saved=await caches.match(event.request);return saved??(event.request.mode==="navigate"?await caches.match("./"):Response.error())??Response.error();}));
});
