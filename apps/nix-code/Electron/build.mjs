import { spawnSync } from 'node:child_process';
import { cp, mkdir, readFile, writeFile, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = dirname(fileURLToPath(import.meta.url));
const shared = resolve(process.env.NIX_AMBER_SOURCE ?? join(project, '..'));
const dist = join(project, 'dist');
const cloudOrigin = process.env.NIX_CLOUD_ORIGIN ?? '';
if (cloudOrigin && !/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(cloudOrigin))
  throw new Error('Informe uma origem HTTPS workers.dev para o NIX Cloud.');

function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: project, stdio: 'inherit' });
  if (result.status !== 0) throw result.error ?? new Error('Falha ao executar ' + script);
}

run(join(project, 'node_modules/typescript/bin/tsc'), ['-p', 'tsconfig.json']);
await writeFile(join(dist, 'nix-cloud-origin.json'), JSON.stringify({ origin: cloudOrigin }));
const selfContained = process.argv.includes('--self-contained');
await rm(join(dist, 'intelligence'), { recursive: true, force: true });
const intelligenceArgs = ['publish', join(project, 'Intelligence/NIX.ChatBridge.csproj'),
  '-c', 'Release', '--self-contained', selfContained ? 'true' : 'false',
  ...(selfContained ? ['-r', 'win-x64'] : []),
  '--artifacts-path', join(project, '.chat-build'),
  '-o', join(dist, 'intelligence'), '-p:DebugType=None', '-p:NuGetAudit=false',
  '-p:NixCoreProject=' + join(shared, 'Core/Core.csproj')];
const intelligence = spawnSync('dotnet', intelligenceArgs, { cwd: project, stdio: 'inherit' });
if (intelligence.status !== 0) throw intelligence.error ?? new Error('Falha ao compilar o motor de conversa.');
await cp(join(shared, 'Desktop', 'Nix.ico'), join(dist, 'Nix.ico'));
const site = join(dist, 'ui');
await mkdir(site, { recursive: true });
for (const filename of ['index.html', 'amber.css', 'amber-micro-ai.mjs']) {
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
const facePrefs = '  if (data.prefs) configure(data.prefs);';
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
  [faceImport, 'import { drawOrganicFaceFrame, setFaceExpression, setFaceReaction } from "./amber-face.mjs";'],
  [faceCall, 'undefined, { fitToContainer: true }, { aiPalette, dt: dt * speed, mode, reduced });'],
  [facePrefs, facePrefs + '\n  if (typeof data.faceExpression === "string" && ' +
    'setFaceExpression(data.faceExpression, data.facePreview === true)) ensureFrame();' +
    '\n  if (data.faceReaction !== undefined) { setFaceReaction(data.faceReaction?.id ?? null, data.faceReaction ?? {}); ensureFrame(); }'],
  [desktopBridge, electronBridge],
]);
for (const filename of ['amber-face.mjs', 'amber-art.mjs', 'amber-expressions.mjs', 'amber-hand.mjs']) {
  await cp(join(project, 'ui', filename), join(face, filename));
}
await writeFile(faceFile, browserFace);

const portableIndex = process.argv.indexOf('--portable');
if (portableIndex !== -1) {
  if (process.platform !== 'win32' || !process.argv[portableIndex + 1]) throw new Error('Informe a pasta portátil no Windows.');
  const destination = resolve(process.argv[portableIndex + 1]);
  await mkdir(dirname(destination), { recursive: true });
  await mkdir(destination);
  const electron = join(project, 'node_modules/electron/dist');
  await cp(electron, destination, { recursive: true });
  await rename(join(destination, 'electron.exe'), join(destination, 'NIX Amber.exe'));
  // Atualiza a cópia distribuída antes da assinatura. Preserva o nome interno para os atalhos existentes.
  const { NtExecutable, NtExecutableResource, Resource, Data } = await import('resedit');
  const binary = join(destination, 'NIX Amber.exe');
  const exe = NtExecutable.from(await readFile(binary), { ignoreCert: true });
  const resources = NtExecutableResource.from(exe);
  const groups = Resource.IconGroupEntry.fromEntries(resources.entries);
  const ico = Data.IconFile.from(await readFile(join(dist, 'Nix.ico')));
  if (!groups.length || !ico.icons.length) throw new Error('Ícone ausente no pacote Windows');
  for (const group of groups) Resource.IconGroupEntry.replaceIconsForResource(
    resources.entries, group.id, group.lang, ico.icons.map(item => item.data));
  for (const meta of Resource.VersionInfo.fromEntries(resources.entries)) {
    for (const language of meta.getAllLanguagesForStringValues()) {
      meta.setStringValues(language, {ProductName:'Nix & Amber', FileDescription:'Nix & Amber'});
    }
    meta.outputToResourceEntries(resources.entries);
  }
  resources.outputResource(exe);
  await writeFile(binary, new Uint8Array(exe.generate()));
  const packaged = join(destination, 'resources/app');
  await mkdir(packaged, { recursive: true });
  await cp(dist, join(packaged, 'dist'), { recursive: true });
  const packageJson = JSON.parse(await readFile(join(project, 'package.json'), 'utf8'));
  const { name, productName, version, main } = packageJson;
  await writeFile(join(packaged, 'package.json'), JSON.stringify({ name, productName, version, main }));
  try { await cp(join(shared, '../../LICENSE'), join(destination, 'NIX-LICENSE.txt')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}
