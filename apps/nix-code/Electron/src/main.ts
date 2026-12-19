import { app, BrowserWindow, ipcMain, Menu, nativeTheme, protocol, session } from 'electron';
import type { IpcMainInvokeEvent } from 'electron';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { release } from 'node:os';
import { CompanionChat } from './chat.js';

const origin = 'nix-amber://shell';
const entry = origin + '/index.html';
const assets = join(__dirname, 'ui');
const types = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.mjs', 'text/javascript; charset=utf-8'],
  ['.svg', 'image/svg+xml'], ['.ttf', 'font/ttf'],
]);
const pagePolicy = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; " +
  "connect-src 'none'; frame-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'";
type Mode = 'amber' | 'ai';

protocol.registerSchemesAsPrivileged([{ scheme: 'nix-amber', privileges: { standard: true, secure: true } }]);

const materialArgument = process.argv.find(argument => argument.startsWith('--amber-material='))?.split('=')[1];
const material = process.platform === 'win32' && Number(release().split('.')[2]) >= 22621
  && (materialArgument === 'mica' || materialArgument === 'acrylic') ? materialArgument : 'none';
if (process.env.NIX_ELECTRON_PROFILE) {
  app.setPath('userData', process.env.NIX_ELECTRON_PROFILE);
} else if (process.windowsStore) {
  app.setPath('userData', join(app.getPath('appData'), 'NIX Amber'));
} else {
  app.setPath('userData', join(app.getPath('appData'), 'NIX Amber Electron Experiment'));
}

function overlay(mode: Mode) {
  return { color: '#00000000', symbolColor: mode === 'ai' ? '#F2EAFB' : '#EEE4D8', height: 36 };
}

function trusted(event: IpcMainInvokeEvent, window: BrowserWindow): boolean {
  const frame = event.senderFrame;
  return event.sender === window.webContents && frame !== null && frame === event.sender.mainFrame && frame.url === entry;
}

async function prepareAssets() {
  const entries = await readdir(assets, { recursive: true, withFileTypes: true });
  const files = new Map<string, string>();
  for (const item of entries) {
    const path = join(item.parentPath, item.name);
    if (item.isFile() && types.has(extname(path))) {
      files.set('/' + relative(assets, path).split(sep).map(encodeURIComponent).join('/'), path);
    }
  }
  protocol.handle('nix-amber', async request => {
    const url = new URL(request.url);
    const path = request.method === 'GET' && url.host === 'shell' && !url.username && !url.password
      && !url.search ? files.get(url.pathname) : undefined;
    if (!path) return new Response(null, { status: 404 });
    const body = new Uint8Array(await readFile(path));
    return new Response(body, { headers: {
      'Content-Type': types.get(extname(path))!,
      'Content-Security-Policy': pagePolicy,
      'X-Content-Type-Options': 'nosniff',
    }});
  });
}

async function createShell() {
  nativeTheme.themeSource = 'dark';
  Menu.setApplicationMenu(null);
  const webSession = session.defaultSession;
  webSession.setPermissionCheckHandler(() => false);
  webSession.setPermissionRequestHandler((_contents, _permission, reply) => reply(false));
  webSession.on('will-download', event => event.preventDefault());
  webSession.webRequest.onBeforeRequest((details, reply) => reply({ cancel: !details.url.startsWith(origin + '/') }));
  await prepareAssets();
  const showTools = process.argv.includes('--amber-benchmark');
  const window = new BrowserWindow({
    title: 'Nix & Amber',
    icon: join(__dirname, 'Nix.ico'),
    width: 1120, height: 660, minWidth: 420, minHeight: 350,
    backgroundColor: material === 'none' ? '#25201C' : '#00000000',
    backgroundMaterial: material,
    titleBarStyle: 'hidden',
    titleBarOverlay: overlay('amber'),
    webPreferences: {
      preload: join(__dirname, 'preload.js'), contextIsolation: true,
      sandbox: true, nodeIntegration: false, webSecurity: true,
      devTools: false, webviewTag: false,
      additionalArguments: ['--nix-material=' + material, ...(showTools ? ['--nix-benchmark'] : [])],
    },
  });
  const view = window.webContents;
  const chat = new CompanionChat(app.getPath('userData'));
  view.setWindowOpenHandler(() => ({ action: 'deny' }));
  view.on('will-navigate', event => event.preventDefault());
  view.on('will-redirect', event => event.preventDefault());
  view.on('will-attach-webview', event => event.preventDefault());

  ipcMain.handle('amber:overlay', (event, ...args: unknown[]) => {
    if (!trusted(event, window) || args.length !== 1 || (args[0] !== 'amber' && args[0] !== 'ai')) return false;
    window.setTitleBarOverlay(overlay(args[0]));
    return true;
  });
  ipcMain.handle('amber:close', (event, ...args: unknown[]) => {
    if (!trusted(event, window) || args.length !== 0) return false;
    window.close();
    return true;
  });
  ipcMain.handle('amber:chat-status', (event, ...args: unknown[]) =>
    trusted(event, window) && args.length === 0 ? chat.status() : null);
  ipcMain.handle('amber:chat-choose', (event, ...args: unknown[]) =>
    trusted(event, window) && args.length === 1 ? chat.choose(window, args[0]) : null);
  ipcMain.handle('amber:chat-select', (event, ...args: unknown[]) =>
    trusted(event, window) && args.length === 1 ? chat.select(args[0]) : null);
  ipcMain.handle('amber:chat-gemini-key', (event, ...args: unknown[]) =>
    trusted(event, window) && args.length === 1 ? chat.configureGemini(args[0]) : null);
  ipcMain.handle('amber:chat-nix-cloud', (event, ...args: unknown[]) =>
    trusted(event, window) && args.length === 1 ? chat.configureNixCloud(args[0]) : null);
  ipcMain.handle('amber:chat-send', (event, ...args: unknown[]) =>
    trusted(event, window) && args.length === 3
      ? chat.send(args[0], args[1], args[2], progress => {
        if (!view.isDestroyed()) view.send('amber:chat-progress', progress);
      }) : { kind: 'error', text: 'Pedido de conversa inválido.' });
  ipcMain.handle('amber:chat-cancel', (event, ...args: unknown[]) => {
    if (trusted(event, window) && args.length === 0) chat.cancel();
  });
  ipcMain.handle('amber:hardware', (event, ...args: unknown[]) =>
    trusted(event, window) && args.length <= 1 ? chat.hardware(args[0] === true) : null);
  ipcMain.handle('amber:download-model', (event, ...args: unknown[]) =>
    trusted(event, window) && args.length === 1
      ? chat.downloadRecommended(args[0], progress => {
        if (!view.isDestroyed()) view.send('amber:download-progress', progress);
      })
      : Promise.reject(new Error('Pedido de download inválido.')));
  ipcMain.handle('amber:download-cancel', (event, ...args: unknown[]) => {
    if (trusted(event, window) && args.length === 0) chat.cancelDownload();
  });
  ipcMain.handle('amber:delete-model', (event, ...args: unknown[]) =>
    trusted(event, window) && args.length === 1
      ? chat.deleteDownloadedModel(args[0])
      : Promise.reject(new Error('Pedido de remoção inválido.')));
  ipcMain.handle('amber:open-nix-code', (event, ...args: unknown[]) => {
    if (!trusted(event, window) || args.length !== 0) return false;
    const candidates = [
      resolve(dirname(process.execPath), '..', 'code', 'NIX Code.exe'),
      resolve(dirname(process.execPath), 'NIX Code.exe'),
    ];
    const target = candidates.find(candidate => existsSync(candidate));
    if (!target) return false;
    const child = spawn(target, [], { detached: true, stdio: 'ignore', windowsHide: false });
    child.unref();
    return true;
  });
  window.on('closed', () => {
    chat.close();
    ipcMain.removeHandler('amber:overlay');
    ipcMain.removeHandler('amber:close');
    ipcMain.removeHandler('amber:open-nix-code');
    ipcMain.removeHandler('amber:hardware');
    ipcMain.removeHandler('amber:download-model');
    ipcMain.removeHandler('amber:download-cancel');
    ipcMain.removeHandler('amber:delete-model');
    for (const channel of ['status', 'choose', 'select', 'gemini-key', 'nix-cloud', 'send', 'cancel'])
      ipcMain.removeHandler('amber:chat-' + channel);
  });
  await window.loadURL(entry);
  const diagnostics = process.env.NIX_ELECTRON_GPU_REPORT;
  if (diagnostics) {
    const data = { requestedMaterial: material, versions: process.versions,
      features: app.getGPUFeatureStatus(), hardware: await app.getGPUInfo('basic') };
    await writeFile(diagnostics, JSON.stringify(data, null, 2), 'utf8');
  }
}

void app.whenReady().then(createShell).catch(error => {
  console.error(error);
  app.exit(1);
});
app.on('window-all-closed', () => app.quit());
