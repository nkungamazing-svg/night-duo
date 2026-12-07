# NightCamp Dual — Product Context

## What it is
A Windows desktop app (Electron) that opens the NightCamp browser game on up to three
independent Chromium sessions at once. Each screen keeps its own login, cookies and
local storage. Around the game it adds a Night Mode, a read-only telemetry panel,
a wiki/build workspace, a help manual, Discord Rich Presence and an optional
MR.Camp automation helper.

Not official, not affiliated with the game. Private project distributed to friends
through GitHub Releases.

## Who uses it
- Players running 2–3 accounts at once who want to save RAM/GPU overnight.
- Friends who want their Discord profile to show which character/map they are on.
- Tinkerers who read the in-app manual and adjust hotkeys, themes and OCR.

Usage scene: a desktop with one or two monitors, long overnight sessions, the app
left open while the user does something else. Reliability and low background cost
matter more than novelty.

## Primary jobs
1. **Open and switch game screens** without reloading other screens.
2. **Sleep / Night Mode** to keep the game running while cutting UI work and GPU cost.
3. **See what each screen is doing** — RAM per screen, telemetry stats, connection state.
4. **Show status in Discord** — hero, level, HP, map, screen count, night/sleep icon.
5. **Fix problems themselves** — help manual, diagnostics export, logs folder.

## Surfaces
| Surface | Mode | Notes |
|---|---|---|
| Main window (`index.html`) | Operate | Slot grid, tab bar, Night Mode summary, toasts |
| Slot header (`slot-header.html`) | Operate | Per-screen name, status, menu; compact 24–32px bar |
| Tool windows (wiki, planner, manual, telemetry, Lab) | Operate | Floating, resizable, closable |
| Help (`help.html`) | Read | Manual, settings, version history |
| Telemetry panel (`telemetry/panel.html`) | Operate | Dense stats, capture toggle, exports |
| Wiki (`wiki.html`) | Read | Game data reference |

## Non-goals
- Not a game client or a cheat tool; no packet interception, no memory patching, no game-file edits.
- Not a multi-user service: no accounts, no cloud sync, no telemetry upload.
- MR.Camp is opt-in on every launch and is the only feature that sends input to the game.
- Telemetry is read-only and auto-enabled only to feed Rich Presence.

## Constraints
- Windows 10/11 x64, Electron 45, no native addons.
- RAM is the scarce resource: start with one screen, sleep screens when not visible.
- Builds are unsigned; SmartScreen warning is documented in the README.
- Text is Thai-first; UI strings stay short enough for a 42px top bar.
- Never run `executeJavaScript` into the game page except the read-only telemetry hook,
  the focus-hook listener, and the boss-map open triggered by an explicit user click in
  the telemetry panel (opens the in-game map window + route for a boss's spawn map);
  theme injection is limited to `file://` app pages.
