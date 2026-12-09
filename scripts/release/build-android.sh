#!/usr/bin/env bash
set -euo pipefail
output=${1:?absolute output directory}
[[ "$output" = /* ]]
: "${NIX_ANDROID_UPDATE_MANIFEST_URL:?configure the update URL}"
[[ $# -eq 1 || ( $# -eq 2 && "$2" == --source-only ) ]]
google_home=${NIX_RELEASE_GOOGLE_HOME:-true}
[[ "$google_home" == true || "$google_home" == false ]]
if [[ "$google_home" == false ]]; then unset NIX_GOOGLE_HOME_SDK; fi
if [[ $# -eq 1 && "$google_home" == true ]]; then
    : "${NIX_GOOGLE_HOME_SDK:?configure the local Google Home SDK}"
    : "${NIX_GOOGLE_SERVICES_FILE:?configure the local Firebase file}"
    [[ -f "$NIX_GOOGLE_SERVICES_FILE" && -d "$NIX_GOOGLE_HOME_SDK" ]]
fi
firebase=false
if [[ -n ${NIX_GOOGLE_SERVICES_FILE:-} ]]; then
    test -s "$NIX_GOOGLE_SERVICES_FILE"
    firebase=true
fi
[[ ! -e "$output" ]]
repo=$(git rev-parse --show-toplevel)
commit=$(git rev-parse --verify "${NIX_RELEASE_SOURCE_COMMIT:-HEAD}^{commit}")
timestamp=$(git show -s --format=%ct "$commit")
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir -p "$output" "$scratch/source"
git -C "$repo" archive "$commit" -- . ':(exclude)CONTEXT.md' ':(exclude)progress.md' ':(exclude)todo.md' | tar -x -C "$scratch/source"
cd "$scratch/source"
node --input-type=module <<'NODE'
import { readFileSync, writeFileSync } from "node:fs";
const file = "apps/nsh/nsh.json";
const config = JSON.parse(readFileSync(file, "utf8"));
config.name = "NIX.AI";
config.id = "com.nixdesk.app.teste";
writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
NODE
printf '%s\n' "$commit" > NIX-SOURCE-REVISION
printf '%s\n' "$NIX_ANDROID_UPDATE_MANIFEST_URL" > NIX-UPDATE-MANIFEST-URL
printf '%s\n' "$google_home" > NIX-GOOGLE-HOME
tar --sort=name --mtime="@$timestamp" --owner=0 --group=0 --numeric-owner -cf - . |
    gzip -n > "$output/nix-source.tar.gz"
read -r source_sha _ < <(sha256sum "$output/nix-source.tar.gz")
node -e 'const {version,build,id}=require("./apps/nsh/nsh.json"); const [commit,home,firebase,sourceSha256]=process.argv.slice(1); console.log(JSON.stringify({version,build,id,commit,sourceSha256,googleHome:home==="true",firebase:firebase==="true"}));' \
    "$commit" "$google_home" "$firebase" "$source_sha" > "$output/release.json"
if [[ $# -eq 2 ]]; then exit 0; fi
if [[ "$firebase" == true ]]; then install -m 600 "$NIX_GOOGLE_SERVICES_FILE" apps/nsh/google-services.json; fi
node --input-type=module -e 'import { prepareAndroidCredentialArtifacts } from "./apps/nsh/scripts/native-plugins.mjs"; prepareAndroidCredentialArtifacts();'
pnpm install --frozen-lockfile
pnpm --filter '@super-looi/nsh^...' --recursive run build
pnpm --filter @super-looi/nsh build:probe
pnpm --filter @super-looi/nsh exec node --import tsx --test tests/nix-motion.node.ts tests/nix-sketch.node.ts tests/nix-update-channel.node.ts tests/nix-agenda.node.ts tests/nix-personalization.node.ts
NSH_REAL_ANDROID_SDK="$ANDROID_HOME" pnpm --filter @super-looi/nsh test:plugins
pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts package --target android --abi arm64-v8a --out "$scratch/apk"
cp "$scratch/apk/NIX.AI.apk" "$output/nix-unsigned.apk"
