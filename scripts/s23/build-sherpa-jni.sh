#!/usr/bin/env bash
# Compila libnix_sherpa_jni.so (arm64-v8a, alinhada em 16 KB) contra a libsherpa-onnx-c-api.so v1.12.26
# usando Android NDK 28.2.13676358, verifica resolução real de símbolos e instala em NIX_NORA_RUNTIME_DIR.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
NDK_HOME="${ANDROID_NDK_HOME:-$ANDROID_HOME/ndk/28.2.13676358}"
TOOLCHAIN="$NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin"
CC="$TOOLCHAIN/aarch64-linux-android28-clang"
READELF="$TOOLCHAIN/llvm-readelf"
NM="$TOOLCHAIN/llvm-nm"

SHERPA_LIB_DIR="${SHERPA_LIB_DIR:-$HOME/.cache/super-looi/sherpa-onnx/v1.12.26/android/jniLibs/arm64-v8a}"
SHERPA_SO="$SHERPA_LIB_DIR/libsherpa-onnx-c-api.so"
JNI_DIR="$REPO_ROOT/apps/nsh/native/android/jni"
OUT_DIR="${NIX_NORA_RUNTIME_DIR:-$HOME/.cache/nix-s23-runtime-b13045}"
OUT_SO="$OUT_DIR/libnix_sherpa_jni.so"

if [ ! -x "$CC" ]; then
  echo "Erro: clang NDK não encontrado em $CC" >&2
  exit 1
fi
if [ ! -f "$SHERPA_SO" ]; then
  echo "Erro: libsherpa-onnx-c-api.so não encontrada em $SHERPA_SO" >&2
  exit 1
fi
mkdir -p "$OUT_DIR"

echo "=== Compilando libnix_sherpa_jni.so (arm64-v8a, 16 KB page-aligned) ==="
"$CC" \
  -shared -fPIC -O2 -Wall -Wextra -Werror \
  -I"$JNI_DIR" \
  "$JNI_DIR/nix_sherpa_jni.c" \
  -L"$SHERPA_LIB_DIR" \
  -lsherpa-onnx-c-api \
  -llog \
  -Wl,-z,max-page-size=16384 \
  -Wl,-z,common-page-size=16384 \
  -Wl,-soname,libnix_sherpa_jni.so \
  -Wl,--no-undefined \
  -o "$OUT_SO"

echo "=== Verificando alinhamento ELF 16 KB e dependências dinâmicas ==="
ls -lh "$OUT_SO"
"$READELF" -l "$OUT_SO" | grep -E "LOAD"
"$READELF" -d "$OUT_SO" | grep -E "NEEDED|SONAME"

echo "=== Conferindo resolução de TODOS os símbolos SherpaOnnx* contra libsherpa-onnx-c-api.so ==="
EXPORTED_SYMS="$(mktemp)"
trap 'rm -f "$EXPORTED_SYMS"' EXIT
"$NM" -D --defined-only "$SHERPA_SO" | awk '{print $3}' | sort -u > "$EXPORTED_SYMS"
MISSING=0
COUNT=0
while IFS= read -r sym; do
  COUNT=$((COUNT + 1))
  if ! grep -Fxq "$sym" "$EXPORTED_SYMS"; then
    echo "ERRO: símbolo não exportado em libsherpa-onnx-c-api.so: $sym" >&2
    MISSING=$((MISSING + 1))
  fi
done < <("$NM" -D -u "$OUT_SO" | awk '{print $2}' | grep '^SherpaOnnx' | sort -u)

if [ "$MISSING" -ne 0 ]; then
  echo "Falha: $MISSING/$COUNT símbolos ausentes." >&2
  exit 1
fi
echo "OK: $COUNT/$COUNT símbolos SherpaOnnx* resolvidos em libsherpa-onnx-c-api.so"

echo "=== Símbolos JNI exportados ==="
"$NM" -D --defined-only "$OUT_SO" | awk '{print $3}' | grep '^Java_com_superlooi_nsh_NixSherpaJni_'
echo "BUILD_SHERPA_JNI_OK=$OUT_SO"
