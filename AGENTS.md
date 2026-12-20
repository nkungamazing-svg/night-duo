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

## Release notes and Discord announcements

- Write release notes for players and app users in clear Thai. Use familiar terms,
  short sentences, and explain the benefit or visible change before implementation detail.
- Group notes under concise headings such as `เพิ่ม`, `ปรับปรุง`, and `แก้ไข` only when
  those groups have entries. Put the most useful changes first and keep each bullet to
  one change. Combine repeated fixes and omit internal refactors, test counts, routine
  maintenance, and details users cannot notice.
- Describe only changes included in that release. Do not claim a feature is faster,
  safer, or fully fixed unless the work supports that claim. Mention required user action,
  changed defaults, compatibility limits, or known issues when they affect an upgrade.
- Keep `build.releaseInfo.releaseNotes`, the new `CHANGELOG.md` section, and the
  release summary in `README.md` factually consistent. They may differ in length and
  formatting: release notes should be brief, while the changelog can include more detail.
- Format the GitHub Release title as `NightCamp Dual vX.Y.Z`. Use the same short summary
  and grouped highlights as the changelog, then include the installer/build assets and
  any required upgrade note. Do not paste commit messages or raw technical diffs.
- Write the Discord announcement as a compact, friendly update: a clear version heading,
  one sentence on the main value of the release, 3–5 user-facing highlights, and a direct
  link to the published GitHub Release. Add a short upgrade/action note only when needed.
- Keep Discord formatting readable on desktop and mobile. Use a few bullets and at most
  one or two relevant emojis; avoid all-caps, emoji decoration on every line, repeated
  changelog text, vague hype, and unsupported promises. Do not include private tokens,
  local paths, debug output, or internal implementation notes.
- Publish the Discord announcement only after the GitHub Release is available, so its
  link works. Never announce a draft or imply an upload succeeded if it did not.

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
