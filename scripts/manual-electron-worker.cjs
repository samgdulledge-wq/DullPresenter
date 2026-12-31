const fs = require('node:fs');
const fsp = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');
const { strToU8, zipSync } = require('fflate');
const { buildManualHtml } = require('./manual-content.cjs');
const pkg = require('../package.json');

const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const SCREENSHOTS_DIR = path.join(ROOT, 'docs', 'manual', 'screenshots');
const MANUAL_HTML_PATH = path.join(ROOT, 'docs', 'manual', 'manual.html');
const MANUAL_PDF_PATH = path.join(ROOT, 'docs', 'DullPresenter-User-Manual.pdf');
const PUBLIC_MANUAL_DIR = path.join(ROOT, 'public', 'manual');
const PUBLIC_MANUAL_HTML_PATH = path.join(PUBLIC_MANUAL_DIR, 'manual.html');
const PUBLIC_MANUAL_PDF_PATH = path.join(PUBLIC_MANUAL_DIR, 'DullPresenter-User-Manual.pdf');

// Isolate Electron userData so screenshot capture never touches a real user's church library
const tempProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'dp-manual-profile-'));
app.setPath('userData', tempProfile);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.on('window-all-closed', (e) => e.preventDefault());

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
};

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      let filePath = path.resolve(DIST_DIR, rel);
      if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createSamplePptxBase64() {
  const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldIdLst>
    <p:sldId id="256" r:id="rId1"/>
    <p:sldId id="257" r:id="rId2"/>
    <p:sldId id="258" r:id="rId3"/>
  </p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
</p:presentation>`;

  const presentationRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
</Relationships>`;

  const themeXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="GraceTheme">
  <a:themeElements>
    <a:clrScheme name="GraceColors">
      <a:dk1><a:srgbClr val="0B1224"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E293B"/></a:dk2>
      <a:lt2><a:srgbClr val="CBD5E1"/></a:lt2>
      <a:accent1><a:srgbClr val="F59E0B"/></a:accent1>
      <a:accent2><a:srgbClr val="38BDF8"/></a:accent2>
    </a:clrScheme>
  </a:themeElements>
</a:theme>`;

  const slide1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg>
      <p:bgPr>
        <a:gradFill>
          <a:gsLst>
            <a:gs pos="0"><a:srgbClr val="0B1224"/></a:gs>
            <a:gs pos="55000"><a:srgbClr val="172554"/></a:gs>
            <a:gs pos="100000"><a:srgbClr val="0F172A"/></a:gs>
          </a:gsLst>
          <a:lin ang="2700000"/>
        </a:gradFill>
      </p:bgPr>
    </p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="10" name="AccentBar"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="914400" y="700000"/><a:ext cx="1400000" cy="80000"/></a:xfrm>
          <a:prstGeom prst="roundRect"/>
          <a:solidFill><a:schemeClr val="accent1"/></a:solidFill>
        </p:spPr>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="914400" y="900000"/><a:ext cx="10363200" cy="1100000"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p>
            <a:pPr algn="l"/>
            <a:r><a:rPr sz="4800" b="1"><a:solidFill><a:schemeClr val="lt1"/></a:solidFill></a:rPr><a:t>Hope in Action</a:t></a:r>
          </a:p>
          <a:p>
            <a:pPr algn="l"/>
            <a:r><a:rPr sz="2400"><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></a:rPr><a:t>Romans 15:13  •  Sunday Message</a:t></a:r>
          </a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Points"/><p:cNvSpPr/><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="914400" y="2500000"/><a:ext cx="10200000" cy="3400000"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p>
            <a:pPr lvl="0"><a:buChar char="•"/></a:pPr>
            <a:r><a:rPr sz="3000" b="1"><a:solidFill><a:srgbClr val="F8FAFC"/></a:solidFill></a:rPr><a:t>Anchored in Scripture &amp; Prayer</a:t></a:r>
          </a:p>
          <a:p>
            <a:pPr lvl="0"><a:buChar char="•"/></a:pPr>
            <a:r><a:rPr sz="3000" b="1"><a:solidFill><a:srgbClr val="E0F2FE"/></a:solidFill></a:rPr><a:t>Serving Our Neighbours with Joy</a:t></a:r>
          </a:p>
          <a:p>
            <a:pPr lvl="0"><a:buChar char="•"/></a:pPr>
            <a:r><a:rPr sz="3000" b="1"><a:solidFill><a:srgbClr val="FEF3C7"/></a:solidFill></a:rPr><a:t>Walking Together in Everyday Grace</a:t></a:r>
          </a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:transition spd="med"><p:push dir="l"/></p:transition>
  <p:timing>
    <p:tnLst>
      <p:par>
        <p:cTn id="1" dur="indefinite" nodeType="tmRoot">
          <p:childTnLst>
            <p:seq concurrent="1" nextAc="seek">
              <p:cTn id="2" dur="indefinite" nodeType="mainSeq">
                <p:childTnLst>
                  <p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="5" presetID="2" presetClass="entr" presetSubtype="4" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:anim><p:cBhvr><p:cTn id="6" dur="450"/><p:tgtEl><p:spTgt spid="3"><p:txEl><p:pRg st="0" end="0"/></p:txEl></p:spTgt></p:tgtEl></p:cBhvr></p:anim></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>
                  <p:par><p:cTn id="10" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="11" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="12" presetID="2" presetClass="entr" presetSubtype="4" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:anim><p:cBhvr><p:cTn id="13" dur="450"/><p:tgtEl><p:spTgt spid="3"><p:txEl><p:pRg st="1" end="1"/></p:txEl></p:spTgt></p:tgtEl></p:cBhvr></p:anim></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>
                  <p:par><p:cTn id="20" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="21" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="22" presetID="2" presetClass="entr" presetSubtype="4" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:anim><p:cBhvr><p:cTn id="23" dur="450"/><p:tgtEl><p:spTgt spid="3"><p:txEl><p:pRg st="2" end="2"/></p:txEl></p:spTgt></p:tgtEl></p:cBhvr></p:anim></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>
                </p:childTnLst>
              </p:cTn>
            </p:seq>
          </p:childTnLst>
        </p:cTn>
      </p:par>
    </p:tnLst>
  </p:timing>
</p:sld>`;

  const slide1Rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdNotes1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide1.xml"/>
</Relationships>`;

  const notesSlide1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
         xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p><a:r><a:t>Pause after bullet 2 to share the Community Food Bank update and invite volunteers to sign up at the Welcome Desk after the service.</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:notes>`;

  const slide2Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg>
      <p:bgPr>
        <a:gradFill>
          <a:gsLst>
            <a:gs pos="0"><a:srgbClr val="1C1917"/></a:gs>
            <a:gs pos="100000"><a:srgbClr val="78350F"/></a:gs>
          </a:gsLst>
          <a:lin ang="5400000"/>
        </a:gradFill>
      </p:bgPr>
    </p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="10" name="Heading"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="914400" y="1600000"/><a:ext cx="10363200" cy="1400000"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="4600" b="1"><a:solidFill><a:srgbClr val="FEF3C7"/></a:solidFill></a:rPr><a:t>Community Outreach Week</a:t></a:r></a:p>
          <a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="2800"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:rPr><a:t>Saturday 9:00 AM  •  Meet in the Main Hall</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:transition spd="med"><p:wipe dir="r"/></p:transition>
</p:sld>`;

  const slide3Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg>
      <p:bgPr>
        <a:gradFill>
          <a:gsLst>
            <a:gs pos="0"><a:srgbClr val="1E1B4B"/></a:gs>
            <a:gs pos="100000"><a:srgbClr val="312E81"/></a:gs>
          </a:gsLst>
          <a:lin ang="5400000"/>
        </a:gradFill>
      </p:bgPr>
    </p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="11" name="Closing"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="914400" y="2300000"/><a:ext cx="10363200" cy="1800000"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="4800" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:rPr><a:t>Closing Prayer &amp; Benediction</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:transition spd="med"><p:fade/></p:transition>
</p:sld>`;

  const zipped = zipSync({
    'ppt/presentation.xml': strToU8(presentationXml),
    'ppt/_rels/presentation.xml.rels': strToU8(presentationRels),
    'ppt/theme/theme1.xml': strToU8(themeXml),
    'ppt/slides/slide1.xml': strToU8(slide1Xml),
    'ppt/slides/_rels/slide1.xml.rels': strToU8(slide1Rels),
    'ppt/notesSlides/notesSlide1.xml': strToU8(notesSlide1Xml),
    'ppt/slides/slide2.xml': strToU8(slide2Xml),
    'ppt/slides/slide3.xml': strToU8(slide3Xml),
  });

  return Buffer.from(zipped).toString('base64');
}

async function createCaptureWindow(url, width, height) {
  const win = new BrowserWindow({
    width,
    height,
    useContentSize: true,
    enableLargerThanScreen: true,
    show: false,
    frame: false,
    backgroundColor: '#09090b',
    webPreferences: {
      preload: path.join(__dirname, 'manual-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      offscreen: true,
      backgroundThrottling: false,
    },
  });
  win.setContentSize(width, height);
  win.webContents.setFrameRate(30);
  await win.loadURL(url);
  await sleep(1200);
  return win;
}

async function captureToFile(win, filename, cropRect = null) {
  await sleep(450);
  const img = cropRect ? await win.webContents.capturePage(cropRect) : await win.webContents.capturePage();
  const outPath = path.join(SCREENSHOTS_DIR, filename);
  await fsp.writeFile(outPath, img.toPNG());
  console.log(`Captured ${filename} (${img.getSize().width}x${img.getSize().height})`);
  return outPath;
}

async function captureModalToFile(win, filename) {
  await sleep(500);
  const rect = await win.webContents.executeJavaScript(`(() => {
    const overlay = document.querySelector('.fixed.inset-0');
    const dialog = overlay ? overlay.firstElementChild : null;
    if (!dialog) return null;
    const r = dialog.getBoundingClientRect();
    const padX = 48;
    const padY = 30;
    const x = Math.max(0, Math.round(r.left - padX));
    const y = Math.max(0, Math.round(r.top - padY));
    const right = Math.min(window.innerWidth, Math.round(r.right + padX));
    const bottom = Math.min(window.innerHeight, Math.round(r.bottom + padY));
    return { x, y, width: Math.max(300, right - x), height: Math.max(200, bottom - y) };
  })()`);
  return captureToFile(win, filename, rect);
}

async function clickButtonByText(win, textMatch, exact = false) {
  const ok = await win.webContents.executeJavaScript(`(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const match = buttons.find((b) => {
      const t = (b.textContent || '').replace(/\\s+/g, ' ').trim();
      return ${exact ? `t === ${JSON.stringify(textMatch)}` : `t.includes(${JSON.stringify(textMatch)})`};
    });
    if (!match) return false;
    match.click();
    return true;
  })()`);
  if (!ok) {
    console.warn(`Warning: button matching "${textMatch}" not found`);
  }
  await sleep(400);
  return ok;
}

async function clickButtonByTitle(win, titleSubstr) {
  const ok = await win.webContents.executeJavaScript(`(() => {
    const buttons = Array.from(document.querySelectorAll('button[title]'));
    const match = buttons.find((b) => (b.getAttribute('title') || '').includes(${JSON.stringify(titleSubstr)}));
    if (!match) return false;
    match.click();
    return true;
  })()`);
  if (!ok) {
    console.warn(`Warning: button with title "${titleSubstr}" not found`);
  }
  await sleep(450);
  return ok;
}

async function run() {
  await fsp.mkdir(SCREENSHOTS_DIR, { recursive: true });
  const { server, port } = await startStaticServer();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    console.log(`Serving built DullPresenter on ${baseUrl}`);

    const operatorWin = await createCaptureWindow(`${baseUrl}/?skipTutorial=1`, 1280, 800);
    const audienceWin = await createCaptureWindow(`${baseUrl}/?view=audience`, 1280, 720);
    const stageWin = await createCaptureWindow(`${baseUrl}/?view=stage`, 1280, 720);

    // Wait for IndexedDB seeding + BroadcastChannel initial heartbeat sync
    await sleep(1500);

    // Dismiss the "Keep Windowed (Dismiss)" prompt on Audience window so live projection is unobstructed
    await audienceWin.webContents.executeJavaScript(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find((b) =>
        /Keep Windowed|Dismiss/i.test(b.textContent || '')
      );
      if (btn) btn.click();
    })()`);
    await sleep(300);

    // 1. Keep the default ProPresenter-style Continuous Event View (Weekly Church Notices stacked
    // directly above Amazing Grace) and click Verse 1 Slide 1 LIVE!
    await operatorWin.webContents.executeJavaScript(`(() => {
      const cards = Array.from(document.querySelectorAll('main [role="button"], main div.cursor-pointer, main button'));
      const lyricCard = cards.find((b) => /Amazing grace, how sweet/i.test(b.textContent || ''));
      if (lyricCard) lyricCard.click();
    })()`);
    await sleep(900);

    // Start the Stage Timer (countdown) and send a clean Stage-Only Alert for rich screenshots
    await operatorWin.webContents.executeJavaScript(`(() => {
      const startBtn = Array.from(document.querySelectorAll('aside button')).find((b) => (b.textContent || '').trim() === 'Start');
      if (startBtn) startBtn.click();
      const input = document.querySelector('input[placeholder*="Wrap up"]');
      if (input) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'Worship team: repeat Chorus once more');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        const form = input.closest('form');
        if (form) form.requestSubmit();
      }
    })()`);
    await sleep(900);

    await captureToFile(operatorWin, '01-operator-overview.png');
    await captureToFile(audienceWin, '02-audience-output.png');
    await captureToFile(stageWin, '03-stage-display.png');

    // Switch Stage Display to "Main Screen + Next Visual" (mirror-both) and capture live mirror!
    await operatorWin.webContents.executeJavaScript(`(() => {
      const sel = document.querySelector('select[aria-label="Stage Display Layout"]');
      if (sel) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
        setter.call(sel, 'mirror-both');
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    })()`);
    await sleep(900);
    await captureToFile(stageWin, '03b-stage-mirror.png');

    // Switch Stage Display back to Classic for the PowerPoint Speaker Notes screenshot
    await operatorWin.webContents.executeJavaScript(`(() => {
      const sel = document.querySelector('select[aria-label="Stage Display Layout"]');
      if (sel) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
        setter.call(sel, 'classic');
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    })()`);
    await sleep(400);

    // Clear the Stage-Only Alert before PowerPoint screenshots
    await operatorWin.webContents.executeJavaScript(`(() => {
      const clearAlertBtn = Array.from(document.querySelectorAll('aside button')).find((b) => (b.textContent || '').trim() === 'Clear');
      if (clearAlertBtn) clearAlertBtn.click();
    })()`);
    await sleep(300);

    // 2. Reflow Editor screenshot
    await clickButtonByText(operatorWin, 'Reflow', true);
    await sleep(500);
    await captureToFile(operatorWin, '04-reflow-editor.png');

    // 3. Notice Visual Slide Editor screenshot (select a text element so handles & inspector show!)
    await clickButtonByText(operatorWin, 'Notices', true);
    await sleep(700);
    await operatorWin.webContents.executeJavaScript(`(() => {
      // Click first draggable element on the canvas to show bounding handles + text inspector
      const canvasText = Array.from(document.querySelectorAll('main div')).find(
        (d) => d.style && d.style.cursor === 'move' && (d.textContent || '').trim().length > 0
      );
      if (canvasText) {
        canvasText.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        canvasText.click();
      }
    })()`);
    await sleep(500);
    await captureToFile(operatorWin, '05-notice-editor.png');

    // 4. Lyric Theme Designer screenshot
    await clickButtonByText(operatorWin, 'Themes', true);
    await sleep(600);
    await captureToFile(operatorWin, '08-theme-designer.png');

    // 5. Return to Show mode & import our real synthesized .pptx file in Presentations tab
    await clickButtonByText(operatorWin, 'Show', true);
    await sleep(500);
    await clickButtonByText(operatorWin, 'Presentations (');
    await sleep(400);

    const pptxBase64 = createSamplePptxBase64();
    await operatorWin.webContents.executeJavaScript(`(() => {
      const b64 = ${JSON.stringify(pptxBase64)};
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], 'Sunday Sermon - Hope in Action.pptx', {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      });
      const input = document.querySelector('input[type="file"][accept*=".pptx"]');
      if (!input) return false;
      const dt = new DataTransfer();
      dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await sleep(1200);

    // Click Slide 1 card (div.cursor-pointer inside main) and advance 2 build steps!
    await operatorWin.webContents.executeJavaScript(`(() => {
      const cards = Array.from(document.querySelectorAll('main div.cursor-pointer'));
      const firstSlide = cards.find((d) => /Hope in Action|Slide 1/i.test(d.textContent || '')) || cards[0];
      if (firstSlide) firstSlide.click();
    })()`);
    await sleep(600);
    await clickButtonByTitle(operatorWin, 'Next build animation');
    await sleep(550);
    await clickButtonByTitle(operatorWin, 'Next build animation');
    await sleep(750);

    // Dismiss toast overlay if still visible before screenshot so Media Bin looks super clean
    await operatorWin.webContents.executeJavaScript(`(() => {
      const closeToasts = Array.from(document.querySelectorAll('.fixed.right-4.bottom-4 button'));
      closeToasts.forEach((b) => b.click());
    })()`);
    await sleep(250);

    await captureToFile(operatorWin, '06-presentations-pptx.png');
    await captureToFile(stageWin, '07-stage-speaker-notes.png');

    // Switch back to Songs tab so background modals sit over the main Show Mode view
    await clickButtonByText(operatorWin, 'Songs (');
    await sleep(400);

    // 6. Display Settings Modal screenshot (cropped tightly for crystal-clear print readability)
    await clickButtonByTitle(operatorWin, 'Display Placement');
    await sleep(650);
    await captureModalToFile(operatorWin, '09-display-settings.png');
    await operatorWin.webContents.executeJavaScript(`(() => {
      const backdrop = document.querySelector('.fixed.inset-0');
      if (backdrop) backdrop.click();
    })()`);
    await sleep(350);

    // 7. NDI Network Screens Modal screenshot
    await clickButtonByTitle(operatorWin, 'NDI Network Screens');
    await sleep(700);
    await captureModalToFile(operatorWin, '10-ndi-screens.png');
    await operatorWin.webContents.executeJavaScript(`(() => {
      const backdrop = document.querySelector('.fixed.inset-0');
      if (backdrop) backdrop.click();
    })()`);
    await sleep(350);

    // 8. Software Updates Modal screenshot
    await clickButtonByTitle(operatorWin, 'Check for DullPresenter updates');
    await sleep(800);
    await captureModalToFile(operatorWin, '11-updates-modal.png');
    await operatorWin.webContents.executeJavaScript(`(() => {
      const backdrop = document.querySelector('.fixed.inset-0');
      if (backdrop) backdrop.click();
    })()`);
    await sleep(350);

    // 9. Bug Reports & Feature Requests Modal screenshot (fill in realistic sample text)
    await clickButtonByTitle(operatorWin, 'Report a Bug');
    await sleep(600);
    await operatorWin.webContents.executeJavaScript(`(() => {
      const titleInput = document.querySelector('input[placeholder*="Slide transitions"]');
      if (titleInput) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(titleInput, 'Example: Notice loop interval resets after restart');
        titleInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      const descArea = document.querySelector('textarea[placeholder*="Describe what went wrong"]');
      if (descArea) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
        setter.call(descArea, 'Steps and details go here. DullPresenter automatically includes your OS, app version, and recent error logs.');
        descArea.dispatchEvent(new Event('input', { bubbles: true }));
      }
    })()`);
    await sleep(450);
    await captureModalToFile(operatorWin, '12-feedback-modal.png');
    await operatorWin.webContents.executeJavaScript(`(() => {
      const backdrop = document.querySelector('.fixed.inset-0');
      if (backdrop) backdrop.click();
    })()`);
    await sleep(350);

    // 10. Quick Jump Modal screenshot
    await clickButtonByTitle(operatorWin, 'Quick Jump');
    await sleep(500);
    await captureModalToFile(operatorWin, '13-quick-jump.png');
    await operatorWin.webContents.executeJavaScript(`(() => {
      const backdrop = document.querySelector('.fixed.inset-0');
      if (backdrop) backdrop.click();
    })()`);
    await sleep(350);

    // 11. User Profiles & Customisable Presenter View Modal screenshot
    await clickButtonByTitle(operatorWin, 'Active Profile:');
    await sleep(600);
    await captureModalToFile(operatorWin, '15-profiles-layout.png');
    await operatorWin.webContents.executeJavaScript(`(() => {
      const backdrop = document.querySelector('.fixed.inset-0');
      if (backdrop) backdrop.click();
    })()`);
    await sleep(350);

    // 12. Interactive Click-Through Tutorial screenshot (return to full Continuous Event View first!)
    await clickButtonByText(operatorWin, 'Back to Event:');
    await sleep(450);
    await clickButtonByTitle(operatorWin, 'Start Interactive Click-Through Tutorial');
    await sleep(450);
    await clickButtonByText(operatorWin, 'Start Tour');
    await sleep(300);
    await clickButtonByText(operatorWin, 'Next');
    await sleep(300);
    await clickButtonByText(operatorWin, 'Next');
    await sleep(550);
    await captureToFile(operatorWin, '14-tutorial.png');

    operatorWin.close();
    audienceWin.close();
    stageWin.close();

    // Build HTML manual (PDF print version + screen-friendly in-app version) and render PDF via Chromium
    console.log('Generating manual HTML and rendering PDF...');
    const html = buildManualHtml({
      version: pkg.version,
      screenshotsDir: SCREENSHOTS_DIR,
      screenMode: false,
    });
    const screenHtml = buildManualHtml({
      version: pkg.version,
      screenshotsDir: SCREENSHOTS_DIR,
      screenMode: true,
    });
    await fsp.mkdir(path.dirname(MANUAL_HTML_PATH), { recursive: true });
    await fsp.mkdir(PUBLIC_MANUAL_DIR, { recursive: true });
    await fsp.writeFile(MANUAL_HTML_PATH, html, 'utf8');
    await fsp.writeFile(PUBLIC_MANUAL_HTML_PATH, screenHtml, 'utf8');

    const pdfWin = new BrowserWindow({
      width: 1100,
      height: 1500,
      show: false,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        offscreen: true,
      },
    });

    await pdfWin.loadFile(MANUAL_HTML_PATH);
    await pdfWin.webContents.executeJavaScript(`Promise.all(
      Array.from(document.images).map((img) =>
        img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; })
      )
    )`);
    await sleep(500);

    const pdfData = await pdfWin.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });

    await fsp.writeFile(MANUAL_PDF_PATH, pdfData);
    await fsp.writeFile(PUBLIC_MANUAL_PDF_PATH, pdfData);
    pdfWin.close();

    const sizeMb = (pdfData.byteLength / (1024 * 1024)).toFixed(2);
    console.log(`Successfully generated ${MANUAL_PDF_PATH} & in-app manual (${sizeMb} MB)`);
  } finally {
    server.close();
    await fsp.rm(tempProfile, { recursive: true, force: true }).catch(() => {});
  }
}

app.whenReady().then(async () => {
  try {
    await run();
    app.exit(0);
  } catch (err) {
    console.error('Manual generation failed:', err);
    app.exit(1);
  }
});
