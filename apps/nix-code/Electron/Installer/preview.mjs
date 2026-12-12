import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const [source, assets, output, revision] = process.argv.slice(2);
if (!/^[a-f0-9]{7,40}$/.test(revision)) throw new Error('Revisão do aplicativo inválida');
const fonts = join(assets, 'Fonts');
const template = await readFile(join(source, 'index.html'), 'utf8');

// Incorpora os três módulos do portátil ao HTML offline do instalador.
async function embedFaceModule(filename, imported, exported) {
  let module = (await readFile(join(assets, 'face', filename), 'utf8')).replace(/\r\n/g, '\n');
  const imports = module.match(/^import .+$/gm) ?? [];
  if (imports.join('\n') !== imported) throw new Error('Importação inesperada em ' + filename);
  if (imported) module = module.replace(imported + '\n', '');
  for (const name of exported) {
    if (!new RegExp('^export (?:const|function) ' + name + '\\b', 'm').test(module))
      throw new Error('Exportação ausente em ' + filename + ': ' + name);
  }
  const exports = exported.join(', ');
  return 'const { ' + exports + ' } = (() => {\n' + module.replace(/^export /gm, '')
    + '\nreturn { ' + exports + ' };\n})();';
}

const script = [
  "'use strict';",
  await embedFaceModule('amber-hand.mjs', '', ['amberHandPaths']),
  await embedFaceModule('amber-art.mjs', "import { amberHandPaths } from './amber-hand.mjs';", ['drawFaceArt']),
  await embedFaceModule('amber-expressions.mjs', '', ['createAmberExpressionPlayer']),
  await readFile(join(source, 'installer-face.js'), 'utf8'),
  await readFile(join(source, 'wizard.js'), 'utf8'),
].join('\n').replace(/\r\n/g, '\n');
const hash = createHash('sha256').update(script).digest('base64');
const style = (await readFile(join(source, 'style.css'), 'utf8'))
  .replace('__FONT_REGULAR__', (await readFile(join(fonts, 'Fredoka-Regular.ttf'))).toString('base64'))
  .replace('__FONT_BOLD__', (await readFile(join(fonts, 'Fredoka-Bold.ttf'))).toString('base64'));
await writeFile(output, template.replaceAll('__REVISION__', revision).replace('__SCRIPT_HASH__', () => hash)
  .replace('__STYLES__', () => style).replace('__SCRIPT__', () => script));
