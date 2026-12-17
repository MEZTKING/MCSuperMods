// B1471 spike: WebRTC in Electron with no ICE servers. Loopback only.
// Modes (env SPIKE_MODE): one | windows | instance (SPIKE_ROLE host|guest, SPIKE_DIR shared dir)
// | switch (one, with the mDNS feature disabled).
const { app, BrowserWindow, ipcMain, protocol, session } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const MODE = process.env.SPIKE_MODE ?? 'one';
const ROLE = process.env.SPIKE_ROLE ?? 'host';
const DIR = process.env.SPIKE_DIR ?? path.join(__dirname, 'sig');
const OUT = process.env.SPIKE_OUT ?? path.join(__dirname, `out-${MODE}-${ROLE}.json`);
if (process.env.SPIKE_SWITCH) app.commandLine.appendSwitch('disable-features', process.env.SPIKE_SWITCH);
app.commandLine.appendSwitch('enable-logging');

protocol.registerSchemesAsPrivileged([
  { scheme: 'msm-app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } },
]);

const CSP =
  "default-src 'self'; script-src 'self'; worker-src 'self' blob:; connect-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'";
const permissionLog = [];

function serve() {
  protocol.handle('msm-app', async (request) => {
    const url = new URL(request.url);
    const file = path.join(__dirname, url.pathname === '/' ? 'page.html' : url.pathname.slice(1));
    const body = fs.readFileSync(file);
    const type = file.endsWith('.html') ? 'text/html' : 'text/javascript';
    return new Response(body, { headers: { 'content-type': type, 'content-security-policy': CSP } });
  });
  // As the app: answer every permission request and check, refusing all (media included).
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    permissionLog.push(`request ${permission}`);
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission) => {
    permissionLog.push(`check ${permission}`);
    return false;
  });
}

const windows = new Map();
function makeWindow(name) {
  const win = new BrowserWindow({
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true },
  });
  windows.set(name, win);
  win.webContents.on('console-message', (_e, _l, message) => console.log(`[${name}] ${message}`));
  win.loadURL(`msm-app://app/?mode=${MODE}&name=${name}&role=${ROLE}&only=${process.env.SPIKE_ONLY ?? ''}`);
  return win;
}

const results = {};
let pending = 0;
ipcMain.on('signal', (event, to, message) => {
  if (MODE === 'instance') {
    fs.mkdirSync(DIR, { recursive: true });
    const file = path.join(DIR, `${to}-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(message));
    fs.renameSync(`${file}.tmp`, file);
  } else {
    windows.get(to)?.webContents.send('signal', message);
  }
});
if (MODE === 'instance') {
  setInterval(() => {
    if (!fs.existsSync(DIR)) return;
    for (const f of fs.readdirSync(DIR).sort()) {
      if (!f.startsWith(`${ROLE}-`) || !f.endsWith('.json')) continue;
      const file = path.join(DIR, f);
      const message = JSON.parse(fs.readFileSync(file, 'utf8'));
      fs.unlinkSync(file);
      windows.get(ROLE)?.webContents.send('signal', message);
    }
  }, 20);
}
ipcMain.on('done', (event, name, result) => {
  results[name] = result;
  pending--;
  if (pending === 0) {
    results.permissionLog = [...new Set(permissionLog)];
    results.electron = process.versions.electron;
    results.chrome = process.versions.chrome;
    fs.writeFileSync(OUT, `${JSON.stringify(results, null, 2)}\n`);
    setTimeout(() => app.quit(), 200);
  }
});

app.whenReady().then(() => {
  serve();
  if (MODE === 'windows') {
    pending = 2;
    makeWindow('host');
    makeWindow('guest');
  } else if (MODE === 'instance') {
    pending = 1;
    makeWindow(ROLE);
  } else {
    pending = 1;
    makeWindow('one');
  }
  setTimeout(() => {
    results.timeout = true;
    fs.writeFileSync(OUT, `${JSON.stringify(results, null, 2)}\n`);
    app.exit(2);
  }, 240_000);
});
