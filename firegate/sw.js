/* FireGate PWA 서비스 워커 — /firegate/ 범위의 껍데기만 캐시한다.
   장부(v4/state.json, web/data.json)는 절대 캐시하지 않는다(항상 네트워크에서 최신). */
const CACHE = 'firegate-shell-v10'; /* 화면 구성이 바뀌면 올린다(v10: VR 탭을 키움 VR 예약 주문표 미니앱 화면으로 교체 — 목록/상세·8단계 마법사·주문표·기능 확인 팝업) */
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './celebrate.png',
  './favicon.svg',
  './favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 다른 출처(GitHub API 등)는 손대지 않는다.
  if (url.origin !== self.location.origin) return;
  // /firegate/ 밖의 파일도 손대지 않는다.
  if (!url.pathname.startsWith(new URL('./', self.location.href).pathname)) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        // 성공한 껍데기는 조용히 새로 저장한다.
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(async () => {
        const hit = await caches.match(req);
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const shell = await caches.match('./index.html');
          if (shell) return shell;
        }
        return new Response('오프라인입니다.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      })
  );
});
