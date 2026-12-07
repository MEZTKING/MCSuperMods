// B1030 S27: runs the bundled worker from a blob: URL in a hidden window (B574's pattern) and prints the result.
//   electron electron-main.mjs <worker bundle> <input json>
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
const [bundle, input] = process.argv.slice(-2);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true } });
  await win.loadURL('data:text/html,<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; worker-src \'self\' blob:; script-src \'self\' \'unsafe-inline\'">');
  const src = fs.readFileSync(bundle, 'utf8');
  const data = fs.readFileSync(input, 'utf8');
  const res = await win.webContents.executeJavaScript(`new Promise((ok, no) => { const w = new Worker(URL.createObjectURL(new Blob([${JSON.stringify(src)}], { type: 'text/javascript' }))); w.onerror = (e) => no(String(e.message)); w.onmessage = (e) => ok(e.data); w.postMessage(${data}); })`);
  console.log(`RESULT ${JSON.stringify({ electron: process.versions.electron, chrome: process.versions.chrome, ...res })}`);
  app.quit();
});
