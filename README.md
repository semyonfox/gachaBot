# WikiGacha Bot

Automates pack opening on wikigacha.com. Runs entirely in the browser console,
with no extensions or installs.

---

## How to run

1. Open https://wikigacha.com in Chrome or Firefox
2. Press `F12` to open DevTools
3. Click the **Console** tab
4. Open `wikigacha-bot.js` in a text editor, select all, copy
5. Paste into the console and press Enter
6. The bot starts immediately

---

## Controls

Type these into the console at any time:

| Command | Effect |
|---|---|
| `gachaStop()` | Stop the loop cleanly |
| `gachaStats()` | Print pack clicks and rarity breakdown from parsed responses |
| `gachaDumpLast()` | Print the last parsed matching API response |

To restart after stopping, paste the script again.

---

## What it does

- Switches to the Gacha tab automatically
- Clicks the pack div (`#gacha-pack-container`)
- Detects the results screen and clicks Back to Packs
- When packs hit 0, clicks Watch Ad to Refill
- Waits up to 30 seconds for an enabled Close Ad button, clicks it, then waits
  up to 5 seconds for the pack count to refill
- Stops if the ad button never appears or no refill arrives. It does not guess
  reward API endpoints
- Fires a `wiki_gacha_state_sync` localStorage event after each parsed card
  response so the UI can refresh its card count
- CSS transitions and animations are shortened while the bot runs, and
  `requestAnimationFrame` and `performance.now()` are sped up so timer-driven
  animations finish sooner
- `alert()`, `confirm()`, and `prompt()` are suppressed while the bot runs
- Restores its page overrides when it stops

---

## Troubleshooting

**Pack button not found**
The bot logs `pack clicked` on each click. If that message never appears,
check that `#gacha-pack-container` exists on the page. The site may have
updated its markup.

**Pack count shows as unknown**
This means the DOM text pattern didn't match. Run `gachaDumpLast()` to inspect
the last parsed matching API response. If it has `packState`, the bot uses it
as a fallback.

**Ad never closes / bot stuck**
The bot waits up to 5 seconds for the Watch Ad button, up to 30 seconds for
an enabled Close Ad button, then up to 5 seconds for the refill. If any of
those don't happen, it stops. Check the site's ad and pack state before
restarting.

**Card count in UI is wrong**
The bot fires a state sync event after each parsed card response. If the count
is still off, run `gachaStats()` and compare the rarity breakdown with the site.
The breakdown counts every card response the bot could parse this run. It
misses cards if a request fails or the API response shape changes.

**Rate limiting**
If pulls stop working, check the Network tab for a `429` response before
assuming rate limiting. You can increase the final `await sleep(300)` delay in
the main loop, then paste the script again.

---

## Notes

- The bot uses the site's normal pack and ad controls. The site still receives
  the requests those controls make.
- The fetch interceptor only logs while its run is active. Each paste installs
  a fresh one and resets the stats.
- After stopping, `performance.now()` runs at normal speed again but keeps the
  time it gained, so a page reload is the only way to get the native clock back.
- The bot guards against being started twice. If you paste it while it is
  already running it will log a warning instead of conflicting with itself.
