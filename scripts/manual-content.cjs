const fs = require('node:fs');
const path = require('node:path');

function imgDataUri(screenshotsDir, filename) {
  const filePath = path.join(screenshotsDir, filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing screenshot file for manual: ${filePath}`);
  }
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:image/png;base64,${b64}`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildManualHtml({ version, screenshotsDir, screenMode = false }) {
  const today = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const shots = {
    operator: imgDataUri(screenshotsDir, '01-operator-overview.png'),
    audience: imgDataUri(screenshotsDir, '02-audience-output.png'),
    stage: imgDataUri(screenshotsDir, '03-stage-display.png'),
    stageMirror: imgDataUri(screenshotsDir, '03b-stage-mirror.png'),
    reflow: imgDataUri(screenshotsDir, '04-reflow-editor.png'),
    notices: imgDataUri(screenshotsDir, '05-notice-editor.png'),
    pptx: imgDataUri(screenshotsDir, '06-presentations-pptx.png'),
    stageNotes: imgDataUri(screenshotsDir, '07-stage-speaker-notes.png'),
    themes: imgDataUri(screenshotsDir, '08-theme-designer.png'),
    settings: imgDataUri(screenshotsDir, '09-display-settings.png'),
    ndi: imgDataUri(screenshotsDir, '10-ndi-screens.png'),
    updates: imgDataUri(screenshotsDir, '11-updates-modal.png'),
    feedback: imgDataUri(screenshotsDir, '12-feedback-modal.png'),
    quickJump: imgDataUri(screenshotsDir, '13-quick-jump.png'),
    tutorial: imgDataUri(screenshotsDir, '14-tutorial.png'),
    profiles: imgDataUri(screenshotsDir, '15-profiles-layout.png'),
  };

  const screenModeCss = screenMode
    ? `
    body {
      background: #f1f5f9;
      padding: 20px;
      font-size: 14px;
      line-height: 1.55;
    }
    .cover {
      width: 100%;
      max-width: 920px;
      height: auto;
      min-height: 0;
      margin: 0 auto 24px auto;
      border-radius: 16px;
      padding: 36px 36px 28px 36px;
    }
    .chapter, .chapter-first {
      max-width: 920px;
      margin: 0 auto 24px auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 28px 34px;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.06);
      page-break-before: auto !important;
    }
    .shot-frame.modal-shot img,
    .shot-frame.medium img,
    .shot-frame.compact img {
      max-height: none !important;
      width: auto;
      max-width: 100%;
    }
  `
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>DullPresenter v${escapeHtml(version)} — Setup &amp; Operator User Manual</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 15mm 14mm 15mm 14mm;
      @top-left {
        content: "DullPresenter User Manual";
        font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
        font-size: 8pt;
        font-weight: 600;
        color: #64748b;
        border-bottom: 0.5pt solid #e2e8f0;
        padding-bottom: 3mm;
        margin-bottom: 4mm;
      }
      @top-right {
        content: "Version ${escapeHtml(version)}";
        font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
        font-size: 8pt;
        color: #94a3b8;
        border-bottom: 0.5pt solid #e2e8f0;
        padding-bottom: 3mm;
        margin-bottom: 4mm;
      }
      @bottom-left {
        content: "github.com/samgdulledge-wq/DullPresenter";
        font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
        font-size: 7.5pt;
        color: #94a3b8;
        border-top: 0.5pt solid #e2e8f0;
        padding-top: 3mm;
      }
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Inter', sans-serif;
        font-size: 8pt;
        font-weight: 600;
        color: #475569;
        border-top: 0.5pt solid #e2e8f0;
        padding-top: 3mm;
      }
    }

    @page :first {
      margin: 0;
      @top-left { content: none; }
      @top-right { content: none; }
      @bottom-left { content: none; }
      @bottom-right { content: none; }
    }

    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Inter', Arial, sans-serif;
      font-size: 9.2pt;
      line-height: 1.46;
      color: #1e293b;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    /* ================= COVER PAGE ================= */
    .cover {
      width: 210mm;
      height: 297mm;
      background: linear-gradient(160deg, #09090b 0%, #111827 55%, #1e1b4b 100%);
      color: #f8fafc;
      padding: 20mm 18mm 16mm 18mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
      position: relative;
      overflow: hidden;
    }

    .cover::before {
      content: "";
      position: absolute;
      top: -60mm;
      right: -50mm;
      width: 150mm;
      height: 150mm;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(245, 158, 11, 0.22) 0%, rgba(245, 158, 11, 0) 70%);
    }

    .cover-top {
      position: relative;
      z-index: 2;
    }

    .brand-row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 18px;
    }

    .brand-icon {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: linear-gradient(135deg, #fbbf24 0%, #ea580c 100%);
      color: #09090b;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-size: 20px;
      box-shadow: 0 8px 20px rgba(245, 158, 11, 0.3);
    }

    .brand-name {
      font-size: 20pt;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #ffffff;
    }

    .version-pill {
      display: inline-block;
      margin-left: auto;
      padding: 4px 12px;
      border-radius: 999px;
      background: rgba(245, 158, 11, 0.18);
      border: 1px solid rgba(245, 158, 11, 0.45);
      color: #fcd34d;
      font-size: 9pt;
      font-weight: 700;
    }

    .cover-title {
      font-size: 30pt;
      font-weight: 800;
      line-height: 1.12;
      letter-spacing: -0.025em;
      margin: 10px 0 12px 0;
      color: #ffffff;
    }

    .cover-subtitle {
      font-size: 12pt;
      color: #cbd5e1;
      max-width: 160mm;
      margin: 0 0 18px 0;
      line-height: 1.48;
    }

    .platform-badges {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 18px;
    }

    .p-badge {
      padding: 5px 12px;
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      font-size: 8.5pt;
      font-weight: 600;
      color: #e2e8f0;
    }

    .cover-hero {
      position: relative;
      z-index: 2;
      border-radius: 10px;
      overflow: hidden;
      border: 1.5px solid rgba(255, 255, 255, 0.18);
      box-shadow: 0 22px 45px rgba(0, 0, 0, 0.65);
      background: #09090b;
      margin: 6px 0 14px 0;
    }

    .cover-hero img {
      display: block;
      width: 100%;
      height: auto;
    }

    .cover-highlights {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      position: relative;
      z-index: 2;
      margin-top: 8px;
    }

    .cover-card {
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 8px;
      padding: 10px 12px;
    }

    .cover-card h4 {
      margin: 0 0 4px 0;
      font-size: 9pt;
      font-weight: 700;
      color: #fbbf24;
    }

    .cover-card p {
      margin: 0;
      font-size: 8pt;
      color: #cbd5e1;
      line-height: 1.38;
    }

    .cover code {
      background: rgba(255, 255, 255, 0.12);
      border-color: rgba(255, 255, 255, 0.22);
      color: #fcd34d;
    }

    .cover-footer {
      position: relative;
      z-index: 2;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-top: 1px solid rgba(255, 255, 255, 0.14);
      padding-top: 12px;
      font-size: 8.5pt;
      color: #94a3b8;
    }

    .cover-footer strong {
      color: #e2e8f0;
    }

    /* ================= CONTENT TYPOGRAPHY ================= */
    .chapter {
      page-break-before: always;
    }

    .chapter-first {
      page-break-before: auto;
    }

    .chapter-kicker {
      font-size: 8pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #d97706;
      margin-bottom: 2px;
      break-after: avoid;
    }

    h1 {
      font-size: 18pt;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 10px 0;
      padding-bottom: 6px;
      border-bottom: 2px solid #f59e0b;
      letter-spacing: -0.02em;
      break-after: avoid;
    }

    h2 {
      font-size: 12pt;
      font-weight: 700;
      color: #0f172a;
      margin: 14px 0 6px 0;
      break-after: avoid;
    }

    h3 {
      font-size: 10.2pt;
      font-weight: 700;
      color: #1e293b;
      margin: 10px 0 4px 0;
      break-after: avoid;
    }

    p {
      margin: 0 0 8px 0;
    }

    ul, ol {
      margin: 0 0 10px 0;
      padding-left: 18px;
    }

    li {
      margin-bottom: 4px;
    }

    code {
      font-family: 'Cascadia Code', Consolas, 'SFMono-Regular', monospace;
      font-size: 8.5pt;
      background: #f1f5f9;
      border: 0.5pt solid #cbd5e1;
      border-radius: 3px;
      padding: 0.5px 4px;
      color: #0f172a;
    }

    pre {
      background: #0f172a;
      color: #f8fafc;
      border-radius: 6px;
      padding: 9px 12px;
      font-family: 'Cascadia Code', Consolas, monospace;
      font-size: 8.6pt;
      margin: 6px 0 10px 0;
      overflow-x: auto;
      break-inside: avoid;
    }

    pre code {
      background: transparent;
      border: none;
      color: #fbbf24;
      padding: 0;
    }

    kbd {
      display: inline-block;
      font-family: 'Cascadia Code', Consolas, monospace;
      font-size: 8pt;
      font-weight: 700;
      color: #1e293b;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-bottom-width: 2px;
      border-radius: 4px;
      padding: 0.5px 5px;
    }

    /* ================= FIGURES & SCREENSHOTS ================= */
    figure {
      margin: 10px 0 12px 0;
      break-inside: avoid;
      text-align: center;
    }

    .shot-frame {
      border-radius: 8px;
      overflow: hidden;
      border: 1px solid #cbd5e1;
      box-shadow: 0 4px 14px rgba(15, 23, 42, 0.12);
      background: #09090b;
    }

    .shot-frame img {
      display: block;
      width: 100%;
      height: auto;
    }

    .shot-frame.compact img {
      max-height: 82mm;
      object-fit: contain;
      margin: 0 auto;
    }

    .shot-frame.modal-shot {
      display: inline-block;
      max-width: 100%;
    }

    .shot-frame.modal-shot img {
      max-height: 92mm;
      width: auto;
      max-width: 100%;
      margin: 0 auto;
    }

    .shot-frame.medium img {
      max-height: 95mm;
      object-fit: contain;
      margin: 0 auto;
    }

    .shot-grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin: 10px 0 12px 0;
      break-inside: avoid;
    }

    .shot-grid-2 figure {
      margin: 0;
    }

    figcaption {
      margin-top: 5px;
      font-size: 8.2pt;
      color: #475569;
      text-align: left;
      line-height: 1.38;
    }

    figcaption strong {
      color: #0f172a;
    }

    /* ================= CALLOUTS & CARDS ================= */
    .callout {
      border-radius: 7px;
      padding: 9px 12px;
      margin: 9px 0 11px 0;
      border-left: 3.5px solid #3b82f6;
      background: #eff6ff;
      font-size: 9pt;
      break-inside: avoid;
    }

    .callout.tip {
      border-left-color: #10b981;
      background: #ecfdf5;
    }

    .callout.warn {
      border-left-color: #f59e0b;
      background: #fffbeb;
    }

    .callout.danger {
      border-left-color: #ef4444;
      background: #fef2f2;
    }

    .callout-title {
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 3px;
      font-size: 9.2pt;
    }

    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin: 8px 0 10px 0;
      break-inside: avoid;
    }

    .grid-3 {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 9px;
      margin: 8px 0 10px 0;
      break-inside: avoid;
    }

    .card {
      border: 1px solid #e2e8f0;
      border-radius: 7px;
      padding: 9px 11px;
      background: #f8fafc;
      break-inside: avoid;
    }

    .card h3 {
      margin-top: 0;
      font-size: 9.6pt;
      color: #0f172a;
    }

    .card p:last-child, .card ul:last-child {
      margin-bottom: 0;
    }

    /* ================= TABLES ================= */
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 12px 0;
      font-size: 8.8pt;
      break-inside: avoid;
    }

    th {
      text-align: left;
      background: #0f172a;
      color: #f8fafc;
      font-weight: 700;
      padding: 6px 9px;
      border: 1px solid #0f172a;
    }

    td {
      padding: 6px 9px;
      border: 1px solid #e2e8f0;
      vertical-align: top;
    }

    tr:nth-child(even) td {
      background: #f8fafc;
    }

    /* ================= TOC ================= */
    .toc-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px 18px;
      margin: 10px 0 16px 0;
    }

    .toc-item {
      display: flex;
      align-items: baseline;
      gap: 8px;
      padding: 5px 0;
      border-bottom: 1px dotted #cbd5e1;
      font-size: 9.3pt;
    }

    .toc-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 5px;
      background: #0f172a;
      color: #fbbf24;
      font-size: 8pt;
      font-weight: 800;
      flex-shrink: 0;
    }

    .toc-title {
      font-weight: 700;
      color: #0f172a;
    }

    .toc-desc {
      display: block;
      font-size: 8pt;
      color: #64748b;
      font-weight: 400;
    }

    .step-list {
      list-style: none;
      padding-left: 0;
      counter-reset: dp-step;
    }

    .step-list li {
      counter-increment: dp-step;
      position: relative;
      padding-left: 26px;
      margin-bottom: 6px;
    }

    .step-list li::before {
      content: counter(dp-step);
      position: absolute;
      left: 0;
      top: 1px;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: #f59e0b;
      color: #09090b;
      font-size: 8pt;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    ${screenModeCss}
  </style>
</head>
<body>

  <!-- ================= COVER PAGE ================= -->
  <section class="cover">
    <div class="cover-top">
      <div class="brand-row">
        <div class="brand-icon">DP</div>
        <div class="brand-name">DullPresenter</div>
        <div class="version-pill">Version ${escapeHtml(version)} Manual</div>
      </div>

      <div class="cover-title">Setup &amp; Operator<br />User Manual</div>
      <p class="cover-subtitle">
        Complete step-by-step guide to installing, configuring, and running church worship lyrics,
        motion backgrounds, notice decks, PowerPoint presentations, videos, customisable operator
        profiles, stage displays, and NDI network outputs on Windows and macOS.
      </p>

      <div class="platform-badges">
        <span class="p-badge">Windows 10 / 11 (x64)</span>
        <span class="p-badge">macOS Apple Silicon &amp; Intel</span>
        <span class="p-badge">100% Offline Ready</span>
        <span class="p-badge">NDI 5/6 Output</span>
        <span class="p-badge">Built-In Manual &amp; Tour</span>
      </div>

      <div class="cover-hero">
        <img src="${shots.operator}" alt="DullPresenter Operator Console" />
      </div>

      <div class="cover-highlights">
        <div class="cover-card">
          <h4>Instant Multi-Screen Outputs</h4>
          <p>Borderless Cover-Display Audience &amp; Stage screens (plus Windowed mode) with Visual Mirror &amp; Speaker Notes.</p>
        </div>
        <div class="cover-card">
          <h4>Continuous Event &amp; PowerPoint</h4>
          <p>Continuous ProPresenter-style Event View, drag-and-drop everywhere, built-in Notices, and offline <code>.pptx</code> decks.</p>
        </div>
        <div class="cover-card">
          <h4>Portable &amp; Auto-Updating</h4>
          <p>Pack entire Sunday services into <code>.dullpresenter.zip</code> bundles and update directly from GitHub Releases.</p>
        </div>
      </div>
    </div>

    <div class="cover-footer">
      <div>
        <strong>Repository &amp; Releases:</strong> github.com/samgdulledge-wq/DullPresenter<br />
        <strong>Bug Reports &amp; Feature Requests:</strong> Built-in Feedback tool or GitHub Issues
      </div>
      <div style="text-align:right">
        <strong>Document Version:</strong> v${escapeHtml(version)}<br />
        <strong>Updated:</strong> ${escapeHtml(today)}
      </div>
    </div>
  </section>

  <!-- ================= TABLE OF CONTENTS & QUICK START ================= -->
  <section id="sec-quickstart" class="chapter-first">
    <div class="chapter-kicker">Getting Started</div>
    <h1>Contents, Interactive Tour &amp; 5-Minute Quick Start</h1>

    <div class="toc-grid">
      <div class="toc-item"><span class="toc-num">1</span><div><span class="toc-title">Installation &amp; Platform Setup</span><span class="toc-desc">Windows (.exe) &amp; macOS (.dmg with Gatekeeper fix)</span></div></div>
      <div class="toc-item"><span class="toc-num">2</span><div><span class="toc-title">Displays, Audio Routing &amp; Settings</span><span class="toc-desc">Cover Display vs Windowed outputs, audio routing &amp; Stage</span></div></div>
      <div class="toc-item"><span class="toc-num">3</span><div><span class="toc-title">Event View, Profiles &amp; Live Displays</span><span class="toc-desc">Continuous flow, user profiles, Stage hide/minimise &amp; Tour</span></div></div>
      <div class="toc-item"><span class="toc-num">4</span><div><span class="toc-title">Songs, Reflow &amp; Loop Timers</span><span class="toc-desc">Section tags, arrangements &amp; universal slide/element timers</span></div></div>
      <div class="toc-item"><span class="toc-num">5</span><div><span class="toc-title">Lyric Theme Designer</span><span class="toc-desc">Fonts, sizing, shadows, outlines &amp; readable scrims</span></div></div>
      <div class="toc-item"><span class="toc-num">6</span><div><span class="toc-title">Notice Decks &amp; Visual Editor</span><span class="toc-desc">Canva bulk import, 1920×1080 slide designer &amp; Auto-Loop</span></div></div>
      <div class="toc-item"><span class="toc-num">7</span><div><span class="toc-title">PowerPoint (.pptx) Import &amp; Live Builds</span><span class="toc-desc">Transitions, click-step bullet reveals &amp; Speaker Notes</span></div></div>
      <div class="toc-item"><span class="toc-num">8</span><div><span class="toc-title">Media Bin Folders &amp; Videos</span><span class="toc-desc">Customisable folders, graphics, video audio &amp; End Actions</span></div></div>
      <div class="toc-item"><span class="toc-num">9</span><div><span class="toc-title">NDI Network Screens</span><span class="toc-desc">LAN screens, Studio Monitor testing &amp; OBS Alpha Key/Fill</span></div></div>
      <div class="toc-item"><span class="toc-num">10</span><div><span class="toc-title">Service Bundles &amp; Offline Backups</span><span class="toc-desc">Exporting &amp; importing .dullpresenter.zip between machines</span></div></div>
      <div class="toc-item"><span class="toc-num">11</span><div><span class="toc-title">Updates, Bug Reports &amp; Requests</span><span class="toc-desc">In-app GitHub auto-updater &amp; Diagnostic ZIP reporting</span></div></div>
      <div class="toc-item"><span class="toc-num">12</span><div><span class="toc-title">Quick Jump, Shortcuts &amp; Troubleshooting</span><span class="toc-desc">Ctrl/Cmd+K search, full shortcut table &amp; common fixes</span></div></div>
    </div>

    <div class="callout tip">
      <div class="callout-title">Sunday Morning 5-Minute Quick Start (For Volunteers)</div>
      <ol class="step-list" style="margin-bottom:0">
        <li><strong>Extend your displays</strong> in Windows or macOS so your projector is a separate monitor (not mirrored).</li>
        <li><strong>Launch DullPresenter</strong> (first-time users automatically see an interactive <strong>Click-Through Tutorial</strong> — replayable anytime via the graduation-cap <strong>Tour</strong> button, alongside the built-in <strong>Manual</strong> button in the top bar).</li>
        <li><strong>Click Audience</strong> (and optionally <strong>Stage</strong>) in the top bar. With a target display assigned, outputs immediately cover that display borderlessly without minimising your Presenter window (or switch to <em>Windowed</em> in Settings for single-screen testing).</li>
        <li><strong>Scroll or click through the Continuous Event View</strong> in the centre workspace — every song, notice deck, presentation, and video flows continuously from top to bottom. Click any slide to send it live.</li>
        <li><strong>Step seamlessly across slides &amp; cues</strong> using <kbd>Space</kbd> or <kbd>→</kbd> / <kbd>←</kbd>. Press <kbd>F2</kbd> to clear lyrics while keeping the motion background flowing, or <kbd>F1</kbd> / <kbd>Esc</kbd> to fade everything to black.</li>
      </ol>
    </div>

    <div class="callout">
      <div class="callout-title">100% Offline-First Design &amp; Built-In Help</div>
      Every song, notice slide, PowerPoint presentation, lyric theme, image, video, and even this complete User Manual is stored locally on your machine using IndexedDB and the Origin Private File System (OPFS), alongside bundled self-hosted fonts (<em>Inter</em>, <em>Montserrat</em>, <em>Merriweather</em>, and <em>Oswald</em>). Once installed, DullPresenter requires <strong>zero internet connection</strong> during a church service.
    </div>
  </section>

  <!-- ================= CHAPTER 1: INSTALLATION ================= -->
  <section id="ch-1" class="chapter">
    <div class="chapter-kicker">Chapter 1</div>
    <h1>Installation &amp; First-Time Platform Setup</h1>
    <p>
      Download the latest official desktop installers for Windows and macOS from the GitHub Releases page:<br />
      <code>https://github.com/samgdulledge-wq/DullPresenter/releases</code>
    </p>

    <div class="grid-2">
      <div class="card">
        <h3>Windows 10 / 11 (Desktop App)</h3>
        <p>Choose either Windows package from Releases:</p>
        <ul>
          <li><strong><code>DullPresenter-Setup-${escapeHtml(version)}.exe</code> (Recommended):</strong> Standard Windows installer with Start Menu shortcut and one-click in-app auto-updates.</li>
          <li><strong><code>DullPresenter-Portable-${escapeHtml(version)}.exe</code>:</strong> Single self-contained executable — run directly from a USB drive or church booth folder with no admin rights required.</li>
        </ul>
        <p style="font-size:8.4pt;color:#475569">
          <em>Note:</em> If Windows SmartScreen displays &ldquo;Windows protected your PC&rdquo; on a freshly published release, click <strong>More info</strong> → <strong>Run anyway</strong>.
        </p>
      </div>

      <div class="card">
        <h3>macOS 13+ (Apple Silicon &amp; Intel)</h3>
        <p>Choose the disk image matching your Mac processor (check <strong>Apple Menu → About This Mac</strong>):</p>
        <ul>
          <li><strong>Apple Silicon Macs (M1, M2, M3, M4):</strong> download <code>DullPresenter-${escapeHtml(version)}-mac-arm64.dmg</code></li>
          <li><strong>Older Intel Macs:</strong> download <code>DullPresenter-${escapeHtml(version)}-mac-x64.dmg</code></li>
        </ul>
        <p style="font-size:8.4pt;color:#475569">
          <em>Note:</em> Pre-1.0 releases use <code>0.x</code> numbering as DullPresenter matures toward v1.0.
        </p>
      </div>
    </div>

    <div class="callout warn">
      <div class="callout-title">Important macOS First-Time Install Step (Clearing Gatekeeper Quarantine)</div>
      <p>
        Because free open-source builds on GitHub Releases are <strong>ad-hoc signed</strong> rather than notarised with a paid Apple Developer certificate, macOS Gatekeeper marks browser-downloaded apps as quarantined and displays a misleading <em>&ldquo;DullPresenter is damaged and can&rsquo;t be opened&rdquo;</em> dialog. The file is <strong>not</strong> damaged — follow these steps once per newly downloaded version:
      </p>
      <ol class="step-list" style="margin-bottom:6px">
        <li>Double-click the downloaded <code>.dmg</code> and drag <strong>DullPresenter</strong> into your <strong>Applications</strong> folder.</li>
        <li>Open the <strong>Terminal</strong> app (press <kbd>Cmd</kbd>+<kbd>Space</kbd>, type <code>Terminal</code>, press <kbd>Enter</kbd>).</li>
        <li>Paste and run this command to clear the browser download quarantine flag:</li>
      </ol>
      <pre><code>xattr -cr /Applications/DullPresenter.app</code></pre>
      <p style="margin-bottom:0">
        4. Open <strong>DullPresenter</strong> normally from your Applications folder. Future updates installed via the built-in <strong>Updates</strong> button clear quarantine automatically!
      </p>
    </div>

    <h2>System Recommendations</h2>
    <table>
      <thead>
        <tr>
          <th style="width:24%">Platform</th>
          <th style="width:28%">Recommended Package</th>
          <th style="width:48%">Key Capabilities</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Windows 10 / 11 (x64)</strong></td>
          <td><code>Setup-${escapeHtml(version)}.exe</code> or <code>Portable</code></td>
          <td>Borderless Cover-Display &amp; Windowed outputs, automatic video audio routing, native NDI 5/6 LAN output, in-app GitHub auto-updates.</td>
        </tr>
        <tr>
          <td><strong>macOS 13+ (arm64 / x64)</strong></td>
          <td><code>mac-arm64.dmg</code> or <code>mac-x64.dmg</code></td>
          <td>Native macOS menu &amp; Dock support, <code>Cmd</code> shortcuts, borderless Cover-Display &amp; Windowed outputs, NDI support (with NDI Tools), in-place auto-updates.</td>
        </tr>
      </tbody>
    </table>
  </section>

  <!-- ================= CHAPTER 2: DISPLAYS & SETTINGS ================= -->
  <section id="ch-2" class="chapter">
    <div class="chapter-kicker">Chapter 2</div>
    <h1>Connecting Projectors &amp; Multi-Screen Setup</h1>
    <p>
      DullPresenter uses a three-window design: the <strong>Operator Console</strong> stays on your booth screen while the <strong>Audience Output</strong> goes to the sanctuary projector and the <strong>Stage Display</strong> feeds a rear-of-room confidence monitor for your worship team and speaker.
    </p>

    <h2>Step 1: Extend Your Operating System Displays</h2>
    <div class="grid-2">
      <div class="card">
        <h3>Windows 10 / 11</h3>
        <p>Press <kbd>Win</kbd>+<kbd>P</kbd> and choose <strong>Extend</strong>. Confirm your projector resolution is set to <strong>1920×1080</strong> (16:9) in <em>Display Settings</em>.</p>
      </div>
      <div class="card">
        <h3>macOS</h3>
        <p>Open <strong>System Settings → Displays</strong>, select the projector, and set <em>Use as</em> to <strong>Extended display</strong> (never Mirror).</p>
      </div>
    </div>

    <h2>Step 2: Assign Displays, Output Window Mode &amp; Audio Routing</h2>
    <ol class="step-list">
      <li>Click <strong>Settings (gear icon)</strong> in the Top Bar and click <strong>Detect Displays</strong>.</li>
      <li>Select your projector under <strong>Audience Projector Screen</strong> and your rear monitor under <strong>Stage Confidence Monitor</strong>. Pick <strong>Cover Display</strong> (opens immediately borderless with zero windowed flash) or <strong>Windowed</strong> (resizable framed window for single-screen prep), then click <strong>Enable / Focus</strong> (or <strong>Audience</strong> / <strong>Stage</strong> in the Top Bar).</li>
      <li>Under <strong>Video Audio Output Routing</strong>, pick your sound-desk output (USB interface, line-out, or HDMI) and click <strong>Test Sound</strong> to verify sound reaches the mixer.</li>
      <li>Choose your default <strong>Stage Display Layout</strong> (<em>Classic</em>, <em>Main + Next Visual</em>, <em>Full Mirror</em>, or <em>Speaker Notes</em>) and 24-hour clock.</li>
    </ol>

    <figure style="margin:7px 0 8px 0">
      <div class="shot-frame modal-shot">
        <img src="${shots.settings}" style="max-height:74mm" alt="Displays, Output Mode, Audio Routing, Stage and Backup settings modal" />
      </div>
      <figcaption><strong>Figure 1 — Displays, Output Mode, Audio Routing &amp; Stage Settings:</strong> Assign Audience &amp; Stage displays, toggle <em>Cover Display</em> vs <em>Windowed</em> per screen, route video audio with Test Sound, pick Stage layouts, and manage backups.</figcaption>
    </figure>

    <div class="callout tip" style="margin:7px 0 0 0;padding:7px 11px">
      <div class="callout-title">Auto-Targeting &amp; Windowed Rehearsal</div>
      <p style="margin-bottom:0">
        On Windows and macOS, <strong>Cover Display</strong> automatically covers your assigned display (or first connected external projector on <em>Auto</em>) without flashing a windowed frame, stealing keyboard focus, or minimising the Presenter window. Switch to <strong>Windowed</strong> when rehearsing on one screen, or press <kbd>F</kbd> in any output window to toggle fullscreen.
      </p>
    </div>
  </section>

  <!-- ================= CHAPTER 3: OPERATOR CONSOLE & LIVE OUTPUTS ================= -->
  <section id="ch-3" class="chapter">
    <div class="chapter-kicker">Chapter 3</div>
    <h1>Continuous Event View, Drag-and-Drop &amp; Live Displays</h1>
    <p>
      <strong>Show Mode</strong> gives you a continuous, ProPresenter-inspired view of your entire selected service: the end of one song, notice deck, presentation, or video sits directly above the start of the next cue so you can see and run the whole event smoothly without hunting through tabs.
    </p>

    <figure style="margin:8px 0 10px 0">
      <div class="shot-frame medium">
        <img src="${shots.operator}" style="max-height:86mm" alt="DullPresenter Operator Console showing Continuous Event View" />
      </div>
      <figcaption><strong>Figure 2 — Operator Console (Continuous Event View):</strong> Cue <code>01</code> (<em>Weekly Church Notices</em>) flows directly above Cue <code>02</code> (<em>Amazing Grace</em> with Verse 1 live), flanked by the Library &amp; Service Order on the left, customisable Media Bin folders below, and live Audience &amp; Stage monitors on the right.</figcaption>
    </figure>

    <h2>The Four Workspace Zones &amp; Drag-and-Drop Everywhere</h2>
    <div class="grid-2" style="margin-bottom:8px">
      <div class="card">
        <h3>1. Top Bar &amp; Event Header</h3>
        <ul>
          <li><strong>Modes &amp; Search:</strong> Switch between <em>Show</em>, <em>Reflow</em>, <em>Notices</em>, and <em>Themes</em>, or press <kbd>Ctrl/Cmd</kbd>+<kbd>K</kbd> for Quick Jump.</li>
          <li><strong>Full Event vs Focused Cue:</strong> Toggle between stacked <strong>Continuous Event View</strong> and a single cue, with <strong>S / M / L</strong> slide zoom.</li>
          <li><strong>Outputs &amp; Tools:</strong> <em>Fade Speed</em>, <em>Export/Import</em>, <em>Audience</em>, <em>Stage</em>, <em>NDI</em>, <em>Updates</em>, <em>Bug/Feedback</em>, and <em>Settings</em>.</li>
        </ul>
      </div>
      <div class="card">
        <h3>2. Left Sidebar (Library &amp; Service Order)</h3>
        <ul>
          <li><strong>Library:</strong> Browse <em>Songs</em>, <em>Notices</em>, <em>Presentations</em>, and <em>Videos</em>. <strong>Drag any item</strong> straight into the Service Order (at any row) or into the Continuous Event View.</li>
          <li><strong>Service Order:</strong> Clicking a cue scrolls smoothly to it in the Event View. Drag rows or centre cue headers to reorder your service live.</li>
        </ul>
      </div>
    </div>
    <div class="grid-2">
      <div class="card">
        <h3>3. Continuous Event Grid &amp; Drag-and-Drop</h3>
        <ul>
          <li><strong>Seamless Cross-Cue Flow:</strong> Collapse cues, edit themes/backgrounds/loop timers inline, and press <kbd>Space</kbd>/<kbd>→</kbd> on a cue&rsquo;s last slide to step straight into Slide 1 of the next cue.</li>
          <li><strong>Direct Drops:</strong> Drag Media Bin backgrounds onto Songs or Notice slides, drag slides to reorder, or drop <code>.pptx</code>, image, and video files straight from Explorer/Finder.</li>
        </ul>
      </div>
      <div class="card">
        <h3>4. Right Control Deck</h3>
        <ul>
          <li><strong>Audience Output Monitor:</strong> Live 16:9 preview with green <code>LIVE</code> badge when connected.</li>
          <li><strong>Independent Clear Bar:</strong> <em>Clear All</em> (<kbd>F1</kbd>), <em>Slide</em> (<kbd>F2</kbd>), <em>BG</em> (<kbd>F3</kbd>), and <em>Video</em> (<kbd>F4</kbd>).</li>
          <li><strong>Stage Display Monitor, Timer &amp; Alerts:</strong> Switch between 4 Stage layouts, control timers, send private stage messages — or click the <strong>Minimise</strong> / <strong>Hide</strong> icons on the Stage header to tuck Stage info away completely.</li>
        </ul>
      </div>
    </div>

    <h2>Understanding the 3 Independent Projection Layers</h2>
    <table>
      <thead>
        <tr>
          <th style="width:16%">Layer</th>
          <th style="width:24%">Contents</th>
          <th style="width:18%">Clear Shortcut</th>
          <th style="width:42%">Typical Worship Usage</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Layer 1 (Bottom)</strong></td>
          <td>Motion Video / Image / Gradient Background</td>
          <td><kbd>F3</kbd> (Clear BG)</td>
          <td>Runs continuously muted &amp; looping behind lyrics. Clearing lyrics (<kbd>F2</kbd>) leaves this flowing seamlessly between songs.</td>
        </tr>
        <tr>
          <td><strong>Layer 2 (Middle)</strong></td>
          <td>Lyrics, Notice Slide, or PowerPoint Slide</td>
          <td><kbd>F2</kbd> (Clear Slide)</td>
          <td>Crossfades or plays PowerPoint transitions independently of Layer 1. Click a song slide to apply its default background automatically.</td>
        </tr>
        <tr>
          <td><strong>Layer 3 (Top)</strong></td>
          <td>Foreground Video (with Audio)</td>
          <td><kbd>F4</kbd> (Clear Video)</td>
          <td>Plays full-screen announcements, bumper videos, or baptisms with sound. Automatically returns to black or Layer 1 based on <em>On End</em>.</td>
        </tr>
      </tbody>
    </table>

    <h2>Audience Output &amp; Stage Display Layout Modes</h2>
    <p>
      Both output screens stay synchronised in real time. Use the <strong>Stage Display Layout</strong> dropdown directly above the Stage preview in the Right Control Deck (or inside Settings) to switch live between 4 confidence-monitor views:
    </p>
    <ul>
      <li><strong>Classic Text + Next:</strong> Large high-contrast text for Current Slide &amp; Next Slide, ideal for singing lyrics from across the room.</li>
      <li><strong>Main Screen + Next Visual:</strong> Shows an <em>exact live image</em> of what is appearing on the main projector screen alongside an <em>exact visual preview</em> of the next slide (backgrounds, themes, notices, and PowerPoint builds included).</li>
      <li><strong>Full Main Screen Mirror:</strong> Full-frame exact replica of the Audience screen with a sleek top clock, timer, and alert bar.</li>
      <li><strong>Speaker Notes + Visuals:</strong> Current &amp; Next visual thumbnails across the top with extra-large Speaker Notes underneath.</li>
    </ul>

    <div class="shot-grid-2">
      <figure>
        <div class="shot-frame">
          <img src="${shots.audience}" alt="Audience Projector Output showing live worship lyrics" />
        </div>
        <figcaption><strong>Figure 3 — Audience Output:</strong> Crisp 16:9 projection with smooth A/B crossfades, animated backgrounds, and readable lyric scrims.</figcaption>
      </figure>
      <figure>
        <div class="shot-frame">
          <img src="${shots.stageMirror}" alt="Stage Display in Main Screen plus Next Visual Mirror mode" />
        </div>
        <figcaption><strong>Figure 4 — Stage Display (Main Screen + Next Visual):</strong> Exact live mirror of the main screen on the left, exact next slide on the right, plus clock, timer, and Stage-Only Alert.</figcaption>
      </figure>
    </div>

    <div style="page-break-before: always"></div>
    <h2>User Profiles, Customisable Presenter View &amp; Interactive Tutorial</h2>
    <p>
      Click your <strong>Profile pill</strong> (e.g. <em>Default</em>) in the Top Bar to create individual profiles for each operator on your church team. Every profile stores its own layout (visible panels, dragged divider widths, Control Deck on Right or Left, Stage Display set to <em>Full</em>, <em>Minimised</em>, or <em>Removed</em>, and preferred Event View / Zoom) while keeping <strong>all church songs, notices, PowerPoint decks, services, themes, and media 100% shared across every user</strong>.
    </p>
    <p>
      New volunteers automatically see the <strong>Interactive Click-Through Tutorial</strong> on first launch — and anyone can replay it anytime via the graduation-cap <strong>Tour</strong> button or open this complete guide offline via the <strong>Manual</strong> button in the Top Bar.
    </p>

    <figure style="margin:8px 0 10px 0">
      <div class="shot-frame modal-shot">
        <img src="${shots.profiles}" style="max-height:84mm" alt="User Profiles and Customisable Presenter View Modal" />
      </div>
      <figcaption><strong>Figure 5 — User Profiles &amp; Layout Customiser:</strong> Switch profiles, apply quick layout presets, swap Control Deck sides, resize panels, and set Stage Display info to Full, Minimised, or Removed — while all church files remain shared.</figcaption>
    </figure>

    <figure style="margin:8px 0 0 0">
      <div class="shot-frame medium">
        <img src="${shots.tutorial}" style="max-height:84mm" alt="Interactive Click-Through Tutorial highlighting Continuous Event View" />
      </div>
      <figcaption><strong>Figure 6 — Interactive Click-Through Tutorial:</strong> Launches automatically for first-time operators (and replayable anytime via the graduation-cap <strong>Tour</strong> button in the Top Bar) to spotlight every key zone step by step.</figcaption>
    </figure>
  </section>

  <!-- ================= CHAPTER 4: SONGS & REFLOW ================= -->
  <section id="ch-4" class="chapter">
    <div class="chapter-kicker">Chapter 4</div>
    <h1>Songs, Reflow Lyrics Editor &amp; Arrangements</h1>
    <p>
      DullPresenter makes preparing Sunday worship songs fast by combining a plain-text <strong>Reflow Editor</strong> with reusable <strong>Arrangements</strong> — so you never have to copy-paste a Chorus three times.
    </p>

    <h2>Creating &amp; Editing Songs in Reflow Mode</h2>
    <ol class="step-list">
      <li>In the Left Sidebar under <strong>Songs</strong>, click <strong>+ Song</strong>, type a title, and press <kbd>Enter</kbd> (or select any existing song and click <strong>Reflow</strong> in the Top Bar).</li>
      <li>Edit the <strong>Title</strong> and optional <strong>Artist</strong> at the top of the editor.</li>
      <li>Type or paste your lyrics into the left text area. Use square-bracket tags like <code>[Verse 1]</code>, <code>[Pre-Chorus]</code>, <code>[Chorus]</code>, <code>[Bridge]</code>, or <code>[Tag]</code> — or click the quick-insert header buttons above the editor.</li>
      <li>Leave a <strong>blank line</strong> wherever you want DullPresenter to split a section into a new slide (2–4 lines per slide is ideal for church legibility).</li>
      <li>Watch the right-hand preview update live with colour-coded slide cards, then click <strong>Save</strong> or <strong>Save &amp; Show</strong>.</li>
    </ol>

    <figure>
      <div class="shot-frame">
        <img src="${shots.reflow}" alt="Reflow Lyrics and Arrangements Editor" />
      </div>
      <figcaption><strong>Figure 7 — Reflow Lyrics &amp; Arrangements Mode:</strong> Plain-text lyrics with bracketed section tags on the left automatically flow into colour-coded slide groups and custom song arrangements.</figcaption>
    </figure>

    <h2>Using Arrangements &amp; Per-Song Defaults</h2>
    <ul>
      <li><strong>Custom Arrangements (Drag-and-Drop):</strong> Click <strong>+ New Arrangement</strong> in Reflow Mode (e.g. <em>Sunday Acoustic</em> or <em>Short Version</em>), then drag section chips to reorder or drag available section buttons straight into the sequence (such as <em>Verse 1 → Chorus → Verse 2 → Chorus → Bridge → Chorus</em>) without duplicating any lyrics.</li>
      <li><strong>Theme &amp; Background Overrides:</strong> Back in <strong>Show Mode</strong>, each song&rsquo;s cue header lets you pick a default <strong>Lyric Theme</strong> and <strong>Background</strong> — or simply <strong>drag any gradient or video/image background straight from the Media Bin</strong> onto the song section or its Service Order row.</li>
    </ul>
  </section>

  <!-- ================= CHAPTER 5: THEME DESIGNER ================= -->
  <section id="ch-5" class="chapter">
    <div class="chapter-kicker">Chapter 5</div>
    <h1>Lyric Theme Designer</h1>
    <p>
      Themes ensure every song in your church looks cohesive and easy to read from the back row, regardless of which motion background is playing behind it. Click <strong>Themes</strong> in the Top Bar to open the visual designer.
    </p>

    <figure>
      <div class="shot-frame medium">
        <img src="${shots.themes}" alt="Lyric Theme Designer" />
      </div>
      <figcaption><strong>Figure 8 — Lyric Theme Designer:</strong> Live 16:9 scaled preview with bundled fonts, alignment, shadow, outline stroke, and backdrop scrim controls.</figcaption>
    </figure>

    <h2>Customising a Theme</h2>
    <div class="grid-2">
      <div class="card">
        <h3>Typography &amp; Layout</h3>
        <ul>
          <li><strong>Bundled Offline Fonts:</strong> Choose between <em>Montserrat</em>, <em>Inter</em>, <em>Merriweather</em> (serif), and <em>Oswald</em> (condensed) — all embedded directly inside DullPresenter.</li>
          <li><strong>Size, Weight &amp; Spacing:</strong> Fine-tune font size (px on the 1920×1080 canvas), weight, line height, and uppercase toggle.</li>
          <li><strong>Positioning:</strong> Pick horizontal alignment (Left/Centre/Right), vertical position (Top, Middle, or Lower-Third Bottom — great for livestreams!), and safe edge padding.</li>
        </ul>
      </div>
      <div class="card">
        <h3>Readability Over Bright Backgrounds</h3>
        <ul>
          <li><strong>Drop Shadow:</strong> Soft black elevation behind text so white lyrics pop against bright video motion.</li>
          <li><strong>Text Outline (Stroke):</strong> Crisp edge border around characters for maximum contrast.</li>
          <li><strong>Backdrop Scrim:</strong> Enable a subtle dark overlay in <em>Full Screen</em>, <em>Bottom Gradient</em>, or <em>Rounded Pill</em> style with adjustable colour and opacity.</li>
        </ul>
      </div>
    </div>

    <div class="callout tip">
      <div class="callout-title">Auto-Save &amp; Lower-Third Presets</div>
      All edits save automatically. Click <strong>+ New</strong> or the <strong>Duplicate</strong> icon beside an existing theme to create a dedicated <em>Livestream Lower-Third</em> theme (Bottom alignment + Bottom Gradient scrim) while keeping your sanctuary <em>Classic Worship</em> theme untouched.
    </div>
  </section>

  <!-- ================= CHAPTER 6: NOTICES & VISUAL EDITOR ================= -->
  <section id="ch-6" class="chapter">
    <div class="chapter-kicker">Chapter 6</div>
    <h1>Notice Decks, Visual Slide Editor &amp; Auto-Loop</h1>
    <p>
      Use <strong>Notice Decks</strong> for pre-service announcements, church events, QR/giving slides, and welcome banners. You can either bulk-import finished graphics (from Canva, Photoshop, or exported images) <em>or</em> build slides directly inside DullPresenter&rsquo;s built-in 1920×1080 visual slide editor.
    </p>

    <figure>
      <div class="shot-frame medium">
        <img src="${shots.notices}" alt="Notice Visual Slide Editor with 1920x1080 canvas and property inspector" />
      </div>
      <figcaption><strong>Figure 9 — Notices Visual Slide Editor:</strong> WYSIWYG 1920×1080 canvas with drag/resize corner handles, centre snap guides, Undo/Redo, and live element inspector.</figcaption>
    </figure>

    <h2>Two Ways to Build a Notice Deck</h2>
    <div class="grid-2">
      <div class="card">
        <h3>Option A: Bulk Import Images (Canva / PNG / JPG)</h3>
        <ol>
          <li>Open a Notice Deck in Show Mode (or click <strong>+ Deck</strong> under <em>Notices</em> in the Library).</li>
          <li>Click <strong>Import Slides (PNG/JPG)</strong> (top right of the Slide Grid) and select one or more <code>.png</code>, <code>.jpg</code>, or <code>.webp</code> files.</li>
          <li>Each image automatically becomes a crisp full-bleed 16:9 notice slide ready to project or loop.</li>
        </ol>
      </div>
      <div class="card">
        <h3>Option B: Design Inside the Visual Slide Editor</h3>
        <ol>
          <li>Click <strong>Notices</strong> in the Top Bar (or <strong>Visual Editor</strong> on any deck, or double-click any notice slide).</li>
          <li>Use the top toolbar to add <strong>Text</strong>, <strong>Image</strong>, or <strong>Shape</strong> elements, or change the slide background (Solid Colour, Preset Gradient, or Custom Image).</li>
          <li>Drag elements to position (amber snap lines help centre items), drag corner handles to resize, adjust typography/fill/opacity in the right inspector, and use <strong>Undo / Redo</strong> freely.</li>
        </ol>
      </div>
    </div>

    <h2>Universal Auto-Loop &amp; Individual Slide Timers (Songs, Notices &amp; Presentations)</h2>
    <p>
      Every <strong>Song</strong>, <strong>Notice Deck</strong>, and <strong>PowerPoint Presentation</strong> includes the same flexible automatic timing controls in Show Mode:
    </p>
    <ul>
      <li><strong>Element-Wide Auto-Loop:</strong> Set the default interval (<code>Every 8s</code>), toggle <strong>Loop</strong> (wrap back to Slide 1) or <strong>Once</strong> (stop at the end), and click <strong>Start Loop</strong>. A smooth progress bar tracks each slide; triggering another item or clearing slides stops the loop automatically.</li>
      <li><strong>Individual Per-Slide Timers (⏱):</strong> Hover over the bottom-left corner of <em>any</em> individual slide card and click the clock icon (or amber <code>12s</code> pill) to set a custom duration for that specific slide. Custom per-slide timers override the element interval during a loop <em>and</em> automatically count down and advance when that slide is triggered individually!</li>
    </ul>
  </section>

  <!-- ================= CHAPTER 7: POWERPOINT (.PPTX) IMPORT ================= -->
  <section id="ch-7" class="chapter">
    <div class="chapter-kicker">Chapter 7</div>
    <h1>Importing &amp; Presenting PowerPoint (.pptx) Decks</h1>
    <p>
      Speakers frequently hand over Microsoft PowerPoint files right before a service. DullPresenter includes a native offline OOXML <code>.pptx</code> importer that works on <strong>Windows and macOS without needing Microsoft PowerPoint installed</strong> — keeping slide layouts, graphics, transitions, click-step animations, and speaker notes consistent.
    </p>

    <h2>Step-by-Step: Importing a PowerPoint Presentation</h2>
    <ol class="step-list">
      <li>In the Left Sidebar Library, click the <strong>Presentations</strong> tab.</li>
      <li>Click the purple <strong>Import .pptx</strong> button (or drag and drop one or more <code>.pptx</code> files directly onto the Presentations tab).</li>
      <li>DullPresenter extracts slide order, 16:9 layout geometry, theme colours, solid/gradient/image backgrounds, embedded pictures, shapes, rich multi-run text &amp; bullet lists, speaker notes, slide transitions, and click-step build animations directly into your offline library. <strong>Slide graphics remain self-contained inside their presentation</strong> — they never clutter your Media Bin and are automatically cleaned up if you delete the deck.</li>
      <li>Drag the presentation straight into your Sunday <strong>Service Order</strong> (or click <strong>+</strong>) — you can also drag individual slides inside Show Mode to reorder them.</li>
    </ol>

    <figure>
      <div class="shot-frame">
        <img src="${shots.pptx}" alt="Presentations tab with imported PowerPoint deck and live Build Step toolbar" />
      </div>
      <figcaption><strong>Figure 10 — Presentations View &amp; Live Build Step Bar:</strong> Imported <code>.pptx</code> slides show transition badges (e.g. <em>Push ←</em>, <em>Wipe →</em>), animation step counts (<em>3 builds</em>), speaker notes indicator, and the live <strong>◀ Build 2/3 ▶ Reveal All</strong> transport controls.</figcaption>
    </figure>

    <h2>Presenting Animations, Transitions &amp; Speaker Notes Live</h2>
    <ul>
      <li><strong>Slide Transitions:</strong> Supported PowerPoint transitions — including <em>Fade</em>, <em>Cut</em>, <em>Push</em> (all 4 directions), <em>Wipe</em> (all 4 directions), <em>Cover</em> (all 4 directions), <em>Zoom</em>, and <em>Split</em> — play automatically on the Audience Output whenever you change slides.</li>
      <li><strong>Click-Step Build Animations:</strong> Slides with entrance, exit, or emphasis animations (including bullet-by-bullet paragraph reveals!) start at Step <code>0</code>. Pressing <kbd>Space</kbd> or <kbd>→</kbd> (or clicking the <strong>▶</strong> Next Build button or clicking the active slide card again) advances through each build step <em>without</em> re-triggering the slide transition. Once the final build is revealed, the next press advances to the following slide.</li>
      <li><strong>Stepping Backwards &amp; Reveal All:</strong> Pressing <kbd>←</kbd> steps down one build at a time (or returns to the previous slide with all its builds revealed). Click <strong>Reveal All</strong> in the toolbar to immediately display every bullet on the current slide.</li>
      <li><strong>Speaker Notes on Stage Display:</strong> Any PowerPoint notes entered by the preacher appear automatically in a high-contrast <strong>Speaker Notes</strong> card on the Stage Display alongside the current slide and build counter.</li>
    </ul>

    <figure>
      <div class="shot-frame compact">
        <img src="${shots.stageNotes}" alt="Stage Display showing PowerPoint slide, build step counter, and Speaker Notes" />
      </div>
      <figcaption><strong>Figure 11 — Stage Display with PowerPoint Speaker Notes:</strong> Displays <code>Slide 1/3 • Step 2/3</code>, the active slide preview, and the speaker&rsquo;s private notes card.</figcaption>
    </figure>

    <div class="callout">
      <div class="callout-title">PowerPoint Compatibility Tips</div>
      Standard slides, rich text &amp; bullets, theme colours, shapes, embedded images, speaker notes, slide transitions, and click-step entrance/exit/emphasis builds import natively across all operating systems. Proprietary features like 3D Morph, SmartArt diagrams, or live linked Excel charts fall back cleanly — if a slide uses complex SmartArt or custom fonts not installed on the booth computer, exporting that individual graphic as PNG or saving as standard shapes in PowerPoint ensures pixel-identical results.
    </div>
  </section>

  <!-- ================= CHAPTER 8: MEDIA BIN & VIDEOS ================= -->
  <section id="ch-8" class="chapter">
    <div class="chapter-kicker">Chapter 8</div>
    <h1>Customisable Media Bin Folders &amp; Foreground Videos</h1>
    <p>
      The collapsible <strong>Media Bin</strong> across the bottom of Show Mode organises all your backgrounds, notice graphics, sermon artwork, and audio videos into customisable folders.
    </p>

    <div class="grid-2">
      <div class="card">
        <h3>Built-In Church Folders &amp; Customisation</h3>
        <ul>
          <li><strong>4 Ready-Made Folders:</strong> Starts with <em>Lyric Backgrounds</em> (includes animated worship gradients), <em>Notices Graphics</em>, <em>Preach Slides</em>, and <em>Foreground Videos</em>.</li>
          <li><strong>Add, Rename &amp; Delete Folders:</strong> Click <strong>+ Folder</strong> to add custom folders (e.g. <em>Easter Graphics</em>, <em>Youth Backgrounds</em>) choosing either <em>Graphics / BG</em> or <em>Video (Audio)</em>. Double-click any folder tab (or click the pencil icon) to rename it. Deleting a folder safely moves its media into a fallback folder — never deleting files.</li>
          <li><strong>Organise by Drag &amp; Drop:</strong> Drag any media thumbnail straight onto another folder tab (or click the hover <strong>Move</strong> icon) to re-file it instantly.</li>
        </ul>
      </div>
      <div class="card">
        <h3>Importing Media &amp; Foreground Videos (Layer 3)</h3>
        <ul>
          <li>Click <strong>Add Media / Add Videos</strong> — or drag and drop <code>.mp4</code>, <code>.webm</code>, <code>.png</code>, <code>.jpg</code>, or <code>.webp</code> files right onto any folder tab — to save directly into offline OPFS/IndexedDB storage.</li>
          <li>Clicking items inside a <em>Graphics / BG</em> folder sends them straight to Layer 1 (muted looping video or crisp 16:9 image). Clicking a <em>Foreground Video</em> plays full-screen with audio on Layer 3.</li>
          <li>Click <strong>+</strong> on a Foreground Video tile to place it into your Sunday <strong>Service Order</strong>.</li>
        </ul>
      </div>
    </div>

    <h2>Live Video Transport &amp; Sound Routing</h2>
    <p>
      Whenever a Foreground Video is active, a dedicated <strong>Video Transport Card</strong> appears directly beneath the Clear Layer bar in the Right Control Deck:
    </p>
    <ul>
      <li><strong>Audio Routing Badge &amp; Device Selection:</strong> Displays whether sound is currently routed to <code>Audio → Audience</code> or <code>Audio → Local</code> (so you always hear sound even when testing without a second screen or via NDI). Choose your exact hardware output (sound desk USB interface, headphone jack, or HDMI) under <strong>Settings → Video Audio Output Routing</strong> and verify with <strong>Test Sound</strong>.</li>
      <li><strong>Scrub Bar, Volume &amp; On End:</strong> Track elapsed/remaining timecode (<code>-MM:SS</code>), pause/restart, control master volume, and select what happens when the clip finishes: <code>Clear to Black</code>, <code>Clear to BG</code>, <code>Hold Frame</code>, or <code>Loop</code>.</li>
    </ul>
  </section>

  <!-- ================= CHAPTER 9: NDI NETWORK SCREENS ================= -->
  <section id="ch-9" class="chapter">
    <div class="chapter-kicker">Chapter 9</div>
    <h1>NDI Network Screens (LAN Broadcast &amp; Livestream Key/Fill)</h1>
    <p>
      In the Desktop App, DullPresenter can broadcast its <strong>Audience</strong> and/or <strong>Stage</strong> outputs directly over your local network using <strong>NDI (Network Device Interface)</strong> — letting you send video to a livestreaming PC (OBS Studio, vMix, Wirecast) or test multi-screen workflows on a single laptop with <strong>NDI Studio Monitor</strong>.
    </p>

    <figure>
      <div class="shot-frame modal-shot">
        <img src="${shots.ndi}" alt="NDI Network Screens configuration modal" />
      </div>
      <figcaption><strong>Figure 12 — NDI Network Screens Modal:</strong> Shows detected NDI Runtime, live receiver count &amp; frame counter, custom source names, resolution/FPS selectors, and Alpha Key/Fill toggle.</figcaption>
    </figure>

    <h2>Setting Up NDI Output</h2>
    <ol class="step-list">
      <li>Download and install the free <strong>NDI Tools</strong> (which includes the NDI 5/6 Runtime and NDI Studio Monitor) from <code>https://ndi.video/tools/</code>.</li>
      <li>Launch the <strong>DullPresenter Desktop App</strong> and click the cyan <strong>NDI</strong> button in the Top Bar. Verify the green <em>NDI Runtime Detected &amp; Ready</em> banner appears (click the refresh icon if you just installed NDI Tools).</li>
      <li>Configure your <strong>NDI Source Name</strong> (e.g. <code>DullPresenter - Audience</code>), <strong>Resolution</strong> (<code>1920×1080</code> or <code>1280×720</code>), and <strong>Frame Rate</strong> (<code>30 fps</code> or <code>60 fps</code>).</li>
      <li>Click <strong>Start NDI</strong>. The Top Bar button displays a live glowing dot and channel count (e.g. <code>NDI (1)</code>), and the modal displays connected receiver counts in real time.</li>
    </ol>

    <div class="callout tip">
      <div class="callout-title">Transparent Lower-Third Lyrics for Livestreams (Alpha Key/Fill)</div>
      Tick <strong>Alpha Key/Fill</strong> on the Audience NDI channel before clicking <strong>Start NDI</strong>. When you clear the background layer (<kbd>F3</kbd>) and use a bottom-aligned Lyric Theme, DullPresenter transmits true <strong>BGRA transparency</strong> straight into OBS (via DistroAV/NDI) or vMix so crisp lyrics float directly over your live church cameras — no chroma key needed!
    </div>
  </section>

  <!-- ================= CHAPTER 10: PORTABLE BUNDLES & BACKUPS ================= -->
  <section id="ch-10" class="chapter">
    <div class="chapter-kicker">Chapter 10</div>
    <h1>Portable Service Bundles &amp; Full Library Backups</h1>
    <p>
      Many church tech volunteers prepare Sunday lyrics, notices, and PowerPoint decks at home on a Mac or Windows laptop, then transfer everything to the main PC or Mac in the sound booth. DullPresenter solves this with single-file <code>.dullpresenter.zip</code> archives.
    </p>

    <div class="grid-2">
      <div class="card">
        <h3>Exporting a Single Sunday Service</h3>
        <ol>
          <li>Select the desired service under <strong>Service Order</strong> in the bottom-left sidebar.</li>
          <li>Click <strong>Export</strong> in the Top Bar.</li>
          <li>DullPresenter bundles that playlist along with every referenced song, notice deck, PowerPoint presentation, lyric theme, image, and video into a single <code>&lt;ServiceName&gt;.dullpresenter.zip</code> file.</li>
          <li>Copy the file via USB stick, Google Drive, or AirDrop to the church booth computer.</li>
        </ol>
      </div>
      <div class="card">
        <h3>Importing on Another Computer</h3>
        <ol>
          <li>Click <strong>Import</strong> in the Top Bar (or open <strong>Settings → Import Backup / Service Bundle</strong>).</li>
          <li>Select the <code>.dullpresenter.zip</code> file.</li>
          <li>DullPresenter imports the playlist, songs, notices, presentations, and media automatically — using SHA-256 content hashes to <strong>deduplicate</strong> any videos or images already present on the booth PC!</li>
        </ol>
      </div>
    </div>

    <div class="callout">
      <div class="callout-title">Full Library Backups</div>
      To back up your <em>entire</em> church library (all songs, all notice decks, all presentations, all playlists, all themes, and all media files) before upgrading hardware or wiping a computer, open <strong>Settings (gear icon)</strong> and click <strong>Export Full Backup</strong>. Keep a monthly backup on an external drive or church cloud folder.
    </div>
  </section>

  <!-- ================= CHAPTER 11: UPDATES, BUG REPORTS & REQUESTS ================= -->
  <section id="ch-11" class="chapter">
    <div class="chapter-kicker">Chapter 11</div>
    <h1>Software Updates, Bug Reports &amp; Feature Requests</h1>

    <h2>Checking, Downloading &amp; Installing Updates</h2>
    <p>
      Click <strong>Updates</strong> in the Top Bar whenever your computer has internet access. DullPresenter checks the official GitHub Releases feed for <code>samgdulledge-wq/DullPresenter</code> and automatically matches the right package for your operating system and processor:
    </p>
    <ul>
      <li><strong>Windows:</strong> Automatically matches <code>Setup-.exe</code> (or <code>Portable-.exe</code> if running portable). Click <strong>Download &amp; Install</strong> to stream the update with a live progress bar, then click <strong>Install &amp; Restart Now</strong>.</li>
      <li><strong>macOS:</strong> Automatically matches Apple Silicon (<code>arm64</code>) or Intel (<code>x64</code>). Installed copies in <code>/Applications</code> download the <code>.zip</code>, replace the app in-place, clear Gatekeeper quarantine automatically, and relaunch.</li>
    </ul>

    <figure>
      <div class="shot-frame modal-shot">
        <img src="${shots.updates}" alt="Software Updates modal connected to GitHub Releases" />
      </div>
      <figcaption><strong>Figure 13 — Software Updates Modal:</strong> Shows your installed version, detected platform, release notes, and one-click GitHub Releases download &amp; install controls.</figcaption>
    </figure>

    <div style="page-break-before: always"></div>
    <h2>Sending Bug Reports (with App Data) &amp; Feature Requests</h2>
    <p>
      Spot a bug or have an idea that would make Sundays smoother? Click the <strong>Bug icon</strong> next to Settings in the Top Bar to open the built-in feedback tool:
    </p>
    <ol class="step-list">
      <li>Choose either <strong>Report a Bug</strong> or <strong>Request a Feature</strong> at the top of the modal.</li>
      <li>Enter a clear summary title, pick the relevant area (e.g. <em>PowerPoint Import</em>, <em>NDI Output</em>, <em>Songs &amp; Reflow</em>), and describe what happened or what you&rsquo;d like added.</li>
      <li>For bug reports, keep <strong>Save Diagnostic Bundle (.zip)</strong> ticked — and optionally include your <strong>full app library data</strong> (<code>app-data.json</code>) or imported media files so the developer can reproduce the exact issue.</li>
      <li>Click <strong>Open Bug Report on GitHub</strong> (or <strong>Open Feature Request on GitHub</strong>). Your browser opens a pre-filled GitHub Issue with your description, OS/version info, and recent error logs. Simply drag and drop the downloaded <code>DullPresenter_Diagnostics_*.zip</code> file into the GitHub comment box and submit!</li>
    </ol>

    <figure>
      <div class="shot-frame modal-shot">
        <img src="${shots.feedback}" alt="Send Bug Report or Feature Request modal with diagnostic bundle options" />
      </div>
      <figcaption><strong>Figure 14 — Bug Reports &amp; Feature Requests Modal:</strong> Pre-fills GitHub Issues with environment diagnostics and packages logs + optional app data into a downloadable ZIP.</figcaption>
    </figure>
  </section>

  <!-- ================= CHAPTER 12: QUICK JUMP, SHORTCUTS & TROUBLESHOOTING ================= -->
  <section id="ch-12" class="chapter">
    <div class="chapter-kicker">Chapter 12</div>
    <h1>Quick Jump, Keyboard Shortcuts &amp; Troubleshooting</h1>

    <h2>Instant Search with Quick Jump (<kbd>Ctrl</kbd>+<kbd>K</kbd> / <kbd>Cmd</kbd>+<kbd>K</kbd>)</h2>
    <p>
      If the worship leader spontaneously calls for a song that wasn&rsquo;t in the Service Order, press <kbd>Ctrl</kbd>+<kbd>K</kbd> (Windows) or <kbd>Cmd</kbd>+<kbd>K</kbd> (macOS) — or click the magnifying glass in the Top Bar — to jump instantly to any song, notice deck, PowerPoint presentation, or foreground video.
    </p>

    <figure>
      <div class="shot-frame modal-shot">
        <img src="${shots.quickJump}" alt="Quick Jump search overlay" />
      </div>
      <figcaption><strong>Figure 15 — Quick Jump Overlay:</strong> Type part of any title to search across your entire library without leaving Show Mode.</figcaption>
    </figure>

    <h2>Keyboard Shortcuts Reference</h2>
    <table>
      <thead>
        <tr>
          <th style="width:28%">Shortcut (Windows / macOS)</th>
          <th style="width:72%">Action</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><kbd>→</kbd> or <kbd>Space</kbd></td>
          <td>Advance to the next live slide (or next PowerPoint click-step build animation).</td>
        </tr>
        <tr>
          <td><kbd>←</kbd></td>
          <td>Return to the previous live slide (or step back one PowerPoint build animation).</td>
        </tr>
        <tr>
          <td><kbd>F1</kbd> or <kbd>Esc</kbd></td>
          <td><strong>Clear All</strong> layers smoothly to black (slides, background, and foreground video).</td>
        </tr>
        <tr>
          <td><kbd>F2</kbd></td>
          <td><strong>Clear Slide / Lyrics</strong> only — keeps Layer 1 motion background playing seamlessly.</td>
        </tr>
        <tr>
          <td><kbd>F3</kbd></td>
          <td><strong>Clear Background</strong> only — removes Layer 1 (and exposes Alpha transparency in NDI Key/Fill mode).</td>
        </tr>
        <tr>
          <td><kbd>F4</kbd></td>
          <td><strong>Clear Foreground Video</strong> only — stops Layer 3 playback immediately.</td>
        </tr>
        <tr>
          <td><kbd>Ctrl</kbd>+<kbd>K</kbd> / <kbd>Cmd</kbd>+<kbd>K</kbd></td>
          <td>Open or close the <strong>Quick Jump</strong> library search overlay.</td>
        </tr>
        <tr>
          <td><kbd>F</kbd> (in Output Window)</td>
          <td>Toggle fullscreen mode inside the Audience or Stage window.</td>
        </tr>
      </tbody>
    </table>

    <h2>Troubleshooting Quick Reference</h2>
    <table>
      <thead>
        <tr>
          <th style="width:32%">Symptom</th>
          <th style="width:68%">Solution</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>macOS says &ldquo;DullPresenter is damaged and can&rsquo;t be opened&rdquo;</strong></td>
          <td>This is macOS Gatekeeper quarantining an ad-hoc signed browser download. Drag the app to <strong>Applications</strong>, open <strong>Terminal</strong>, and run <code>xattr -cr /Applications/DullPresenter.app</code>.</td>
        </tr>
        <tr>
          <td><strong>Audience opens windowed or on the wrong screen</strong></td>
          <td>Verify your OS display mode is set to <strong>Extend</strong> (not Duplicate/Mirror), open <strong>Settings → Detect Displays</strong>, pick your projector under <em>Audience Projector Screen</em>, ensure <strong>Cover Display</strong> is selected, and click <strong>Enable / Focus</strong>.</td>
        </tr>
        <tr>
          <td><strong>NDI says &ldquo;NDI Runtime Not Found&rdquo;</strong></td>
          <td>Install free <strong>NDI Tools</strong> from <code>ndi.video/tools</code>, restart DullPresenter (Desktop app required — web browsers cannot send native NDI), and click the Refresh icon in the NDI panel.</td>
        </tr>
        <tr>
          <td><strong>Foreground video plays silently or out of the wrong speakers</strong></td>
          <td>Open <strong>Settings → Video Audio Output Routing</strong>, select your sound desk / USB interface / HDMI output, and click <strong>Test Sound</strong> to verify sound reaches the mixer.</td>
        </tr>
        <tr>
          <td><strong>Presenter view feels cluttered or Stage Display isn&rsquo;t used</strong></td>
          <td>Click the <strong>Minimise</strong> or <strong>Hide</strong> icons on the Stage Display header inside the Right Control Deck, or click your <strong>Profile</strong> pill in the Top Bar to pick a preset (such as <em>Clean Projection</em>) or drag panel borders to customise your layout.</td>
        </tr>
        <tr>
          <td><strong>Update check says offline / cannot connect</strong></td>
          <td>DullPresenter continues working 100% offline. Re-check once connected to Wi-Fi/Ethernet, or click <strong>View GitHub Releases</strong> inside the Updates modal to download manually.</td>
        </tr>
      </tbody>
    </table>
  </section>

</body>
</html>`;
}

module.exports = { buildManualHtml };
