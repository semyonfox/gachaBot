(async () => {

if (window._gachaBotRunning) {
  console.log('[GachaBot] Already running. Call gachaStop() first.');
  return;
}
window._gachaBotRunning = true;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log('[GachaBot]', ...a);

// ---------------------------------------------------------------------------
// KILL ANIMATIONS
// ---------------------------------------------------------------------------

if (!document.getElementById('gacha-no-anim')) {
  document.head.insertAdjacentHTML('beforeend',
    `<style id="gacha-no-anim">
      *, *::before, *::after {
        animation-duration: 0.001ms !important;
        animation-delay: 0ms !important;
        transition-duration: 0.001ms !important;
        transition-delay: 0ms !important;
      }
    </style>`);
}

window.requestAnimationFrame = cb => setTimeout(cb, 0);

const _perfStart = performance.now.bind(performance)();
let _fakeTime = _perfStart;
const _realNow = performance.now.bind(performance);
performance.now = () => {
  _fakeTime += (_realNow() - _perfStart) * 20;
  return _fakeTime;
};

// ---------------------------------------------------------------------------
// SUPPRESS DIALOGS
// ---------------------------------------------------------------------------

window.alert   = msg => log('Alert suppressed:', msg);
window.confirm = msg => { log('Confirm suppressed:', msg); return true; };
window.prompt  = msg => { log('Prompt suppressed:', msg); return null; };

// ---------------------------------------------------------------------------
// FETCH INTERCEPTOR
// ---------------------------------------------------------------------------

if (!window._gachaBotActive) {
  window._gachaBotActive = true;
  window._pullLog = [];

  const _orig = window.fetch;
  window.fetch = async (...args) => {
    const res = await _orig(...args);
    const url = (args[0]?.url ?? args[0]) + '';

    if (/gacha|pack|draw|open|card|ad/i.test(url)) {
      res.clone().json().then(d => {
        window._pullLog.push({ url, d, ts: Date.now() });
        if (d?.cards) {
          const rarities = d.cards.map(c => c.rarity ?? c.rank ?? '?').join(', ');
          log(url, '->', rarities);
          triggerStateSync();
        } else {
          log(url, d);
        }
      }).catch(() => {});
    }

    return res;
  };
}

// ---------------------------------------------------------------------------
// STATE SYNC
// ---------------------------------------------------------------------------

function triggerStateSync() {
  const payload = {
    type: 'stats',
    lang: 'EN',
    at: Date.now(),
    nonce: Math.random().toString(36).slice(2, 10),
  };
  localStorage.setItem('wiki_gacha_state_sync', JSON.stringify(payload));
  window.dispatchEvent(new StorageEvent('storage', {
    key: 'wiki_gacha_state_sync',
    newValue: JSON.stringify(payload),
    storageArea: localStorage,
  }));
}

// ---------------------------------------------------------------------------
// NAVIGATION
// ---------------------------------------------------------------------------

function goToGachaTab() {
  const btn = [...document.querySelectorAll('button')]
    .find(b => b.textContent.trim() === 'Gacha');
  if (btn) { btn.click(); return true; }
  return false;
}

// ---------------------------------------------------------------------------
// SCREEN DETECTION
// ---------------------------------------------------------------------------

function isOnResultsScreen() {
  return [...document.querySelectorAll('button')]
    .some(b => /back.?to.?pack/i.test(b.textContent));
}

function isOnPackScreen() {
  return !!(
    document.getElementById('gacha-pack-container') ||
    document.querySelector('img[src*="pack"], img[alt*="Pack"]')
  );
}

// ---------------------------------------------------------------------------
// ACTIONS
// ---------------------------------------------------------------------------

async function goBackToPacks() {
  const btn = [...document.querySelectorAll('button')]
    .find(b => /back.?to.?pack/i.test(b.textContent));
  if (btn) { btn.click(); await sleep(200); return true; }
  return false;
}

async function openPack() {
  const pack =
    document.getElementById('gacha-pack-container') ||
    document.querySelector('[id*="pack-container"], [id*="gacha-pack"]') ||
    document.querySelector('img[src*="pack"], img[alt*="Pack"]');
  if (!pack) return false;
  pack.click();
  log('pack clicked');
  await sleep(600);
  return true;
}

function tryClickCloseAd() {
  const btn = [...document.querySelectorAll('button')]
    .find(b => b.textContent.trim().includes('Close Ad'));
  if (btn) {
    btn.disabled = false;
    btn.removeAttribute('disabled');
    btn.click();
    log('Close Ad clicked');
    return true;
  }
  return false;
}

async function watchAd() {
  const adBtn = [...document.querySelectorAll('button')]
    .find(b => b.textContent.trim().includes('Watch Ad to Refill'));
  if (!adBtn) { log('No ad button found'); return false; }

  adBtn.click();
  log('Ad started');

  // Poll for Close Ad every 500ms for up to 30s, click it whenever it appears
  // regardless of disabled state
  let elapsed = 0;
  while (elapsed < 30000) {
    await sleep(500);
    elapsed += 500;
    if (tryClickCloseAd()) break;
  }

  // If ad network was dead and no reward came, try reward endpoints directly
  const lastLog = window._pullLog.at(-1);
  const adRewarded = lastLog && /ad/i.test(lastLog.url) && Date.now() - lastLog.ts < 5000;
  if (!adRewarded) {
    for (const endpoint of ['/api/ad-reward', '/api/ad/reward', '/api/reward', '/api/pack/ad']) {
      try {
        const res = await fetch(endpoint, { method: 'POST' });
        if (res.ok) { log('Reward via', endpoint, await res.json()); break; }
      } catch {}
    }
  }

  await sleep(500);
  return true;
}

// ---------------------------------------------------------------------------
// PACK COUNT
// ---------------------------------------------------------------------------

function getPacksFromDOM() {
  const text = document.body.innerText;
  const patterns = [
    /本日のパック[：:\s]*(\d+)\s*[\/／]\s*(\d+)/,
    /(\d+)\s*[\/／]\s*(\d+)/,
    /packs?[：:\s]*(\d+)\s*\/\s*(\d+)/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m) return { current: parseInt(m[1]), max: parseInt(m[2]) };
  }
  const last = window._pullLog?.at(-1)?.d?.packState;
  if (last) return { current: last.balance ?? last.count ?? last.remaining ?? 0, max: last.max ?? 10 };
  return null;
}

// ---------------------------------------------------------------------------
// MAIN LOOP
// ---------------------------------------------------------------------------

window._botStop = false;
let pulls = 0;

goToGachaTab();
await sleep(400);

while (!window._botStop) {
  if (isOnResultsScreen()) await goBackToPacks();

  const packs = getPacksFromDOM();
  log(`pull #${pulls + 1} | packs: ${packs ? `${packs.current}/${packs.max}` : 'unknown'}`);

  if (packs && packs.current <= 0) {
    log('out of packs, watching ad...');
    await watchAd();
    await sleep(500);
    continue;
  }

  if (!isOnPackScreen()) {
    goToGachaTab();
    await sleep(400);
  }

  const ok = await openPack();
  if (!ok) { await sleep(500); continue; }

  pulls++;
  await sleep(300);
}

window._gachaBotRunning = false;

// ---------------------------------------------------------------------------
// CONTROLS
// ---------------------------------------------------------------------------

window.gachaStop = () => {
  window._botStop = true;
  window._gachaBotRunning = false;
  log('stopped');
};

window.gachaStats = () => {
  log('total pulls:', pulls);
  const rarityCount = {};
  window._pullLog.forEach(p => p.d?.cards?.forEach(c => {
    const r = c.rarity ?? c.rank ?? '?';
    rarityCount[r] = (rarityCount[r] ?? 0) + 1;
  }));
  log('rarity breakdown:', rarityCount);
};

window.gachaDumpLast = () => log('last API response:', window._pullLog?.at(-1)?.d);

log('bot started — gachaStop() | gachaStats() | gachaDumpLast()');

})();

