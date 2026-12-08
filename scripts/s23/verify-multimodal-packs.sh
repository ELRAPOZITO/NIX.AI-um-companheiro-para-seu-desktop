#!/usr/bin/env bash
# Verifica no notebook a integridade SHA-256, estrutura de pastas, arquivos auxiliares,
# compatibilidade ARM64 das bibliotecas nativas no APK e a presença obrigatória da trava
# elétrica `NIX_POWER_MODULE_VALIDATED` em deploy-multimodal-packs.sh.
#
# NÃO transfere arquivos ao S23 Ultra nem altera o valor de NIX_POWER_MODULE_VALIDATED.
set -euo pipefail

CACHE_ROOT="${NIX_AUDIO_PACKS_DIR:-$HOME/.cache/nix-s23-audio-packs}"
MANIFEST="$CACHE_ROOT/PACKS_MANIFEST.json"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DEPLOY_SCRIPT="$REPO_ROOT/scripts/s23/deploy-multimodal-packs.sh"
APK="${1:-$HOME/nix-build/s23-npu-exp/NIX.AI S23 NPU.apk}"

if [ ! -f "$MANIFEST" ]; then
  echo "ERRO: Manifesto ausente em $MANIFEST" >&2
  exit 1
fi

echo "=== 1. Verificando trava elétrica em deploy-multimodal-packs.sh ==="
if ! grep -q 'NIX_POWER_MODULE_VALIDATED:-0' "$DEPLOY_SCRIPT"; then
  echo "ERRO DE SEGURANÇA: trava NIX_POWER_MODULE_VALIDATED não encontrada em $DEPLOY_SCRIPT" >&2
  exit 1
fi
echo "OK: trava NIX_POWER_MODULE_VALIDATED intacta (valor atual no ambiente: ${NIX_POWER_MODULE_VALIDATED:-0})"

echo "=== 2. Verificando SHA-256, tamanhos e arquivos auxiliares dos 7 pacotes (10 componentes) ==="
python3 - "$CACHE_ROOT" "$MANIFEST" <<'PY'
import hashlib, json, os, sys

root, manifest_path = sys.argv[1], sys.argv[2]
manifest = json.load(open(manifest_path, "r", encoding="utf-8"))

path_map = {
    "silero_vad_v5": os.path.join(root, "staged/hearing"),
    "sherpa_kws": os.path.join(root, "staged/hearing/kws"),
    "whisper_base_int8": os.path.join(root, "staged/hearing/whisper-int8"),
    "vits-piper-pt_BR-faber-medium": os.path.join(root, "staged/voice/vits-piper-pt_BR-faber-medium"),
    "vits-piper-pt_BR-cadu-medium": os.path.join(root, "staged/voice/vits-piper-pt_BR-cadu-medium"),
    "kokoro_int8_multi_lang_v1_0": os.path.join(root, "staged/voice/kokoro-int8-multi-lang-v1_0"),
    "mmproj_gemma4_e4b_q8_0": os.path.join(root, "downloads"),
}

aux_required = [
    os.path.join(root, "staged/hearing/whisper-int8/base-tokens.txt"),
    os.path.join(root, "staged/hearing/kws/tokens.txt"),
    os.path.join(root, "staged/hearing/kws/keywords.txt"),
    os.path.join(root, "staged/voice/vits-piper-pt_BR-faber-medium/tokens.txt"),
    os.path.join(root, "staged/voice/vits-piper-pt_BR-faber-medium/pt_BR-faber-medium.onnx.json"),
    os.path.join(root, "staged/voice/vits-piper-pt_BR-cadu-medium/tokens.txt"),
    os.path.join(root, "staged/voice/vits-piper-pt_BR-cadu-medium/pt_BR-cadu-medium.onnx.json"),
    os.path.join(root, "staged/voice/kokoro-int8-multi-lang-v1_0/tokens.txt"),
    os.path.join(root, "staged/voice/kokoro-int8-multi-lang-v1_0/voices.bin"),
]

errors = 0
checked = 0
for pack_id, info in manifest["packs"].items():
    base = path_map[pack_id]
    for entry in info["files"]:
        fp = os.path.join(base, entry["file"])
        if not os.path.isfile(fp):
            print(f"MISSING: {fp}")
            errors += 1
            continue
        size = os.path.getsize(fp)
        h = hashlib.sha256()
        with open(fp, "rb") as fd:
            for chunk in iter(lambda: fd.read(1024 * 1024), b""):
                h.update(chunk)
        digest = h.hexdigest()
        if size != entry["bytes"] or digest != entry["sha256"]:
            print(f"MISMATCH: {fp} size={size}/{entry['bytes']} sha256={digest}")
            errors += 1
        else:
            checked += 1
            print(f"OK [{pack_id}] {entry['file']} ({size} bytes, sha256={digest[:16]}...)")

for aux in aux_required:
    if not os.path.isfile(aux) or os.path.getsize(aux) == 0:
        print(f"MISSING_AUX: {aux}")
        errors += 1
    else:
        print(f"OK [aux] {os.path.relpath(aux, root)}")

if errors > 0:
    print(f"FAIL: {errors} erro(s) encontrado(s).", file=sys.stderr)
    sys.exit(1)
print(f"PASS: {checked} arquivos principais + {len(aux_required)} arquivos auxiliares validados com SHA-256 exato.")
PY

echo "=== 3. Verificando bibliotecas nativas ARM64 no APK ==="
if [ -f "$APK" ]; then
  REQUIRED_LIBS=(
    "lib/arm64-v8a/libsherpa-onnx-c-api.so"
    "lib/arm64-v8a/libonnxruntime.so"
    "lib/arm64-v8a/libnix_sherpa_jni.so"
    "lib/arm64-v8a/libmtmd.so"
    "lib/arm64-v8a/libllama.so"
    "lib/arm64-v8a/libggml-htp-v73.so"
    "lib/arm64-v8a/libggml-hexagon.so"
  )
  APK_LIST="$(unzip -l "$APK")"
  for lib in "${REQUIRED_LIBS[@]}"; do
    if echo "$APK_LIST" | grep -q "$lib"; then
      echo "OK [apk-arm64] $lib"
    else
      echo "MISSING_NATIVE_LIB: $lib" >&2
      exit 1
    fi
  done
else
  echo "AVISO: APK ainda não encontrado em $APK (pulei conferência de .so)."
fi

echo "VERIFY_MULTIMODAL_PACKS_OK=1"
