// Service worker: hou die app se lêers op die foon sodat dit vinnig en sonder sein oopmaak.
// Bladsye, kode en style (html, js, json, css) kom eers van die netwerk, sodat almal die nuutste weergawe kry, en val terug op die kopie.
// Prente en ikone kom eers uit die kopie en word in die agtergrond opgedateer.
// Verhoog WEERGAWE as jy die lys hieronder verander.
const WEERGAWE = 'hennops-v20';
const LEERS = [
  './', 'index.html', 'kamers.html', 'shared.js', 'veilig.js', 'ics.js', 'rooster-lees.js', 'tema.js', 'brand.css', 'slurp/index.html', 'manifest.json',
  'icon-180.png', 'icon-192.png', 'icon-512.png',
  'assets/logo-donker.png', 'assets/logo-kop-wit.png', 'assets/huis-groep.jpg', 'assets/akademia-logo.png',
  'assets/kenteken-tetra.webp', 'assets/kenteken-forte.webp', 'assets/kenteken-sesmyl.webp',
  'assets/terrein.jpg', 'assets/streek.jpg', 'assets/grond.jpg'
];
// Ander bronne wat ons mag stoor: Firebase se kode en Google Fonts. Firebase se data (firebaseio.com) nooit.
const VREEMD_OK = ['https://www.gstatic.com/firebasejs/', 'https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(WEERGAWE).then(c => c.addAll(LEERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== WEERGAWE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function stoor(req, res){
  if(res && (res.ok || res.type === 'opaque')){
    const kopie = res.clone();
    caches.open(WEERGAWE).then(c => c.put(req, kopie));
  }
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if(req.method !== 'GET') return;
  const url = new URL(req.url);
  const eie = url.origin === self.location.origin;
  if(!eie && !VREEMD_OK.some(p => req.url.startsWith(p))) return;

  if(req.mode === 'navigate' || (eie && /\.(html|js|json|css)$/.test(url.pathname))){
    // Bladsye en eie kode: netwerk eerste, sodat 'n nuwe index.html nooit 'n ou shared.js kry nie.
    e.respondWith(
      fetch(req).then(res => stoor(req, res))
        .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
    );
    return;
  }
  // Kopie eerste, en werk dit in die agtergrond by.
  e.respondWith(
    caches.match(req).then(hit => {
      const vars = fetch(req).then(res => stoor(req, res)).catch(() => hit || Response.error());
      return hit || vars;
    })
  );
});
