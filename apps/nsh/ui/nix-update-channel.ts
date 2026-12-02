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
