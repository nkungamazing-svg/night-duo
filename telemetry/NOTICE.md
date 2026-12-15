# Night Camp Telemetry (vendored)

Source: https://github.com/gosegame/Night-Camp-Telemetry (branch `main`, fetched 2026-12-03)
Author: gosegame

Files kept from the original project:

- `lib/engine.js` – pure telemetry engine (no DOM, no Chrome APIs)
- `main-hook.js` – read-only page-world hook for `play.nightcamp.app`
- `panel.html`, `panel.css`, `panel.js` – the 5-tab telemetry UI
- `test-engine.mjs` – original engine unit tests (`node --test test-engine.mjs`)

NightCamp Dual additions (not part of the upstream repo):

- `game-preload.js` – injects `main-hook.js` into the game's main world and forwards batches over IPC
- `panel-preload.js` + `panel-shim.js` – map `chrome.runtime.connect` onto the app IPC bridge
- `host.js` – runs `engine.js` per game slot in the main process, replaces the extension background worker

The upstream repository is bundled without a license file; keep this notice and confirm
redistribution terms with the original author before publishing installers that include it.

Telemetry stays read-only and only starts collecting after the user presses **เปิด** in the panel.

Monster sprite images under `assets/m/` are fetched from the official Night Camp wiki
(`https://play.nightcamp.app/wiki/assets/m/<id>.webp`) and remain the property of their
original authors; they are bundled for offline display only.

Map thumbnail images under `assets/wmreal/` are fetched from the official Night Camp
 game build (`https://play.nightcamp.app/game-*/assets/wmreal/<id>.jpg`) and remain the
property of their original authors; they are bundled for offline display only.

Additional map minimap images under `assets/mm/` are fetched from the fan wiki
(`https://wikimer.pages.dev/img/mm/<id>.webp`) for dungeons and maps without an
official wmreal image; they are bundled for offline display only.
