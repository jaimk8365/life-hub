/* Life Hub service worker — network-first with offline fallback to cache. */
const CACHE = 'lifehub-v147';
const PRECACHE = [
  './theme/season.js', './theme/panel.js', './theme/reminders.js', './overview/daykind.mjs', './overview/jar.mjs',
  './theme/art/autumn.jpg', './theme/art/blueshell.png', './theme/art/bluestar.png', './theme/art/conch.png', './theme/art/coral.png', './theme/art/dollar.png', './theme/art/frangipani.png', './theme/art/gold.png', './theme/art/hibiscus.png', './theme/art/jar.png', './theme/art/jelly.png', './theme/art/nautilus.png', './theme/art/oyster.png', './theme/art/paper.jpg', './theme/art/plumeria.png', './theme/art/scallop.png', './theme/art/spring.jpg', './theme/art/starfish.png', './theme/art/summer.jpg', './theme/art/sun.png', './theme/art/turtle.png', './theme/art/winter.jpg',
  './finance/bulk-storage.js', './finance/recovery.html', './finance/recovery.js', './finance/app.html', './finance/standalone.js', './finance/pocketsmith-client.js', './finance/pocketsmith-import.js', './finance/manifest.webmanifest',
  './', './index.html', './manifest.webmanifest', './sync.js', './theme-jaimi.css', './theme-matthew.css',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  './hub/index.html', './finance/index.html', './partner/index.html', './plan/index.html',
  './partner-sync.js', './partner/family.js', './finance/pay-cycle.js', './finance/fin-dates.js', './finance/meaning.js', './finance/coach.js', './finance/coach-ui.js', './finance/widget-crypto.js', './finance/widget.js', './finance/categories.js', './finance/auto-sort.js', './finance/debt-plans.js', './finance/sync-advice.js', './finance/buckets.js', './finance/fund-ledger.js', './finance/txn-search.js', './finance/split.js', './finance/investing.js', './finance/wealth-pub.js', './finance/calm-home.js', './wealth/index.html', './plan/qld-holidays.js', './finance/goal-money.js', './finance/priorities.js', './finance/goal-pins.js', './finance/account-plan.js', './finance/bank-feed-ui.js', './finance/cat-sections.js', './finance/csv-check.js', './finance/fix-numbers.js', './finance/partner-ocean.css', './finance/partner-glue.js', './finance/home-redesign.js', './finance/home-redesign.css', './finance/profiles.js', './finance/goals-funds.js', './finance/autopilot.js', './finance/money-moves.js', './finance/files-inbox.js', './finance/pip.js', './finance/game.js', './finance/swap.js', './finance/phase-glue.js', './finance/statement-review.js', './finance/interactive-guide.js', './finance/interactive-guide.css', './finance/household-dashboard.js', './finance/household-dashboard.css', './finance/money-map.js', './finance/money-map.css', './finance/csv-batch.js', './finance/account-migrations.js', './finance/shared-budget.js', './finance/ui-safety.js', './finance/wealth-coach.js', './finance/income.js', './finance/mindful.js',
  './copilot/index.html', './copilot/engine.mjs', './copilot/steps-library.mjs', './copilot/store.mjs', './copilot/guides.mjs', './copilot/guides-ui.mjs', './copilot/letters.mjs', './copilot/letters-ui.mjs', './copilot/today-ui.mjs', './plan/core.mjs', './plan/plus.mjs', './plan/chores.mjs', './plan/pages.mjs', './plan/stacks.mjs', './plan/routines.mjs', './admin/core.mjs', './admin/plus.mjs', './overview/index.html', './overview/core.mjs', './occasions/index.html', './occasions/core.mjs', './travel/index.html', './travel/core.mjs', './overview/nudges.mjs', './plants/index.html', './plants/core.mjs', './plants/pip.mjs', './wish/index.html', './wish/core.mjs', './brain/index.html', './brain/core.mjs', './brain/dump.mjs', './brain/dump-ui.mjs', './theme/voicefab.js', './health/index.html', './health/core.mjs', './backup.mjs', './voice.mjs', './focus/index.html', './focus/core.mjs', './copilot/questworld.mjs', './family-sync.js', './board/index.html', './board/family-data.mjs',
  './quest/index.html', './course/index.html', './recipes/index.html', './task-engine/index.html',
  './task-engine/models/index.mjs', './task-engine/logic/index.mjs', './task-engine/store/index.mjs', './task-engine/ui/index.mjs'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => /^lifehub-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  // Never intercept authenticated Gist/API requests or other apps' resources.
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  const url=new URL(e.request.url),scope=new URL('./',self.location.href||self.location.origin+'/life-hub/');
  if(!url.pathname.startsWith(scope.pathname))return;
  const cacheable=!url.search;
  e.respondWith(
    // scripts and pages are always checked with the server (cheap when unchanged), so an update shows on the first reload
    fetch(e.request, e.request.mode === 'navigate' ? undefined : { cache: 'no-cache' })
      .then(res => {
        if (res.ok && cacheable) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}));
        }
        return res;
      })
      .catch(async error => {
        const cached = await (await caches.open(CACHE)).match(e.request, { ignoreSearch: true });
        if (cached) return cached;
        throw error;
      })
  );
});
