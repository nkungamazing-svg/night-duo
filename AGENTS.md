# NightCamp Dual — Project Instructions

## Version rule (batched releases)

Do not bump the version for every small fix or tweak. Leave the version alone while
small changes accumulate, and bump once when a batch of notable features/fixes is
ready to ship, or when the user asks for a release. Never hardcode a version in UI.

When you do bump, update all of these together in the same commit:

1. `package.json` → `version` and `build.releaseInfo.releaseNotes` header.
2. `package-lock.json` → root `version` and `packages[""].version`
   (use `npm version <x.y.z> --no-git-tag-version`).
3. `README.md` → title `# NightCamp Dual vX.Y.Z`, current feature section, and the
   `dist/` installer filename.
4. `help.html` → add a row for the new version in the version-history table
   (the header/footer version itself is dynamic from `app.getVersion()`).
5. `CHANGELOG.md` → new `## X.Y.Z` section at the top.
6. Run `npm test`; `test/versions.test.js` enforces README, release notes,
   CHANGELOG and help history matching `package.json`.

Do **not** build, publish a GitHub release, or announce to Discord unless the user
explicitly asks. When the user says "อัพลง git" (or otherwise asks to push/release),
do the full flow: bump version, commit, push, build, publish the GitHub release, and
announce to Discord. Bumping the version in git alone is not a release.

## Other project rules

- Keep bridge names/IDs in `helper/farm.js` and CPI `positionPanel()`/`panelLeft`/`panelTop` unchanged.
- Electron security: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`,
  CSP on every app HTML page, `openExternal` only for http(s).
- Never inject theme CSS into the game page. Telemetry injection is read-only.
- Telemetry auto-enables only to feed Rich Presence and must stay read-only.
- Config writes must use `lib/atomic.js` (`writeJsonAtomic`), not raw `writeFileSync`.
- Keep tests green; add a test when fixing logic that can regress.
- `npm run clean` (dry run) / `npm run clean -- --yes` removes old installers and
  temporary build folders from `dist/`, keeping the newest version. Run it when the
  project folder gets large; never delete `node_modules/` that way.
