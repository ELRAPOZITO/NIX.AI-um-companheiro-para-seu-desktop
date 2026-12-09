#!/usr/bin/env bash
# Construtor unificado de variantes Android ARM64 do NIX.AI a partir de uma única base de código:
#   --edition npu       -> NIX.AI NPU       (com.nixdesk.app.nora)           · Hexagon HTP v73 + OpenCL + CPU
#   --edition universal -> NIX.AI Universal (com.nixdesk.app.nora.universal) · CPU ARM64 multi-ISA (sem Hexagon/OpenCL)
set -euo pipefail

EDITION=""
OUT_DIR=""
VERSION_BASE="${NIX_RELEASE_VERSION:-1.18.23}"
BUILD_NUMBER="${NIX_RELEASE_BUILD:-53}"

while [ $# -gt 0 ]; do
  case "$1" in
    --edition) EDITION="${2:-}"; shift 2 ;;
    --out) OUT_DIR="${2:-}"; shift 2 ;;
    --version) VERSION_BASE="${2:-}"; shift 2 ;;
    --build) BUILD_NUMBER="${2:-}"; shift 2 ;;
    *) echo "Uso: $0 --edition <npu|universal> [--out DIR] [--version X.Y.Z] [--build N]" >&2; exit 2 ;;
  esac
done

if [ "$EDITION" != "npu" ] && [ "$EDITION" != "universal" ]; then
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

if [ "$EDITION" = "npu" ]; then
  APP_NAME="NIX.AI NPU"
  PACKAGE_ID="com.nixdesk.app.nora"
  VERSION_NAME="${VERSION_BASE}-npu"
  APK_OUT_NAME="NIX-AI-${VERSION_BASE}-NPU-arm64.apk"
  export NIX_NORA_RUNTIME_DIR="${NIX_NPU_RUNTIME_DIR:-$HOME/.cache/nix-s23-runtime-b13045}"
  OUT_DIR="${OUT_DIR:-$HOME/nix-build/s23-npu-exp/release/nix-npu}"
else
  APP_NAME="NIX.AI Universal"
  PACKAGE_ID="com.nixdesk.app.nora.universal"
  VERSION_NAME="${VERSION_BASE}-universal"
  APK_OUT_NAME="NIX-AI-${VERSION_BASE}-Universal-arm64.apk"
  export NIX_NORA_RUNTIME_DIR="${NIX_UNIVERSAL_RUNTIME_DIR:-$HOME/.cache/nix-universal-runtime-b13045}"
  OUT_DIR="${OUT_DIR:-$HOME/nix-build/s23-npu-exp/release/nix-universal}"
fi

if [ ! -f "$NIX_NORA_RUNTIME_DIR/libnix_server.so" ]; then
  echo "Erro: runtime '$EDITION' não encontrado em $NIX_NORA_RUNTIME_DIR." >&2
  exit 1
fi

MANIFEST="$REPO_ROOT/apps/nsh/nsh.json"
MANIFEST_BAK="$(mktemp)"
cp "$MANIFEST" "$MANIFEST_BAK"
cleanup() {
  cp "$MANIFEST_BAK" "$MANIFEST"
  rm -f "$MANIFEST_BAK"
}
trap cleanup EXIT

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
TMP_OUT="$(mktemp -d)"
trap 'rm -rf "$TMP_OUT"; cleanup' EXIT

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

if [ "$EDITION" = "npu" ]; then
  unzip -l "$FINAL_APK" | grep -E 'libnix_server\.so|libggml-hexagon\.so|libggml-htp-v73\.so|libmtmd\.so|libsherpa-onnx-c-api\.so|libonnxruntime\.so|libnix_sherpa_jni\.so'
else
  unzip -l "$FINAL_APK" | grep -E 'libnix_server\.so|libggml-cpu-android_armv8\.0_1\.so|libmtmd\.so|libsherpa-onnx-c-api\.so|libonnxruntime\.so|libnix_sherpa_jni\.so'
  if unzip -l "$FINAL_APK" | grep -qiE 'libggml-hexagon\.so|libggml-htp|libggml-opencl\.so|libQnn'; then
    echo "ERRO CRÍTICO: Edição Universal contém biblioteca Qualcomm/Hexagon/OpenCL indevida!" >&2
    exit 1
  fi
  echo "UNIVERSAL_APK_ZERO_HEXAGON_VERIFIED=1"
fi

sha256sum "$FINAL_APK"
echo "BUILD_EDITION_OK=$EDITION:$FINAL_APK"
