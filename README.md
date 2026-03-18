# WikiGacha Bot

Automates pack opening on wikigacha.com. Runs entirely in the browser console —
no extensions, no installs.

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
| `gachaStats()` | Print total pulls and rarity breakdown |
| `gachaDumpLast()` | Print the last raw API response |

To restart after stopping, paste the script again.

---

## What it does

- Switches to the Gacha tab automatically
- Clicks the pack div (`#gacha-pack-container`)
- Detects the results screen and clicks Back to Packs
- When packs hit 0, clicks Watch Ad to Refill
- Polls for the Close Ad button every 500ms and force-clicks it regardless
  of disabled state — no fixed sleep, no mutation observer timing issues
- If the ad network fails to load (e.g. zucks.net blocked), attempts to
  call the reward endpoint directly
- Fires a `wiki_gacha_state_sync` localStorage event after each pull so
  the card count in the UI stays accurate
- All CSS transitions and Framer Motion animations are disabled for speed
- `alert()`, `confirm()`, and `prompt()` are suppressed

---

## Troubleshooting

**Pack button not found**
The bot logs `pack clicked` on each pull. If you see `pack not found` instead,
open the Elements tab and check that `#gacha-pack-container` exists on the page.
The site may have updated its markup.

**Pack count shows as unknown**
This means the DOM text pattern didn't match. Run `gachaDumpLast()` to see the
raw `packState` from the last API response — the bot will fall back to that
automatically on the next pull.

**Ad never closes / bot stuck**
The ad network (`zucks.net`) is frequently blocked outside Japan. The bot will
poll for up to 30 seconds then attempt direct reward endpoints. If neither works,
the pack count won't refill via ad — you'll need to wait for the daily reset.

**Card count in UI is wrong**
The bot fires a state sync event after each pull. If the count is still off,
run `gachaStats()` and compare the rarity breakdown against what the site shows —
the pull log is always accurate since it comes directly from the API responses.

**Rate limiting**
If pulls start failing, the server is rate limiting. Check the Network tab for
`429` responses on `/api/gacha`. Add a longer delay by stopping the bot and
editing the `await sleep(300)` at the bottom of the main loop before repasting.

---

## Notes

- All data stays in your browser. Nothing is sent anywhere.
- The fetch interceptor is only installed once per page load — repasting the
  script will not double-install it.
- The bot guards against being started twice. If you paste it while it is
  already running it will log a warning instead of conflicting with itself.
