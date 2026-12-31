---
description: Enforce Windows & macOS cross-platform parity and automated installer releases on every change to DullPresenter.
---

# DullPresenter Cross-Platform & Installer Release Rules

Whenever making **any** change to the DullPresenter application, you **MUST** follow all of these rules without exception:

## 1. Windows & macOS Cross-Platform Parity

Every feature, bug fix, UI change, and desktop integration must support **both Windows (`win32`) and macOS (`darwin` — Apple Silicon `arm64` and Intel `x64`)**:

- **Electron Main Process (`electron/`):**
  - Never disable the macOS application menu (`Menu.setApplicationMenu(null)` must only run when `process.platform !== 'darwin'`; on `darwin`, preserve `appMenu`, `editMenu`, and `windowMenu` so `Cmd+C`, `Cmd+V`, `Cmd+Z`, and `Cmd+Q` work).
  - Keep macOS Dock lifecycle behavior intact (`window-all-closed` must not quit on `darwin`, and `activate` must reopen the main window with the local static server running).
  - Guard any native/OS-specific libraries (such as NDI via `koffi` in `electron/ndiBridge.cjs`) with explicit `win32` and `darwin` library paths and graceful fallbacks when the runtime is not installed.
  - Use `node:path` (`path.join`, `path.resolve`) rather than hardcoded `\` or `/` path separators.
- **Renderer / UI (`src/`):**
  - All keyboard shortcuts must handle both Windows (`ctrlKey`) and macOS (`metaKey`, `Cmd`).
  - Updater logic (`electron/updater.cjs` and `src/utils/updateChecker.ts`) must resolve `.exe`/`.msi` assets on Windows and `.dmg`/`.zip` assets (matching `arm64`/`x64`) on macOS.

## 2. Build Verification, Version Bumping & Installables Delivery

> **Important GitHub Constraint:** Packaged Electron installers exceed 100 MB, which GitHub rejects in raw Git commits, and macOS `.dmg` bundles cannot be built natively on Windows. Instead, **installables for both Windows and macOS are built and published automatically to GitHub Releases** via `.github/workflows/build-installers.yml` on every push to `main`.

After completing any code change:

1. **Verify Tests & Build:** Run `npm test` and `npm run build` and ensure both pass with zero errors.
2. **Bump Version (for user-facing changes):** Increment the pre-1.0 semantic version (`0.x.y`, moving to `1.0.0` only when explicitly requested) in **both** `package.json` (`"version"`) and `src/utils/updateChecker.ts` (`APP_VERSION`) so the built-in Updates checker detects the new release.
3. **Update the Illustrated PDF & In-App User Manual (`docs/DullPresenter-User-Manual.pdf` + `public/manual/`):** Whenever releasing a new version or adding/changing user-facing screens, buttons, settings, shortcuts, or workflows:
   - Review and update `scripts/manual-content.cjs` (and `scripts/manual-electron-worker.cjs` / `scripts/manual-preload.cjs` if new screens, modals, or UI flows were added).
   - Regenerate the live screenshots, PDF manual, and built-in in-app manual by running `npm run build` followed by `npm run docs:manual`, then run `npm run build` once more if needed so `dist/manual/` matches.
   - Visually inspect the generated `docs/DullPresenter-User-Manual.pdf` pages to verify every screenshot, caption, version badge, and page break looks clean before committing.
4. **Local Desktop Build (optional local check):** If the user wants the local `release/` executable refreshed immediately on the current machine, run `npm run dist:win` (on Windows) or `npm run dist:mac` (on macOS). Keep `release/` in `.gitignore` so >100 MB binaries never break `git push`.
5. **Commit & Push to Trigger Cross-Platform Installables:** Commit the changes (including the updated `docs/DullPresenter-User-Manual.pdf`) to Git and push to `origin/main` (`git push origin main`). Pushing to `main` automatically runs GitHub Actions on `windows-latest` and `macos-15` to compile and publish:
   - Windows: `DullPresenter-Portable-<version>.exe` and `DullPresenter-Setup-<version>.exe`
   - macOS: `DullPresenter-<version>-mac-arm64.dmg`, `DullPresenter-<version>-mac-x64.dmg`, and `.zip` archives
   - Documentation: `DullPresenter-User-Manual.pdf`
   into **GitHub Releases** (`https://github.com/samgdulledge-wq/DullPresenter/releases`).
