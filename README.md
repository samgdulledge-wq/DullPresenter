# DullPresenter

Offline-first church presentation app for **Windows**, **macOS**, and **Googlebook OS**.

> **[Download the Illustrated Setup & Operator User Manual (PDF)](docs/DullPresenter-User-Manual.pdf)** — step-by-step instructions with screenshots covering installation, multi-screen projectors, lyrics, notices, PowerPoint `.pptx` import, videos, Stage Display, NDI screens, updates, and troubleshooting.

## Features (v1.1.2)

- **3 Synced Displays** via zero-latency `BroadcastChannel` (`dullpresenter-sync`):
  - **Operator Console (`/`)**: Library (`Songs`, `Notices`, `Presentations`, `Videos`), **ProPresenter-style Continuous Event View** displaying every song, notice deck, PowerPoint presentation, and video stacked seamlessly top-to-bottom (plus Focused Cue toggle & S/M/L slide zoom), **drag-and-drop throughout** (Library → Service Order, Media Bin backgrounds → Songs/Notices, slide/cue/arrangement reordering, external `.pptx`/images/videos), **universal element & per-slide auto-loop timers**, **customisable Media Bin folders** (`Lyric Backgrounds`, `Notices Graphics`, `Preach Slides`, `Foreground Videos`, plus custom folders), live Audience & Stage monitors, and independent Clear Layer controls (`F1`–`F4`).
  - **Audience Projector Output (`/?view=audience`)**: Instant borderless **Cover Display** mode (zero windowed flash when a target display is assigned) plus optional **Windowed Output** mode in Settings, 1920×1080 virtual stage with double-buffered A/B crossfades & PowerPoint slide transitions, looping muted backgrounds, lyrics, notices, PowerPoint decks (with embedded slide images kept privately inside their presentation, never cluttering the Media Bin), and foreground video playback with **configurable Audio Output Device routing & Test Sound chime**.
  - **Stage Display (`/?view=stage`)**: Instant Cover Display or Windowed mode + 4 live-switchable layouts — **Classic Text + Next**, **Main Screen + Next Visual** (exact visual mirror of what is on screen + next slide), **Full Main Screen Mirror**, and **Speaker Notes + Visuals** — alongside live clock, countdown/elapsed timer, and Stage-Only Alert banner.
- **Universal Automatic Looping Timers**: Add an automatic looping timer to **any Song, Notice Deck, or PowerPoint Presentation** with both element-wide default intervals (`Loop` wrap or `Once`) and individual per-slide timer overrides (`⏱` on any slide card).
- **PowerPoint (`.pptx`) Import with Transitions & Animations**: Dedicated **Presentations** tab imports `.pptx` files completely offline across Windows, macOS, and Googlebook OS (no Microsoft PowerPoint installation required), preserving slide layouts, backgrounds, embedded images, rich multi-run text & bullets, shapes, speaker notes, slide transitions (`Fade`, `Cut`, `Push`, `Wipe`, `Cover`, `Zoom`, `Split`), and click-step build animations (including per-paragraph bullet reveals).
- **Songs, Reflow & Arrangements**: Fast Reflow lyrics editor (`[Verse 1]`, `[Chorus]`, `[Bridge]`, blank-line slide splitting), reusable arrangements, and live visual Lyric Theme Designer.
- **Notice Decks & Visual Editor**: Bulk import Canva/PowerPoint PNG/JPG/WebP slides **plus** a built-in 1920×1080 drag/resize/snap visual slide editor with Undo/Redo and configurable Auto-Loop timer.
- **NDI Network Screens (Windows Desktop)**: Click **NDI** in the top bar to broadcast `DullPresenter - Audience` (1080p/720p, 30/60fps, optional **Alpha Key/Fill** for transparent lower-third lyrics!) and/or `DullPresenter - Stage` over your LAN using installed NDI 5/6 Runtime (`Processing.NDI.Lib.x64.dll`). Ideal for instant testing in **NDI Studio Monitor** or OBS without needing a second physical screen.
- **GitHub Auto-Updater (Check, Download & Install)**: Click **Updates** in the top bar to check `samgdulledge-wq/DullPresenter` GitHub Releases, automatically select the matching Windows (`Setup` / `Portable` `.exe`) or macOS (`arm64` / `x64` `.zip` / `.dmg`) installer, download in-app with progress tracking, and install/relaunch directly.
- **Bug Reports (with App Data) & Feature Requests**: Click the **Bug** icon in the top bar to open pre-filled GitHub Bug Reports or Feature Requests with environment info & captured error logs, plus one-click export of a `DullPresenter_Diagnostics_*.zip` bundle containing logs, system diagnostics, and optional full library data/media to drag-and-drop onto the issue.
- **100% Offline Local Storage**: Powered by IndexedDB (`Dexie.js`) + Origin Private File System (OPFS) for large MP4/WebM videos, plus self-hosted fonts (`Inter`, `Montserrat`, `Merriweather`, `Oswald`).
- **Portable Service Bundles (`.dullpresenter.zip`)**: One-click Export/Import of a service playlist with all songs, notice decks, presentations, themes, and media files (stored uncompressed at ZIP level 0 for fast packaging + automatic content-hash deduplication on import).

## Standalone Desktop Installers (Windows & macOS)

Every push to `main` automatically builds and publishes Windows and macOS desktop installers to **GitHub Releases**:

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

To build desktop executables locally into `release/`:

```bash
# On Windows:
npm run dist:win

# On macOS:
npm run dist:mac
```

*(Running as the desktop app uses Electron's native OS monitor detection, frameless fullscreen projector windows, NDI output via installed NDI 5/6 Runtime, and automatic video audio unlock—no dev server or terminal required.)*

## Running as a Web App / PWA (Googlebook OS, macOS, Windows Browser)

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` in Chrome or Edge on **Windows**, **macOS**, or **Googlebook OS**.

### Installing as an Offline Desktop App (PWA)
1. Build and serve over HTTPS or localhost (`npm run build && npm run preview`).
2. Click the browser's **Install App** icon in the address bar.
3. On **Googlebook OS**, **Windows**, and **macOS**, DullPresenter installs to your app launcher/shelf and runs completely offline.

### Multi-Screen Setup
- Click **Audience** or **Stage** in the top bar to open dedicated output windows.
- In **Settings (gear icon)**, click **Detect Displays** (Chrome/Edge/Googlebook OS Window Management API) to assign Audience & Stage directly to external displays—or drag each window to your projector/monitor and press **`F`** (or click **Fullscreen**).

## Keyboard Shortcuts (Show Mode)

| Shortcut | Action |
| :--- | :--- |
| `ArrowRight` / `Space` | Next live slide |
| `ArrowLeft` | Previous live slide |
| `F1` / `Esc` | Clear All layers to black |
| `F2` | Clear Slide / Lyrics only (keeps background playing) |
| `F3` | Clear Background only |
| `F4` | Clear Foreground Video |
| `Ctrl+K` / `Cmd+K` | Quick Jump to any song, notice deck, or video |

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Type-check and build production offline PWA (`dist/`)
- `npm run preview` — Preview production PWA build locally
- `npm test` — Run Vitest unit & integration test suite
- `npm run docs:manual` — Capture live screenshots and regenerate `docs/DullPresenter-User-Manual.pdf` (run `npm run build` first)
