// Network-only: never cache credentials, transactions or staff data.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.mode==='navigate'&&new URL(e.request.url).pathname.startsWith('/staff/'))e.respondWith(fetch(e.request).catch(()=>new Response('<h1>POSFLOW is offline</h1><p>Reconnect to the internet and reload. No order has been submitted by this page.</p>',{headers:{'Content-Type':'text/html; charset=utf-8'}})));});
