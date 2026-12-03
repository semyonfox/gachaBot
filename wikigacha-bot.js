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

const addedStyle = !document.getElementById('gacha-no-anim');
if (addedStyle) {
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

const originalAnimationFrame = window.requestAnimationFrame;
const originalAlert = window.alert;
const originalConfirm = window.confirm;
const originalPrompt = window.prompt;
const realNow = performance.now.bind(performance);
const perfStart = realNow();

window.requestAnimationFrame = cb => setTimeout(cb, 0);
// run the page clock at 20x so timer-driven animations finish sooner
performance.now = () => perfStart + (realNow() - perfStart) * 20;

// ---------------------------------------------------------------------------
// SUPPRESS DIALOGS
// ---------------------------------------------------------------------------

window.alert   = msg => log('Alert suppressed:', msg);
window.confirm = msg => { log('Confirm suppressed:', msg); return true; };
window.prompt  = msg => { log('Prompt suppressed:', msg); return null; };

// ---------------------------------------------------------------------------
// FETCH INTERCEPTOR
// ---------------------------------------------------------------------------

// a later script can wrap fetch on top of this one, so the interceptor may
// outlive its run. it only logs while its own run is the current one
const runId = Symbol('gachaBotRun');
window._gachaBotRunId = runId;
window._pullLog = [];
window._rarityCount = Object.create(null);

const originalFetch = window.fetch;
const interceptedFetch = async (...args) => {
  const res = await originalFetch(...args);
  const url = (args[0]?.url ?? args[0]) + '';

  if (window._gachaBotRunId === runId && /gacha|pack|draw|open|card|ad/i.test(url)) {
    res.clone().json().then(d => {
      window._pullLog.push({ url, d, ts: Date.now() });
      if (window._pullLog.length > 500) window._pullLog.shift();
      if (Array.isArray(d?.cards)) {
        const rarities = d.cards.map(c => c?.rarity ?? c?.rank ?? '?').join(', ');
        d.cards.forEach(c => {
          const rarity = c?.rarity ?? c?.rank ?? '?';
          window._rarityCount[rarity] = (window._rarityCount[rarity] ?? 0) + 1;
        });
        log(url, '->', rarities);
        triggerStateSync();
      } else {
        log(url, d);
      }
    }).catch(() => {});
  }

  return res;
};
window.fetch = interceptedFetch;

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
    if (btn.disabled) return false;
    btn.click();
    log('Close Ad clicked');
    return true;
  }
  return false;
}

async function watchAd() {
  const findAdButton = () => [...document.querySelectorAll('button')]
    .find(b => b.textContent.trim().includes('Watch Ad to Refill'));

  // the button can render a moment after the count reaches 0
  let adBtn = findAdButton();
  for (let waited = 0; !adBtn && waited < 5000 && !window._botStop; waited += 500) {
    await sleep(500);
    adBtn = findAdButton();
  }
  if (!adBtn) {
    if (!window._botStop) log('No ad button found');
    return false;
  }

  adBtn.click();
  log('Ad started');

  // up to 30s for the ad to become closable, then 5s after closing for the refill
  let deadline = Date.now() + 30000;
  let closed = false;
  while (Date.now() < deadline && !window._botStop) {
    await sleep(500);
    if (getPacksFromDOM()?.current > 0) {
      // the site may credit the refill before the ad is closed
      tryClickCloseAd();
      return true;
    }
    if (!closed && tryClickCloseAd()) {
      closed = true;
      deadline = Date.now() + 5000;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// PACK COUNT
// ---------------------------------------------------------------------------

function getPacksFromDOM() {
  const text = document.body.innerText;
  const patterns = [
    /本日のパック[：:\s]*(\d+)\s*[\/／]\s*(\d+)/,
    /packs?[：:\s]*(\d+)\s*\/\s*(\d+)/i,
    /(\d+)\s*[\/／]\s*(\d+)/,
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

window.gachaStop = () => {
  window._botStop = true;
  log('stopping');
};

window.gachaStats = () => {
  log('pack clicks:', pulls);
  log('rarity breakdown:', window._rarityCount);
};

window.gachaDumpLast = () => log('last API response:', window._pullLog?.at(-1)?.d);

log('bot started: gachaStop() | gachaStats() | gachaDumpLast()');

try {
  goToGachaTab();
  await sleep(400);

  while (!window._botStop) {
    if (isOnResultsScreen()) await goBackToPacks();
    if (window._botStop) break;

    const packs = getPacksFromDOM();
    log(`pull #${pulls + 1} | packs: ${packs ? `${packs.current}/${packs.max}` : 'unknown'}`);

    if (packs && packs.current <= 0) {
      log('out of packs, watching ad...');
      if (!await watchAd()) {
        if (!window._botStop) log('no refill detected, stopping');
        break;
      }
      continue;
    }

    if (!isOnPackScreen()) {
      goToGachaTab();
      await sleep(400);
    }

    if (window._botStop) break;
    const ok = await openPack();
    if (!ok) { await sleep(500); continue; }

    pulls++;
    await sleep(300);
  }
} finally {
  window._gachaBotRunning = false;
  window.requestAnimationFrame = originalAnimationFrame;
  // keep the time already gained so page timers never see the clock go backwards
  const gained = performance.now() - realNow();
  performance.now = () => realNow() + gained;
  window.alert = originalAlert;
  window.confirm = originalConfirm;
  window.prompt = originalPrompt;
  if (window._gachaBotRunId === runId) window._gachaBotRunId = null;
  if (window.fetch === interceptedFetch) window.fetch = originalFetch;
  if (addedStyle) document.getElementById('gacha-no-anim')?.remove();
}

})();
