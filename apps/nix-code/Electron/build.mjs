import { spawnSync } from 'node:child_process';
import { cp, mkdir, readFile, writeFile, readdir, rename } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = dirname(fileURLToPath(import.meta.url));
const shared = resolve(process.env.NIX_AMBER_SOURCE ?? join(project, '..'));
const dist = join(project, 'dist');

function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: project, stdio: 'inherit' });
  if (result.status !== 0) throw result.error ?? new Error('Falha ao executar ' + script);
}

run(join(project, 'node_modules/typescript/bin/tsc'), ['-p', 'tsconfig.json']);
const site = join(dist, 'ui');
await mkdir(site, { recursive: true });
for (const filename of ['index.html', 'amber.css']) {
  await cp(join(project, 'ui', filename), join(site, filename));
}
await cp(join(dist, 'renderer.mjs'), join(site, 'renderer.mjs'));

const assets = join(shared, 'Desktop', 'Amber');
for (const folder of ['icons', 'Fonts']) await cp(join(assets, folder), join(site, folder), { recursive: true });
const icons = (await readdir(join(assets, 'icons'))).filter(filename => /^[a-z0-9-]+\.svg$/.test(filename));
const iconRules = icons.map(filename => '[data-icon="' + filename.slice(0, -4) + '"]{--icon:url("./icons/' + filename + '")}').join('\n');
const tokens = JSON.parse(await readFile(join(assets, 'design-tokens.json'), 'utf8'));
for (const [selector, palette, fallback] of [[':root', tokens.palette, ['#1D1916', '#382E26', '#584837','#A38555','#FFE6B6','#3A2A18']],
  ['html[data-mode=ai]', tokens.aiPalette, ['#14121F', '#383047', '#494059','#9B7DBF','#EBD8FF','#2A1D3A']]]) {
  const colors = {
    ink: palette.text, muted: palette.muted, accent: palette.amber, surface: palette.surface,
    tint: palette.contentTint ?? fallback[0], compose: fallback[1], edge: fallback[2], avatar: fallback[3],
    brand: fallback[4], 'send-ink': fallback[5], glass: palette.flyout, cocoa: palette.cocoa,
    'side-top': palette.sidebarGradient[0], 'side-middle': palette.sidebarGradient[1],
    'side-bottom': palette.sidebarGradient[2], 'home-top': palette.homeGradient[0],
    'home-bottom': palette.homeGradient[1], 'user-message': palette.userMessage ?? '#493C31',
  };
  tokens[selector] = Object.entries(colors).map(([key,hex]) => '--' + key + ':' + hex + ';').join('');
}
await writeFile(join(site, 'tokens.css'), ':root{' + tokens[':root'] + '}\nhtml[data-mode=ai]{' + tokens['html[data-mode=ai]'] + '}\n' + iconRules + '\n');

const face = join(site, 'face');
run(join(shared, 'Face/build.mjs'), [face]);
const faceFile = join(face, 'face.mjs');
const faceImport = 'import { drawOrganicFaceFrame } from "./android/ui/NixOrganicFace.mjs";';
const faceCall = 'undefined, { fitToContainer: true });';
const desktopBridge = 'const bridge = window.chrome?.webview;';
const electronBridge = 'const bridge = { addEventListener: (...args) => document.addEventListener(...args), ' +
  'postMessage: data => document.dispatchEvent(new CustomEvent("nix-face-ready", { detail: data })) };';
let browserFace = await readFile(faceFile, 'utf8');

function adaptFace(source, replacements) {
  for (const [original, adapted] of replacements) {
    if (source.split(original).length !== 2) throw new Error('Adaptador Organic Face incompatível: ' + original);
    source = source.replace(original, adapted);
  }
  return source;
}

browserFace = adaptFace(browserFace, [
  [faceImport, 'import { drawOrganicFaceFrame } from "./amber-face.mjs";'],
  [faceCall, 'undefined, { fitToContainer: true }, { aiPalette, dt: dt * speed, mode, reduced });'],
  [desktopBridge, electronBridge],
]);
// Aplica os ganchos de apresentação somente na cópia gerada para o Electron.
const canvasFile = join(face, 'android/ui/NixOrganicFace.mjs');
const canvasFace = (await readFile(canvasFile, 'utf8')).replaceAll('\r\n', '\n');
await writeFile(canvasFile, adaptFace(canvasFace, [
  ['frame.stageOffsetY +', 'frame.stageOffsetY + (safeLayout?.verticalOffset ?? 0) * baseUnit +'],
  [/\beye\s*, wink = 0\)/, 'eye, side, wink = 0)'],
  ['cx.fillStyle = makeFaceGrad(-h * 0.5, h * 0.5);\n    cx.fill();',
    'cx.fillStyle = makeFaceGrad(-h * 0.5, h * 0.5);\n    cx.fill();\n    safeLayout?.decorateEye?.(cx, w, h, side);'],
  ['frame.leftEye);', 'frame.leftEye, -1);'],
  ['frame.rightEye, wink);', 'frame.rightEye, 1, wink);'],
]));
await cp(join(project, 'ui', 'amber-face.mjs'), join(face, 'amber-face.mjs'));
await writeFile(faceFile, browserFace);

if (process.argv[2] === '--portable') {
  if (process.platform !== 'win32' || !process.argv[3]) throw new Error('Informe a pasta portátil no Windows.');
  const destination = resolve(process.argv[3]);
  await mkdir(dirname(destination), { recursive: true });
  await mkdir(destination);
  const electron = join(project, 'node_modules/electron/dist');
  await cp(electron, destination, { recursive: true });
  await rename(join(destination, 'electron.exe'), join(destination, 'NIX Amber Electron.exe'));
  const packaged = join(destination, 'resources/app');
  await mkdir(packaged, { recursive: true });
  await cp(dist, join(packaged, 'dist'), { recursive: true });
  const packageJson = JSON.parse(await readFile(join(project, 'package.json'), 'utf8'));
  const { name, productName, version, main } = packageJson;
  await writeFile(join(packaged, 'package.json'), JSON.stringify({ name, productName, version, main }));
  try { await cp(join(shared, '../../LICENSE'), join(destination, 'NIX-LICENSE.txt')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
