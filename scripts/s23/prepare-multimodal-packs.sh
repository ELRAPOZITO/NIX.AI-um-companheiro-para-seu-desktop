#!/usr/bin/env bash
# Prepara e verifica no notebook (ESTRELINHA) TODOS os pacotes neurais multimodais offline do NIX:
#   - Audição & Voz (via prepare-audio-packs.sh): Silero VAD v5, Sherpa KWS PT-BR, Whisper Base INT8,
#     Piper PT-BR (Faber + Cadu) e Kokoro-82M Multi-Lang INT8
#   - Visão (mmproj): mmproj-gemma-4-E4B-it-Q8_0.gguf (ggml-org oficial, Apache-2.0)
#
# NÃO envia nada ao S23 Ultra; gera manifesto SHA-256 completo em PACKS_MANIFEST.json.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CACHE_ROOT="${NIX_AUDIO_PACKS_DIR:-$HOME/.cache/nix-s23-audio-packs}"
DL_DIR="$CACHE_ROOT/downloads"
STAGED_VISION="$CACHE_ROOT/staged/vision"

mkdir -p "$DL_DIR" "$STAGED_VISION"

# 1. Prepara todos os 5 pacotes neurais de Audição & Voz
bash "$SCRIPT_DIR/prepare-audio-packs.sh"

# 2. Prepara o projetor visual oficial do Gemma 4 E4B (ggml-org, Apache-2.0)
MMPROJ_NAME="mmproj-gemma-4-E4B-it-Q8_0.gguf"
MMPROJ_URL="https://huggingface.co/ggml-org/gemma-4-E4B-it-GGUF/resolve/main/${MMPROJ_NAME}"
MMPROJ_DL="$DL_DIR/${MMPROJ_NAME}"
MMPROJ_STAGED="$STAGED_VISION/${MMPROJ_NAME}"

if [ -s "$MMPROJ_DL" ]; then
  echo "[cache] $MMPROJ_NAME ($(du -h "$MMPROJ_DL" | cut -f1))"
else
  echo "[download] $MMPROJ_NAME..."
  curl -fL --retry 3 --connect-timeout 25 "$MMPROJ_URL" -o "$MMPROJ_DL.part"
  mv "$MMPROJ_DL.part" "$MMPROJ_DL"
  echo "[ok] $MMPROJ_NAME ($(du -h "$MMPROJ_DL" | cut -f1))"
fi
ln -sf "$MMPROJ_DL" "$MMPROJ_STAGED"

# 3. Valida cabeçalho mágico GGUF + SHA-256 e incorpora no PACKS_MANIFEST.json
python3 - "$CACHE_ROOT" "$MMPROJ_DL" <<'PY'
import hashlib, json, os, sys

root, mmproj = sys.argv[1], sys.argv[2]
with open(mmproj, "rb") as f:
    magic = f.read(4)
assert magic == b"GGUF", f"Cabeçalho GGUF inválido em {mmproj}: {magic!r}"
size = os.path.getsize(mmproj)
assert size > 200 * 1024 * 1024, f"Tamanho inesperado para mmproj: {size}"

h = hashlib.sha256()
with open(mmproj, "rb") as f:
    for chunk in iter(lambda: f.read(1 << 20), b""):
        h.update(chunk)

manifest_path = os.path.join(root, "PACKS_MANIFEST.json")
with open(manifest_path, "r", encoding="utf-8") as f:
    manifest = json.load(f)

manifest["packs"]["mmproj_gemma4_e4b_q8_0"] = {
    "role": "Projetor visual multimodal (libmtmd.so CPU Kryo -mmdev none + Gemma 4 E4B HTP0)",
    "license": "Gemma Terms / Apache-2.0 (ggml-org/gemma-4-E4B-it-GGUF)",
    "source": "https://huggingface.co/ggml-org/gemma-4-E4B-it-GGUF/resolve/main/mmproj-gemma-4-E4B-it-Q8_0.gguf",
    "files": [{"file": os.path.basename(mmproj), "bytes": size, "sha256": h.hexdigest()}],
}
with open(manifest_path, "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2, ensure_ascii=False)

print(f"MULTIMODAL_MANIFEST_OK={manifest_path} (packs={len(manifest['packs'])}, mmproj={size/(1024*1024):.1f} MB)")
PY
