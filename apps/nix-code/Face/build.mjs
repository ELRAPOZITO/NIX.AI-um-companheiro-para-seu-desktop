import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { stripTypeScriptTypes } from "node:module";

const source = dirname(fileURLToPath(import.meta.url));
const output = resolve(process.argv[2]);
const android = join(source, "android");

async function buildFolder(input, target) {
  await mkdir(target, { recursive: true });
  for (const entry of await readdir(input, { withFileTypes: true })) {
    const from = join(input, entry.name);
    if (entry.isDirectory()) {
      await buildFolder(from, join(target, entry.name));
      continue;
    }
    let text = await readFile(from, "utf8");
    if (entry.name === "NixOrganicFace.tsx") {
      const boundary = text.indexOf("export interface NixOrganicFaceProps");
      if (boundary < 0) throw new Error("Adaptador NSH não encontrado");
      text = text.slice(0, boundary).replace(/^import\s*\{[\s\S]*?\}\s*from\s*"nsh";\s*/, "");
    }
    const compiled = stripTypeScriptTypes(text, { mode: "strip" }).replace(
      /(\bfrom\s*["'])(\.{1,2}\/[^"']+)(["'])/g, "$1$2.mjs$3");
    await writeFile(join(target, entry.name.replace(/\.tsx?$/, ".mjs")), compiled);
  }
}

await buildFolder(android, join(output, "android"));
for (const file of ["face.mjs", "activity-face.mjs", "index.html", "face.css"]) {
  await copyFile(join(source, file), join(output, file));
}
