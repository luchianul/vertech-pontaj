// VerTech Pontaj pentru Windows: o fereastră care deschide aplicația web.
// Orice modificare publicată pe GitHub Pages apare imediat și aici.
const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const APP_URL = 'https://luchianul.github.io/vertech-pontaj/';
const N = require('./package.json').buildNumber || 0;
let win = null;

function tokenFrom(argv) {
  const a = (argv || []).find(x => String(x).startsWith('vertechpontaj://'));
  if (!a) return null;
  const m = String(a).match(/[?&]u=([^&#]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}
const urlFor = tok => APP_URL + (tok ? '?u=' + encodeURIComponent(tok) : '');

if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  app.setAsDefaultProtocolClient('vertechpontaj');
  app.setAppUserModelId('be.vertech.pontaj');
  app.on('second-instance', (e, argv) => {
    if (!win) return;
    const t = tokenFrom(argv);
    if (t) win.loadURL(urlFor(t));
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
  });
  app.whenReady().then(() => {
    win = new BrowserWindow({ width: 1280, height: 860, title: 'VerTech Pontaj', autoHideMenuBar: true, backgroundColor: '#F2F4F5', icon: path.join(__dirname, 'icon.png') });
    win.webContents.setUserAgent(win.webContents.getUserAgent() + ' VerTechPontajEXE/' + N);
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith(APP_URL)) return { action: 'allow' };
      shell.openExternal(url); return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
      if (!url.startsWith(APP_URL)) { e.preventDefault(); shell.openExternal(url); }
    });
    win.loadURL(urlFor(tokenFrom(process.argv)));
  });
  app.on('window-all-closed', () => app.quit());
}
