#!/usr/bin/env bash
# Um APK ARM64. Os atalhos antigos também geram o pacote adaptativo.
set -euo pipefail

EDITION="auto"
OUT_DIR=""
VERSION_BASE="${NIX_RELEASE_VERSION:-1.21.1}"
BUILD_NUMBER="${NIX_RELEASE_BUILD:-61}"

while [ $# -gt 0 ]; do
  case "$1" in
    --edition) EDITION="${2:-}"; shift 2 ;;
    --out) OUT_DIR="${2:-}"; shift 2 ;;
    --version) VERSION_BASE="${2:-}"; shift 2 ;;
    --build) BUILD_NUMBER="${2:-}"; shift 2 ;;
    *) echo "Uso: $0 --edition <npu|universal> [--out DIR] [--version X.Y.Z] [--build N]" >&2; exit 2 ;;
  esac
done

if [ "$EDITION" != "auto" ] && [ "$EDITION" != "npu" ] && [ "$EDITION" != "universal" ]; then
  echo "Erro: informe --edition npu ou --edition universal." >&2
  exit 2
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
if [ -f "$HOME/.config/nix-dev/env.sh" ]; then
  # shellcheck disable=SC1091
  source "$HOME/.config/nix-dev/env.sh"
fi

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_NDK_HOME="${ANDROID_NDK_HOME:-$ANDROID_HOME/ndk/28.2.13676358}"
export NSH_RUNTIME="${NSH_RUNTIME:-$HOME/.cache/nix-dev/runtime-arm64}"
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-2}"

APP_NAME="NIX & Amber"
PACKAGE_ID="com.nixdesk.app.duo.universal"
VERSION_NAME="${VERSION_BASE}-beta.1"
APK_OUT_NAME="NIX-Amber-${VERSION_BASE}-arm64.apk"
OUT_DIR="${OUT_DIR:-$HOME/nix-build/nix-amber}"
TMP_OUT="$(mktemp -d)"
trap 'rm -rf "$TMP_OUT"' EXIT
export NIX_NORA_RUNTIME_DIR="$TMP_OUT/combined"
mkdir -p "$NIX_NORA_RUNTIME_DIR"
LC_ALL=C python3 "$REPO_ROOT/scripts/release/merge-android-runtimes.py" \
  "${NIX_UNIVERSAL_RUNTIME_DIR:-$HOME/.cache/nix-universal-runtime-b13045}" \
  "${NIX_NPU_RUNTIME_DIR:-$HOME/.cache/nix-s23-runtime-b13045}" "$NIX_NORA_RUNTIME_DIR"

# Remove os símbolos de depuração apenas das cópias AArch64 do llama.cpp.
# O firmware DSP e os caches originais permanecem intactos.
for library in "$NIX_NORA_RUNTIME_DIR"/lib*.so; do
  case "$library" in *htp-v73.so|*sherpa_jni.so) continue ;; esac
  "$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip" --strip-debug "$library"
done

MANIFEST="$REPO_ROOT/apps/nsh/nsh.json"
MANIFEST_BAK="$(mktemp)"
cp "$MANIFEST" "$MANIFEST_BAK"
cleanup() {
  cp "$MANIFEST_BAK" "$MANIFEST"
  rm -f "$MANIFEST_BAK"
}
trap 'rm -rf "$TMP_OUT"; cleanup' EXIT

node --input-type=module - "$MANIFEST" "$APP_NAME" "$PACKAGE_ID" "$VERSION_NAME" "$BUILD_NUMBER" <<'NODE'
import { readFileSync, writeFileSync } from "node:fs";
const [, , path, name, id, version, buildStr] = process.argv;
const manifest = JSON.parse(readFileSync(path, "utf8"));
manifest.name = name;
manifest.id = id;
manifest.version = version;
manifest.build = Number(buildStr);
writeFileSync(path, JSON.stringify(manifest, null, 2) + "\n");
NODE

mkdir -p "$OUT_DIR"

cd "$REPO_ROOT"
EXTRA_SIGN_ARGS=()
if [ -n "${NIX_KEYSTORE_PATH:-}" ] && [ -f "${NIX_KEYSTORE_PATH}" ]; then
  EXTRA_SIGN_ARGS+=(--keystore "$NIX_KEYSTORE_PATH" --key-alias "${NIX_KEY_ALIAS:-nix-release}")
  if [ -n "${NIX_KEYSTORE_PASS:-}" ] && [ -z "${NSH_KEYSTORE_PASSWORD:-}" ]; then
    export NSH_KEYSTORE_PASSWORD="$NIX_KEYSTORE_PASS"
  fi
fi
if [ -n "${NIX_GOOGLE_SERVICES_JSON:-}" ] && [ -f "${NIX_GOOGLE_SERVICES_JSON}" ]; then
  echo "Usando configuração Firebase externa: ${NIX_GOOGLE_SERVICES_JSON}"
elif [ -f "$REPO_ROOT/apps/nsh/google-services.json" ]; then
  echo "Usando apps/nsh/google-services.json local (fora do Git)"
else
  echo "Aviso: google-services.json ausente; login Google ficará em modo de diagnóstico até configuração."
fi

pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts package \
  --target android --abi arm64-v8a --out "$TMP_OUT" "${EXTRA_SIGN_ARGS[@]}"

RAW_APK="$TMP_OUT/${APP_NAME}.apk"
FINAL_APK="$OUT_DIR/${APK_OUT_NAME}"
mv -f "$RAW_APK" "$FINAL_APK"

TOOLS="$ANDROID_HOME/build-tools/36.0.0"
echo "=== Verificando APK: $FINAL_APK ($EDITION) ==="
ls -lh "$FINAL_APK"
"$TOOLS/apksigner" verify --print-certs "$FINAL_APK"
"$TOOLS/zipalign" -c -P 16 4 "$FINAL_APK"
"$TOOLS/aapt2" dump badging "$FINAL_APK" | grep -E '^(package:|native-code:|application-label:)'

for lib in libnix_server libnix_tensor libggml-cpu-android_armv8.0_1 libggmq-hexagon libggml-htp-v73 libnix_sherpa_jni; do
  unzip -Z1 "$FINAL_APK" | grep -Fx "lib/arm64-v8a/$lib.so"
done
sha256sum "$FINAL_APK"
echo "BUILD_EDITION_OK=auto:$FINAL_APK"
