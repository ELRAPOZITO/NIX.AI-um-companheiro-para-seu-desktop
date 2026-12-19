// Gera um arquivo único para abrir no navegador sem servidor ou dependências.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve(import.meta.dirname, "../../apps/nsh/duo");
const read = file => readFileSync(resolve(dir, file), "utf8");
let html = read("index.html");
for (const sheet of ["tokens.css", "aparencia.css", "luz.css"]) {
  const css = read(sheet).replace(/url\("(assets\/[^"]+\.ttf)"\)/g, (_, file) =>
    'url("data:font/ttf;base64,' + readFileSync(resolve(dir, file)).toString("base64") + '")');
  html = html.replace('<link rel="stylesheet" href="' + sheet + '" />', () => "<style>" + css + "</style>");
}
html = html.replace('<script src="amber.js"></script>', () => "<script>" + read("amber.js") +
  '</script><script type="text/plain">' + read("assets/Fredoka-OFL.txt") + "\n" + read("assets/Lucide-LICENSE.txt") + "</script>");
writeFileSync(resolve(process.argv[2] || "NIX-e-Amber.html"), html);
