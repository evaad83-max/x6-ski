/* X6+ 스키장 웹캠 & 날씨 — PWA 서비스 워커
 *
 * 목적은 하나: 홈 화면에 "앱 설치"가 되도록 하고, 느린 회선/오프라인에서도
 * 화면 껍데기(index.html·아이콘·manifest)가 뜨게 하는 것.
 *
 * 원칙
 *  - 네트워크 우선(network-first): 항상 네트워크를 먼저 시도하고, 실패했을 때만
 *    캐시로 대신한다. 그래서 새 배포가 바로 반영된다.
 *  - 실시간 스트림(.m3u8 / .ts / .mp4)은 절대 캐시하지 않고 그대로 통과시킨다.
 *  - Open-Meteo 등 외부 API와 교차 출처(cross-origin) 요청은 가로채지 않는다.
 */

const CACHE = 'x6-ski-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // 한 파일이 없어도 설치 자체가 실패하지 않도록 개별로 담는다.
      .then((cache) => Promise.all(SHELL.map((url) => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isStreamOrLive(url) {
  // 실시간 영상/세그먼트는 캐시 대상이 아니다.
  return /\.(m3u8|ts|mp4|m4s|aac)(\?|#|$)/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  // 우리 페이지(같은 출처)의 http(s)만 다룬다.
  // Open-Meteo·hls.js CDN·유튜브·스키장 영상 서버 등은 브라우저가 직접 가도록 둔다.
  if (url.origin !== self.location.origin) return;
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
  if (isStreamOrLive(url)) return;
  // 동영상 부분 요청(Range)은 캐시에 넣지 않는다.
  if (req.headers.has('range')) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => {
          if (hit) return hit;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        })
      )
  );
});
