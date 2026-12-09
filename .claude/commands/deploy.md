---
description: Release pipeline for Nabu PDF desktop — test, sidecar freshness, rebuild, README check, commit/push, publish a new GitHub release and remove the previous one. Optional arg = new version (e.g. /deploy 0.2.13); omit to bump patch.
---

# /deploy — Nabu PDF release pipeline

Run the full release for the Electron desktop app **carefully and in order**. Stop
and report at the first failure — never push or publish on top of a broken step.
All paths are repo-root relative. Shell is PowerShell on Windows; the Bash tool is
also available for POSIX one-liners.

Arg `$ARGUMENTS` = the target version (e.g. `0.2.13`). If empty, bump the **patch**
of the current `desktop/package.json` version.

> Destructive/outward-facing steps (push, `gh release create`, `gh release delete`).
> The user invoking `/deploy` is the authorization to perform them. Still: show the
> plan (new version, what will be deleted) and the test result before the push, and
> abort if anything earlier failed.

## 0. Pre-flight

1. Read current version from [desktop/package.json](desktop/package.json). Compute
   the new version from `$ARGUMENTS` or patch-bump.
2. `git status --porcelain` — note the working tree. Confirm the new version is
   **greater** than every published tag
   (`gh release list --repo darkend16987/NabuPDF-Releases`); OTA only upgrades when
   `version` is higher.
3. Confirm `gh auth status` is logged in. Capture a token for electron-builder:
   in PowerShell `$env:GH_TOKEN = (gh auth token)`.

## 1. Tests

- Run the whole Python suite via the single runner (expect the closing summary,
  no traceback): `.venv\Scripts\python run_tests.py` → `N/N test files passed.`
  (Discovers every `test_*.py` at the repo root and runs each in a subprocess.)
- Run the whole desktop JS suite via its single runner (same idea; every
  `desktop/test/*.test.js`, one subprocess each, ~30 s):
  `cd desktop; npm test` → `N/N test files passed.` Before this existed the gate
  ran **none** of those suites, so a red one could ship.
- Quick static check of the renderer:
  `node --check desktop/renderer/app.js`, `editor.js`, `text-edit.js`.
- **Any failure → stop and report.** Do not continue.

## 2. Sidecar freshness

The bundled Python sidecar (`dist/sidecar/`) must match the source, or OTA ships a
stale binary. The rule lives in code, not in memory:
[desktop/scripts/check-sidecar-fresh.js](desktop/scripts/check-sidecar-fresh.js)
(`SIDECAR_INPUTS`).

- If `dist/sidecar/sidecar.exe` or `dist/sidecar/SIDECAR_BUILD.json` is missing → rebuild.
- Else compare: any tracked `*.py` / `sidecar.spec` changed since the marker commit,
  OR any uncommitted `*.py` / `sidecar.spec` edits → rebuild. Root-level `test_*.py`
  and `run_tests.py` do **not** count (nothing in the bundle imports them).
  (This is exactly what [desktop/scripts/check-sidecar-fresh.js](desktop/scripts/check-sidecar-fresh.js)
  enforces during `prebuild`; you can dry-run that logic with `git diff --name-only <marker-commit> HEAD -- "*.py" sidecar.spec` and `git status --porcelain -- "*.py" sidecar.spec`.)
- **Rebuild** (only if needed): `cd desktop ; npm run build:sidecar`
  (runs PyInstaller via `.venv` then re-stamps the marker). This is slow (minutes).
- If the rebuild produced a new `dist/sidecar`, that folder is gitignored — nothing
  to commit there, but the marker now points at the **current** HEAD, so commit your
  source first if the marker would otherwise lag. Re-run the freshness logic until clean.

## 3. Version bump

- Set `"version"` in [desktop/package.json](desktop/package.json) to the new version.

## 4. README / docs check

- Skim [README.md](README.md), [HANDOFF.md](HANDOFF.md), [ROADMAP.md](ROADMAP.md),
  [HUONG-DAN-SU-DUNG.md](HUONG-DAN-SU-DUNG.md) for anything the release changes
  (new features, version strings, feature lists).
- Add a short dated `vX.Y.Z` note at the top of HANDOFF.md describing what shipped.
- Update README feature bullets if user-facing features were added.
- Keep edits minimal and accurate — do not invent changes.

## 5. Commit & push

- Stage the real changes (renderer/src/docs/package.json). Do **not** commit
  `dist/`, `dist-app/`, `node_modules/`.
- Commit message: Conventional Commits, end with the Co-Authored-By trailer.
  Example subject: `release: vX.Y.Z — <one-line summary>`.
- Push the current branch: `git push`.
- (After the commit, re-confirm sidecar freshness logic passes against the new HEAD.)

## 6. Build the installer

- `cd desktop ; npm run build`  (runs the `prebuild` sidecar check, then
  electron-builder → `desktop/dist-app/`). Produces:
  - `NabuPDF-<ver>-x64.exe` + `.blockmap` (NSIS, self-updating)
  - `latest.yml` (electron-updater manifest — **required** for OTA)
  - (No portable build — removed from `electron-builder.yml`; not published anymore.)
- `npm run checksums`  → `desktop/dist-app/SHA256SUMS.txt`.
- Verify all expected files exist before releasing.

## 7. Publish the new release, delete the old one

> **Releases live in `darkend16987/NabuPDF-Releases`, not in this repo** (moved at
> v0.2.63 — see [desktop/RELEASE.md](desktop/RELEASE.md)). Every `gh release` command
> below therefore needs `--repo darkend16987/NabuPDF-Releases`; without it `gh` targets
> the source repo, the assets land where nothing looks for them, and OTA quietly stalls.

1. Create the release with all OTA assets attached:
   ```
   gh release create v<ver> --repo darkend16987/NabuPDF-Releases \
     --title "Nabu PDF v<ver> — <summary>" \
     --notes "<changelog>" \
     desktop/dist-app/NabuPDF-<ver>-x64.exe \
     desktop/dist-app/NabuPDF-<ver>-x64.exe.blockmap \
     desktop/dist-app/latest.yml \
     desktop/dist-app/SHA256SUMS.txt
   ```
   `latest.yml` + the NSIS `.exe` + `.blockmap` **must** be present or OTA breaks.
   No portable `.exe` is built or attached anymore.
   (The tag is created in the RELEASES repo. It does not exist in the source repo, so
   `git tag` here stays empty — expected, not a failure.)
2. Delete the **previous** release in the releases repo:
   `gh release delete v<prev> --repo darkend16987/NabuPDF-Releases --yes`. Leave its
   git tag unless the user asked to remove it (`--cleanup-tag` also deletes the tag).
   Only delete the single prior release by default — do not wipe older history unless asked.
3. Confirm: `gh release list --repo darkend16987/NabuPDF-Releases` shows v<ver> as
   Latest with the 4 assets.

## 7b. One-time bridge for the old repo — v0.2.63 ONLY

Skip this from v0.2.64 onwards. It is written down because getting it wrong is silent.

`app-update.yml` is written INTO the installer at build time, so every copy installed
from v0.2.62 or earlier checks `darkend16987/NabuPDF` forever and cannot be redirected.
v0.2.63 is therefore published to the OLD repo as well, so those machines see it, update
to it, and land on a build that points at the new repo from then on:

```
gh release create v0.2.63 --repo darkend16987/NabuPDF \
  --title "Nabu PDF v0.2.63 — <summary>" \
  --notes "<changelog + a line saying releases have moved to NabuPDF-Releases>" \
  desktop/dist-app/NabuPDF-0.2.63-x64.exe \
  desktop/dist-app/NabuPDF-0.2.63-x64.exe.blockmap \
  desktop/dist-app/latest.yml \
  desktop/dist-app/SHA256SUMS.txt
```

The SAME files, byte for byte — do NOT rebuild between the two publishes, or the two
repos would serve different binaries under one version number and `latest.yml`'s sha512
would disagree with whichever `.exe` a user happened to fetch.

## 7c. Lite edition (no OCR) — only when asked, SEPARATE channel (BI-147)

`/deploy` above ships the FULL app and never touches Lite. Lite has its own repo
`darkend16987/NabuPDF-Lite-Releases` and its own build; see "Bản Lite" in
[desktop/RELEASE.md](desktop/RELEASE.md). Never point Lite's `publish.repo` at
`NabuPDF-Releases` (auto-update would turn Lite into Full). Steps: `npm run build:sidecar:lite`
→ `npm run build:lite` (background!) → `npm run checksums:lite` → `gh release create v<ver>
--repo darkend16987/NabuPDF-Lite-Releases` with the 4 assets from `desktop/dist-app-lite/`.
Do not delete Full releases; do not delete Lite's previous release unless asked.

## 8. Report

Summarize: version shipped, test result, whether the sidecar was rebuilt, files
attached, which release was deleted, and the release URL.
