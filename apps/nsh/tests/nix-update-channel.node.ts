import assert from "node:assert/strict";
import test from "node:test";
import { onlineApk, newestDuoApk, githubReleases } from "../ui/nix-update-channel.ts";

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

test("Duo compara builds estáveis do GitHub e só oferece o APK Android íntegro", () => {
  const name = "NIX-Amber-1.21.6-arm64.apk";
  const asset = {name, state:"uploaded", browser_download_url:githubReleases + "/download/v1.21.6/" + name,
    size:704974138, digest:"sha256:" + "c".repeat(64)};
  const release = {tag_name:"v1.21.6", draft:false, prerelease:false, body:"Notas\r\nAndroid · build 73\r\n", assets:[asset]};
  assert.equal(newestDuoApk([release, {...release,body:"Android · build 70"}])?.versionCode,73);
  assert.equal(newestDuoApk([{...release,draft:true},{...release,prerelease:true},{...release,tag_name:"windows"},
    {...release,body:""}, {...release,tag_name:"v1.21.5"}]),null);
  for (const patch of [{state:"new"}, {digest:null}, {name:"NIX-Teste.apk"}, {size:0},
    {browser_download_url:asset.browser_download_url.replace("github.com","example.org")}]) {
    assert.equal(newestDuoApk([{...release,assets:[{...asset,...patch}]}]),null);
  }
  assert.throws(()=>newestDuoApk({message:"erro"}));
});
