# DullPresenter

Offline-first church presentation desktop app for **Windows** and **macOS**.

> **[Download the Illustrated Setup & Operator User Manual (PDF)](docs/DullPresenter-User-Manual.pdf)** — also built directly into the app via the **Manual** button in the top bar, alongside an interactive click-through **Tutorial** for first-time operators.

## Features (v0.2.2)

- **3 Synced Displays** via zero-latency `BroadcastChannel` (`dullpresenter-sync`):
  - **Operator Console (`/`)**: Library (`Songs`, `Notices`, `Presentations`, `Videos`), **ProPresenter-style Continuous Event View** stacking every song, notice deck, PowerPoint presentation, and video seamlessly top-to-bottom (with Focused Cue toggle & S/M/L slide zoom), **drag-and-drop throughout**, **universal element & per-slide auto-loop timers**, **customisable Media Bin folders** (`Lyric Backgrounds`, `Notices Graphics`, `Preach Slides`, `Foreground Videos`, plus custom folders), live Audience & Stage monitors, and independent Clear Layer controls (`F1`–`F4`).
  - **Audience Projector Output (`/?view=audience`)**: Instant borderless **Cover Display** mode (covers the target projector without flashing a window or minimising the Presenter window on macOS/Windows) plus optional **Windowed Output** mode in Settings, 1920×1080 virtual stage with double-buffered A/B crossfades & PowerPoint slide transitions, looping muted backgrounds, lyrics, notices, PowerPoint decks (with embedded slide images kept privately inside their presentation, never cluttering the Media Bin), and foreground video playback with **configurable Audio Output Device routing & Test Sound chime**.
  - **Stage Display (`/?view=stage`)**: Instant Cover Display or Windowed mode + 4 live-switchable layouts — **Classic Text + Next**, **Main Screen + Next Visual**, **Full Main Screen Mirror**, and **Speaker Notes + Visuals** — alongside live clock, countdown/elapsed timer, Stage-Only Alert banner, and one-click options in the Presenter View to **minimise or completely remove** Stage Display info.
- **Customisable Presenter View & User Profiles**: Create personal profiles for each operator on your church tech team (custom panel visibility, draggable split sizes, Control Deck on Right or Left, Stage Display Full/Minimised/Removed, Event View & Slide Zoom presets) while keeping **all songs, notices, PowerPoint decks, services, themes, and media shared across every user**.
- **Built-In Illustrated Manual & Interactive Tutorial**: Read the complete illustrated manual right inside DullPresenter via the **Manual** button in the top bar, or run the click-through **Tutorial** (automatically shown to first-time users and replayable anytime on request).
- **Universal Automatic Looping Timers**: Add an automatic looping timer to **any Song, Notice Deck, or PowerPoint Presentation** with both element-wide default intervals (`Loop` wrap or `Once`) and individual per-slide timer overrides (`⏱` on any slide card).
- **PowerPoint (`.pptx`) Import with Transitions & Animations**: Dedicated **Presentations** tab imports `.pptx` files completely offline on Windows and macOS (no Microsoft PowerPoint installation required), preserving slide layouts, backgrounds, embedded images, rich multi-run text & bullets, shapes, speaker notes, slide transitions (`Fade`, `Cut`, `Push`, `Wipe`, `Cover`, `Zoom`, `Split`), and click-step build animations.
- **Songs, Reflow & Arrangements**: Fast Reflow lyrics editor (`[Verse 1]`, `[Chorus]`, `[Bridge]`, blank-line slide splitting), drag-and-drop reusable arrangements, and live visual Lyric Theme Designer.
- **Notice Decks & Visual Editor**: Bulk import Canva/PowerPoint PNG/JPG/WebP slides **plus** a built-in 1920×1080 drag/resize/snap visual slide editor with Undo/Redo and Auto-Loop.
- **NDI Network Screens**: Click **NDI** in the top bar to broadcast `DullPresenter - Audience` (1080p/720p, 30/60fps, optional **Alpha Key/Fill** for transparent lower-third lyrics!) and/or `DullPresenter - Stage` over your LAN using installed NDI 5/6 Runtime.
- **GitHub Auto-Updater (Check, Download & Install)**: Click **Updates** in the top bar to check `samgdulledge-wq/DullPresenter` GitHub Releases, automatically select the matching Windows (`Setup` / `Portable` `.exe`) or macOS (`arm64` / `x64` `.zip` / `.dmg`) installer, download in-app with progress tracking, and install/relaunch directly.
- **Bug Reports (with App Data) & Feature Requests**: Click the **Bug** icon in the top bar to open pre-filled GitHub Bug Reports or Feature Requests with environment info & captured error logs, plus one-click export of a `DullPresenter_Diagnostics_*.zip` bundle.
- **100% Offline Local Storage & Portable Service Bundles (`.dullpresenter.zip`)**: Powered by IndexedDB (`Dexie.js`) + Origin Private File System (OPFS) + self-hosted fonts (`Inter`, `Montserrat`, `Merriweather`, `Oswald`), with one-click Export/Import between booth computers.

## Standalone Desktop Installers (Windows & macOS)

Every push to `main` automatically builds and publishes Windows and macOS desktop installers to **GitHub Releases** (pre-1.0 `0.x` versioning):

- **Windows (`x64`)**:
  - `DullPresenter-Setup-<version>.exe` (Standard Windows installer)
  - `DullPresenter-Portable-<version>.exe` (Single-file portable `.exe`)
- **macOS (Apple Silicon `arm64` & Intel `x64`)**:
  - `DullPresenter-<version>-mac-arm64.dmg` / `.zip`
  - `DullPresenter-<version>-mac-x64.dmg` / `.zip`

### macOS First-Time Install (Fixing "DullPresenter is damaged and can't be opened")

Because the free GitHub Releases macOS builds are **ad-hoc signed** rather than notarized with a paid Apple Developer Program certificate (\$99/year), modern macOS (Sonoma/Sequoia/Tahoe) Gatekeeper quarantines browser downloads and displays a misleading *"DullPresenter is damaged and can't be opened"* message.

To open it cleanly:

1. Download the right `.dmg` for your Mac (`arm64` for M1/M2/M3/M4 Apple Silicon, `x64` for Intel).
2. Open the `.dmg` and drag **DullPresenter** into your **Applications** folder.
3. Open **Terminal** and run:
   ```bash
   xattr -cr /Applications/DullPresenter.app
   ```
4. Launch **DullPresenter** from Applications normally (only needed once per downloaded version).

*(Optional: If you add Apple Developer ID secrets `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID` in GitHub Repository Settings → Secrets, the Actions workflow will automatically sign and notarize macOS builds so no Terminal step is needed.)*

## Local Development & Desktop Builds

```bash
npm install
npm run desktop    # Build and launch the Electron desktop app locally
```

To package desktop executables locally into `release/`:

```bash
# On Windows:
npm run dist:win

# On macOS:
npm run dist:mac
```

## Keyboard Shortcuts (Show Mode)

| Shortcut | Action |
| :--- | :--- |
| `ArrowRight` / `Space` | Next live slide (and automatically steps into next event cue) |
| `ArrowLeft` | Previous live slide |
| `F1` / `Esc` | Clear All layers to black |
| `F2` | Clear Slide / Lyrics only (keeps background playing) |
| `F3` | Clear Background only |
| `F4` | Clear Foreground Video |
| `Ctrl+K` / `Cmd+K` | Quick Jump to any song, notice deck, presentation, or video |

## Scripts

- `npm run dev` — Start Vite renderer dev server
- `npm run build` — Type-check and build production renderer bundle (`dist/`)
- `npm run desktop` — Build and launch Electron desktop app locally
- `npm test` — Run Vitest unit & integration test suite
- `npm run docs:manual` — Capture live screenshots and regenerate both `docs/DullPresenter-User-Manual.pdf` and the built-in in-app manual under `public/manual/` (run `npm run build` first)
