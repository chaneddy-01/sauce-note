// 소스노트 오프라인 캐시.
// 배포할 때마다 VERSION을 올린다(app.js의 APP.version과 맞추기). 그래야 폰에 새 버전이 깔린다.
// 동작: 설치 때 앱 파일을 한 번에 받아 두고(같은 버전끼리 묶음), 이후에는 저장된 것을 바로 보여 준다.
//      인터넷이 약한 소스바 앞에서도 바로 열리게 하기 위해서다. 새 버전은 뒤에서 받아 두고 다음에 열 때 적용된다.
const VERSION = "sauce-note-1.6.0";
const CORE = ["./", "index.html", "style.css", "recipes.js", "app.js", "manifest.json", "icon-180.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(CORE.map(u => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // 남 레시피(Supabase) 같은 다른 곳 요청은 저장하지 않고 그대로 인터넷으로. 글꼴만 오프라인용으로 저장한다
  if (url.origin !== location.origin && !/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    // 화면 열기: 저장된 index.html (주소 뒤 ?…나 #… 는 무시)
    if (req.mode === "navigate") {
      return (await cache.match("index.html")) || (await cache.match("./")) || fetch(req);
    }
    // 앱 파일·아이콘: 저장된 것 먼저
    const hit = await cache.match(req, { ignoreSearch: url.origin === location.origin });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      // 다른 곳(글꼴 등)에서 받은 것도 오프라인용으로 저장
      if (res.ok || res.type === "opaque") cache.put(req, res.clone());
      return res;
    } catch (err) {
      return new Response("", { status: 504 });
    }
  })());
});
