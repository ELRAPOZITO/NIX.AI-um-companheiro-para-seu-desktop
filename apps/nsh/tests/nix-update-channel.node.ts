import assert from "node:assert/strict";
import test from "node:test";
import { onlineApk } from "../ui/nix-update-channel.ts";

const github = "https://github.com/ELRAPOZITO/NIX-Android-Releases/releases/download/";
const apk = {
  version: "1.17.4",
  versionCode: 24,
  sha256: "a".repeat(64),
  size: 420000000,
  apkUrl: `${github}v1.17.4-teste/NIX-Teste-1.17.4-arm64.apk`,
};

test("seleciona NIX e NIX Teste sem misturar pacotes", () => {
  assert.deepEqual(onlineApk(apk, "com.nixdesk.app.teste"), apk);
  assert.equal(onlineApk(apk, "com.nixdesk.app"), null);
  const production = { ...apk, apkUrl: `${github}v1.17.4/NIX-1.17.4-arm64.apk` };
  assert.deepEqual(onlineApk(production, "com.nixdesk.app"), production);
  assert.equal(onlineApk(production, "com.nixdesk.app.teste"), null);
});

test("exige URL, tag, tamanho e hash válidos para habilitar o download", () => {
  for (const entry of [
    { version: apk.version, versionCode: apk.versionCode },
    { ...apk, size: 2 ** 31 },
    { ...apk, sha256: "x".repeat(64) },
    { ...apk, apkUrl: apk.apkUrl.replace("github.com", "example.com") },
    { ...apk, apkUrl: apk.apkUrl.replace("v1.17.4-teste/", "v1.17.5-teste/") },
  ]) {
    assert.equal(onlineApk(entry, "com.nixdesk.app.teste"), null);
  }
});
