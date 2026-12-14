'use strict';
// Aktualizacja z samej aplikacji: najnowsze wydanie z GitHuba, plik .zip z RootLab.app,
// suma SHA-256 z GitHuba i podmiana aplikacji dopiero po zamknięciu programu.
// Plik pobrany przez aplikację (a nie przeglądarkę) nie dostaje znacznika kwarantanny,
// więc nowa wersja uruchamia się bez „Otwórz mimo to” w Ustawieniach systemowych.
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');
const { promisify } = require('util');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');

const run = promisify(execFile);
const REPO = 'RobertBudnik/try_hack_me_for_beginners';
const APP_ID = 'pl.rootlab.app';
// ROOTLAB_RELEASES_URL podmienia źródło tylko do testów (lokalny serwer z wydaniem).
const FEED = process.env.ROOTLAB_RELEASES_URL || `https://api.github.com/repos/${REPO}/releases/latest`;
const downloadOk = (url) => (process.env.ROOTLAB_RELEASES_URL
  ? new URL(url).origin === new URL(FEED).origin
  : url.startsWith(`https://github.com/${REPO}/releases/download/`));

const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

// …/RootLab.app/Contents/MacOS/RootLab → …/RootLab.app
const bundlePath = () => path.resolve(path.dirname(app.getPath('exe')), '..', '..');

// Podmienić da się tylko zainstalowaną aplikację w zapisywalnym folderze. Nie z obrazu .dmg
// (/Volumes) i nie z kopii, którą macOS uruchamia z ukrytego folderu (App Translocation).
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

let latest = null; // { version, url, sha256, size } pliku .zip najnowszego wydania
let ready = null; // { app, dir, version } pobrana i sprawdzona nowa wersja
let relaunch = false;

async function check() {
  const res = await fetch(FEED, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(5000) });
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

// Pobiera .zip, sprawdza sumę, rozpakowuje i sprawdza, czy w środku jest RootLab we właściwej wersji.
async function download(onProgress) {
  if (ready && ready.version === latest?.version) return ready.version;
  if (!latest || !installable()) throw new Error('update-unavailable');
  const { version, url, sha256, size } = latest;
  const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'rootlab-update-'));
  try {
    const zipFile = path.join(dir, 'RootLab.zip');
    const res = await fetch(url, { signal: AbortSignal.timeout(15 * 60 * 1000) });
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

// Podmianę robi osobny proces, gdy RootLab już się zamknie. Jeśli coś pójdzie nie tak,
// wraca stara wersja. Argumenty idą osobno, więc ścieżki ze spacjami są bezpieczne.
const SWAP = `
pid=$1 app=$2 new=$3 dir=$4 relaunch=$5
for _ in $(seq 1 600); do kill -0 "$pid" 2>/dev/null || break; sleep 0.1; done
old="$dir/RootLab-old.app"
if mv "$app" "$old"; then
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

// Zamyka RootLab (z tym samym pytaniem o lab co zwykle) i uruchamia nową wersję.
function restart() {
  if (!ready) return false;
  relaunch = true;
  app.quit();
  return true;
}

// Użytkownik anulował zamknięcie: aktualizacja zainstaluje się przy następnym wyjściu, bez ponownego uruchomienia.
const cancelRestart = () => { relaunch = false; };

module.exports = { check, download, restart, cancelRestart };
