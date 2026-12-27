export type AndroidUpdate = {
  versionCode: number;
  version: string;
  apkUrl: string;
  sha256: string;
  size: number;
};

const apkPrefix = "https://github.com/ELRAPOZITO/NIX-Android-Releases/releases/download/";

export function onlineApk(entry: Record<string, unknown>, id: string): AndroidUpdate | null {
  const { versionCode, version, apkUrl, sha256, size } = entry;
  const name = id === "com.nixdesk.app" ? "NIX" : id === "com.nixdesk.app.teste" ? "NIX-Teste" : null;
  if (!name || typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version) ||
      typeof versionCode !== "number" || !Number.isSafeInteger(versionCode) || versionCode < 1 ||
      typeof apkUrl !== "string" || typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256) ||
      typeof size !== "number" || !Number.isSafeInteger(size) || size < 1 || size >= 2 ** 31) return null;
  const filename = `${name}-${version}-arm64.apk`;
  if (apkUrl !== `${apkPrefix}v${version}/${filename}` &&
      !(name === "NIX-Teste" && apkUrl === `${apkPrefix}v${version}-teste/${filename}`)) return null;
  return { versionCode, version, apkUrl, sha256, size };
}

export const duoPackage = "com.nixdesk.app.duo.universal";
const repository = "ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop";
export const githubReleases = "https://github.com/" + repository + "/releases";
export const duoFeed = "https://api.github.com/repos/" + repository + "/releases?per_page=30";

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Só versões estáveis do Duo. Releases de Windows e APKs de outros pacotes convivem aqui. */
export function newestDuoApk(feed: unknown): AndroidUpdate | null {
  if (!Array.isArray(feed)) throw new Error("Lista de versões inválida.");
  let newest: AndroidUpdate | null = null;
  for (const item of feed) {
    if (!record(item) || item.draft !== false || item.prerelease !== false ||
        typeof item.tag_name !== "string" || !/^v\d+\.\d+\.\d+$/.test(item.tag_name) ||
        !Array.isArray(item.assets) || typeof item.body !== "string") continue;
    const version = item.tag_name.slice(1);
    const versionCode = Number(/^Android · build (\d+)\s*$/m.exec(item.body)?.[1]);
    if (!Number.isSafeInteger(versionCode) || versionCode <= (newest?.versionCode ?? 0)) continue;
    const filename = "NIX-Amber-" + version + "-arm64.apk";
    const apkUrl = githubReleases + "/download/" + item.tag_name + "/" + filename;
    const asset: unknown = item.assets.find((a: unknown) => record(a) && a.name === filename);
    if (!record(asset) || asset.state !== "uploaded" || asset.browser_download_url !== apkUrl ||
        typeof asset.digest !== "string" || !/^sha256:[0-9a-f]{64}$/.test(asset.digest) ||
        typeof asset.size !== "number" || !Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size >= 2 ** 31) continue;
    newest = { version, versionCode, apkUrl, size: asset.size, sha256: asset.digest.slice(7) };
  }
  return newest;
}
