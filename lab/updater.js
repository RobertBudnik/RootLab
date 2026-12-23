'use strict';
// Update from the app itself: the latest GitHub release, a .zip file with RootLab.app,
// a SHA-256 checksum from GitHub, and the app is replaced only after it closes.
// A file downloaded by the app (and not by a browser) does not get the quarantine mark,
// so the new version opens without “Open Anyway” in System Settings.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');
const { promisify } = require('util');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');

const run = promisify(execFile);
// Through Chromium, which knows the proxy and the certificates set in macOS.
const get = (url, opts) => net.fetch(url, { cache: 'no-store', credentials: 'omit', ...opts });
const REPO = 'RobertBudnik/RootLab';
// GitHub's number of the repository. It stays the same when the repository gets a new name; the name
// does not, and a renamed repository once left every installed copy without the “Update” button.
const REPO_ID = 1494493701;
const APP_ID = 'pl.rootlab.app';
// ROOTLAB_RELEASES_URL replaces the source only for tests (a local server with a release).
const FEED = process.env.ROOTLAB_RELEASES_URL || `https://api.github.com/repositories/${REPO_ID}/releases/latest`;
const downloadOk = (url) => (process.env.ROOTLAB_RELEASES_URL
  ? new URL(url).origin === new URL(FEED).origin
  : releaseFile(url));
// A release file of any repository of the same owner, so that a new name is not a problem.
// No % in the address: %2e%2e also means “..” and could lead to another owner.
const releaseFile = (url) => new RegExp(`^https://github\\.com/${REPO.split('/')[0]}/[\\w.-]+/releases/download/[\\w./-]+$`).test(url) && !url.includes('..');

const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

// …/RootLab.app/Contents/MacOS/RootLab → …/RootLab.app
const bundlePath = () => path.resolve(path.dirname(app.getPath('exe')), '..', '..');

// Only an app installed in a writable folder can be replaced. Not one in a .dmg image
// (/Volumes) and not a copy that macOS runs from a hidden folder (App Translocation).
function installable() {
  if (!app.isPackaged || process.platform !== 'darwin') return false;
  const b = bundlePath();
  if (!b.endsWith('.app') || b.startsWith('/Volumes/') || b.includes('/AppTranslocation/')) return false;
  try {
    fs.accessSync(path.dirname(b), fs.constants.W_OK);
    fs.accessSync(b, fs.constants.W_OK);
    return true;
  } catch { return false; }
}

let latest = null; // { version, url, sha256, size } of the .zip file from the latest release
let ready = null; // { app, dir, version } the new version, downloaded and checked
let relaunch = false;

async function check() {
  const res = await get(FEED, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) return null;
  const rel = await res.json();
  const version = String(rel.tag_name).replace(/^v/, '');
  if (!newer(version, app.getVersion())) return null;
  const zip = (rel.assets || []).find((a) => a.name === `RootLab-${version}-arm64-mac.zip`);
  latest = zip && /^sha256:[0-9a-f]{64}$/.test(zip.digest || '') && downloadOk(zip.browser_download_url)
    ? { version, url: zip.browser_download_url, sha256: zip.digest.slice(7), size: zip.size }
    : null;
  return { version, url: rel.html_url, install: Boolean(latest) && installable(), ready: ready?.version === version };
}

const plist = async (appDir, key) => (await run('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', path.join(appDir, 'Contents', 'Info.plist')])).stdout.trim();

// The new version waits here for the app to close, which can take days. macOS removes old files from
// the temporary folder, also from inside an app, so it is not kept there.
const stageDir = () => path.join(app.getPath('userData'), 'updates');

let job = null;
const download = (onProgress) => (job ||= fetchUpdate(onProgress).finally(() => { job = null; }));

// Downloads the .zip, checks the checksum, unpacks it and checks that it contains the right version of RootLab.
async function fetchUpdate(onProgress) {
  if (ready && ready.version === latest?.version) return ready.version;
  if (!latest || !installable()) throw new Error('update-unavailable');
  const { version, url, sha256, size } = latest;
  const stage = stageDir();
  fs.mkdirSync(stage, { recursive: true });
  for (const name of fs.readdirSync(stage)) { // left after a crash
    if (path.join(stage, name) !== ready?.dir) fs.rmSync(path.join(stage, name), { recursive: true, force: true });
  }
  const dir = fs.mkdtempSync(path.join(stage, 'rootlab-update-'));
  try {
    const zipFile = path.join(dir, 'RootLab.zip');
    const res = await get(url, { signal: AbortSignal.timeout(15 * 60 * 1000) });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || size || 0;
    const hash = crypto.createHash('sha256');
    let got = 0, shown = -1;
    const meter = new Transform({
      transform(chunk, _enc, cb) {
        hash.update(chunk);
        got += chunk.length;
        const pct = total ? Math.min(100, Math.floor((got / total) * 100)) : 0;
        if (pct !== shown) { shown = pct; onProgress(pct); }
        cb(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(res.body), meter, fs.createWriteStream(zipFile));
    if (hash.digest('hex') !== sha256) throw new Error('checksum');

    const out = path.join(dir, 'app');
    await run('/usr/bin/ditto', ['-x', '-k', zipFile, out]);
    fs.rmSync(zipFile);
    const newApp = path.join(out, 'RootLab.app');
    if (await plist(newApp, 'CFBundleIdentifier') !== APP_ID) throw new Error('bundle-id');
    if (await plist(newApp, 'CFBundleShortVersionString') !== version) throw new Error('bundle-version');
    await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', newApp]);

    if (ready) fs.rmSync(ready.dir, { recursive: true, force: true });
    ready = { app: newApp, dir, version };
    return version;
  } catch (err) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}

// A separate process replaces the app when RootLab has closed. If something goes wrong,
// the old version comes back. The new one is checked again just before the swap; if a file is missing
// or changed, the old version stays. It also stays when someone has opened it again in the meantime,
// because a running app must not lose its files. The arguments are passed separately, so paths with spaces are safe.
const SWAP = `
pid=$1 app=$2 new=$3 dir=$4 relaunch=$5
for _ in $(seq 1 600); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
old="$dir/RootLab-old.app"
if /usr/bin/codesign --verify --deep --strict "$new" && ! pgrep -qf -- "$app/Contents/MacOS/" && mv "$app" "$old"; then
  if mv "$new" "$app"; then rm -rf "$old"; else mv "$old" "$app"; fi
fi
[ "$relaunch" = 1 ] && open "$app"
rm -rf "$dir"
`;

app.on('quit', () => {
  if (!ready || !fs.existsSync(ready.app)) return;
  spawn('/bin/bash', ['-c', SWAP, 'rootlab-update', String(process.pid), bundlePath(), ready.app, ready.dir, relaunch ? '1' : '0'],
    { detached: true, stdio: 'ignore' }).unref();
});

// Closes RootLab (with the usual question about the lab) and opens the new version.
function restart() {
  if (!ready) return false;
  relaunch = true;
  app.quit();
  return true;
}

// The user cancelled closing: the update is installed at the next exit, without a restart.
const cancelRestart = () => { relaunch = false; };

module.exports = { check, download, restart, cancelRestart, newer, SWAP, releaseFile };
