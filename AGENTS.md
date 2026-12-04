# NightCamp Dual — Project Instructions

## Version rule (mandatory on every change)

Every user-visible change gets a new patch version **in the same commit**. Never
leave the app version behind the code, and never hardcode a version in UI.

When bumping, update all of these together:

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
explicitly asks. Bumping the version in git is not a release.

## Other project rules

- Keep bridge names/IDs in `helper/farm.js` and CPI `positionPanel()`/`panelLeft`/`panelTop` unchanged.
- Electron security: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`,
  CSP on every app HTML page, `openExternal` only for http(s).
- Never inject theme CSS into the game page. Telemetry injection is read-only.
- Telemetry auto-enables only to feed Rich Presence and must stay read-only.
- Config writes must use `lib/atomic.js` (`writeJsonAtomic`), not raw `writeFileSync`.
- Keep tests green; add a test when fixing logic that can regress.
