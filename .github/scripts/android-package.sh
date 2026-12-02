#!/usr/bin/env bash
set -euo pipefail

manifest=apps/nsh/nsh.json
read -r version build < <(node -e "
  const { id, version, build } = require('./$manifest');
  if (id !== 'com.nixdesk.app' || !/^\d+\.\d+\.\d+$/.test(version) ||
      !Number.isSafeInteger(build) || build < 1) process.exit(1);
  console.log(version, build);
")

case "$NIX_VARIANT" in
  teste|nix) variants=("$NIX_VARIANT") ;;
  both) variants=(teste nix) ;;
  *) printf 'Variante Android inválida.\n' >&2; exit 1 ;;
esac

output="$RUNNER_TEMP/nix-apks"
tools="${ANDROID_HOME:-}/build-tools/36.0.0"
teste_fingerprint=71238ad03550bc2f4d024487e988613ed6b272190bbca64f533655020848e467

verify_apk() {
  local apk=$1 id=$2 expected=${3:-} metadata cert actual
  metadata=$("$tools/aapt2" dump badging "$apk")
  grep -F "package: name='$id' versionCode='$build' versionName='$version'" <<< "$metadata"
  grep -Ex "native-code: 'arm64-v8a' *" <<< "$metadata"
  grep -Fx "targetSdkVersion:'35'" <<< "$metadata"
  "$tools/aapt2" dump xmltree --file AndroidManifest.xml "$apk" |
    grep -E 'android:minSdkVersion\([^)]*\)=26$'
  "$tools/zipalign" -c -P 16 4 "$apk"
  cert=$("$tools/apksigner" verify --verbose --print-certs "$apk")
  actual=$(sed -n 's/^Signer #1 certificate SHA-256 digest: //p' <<< "$cert")
  [[ $actual =~ ^[0-9a-f]{64}$ ]]
  if [[ -n $expected ]]; then
    if grep -Fxq 'application-debuggable' <<< "$metadata"; then
      printf 'O APK de distribuição está marcado como depurável.\n' >&2
      return 1
    fi
    grep -Fxq 'Number of signers: 1' <<< "$cert"
    if [[ $actual != "$expected" ]]; then
      printf 'O certificado de %s difere do certificado das instalações anteriores.\n' "$id" >&2
      return 1
    fi
  fi
  printf 'Certificado SHA-256 de %s: %s\n' "$id" "$actual"
}

case "${1:-}" in
  release-ref)
    if [[ $NIX_VARIANT == teste ]]; then
      expected_tag="v$version-teste"
    else
      expected_tag="v$version"
    fi
    if [[ $GITHUB_REF_TYPE != tag || $GITHUB_REF_NAME != "$expected_tag" ]]; then
      printf 'A tag deve ser %s, conforme a versão versionada.\n' "$expected_tag" >&2
      exit 1
    fi
    if ! git merge-base --is-ancestor "$GITHUB_SHA" refs/remotes/origin/main; then
      printf 'O commit da tag deve pertencer ao histórico da main.\n' >&2
      exit 1
    fi
    baseline=23
    while IFS= read -r tag; do
      [[ $tag =~ ^v([0-9]+\.[0-9]+\.[0-9]+)(-teste)?$ ]] || continue
      previous_version=${BASH_REMATCH[1]}
      [[ $previous_version != "$version" ]] || continue
      [[ $(printf '%s\n%s\n' "$previous_version" "$version" | sort -V | head -n1) == "$previous_version" ]] || continue
      previous=$(git show "$tag:$manifest" 2>/dev/null | jq -er '.build | select(type == "number" and floor == .)' 2>/dev/null) || continue
      if (( previous > baseline )); then baseline=$previous; fi
    done < <(git tag --merged "$GITHUB_SHA" --list 'v*')
    if (( build <= baseline )); then
      printf 'O código de versão deve superar o maior build anterior (%s).\n' "$baseline" >&2
      exit 1
    fi
    ;;
  release-secrets)
    required=(FIREBASE HOME_SDK_URL TESTE_KEYSTORE TESTE_PASSWORD DISTRIBUTION_TOKEN)
    if [[ $NIX_VARIANT == both ]]; then
      required+=(NIX_KEYSTORE NIX_PASSWORD NIX_KEY_ALIAS NIX_CERT_SHA256)
    fi
    for secret in "${required[@]}"; do
      if [[ -z ${!secret:-} ]]; then
        printf 'Falta configurar o Secret correspondente a %s.\n' "$secret" >&2
        exit 1
      fi
    done
    if [[ $NIX_VARIANT == both && ! ${NIX_CERT_SHA256,,} =~ ^[0-9a-f]{64}$ ]]; then
      printf 'NIX_CERT_SHA256 precisa conter 64 dígitos hexadecimais.\n' >&2
      exit 1
    fi
    if [[ ! ${NIX_SOURCE_URL:-} =~ ^https://[^[:space:]]+$ ]]; then
      printf 'Informe a URL HTTPS do código-fonte correspondente desta versão em NIX_ANDROID_CORRESPONDING_SOURCE_URL.\n' >&2
      exit 1
    fi
    ;;
  integrations)
    umask 077
    printf '%s' "$FIREBASE" | base64 --decode > apps/nsh/google-services.json
    sdk="$RUNNER_TEMP/nix-home-sdk"
    mkdir -p "$sdk"
    archive="$sdk/home.android.sdk_1_12_0.zip"
    if ! curl -fLsS --retry 3 --proto '=https' --proto-redir '=https' \
      -o "$archive" "$HOME_SDK_URL" 2>/dev/null; then
      printf 'Falha ao baixar o SDK privado do Google Home.\n' >&2
      exit 1
    fi
    printf '%s  %s\n' dcd09dfe71b726a1caddf0a5c72785c0dabb324d5d77a71090173da91c3aabc6 "$archive" | sha256sum -c -
    unzip -q "$archive" -d "$sdk"
    rm -- "$archive"
    suffix=/com/google/android/gms/play-services-home/17.12.0
    mapfile -t matches < <(find "$sdk" -type d -path "*$suffix")
    [[ ${#matches[@]} -eq 1 ]]
    maven=${matches[0]%"$suffix"}
    test -d "$maven/com/google/android/gms/play-services-home-types/17.12.0"
    archive="$RUNNER_TEMP/gradle-8.11.1-bin.zip"
    url=https://services.gradle.org/distributions/gradle-8.11.1-bin.zip
    curl -fLsS --retry 3 -o "$archive" "$url"
    checksum=$(curl -fLsS --retry 3 "$url.sha256")
    printf '%s  %s\n' "$checksum" "$archive" | sha256sum -c -
    unzip -q "$archive" -d "$RUNNER_TEMP"
    rm -- "$archive"
    printf 'NIX_GOOGLE_HOME_SDK=%s\nNIX_GRADLE=%s\n' \
      "$maven" "$RUNNER_TEMP/gradle-8.11.1/bin/gradle" >> "$GITHUB_ENV"
    ;;
  build)
    if [[ $NIX_ARTIFACT == true && ${#variants[@]} != 1 ]]; then
      printf 'O artefato manual é limitado a um APK por execução.\n' >&2
      exit 1
    fi
    mkdir -p "$output"
    original=$(mktemp)
    cp -- "$manifest" "$original"
    trap 'cp -- "$original" "$manifest"; rm -- "$original"' EXIT
    for variant in "${variants[@]}"; do
      name=NIX
      id=com.nixdesk.app
      if [[ $variant == teste ]]; then
        name='NIX Teste'
        id=com.nixdesk.app.teste
      fi
      node --input-type=module - "$manifest" "$name" "$id" <<'NODE'
import { readFileSync, writeFileSync } from 'node:fs';
const [path, name, id] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(path, 'utf8'));
manifest.name = name;
manifest.id = id;
writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n');
NODE
      staging="$RUNNER_TEMP/nix-package-$variant"
      mkdir -p "$staging"
      pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts package \
        --target android --abi arm64-v8a --out "$staging"
      mapfile -t apks < <(find "$staging" -maxdepth 1 -type f -name '*.apk')
      [[ ${#apks[@]} -eq 1 ]]
      apk="$output/${name// /-}-$version-arm64-debug.apk"
      mv -- "${apks[0]}" "$apk"
      verify_apk "$apk" "$id"
      if [[ $NIX_ARTIFACT == true && $(stat -c '%s' "$apk") -ge 480000000 ]]; then
        printf 'APK acima do limite local de 480 MB para artefatos do Actions.\n' >&2
        exit 1
      fi
    done
    df -h "$RUNNER_TEMP"
    ;;
  sign)
    umask 077
    key=$(mktemp)
    trap 'rm -f -- "$key"' EXIT
    for variant in "${variants[@]}"; do
      if [[ $variant == teste ]]; then
        name=NIX-Teste
        id=com.nixdesk.app.teste
        alias=nix-release
        expected=$teste_fingerprint
        keystore=$TESTE_KEYSTORE
        export APK_SIGNING_PASSWORD=$TESTE_PASSWORD
      else
        name=NIX
        id=com.nixdesk.app
        alias=$NIX_KEY_ALIAS
        expected=${NIX_CERT_SHA256,,}
        keystore=$NIX_KEYSTORE
        export APK_SIGNING_PASSWORD=$NIX_PASSWORD
      fi
      printf '%s' "$keystore" | base64 --decode > "$key"
      apk="$output/$name-$version-arm64.apk"
      "$tools/apksigner" sign --ks "$key" --ks-type PKCS12 --ks-key-alias "$alias" \
        --ks-pass env:APK_SIGNING_PASSWORD --key-pass env:APK_SIGNING_PASSWORD \
        --out "$apk" "$output/$name-$version-arm64-debug.apk"
      verify_apk "$apk" "$id" "$expected"
    done
    ;;
  publish)
    cd "$output"
    assets=("NIX-Teste-$version-arm64.apk")
    prerelease=()
    if [[ $NIX_VARIANT == both ]]; then
      assets+=("NIX-$version-arm64.apk")
    else
      prerelease=(--prerelease)
    fi
    for apk in "${assets[@]}"; do
      [[ -s $apk && $(stat -c '%s' "$apk") -lt 2147483648 ]]
    done
    sha256sum "${assets[@]}" > SHA256SUMS.txt
    marker="<!-- nix-android:$GITHUB_SHA -->"
    tag=$GITHUB_REF_NAME
    if gh release view "$tag" --json isDraft,body > "$RUNNER_TEMP/nix-release.json" 2>/dev/null; then
      jq -e --arg marker "$marker" '.isDraft and (.body | contains($marker))' \
        "$RUNNER_TEMP/nix-release.json" >/dev/null
    else
      gh release create "$tag" --verify-tag --draft --generate-notes --notes "$marker" "${prerelease[@]}"
    fi
    gh release upload "$tag" "${assets[@]}" SHA256SUMS.txt --clobber
    gh release edit "$tag" --draft=false "${prerelease[@]}"
    ;;
  *) printf 'Comando de empacotamento inválido.\n' >&2; exit 1 ;;
esac
