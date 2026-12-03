const CACHE = 'bb-v27-gammoth-sculpt-finish';
const PREVIOUS_CACHE = 'bb-v26-gammoth-reference-fit';
const scope = new URL(self.registration.scope);
const shell = new URL('index.html', scope);
const entry = 'js/v14/main.js';
const assets = [
  'index.html', 'css/style.css?v=10', 'css/v12-combat.css', 'manifest.json',
  'js/v14/body-proportions.js', 'js/v14/body-skinning.js', 'js/v14/strike-contact.js',
  'js/v14/body-models.js', 'art/v14/fighter-detail.bin.gz', 'art/v14/gammoth-sculpt.bin.gz', 'art/v14/gammoth-finish.webp', 'js/v14/gammoth-fingers.js', 'art/v14/fighter-microfinish.webp', 'js/v14/fighter-finish.js', 'js/v14/fighter-palette.js', 'js/v14/hand-rig.js', 'js/v14/fighter-digits.js', 'lib/fflate-gunzip.min.js', 'js/v14/performance.js', 'js/v14/regalia.js', 'js/v14/body-motion.js', 'js/v14/stages.js', 'js/v14/scenery.js', 'js/v14/sculpt.js',
  'js/v14/head-models.js', 'js/v14/limb-sculpt.js', 'art/v14/head-forms.bin', 'art/v14/head-paint.webp',
  'js/v14/hero-sculpt.js', 'js/v14/hero-motion.js', 'js/v14/costumes.js', 'art/v14/costume-materials.webp', 'art/v14/fighter-portraits.webp',
  'art/v14/gammoth-portrait.webp',
  'art/v14/castle-vista.webp',
  'art/v14/castle-wall.webp',
  'art/v14/loop-vista.webp',
  'art/v14/loop-wall.webp',
  'art/v14/nether-vista.webp',
  'art/v14/nether-wall.webp',
  'art/v14/overworld-vista.webp',
  'art/v14/overworld-wall.webp',
  'art/v14/rooftops-vista.webp',
  'art/v14/rooftops-wall.webp',
  'art/v14/stadium-vista.webp',
  'art/v14/timber-wall.webp',
  'art/v14/castle-deck.webp',
  'art/v14/loop-deck.webp',
  'art/v14/nether-deck.webp',
  'art/v14/overworld-deck.webp',
  'art/v14/rooftops-deck.webp',
  'art/v14/timber-deck.webp',
  entry, 'js/v13/combat-fx.js', 'js/v12/combat-motion.js', 'js/v14/fighter.js', 'js/v13/articulation.js', 'js/v13/shading.js', 'js/v13/input.js',
  'js/v11/audio.js', 'js/v11/fx.js',
  'js/v11/roster-moves.js', 'js/v11/shell-kings.js', 'js/v11/specials.js',
  'js/ai.js', 'js/cartoon-fighters.js', 'js/characters.js', 'js/demon-hunters.js',
  'js/items.js', 'js/profile.js', 'js/roster-moves.js', 'js/shell-kings.js', 'js/stages.js',
  'js/stages2.js', 'js/workshop-fighters.js',
  'lib/three.module.min.js', 'lib/addons/environments/RoomEnvironment.js',
  'lib/addons/postprocessing/EffectComposer.js', 'lib/addons/postprocessing/MaskPass.js',
  'lib/addons/postprocessing/OutputPass.js', 'lib/addons/postprocessing/Pass.js',
  'lib/addons/postprocessing/RenderPass.js', 'lib/addons/postprocessing/ShaderPass.js',
  'lib/addons/postprocessing/UnrealBloomPass.js', 'lib/addons/shaders/CopyShader.js',
  'lib/addons/shaders/LuminosityHighPassShader.js', 'lib/addons/shaders/OutputShader.js',
];

self.addEventListener('install', e => e.waitUntil((async () => {
  // Leave the previous worker active until the new shell and every module are available.
  const cache = await caches.open(CACHE);
  try {
    await cache.addAll(assets.map(path => new Request(new URL(path, scope), { cache: 'reload' })));
    const html = await (await cache.match(shell.href)).text();
    if (!html.includes(`src="${entry}"`)) throw new Error('The new game page is not available yet.');
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(k => k.startsWith('bb-v') && k !== CACHE && k !== PREVIOUS_CACHE)
    .map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== scope.origin) return;
  e.respondWith(respond(req, url));
});

async function respond(req, url) {
  const cache = await caches.open(CACHE);
  const navigation = req.mode === 'navigate';
  const gamePage = navigation && (url.pathname === scope.pathname || url.pathname === shell.pathname);
  if (gamePage) {
    // Keep the installed shell paired with this worker's modules while an update installs.
    const cached = await cache.match(shell.href);
    if (cached) return cached;
  }
  if (!navigation) {
    const cached = await cache.match(req);
    if (cached) return cached;
  }
  try {
    return await fetch(req, { cache: 'no-cache' });
  } catch (_) {
    if (gamePage) return await caches.match(shell.href, { cacheName: PREVIOUS_CACHE }) || Response.error();
    return await caches.match(req, { cacheName: PREVIOUS_CACHE }) || Response.error();
  }
}
