#!/usr/bin/env bash
# Compila o APK experimental ARM64 do NIX.AI com motor residente llama.cpp b13045 (Hexagon HTP v73 + CPU)
# e Painel de Diagnóstico (Power Manager 10.000 mAh / Thermal Manager), preservando nsh.json limpo no Git.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
if [ -f "$HOME/.config/nix-dev/env.sh" ]; then
  # shellcheck disable=SC1091
  source "$HOME/.config/nix-dev/env.sh"
fi

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_NDK_HOME="${ANDROID_NDK_HOME:-$ANDROID_HOME/ndk/28.2.13676358}"
export NSH_RUNTIME="${NSH_RUNTIME:-$HOME/.cache/nix-dev/runtime-arm64}"
export NIX_NORA_RUNTIME_DIR="${NIX_NORA_RUNTIME_DIR:-$HOME/.cache/nix-s23-runtime-b13045}"
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-2}"

if [ ! -f "$NIX_NORA_RUNTIME_DIR/libnix_server.so" ]; then
  echo "Erro: runtime b13045 não encontrado em $NIX_NORA_RUNTIME_DIR." >&2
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

node --input-type=module - "$MANIFEST" <<'NODE'
import { readFileSync, writeFileSync } from "node:fs";
const path = process.argv[2];
const manifest = JSON.parse(readFileSync(path, "utf8"));
manifest.name = "NIX.AI S23 NPU";
manifest.id = "com.nixdesk.app.nora";
manifest.version = "1.18.14-s23npu";
manifest.build = 42;
writeFileSync(path, JSON.stringify(manifest, null, 2) + "\n");
NODE

OUT_DIR="${1:-$HOME/nix-build/s23-npu-exp}"
mkdir -p "$OUT_DIR"

cd "$REPO_ROOT"
pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts package \
  --target android --abi arm64-v8a --out "$OUT_DIR"

APK="$OUT_DIR/NIX.AI S23 NPU.apk"
TOOLS="$ANDROID_HOME/build-tools/36.0.0"

echo "=== Verificando APK experimental ==="
ls -lh "$APK"
"$TOOLS/apksigner" verify --print-certs "$APK"
"$TOOLS/zipalign" -c -P 16 4 "$APK"
"$TOOLS/aapt2" dump badging "$APK" | grep -E '^(package:|native-code:|application-label:)'
unzip -l "$APK" | grep -E 'libnix_server\.so|libggml-hexagon\.so|libggml-htp-v73\.so|libmtmd\.so|libsherpa-onnx-c-api\.so|libonnxruntime\.so|libnix_sherpa_jni\.so'
echo "BUILD_APK_OK=$APK"
