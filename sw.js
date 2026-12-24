const base = self.registration.scope
const prefix = 'personal-workbench:' + base + ':'
const version = prefix + 'v15'
const files = ['index.html','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png',
  'vendor/mammoth.browser.min.js','assets/app-v4.js','assets/tools.js',
  'assets/index-9yVi0gGJ.css','assets/tools.css','assets/desk.js','assets/insight.js','assets/insight.css','assets/suite.js','assets/suite.css','assets/growth.js','assets/growth.css','assets/planner.js','assets/backup.js','assets/planner.css','assets/desk.css','assets/forest.svg'].map(path=>new URL(path,base).href)

self.addEventListener('install', event=>{
  event.waitUntil(caches.open(version)
    .then(cache=>cache.addAll(files.map(url=>new Request(url,{cache:'reload'}))))
    .then(()=>self.skipWaiting()))
})
self.addEventListener('activate', event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key.startsWith(prefix) && key!==version)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()))
})
self.addEventListener('message', event=>{
  if(event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})
self.addEventListener('fetch', event=>{
  const request = event.request
  if(request.method!=='GET') return
  const url = new URL(request.url)
  url.search = ''
  const path = url.href===base ? files[0] : url.href
  if(!files.includes(path)) return
  event.respondWith(caches.open(version).then(async cache=>
    (await cache.match(path)) || fetch(request)))
})
