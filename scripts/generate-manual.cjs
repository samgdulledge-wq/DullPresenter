const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const electronBinary = require('electron');

const ROOT = path.resolve(__dirname, '..');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');

if (!fs.existsSync(DIST_INDEX)) {
  console.error('dist/index.html not found. Run "npm run build" before "npm run docs:manual".');
  process.exit(1);
}

const workerScript = path.join(__dirname, 'manual-electron-worker.cjs');
const result = spawnSync(electronBinary, [workerScript], {
  cwd: ROOT,
  stdio: 'inherit',
  env: {
    ...process.env,
    ELECTRON_DISABLE_SECURITY_WARNINGS: 'true',
  },
});

if (result.error) {
  console.error('Failed to launch Electron for manual generation:', result.error);
  process.exit(1);
}

process.exit(result.status ?? 0);
