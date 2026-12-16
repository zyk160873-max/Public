const CACHE_NAME = 'workbench-v3'
// 用 SW 的注册 scope 作为基准，兼容 GitHub Pages 的子路径（/repo/）
const BASE = new URL('./', self.registration.scope).pathname
const shell = (p) => BASE + p
const APP_SHELL = [
  shell(''),
  shell('index.html'),
  shell('manifest.webmanifest'),
  shell('icons/icon-192.png'),
  shell('icons/icon-512.png'),
  shell('vendor/mammoth.browser.min.js'),
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // 跨域请求（招聘 API 等）：只走网络，不缓存
  if (url.origin !== self.location.origin) return

  // 导航请求：网络优先，离线回退到缓存的 index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone()
        caches.open(CACHE_NAME).then((cache) => cache.put(shell('index.html'), copy))
        return res
      }).catch(() => caches.match(shell('index.html'))),
    )
    return
  }

  // 静态资源：缓存优先
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached
      return fetch(req).then((res) => {
        if (res.ok && url.origin === self.location.origin) {
          const copy = res.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy))
        }
        return res
      })
    }),
  )
})
