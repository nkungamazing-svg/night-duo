---
name: nightcamp-versioning
description: Use for ANY code, UI, or behavior change in NightCamp Dual. Enforces a patch version bump and updates to package.json, package-lock.json, README.md, help.html version history, CHANGELOG.md, and electron-builder release notes, then runs npm test. Also use before building or publishing a release.
---

# NightCamp Dual — Version & Release Rules

This project treats the version as part of every change, not only releases.
`AGENTS.md` carries the same rule; `test/versions.test.js` enforces it.

## On every user-visible change (same commit)

1. Bump patch version:
   ```bash
   npm version <x.y.z> --no-git-tag-version
   ```
   This updates `package.json` and both version fields in `package-lock.json`.
2. `package.json` → update `build.releaseInfo.releaseNotes`:
   - first line `NightCamp Dual vX.Y.Z`
   - bullet list of what changed (Thai, user-facing)
3. `README.md`:
   - title `# NightCamp Dual vX.Y.Z (MarshmallowCamp)`
   - add/replace the current feature section `## ฟีเจอร์ใน vX.Y.Z`
   - installer filename `NightCamp Dual Setup X.Y.Z.exe`
4. `help.html`:
   - add a version-history row `<tr><td><b>X.Y.Z</b></td><td>…</td></tr>`
   - do NOT hardcode the header/footer version; it comes from `app.getVersion()`
5. `CHANGELOG.md` → new `## X.Y.Z` section at the top.
6. Run:
   ```bash
   node --check main.js
   npm test
   ```
   `test/versions.test.js` fails if README, CHANGELOG, help history, or release notes
   do not match `package.json`.

## Releasing (only when the user explicitly asks)

```bash
export GH_TOKEN="$(printf 'protocol=https\nhost=github.com\n\n' | git credential fill | sed -n 's/^password=//p')"
npm run publish:release   # build NSIS + upload GitHub release
npm run announce          # Discord webhook
```

Then verify with the GitHub API that the release is published
(`draft: false`) and that `latest.yml` on the tag reports the new version.
The build is unsigned; README already documents the SmartScreen step.

## Hard rules

- Never hardcode a version in UI; use `app.getVersion()`.
- Never rewrite old changelog entries; append only.
- Do not build, publish, or announce unless the user asks.
- Do not tag or push a release commit without the version files updated.
