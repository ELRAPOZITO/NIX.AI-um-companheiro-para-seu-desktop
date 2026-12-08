#!/usr/bin/env bash
# Prepara, extrai e valida no notebook (ESTRELINHA) os 5 pacotes neurais offline do NIX Hearing & Voice:
#   1. Silero VAD v5 (silero_vad_v5.onnx)
#   2. Sherpa KWS (reaproveita sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20 já em cache)
#   3. Whisper INT8 multilíngue PT-BR (sherpa-onnx-whisper-base -> *.int8.onnx)
#   4. Piper VITS PT-BR (vits-piper-pt_BR-faber-medium e vits-piper-pt_BR-cadu-medium)
#   5. Kokoro-82M Multi-Lang INT8 (kokoro-int8-multi-lang-v1_0)
#
# NÃO toca nem envia nada ao S23 Ultra. Gera manifesto SHA-256 + licenças + layout pronto para deploy futuro.
set -euo pipefail

CACHE_ROOT="${NIX_AUDIO_PACKS_DIR:-$HOME/.cache/nix-s23-audio-packs}"
DL_DIR="$CACHE_ROOT/downloads"
STAGED_HEARING="$CACHE_ROOT/staged/hearing"
STAGED_VOICE="$CACHE_ROOT/staged/voice"
SHERPA_KWS_SRC="${SHERPA_KWS_SRC:-$HOME/.cache/super-looi/sherpa-onnx/v1.12.26/model/sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20}"

mkdir -p "$DL_DIR" "$STAGED_HEARING/whisper-int8" "$STAGED_HEARING/kws" "$STAGED_VOICE"

fetch_if_missing() {
  local url="$1"
  local dest="$2"
  if [ -s "$dest" ]; then
    echo "[cache] $(basename "$dest") ($(du -h "$dest" | cut -f1))"
  else
    echo "[download] $(basename "$dest")..."
    curl -fL --retry 3 --connect-timeout 20 "$url" -o "$dest.part"
    mv "$dest.part" "$dest"
    echo "[ok] $(basename "$dest") ($(du -h "$dest" | cut -f1))"
  fi
}

BASE_ASR="https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models"
BASE_TTS="https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models"

# 1. Silero VAD v5 (MIT)
fetch_if_missing "$BASE_ASR/silero_vad_v5.onnx" "$DL_DIR/silero_vad_v5.onnx"
cp -f "$DL_DIR/silero_vad_v5.onnx" "$STAGED_HEARING/silero_vad.onnx"

# 2. Sherpa KWS (Apache-2.0 — reaproveita o cache validado do projeto)
if [ -d "$SHERPA_KWS_SRC" ]; then
  cp -f "$SHERPA_KWS_SRC/encoder-epoch-13-avg-2-chunk-16-left-64.int8.onnx" "$STAGED_HEARING/kws/"
  cp -f "$SHERPA_KWS_SRC/decoder-epoch-13-avg-2-chunk-16-left-64.onnx" "$STAGED_HEARING/kws/"
  cp -f "$SHERPA_KWS_SRC/joiner-epoch-13-avg-2-chunk-16-left-64.int8.onnx" "$STAGED_HEARING/kws/"
  cp -f "$SHERPA_KWS_SRC/tokens.txt" "$STAGED_HEARING/kws/"
  # Palavra de ativação "NIX" em fonemas ARPAbet verificados contra tokens.txt (en.phone: NIX -> N IH1 K S)
  # Inclui variantes naturais de falantes PT-BR: [niks] (IY1), [nɪks] (IH1), [nikis] epentético, [nikʃ] e "Oi NIX"
  cat > "$STAGED_HEARING/kws/keywords.txt" <<'KW'
N IY1 K S :1.5 #0.25 @NIX
N IH1 K S :1.5 #0.25 @NIX
N IY1 K IH0 S :1.5 #0.28 @NIX
N IH1 K IH0 S :1.5 #0.28 @NIX
N IY1 K SH :1.5 #0.30 @NIX
OY1 N IY1 K S :1.2 #0.25 @OI_NIX
KW
  echo "[ok] Sherpa KWS preparado com fonemas ARPAbet PT-BR validados"
else
  echo "Aviso: cache KWS não encontrado em $SHERPA_KWS_SRC" >&2
fi

# 3. Whisper INT8 multilíngue PT-BR (MIT)
fetch_if_missing "$BASE_ASR/sherpa-onnx-whisper-base.tar.bz2" "$DL_DIR/sherpa-onnx-whisper-base.tar.bz2"
if [ ! -f "$STAGED_HEARING/whisper-int8/base-encoder.int8.onnx" ]; then
  TMP_W="$(mktemp -d)"
  tar -xjf "$DL_DIR/sherpa-onnx-whisper-base.tar.bz2" -C "$TMP_W"
  cp -f "$TMP_W"/sherpa-onnx-whisper-base/*int8.onnx "$STAGED_HEARING/whisper-int8/"
  cp -f "$TMP_W"/sherpa-onnx-whisper-base/*tokens.txt "$STAGED_HEARING/whisper-int8/"
  rm -rf "$TMP_W"
fi
echo "[ok] Whisper INT8 preparado ($(du -sh "$STAGED_HEARING/whisper-int8" | cut -f1))"

# 4. Piper VITS PT-BR — Faber Medium + Cadu Medium (MIT / Piper Voices)
for voice in vits-piper-pt_BR-faber-medium vits-piper-pt_BR-cadu-medium; do
  fetch_if_missing "$BASE_TTS/${voice}.tar.bz2" "$DL_DIR/${voice}.tar.bz2"
  if [ ! -d "$STAGED_VOICE/$voice" ]; then
    tar -xjf "$DL_DIR/${voice}.tar.bz2" -C "$STAGED_VOICE"
  fi
  echo "[ok] Piper $voice preparado ($(du -sh "$STAGED_VOICE/$voice" | cut -f1))"
done

# 5. Kokoro-82M Multi-Lang INT8 v1.0 (Apache-2.0 — inclui vozes PT-BR pf_dora, pm_alex, pm_santa)
fetch_if_missing "$BASE_TTS/kokoro-int8-multi-lang-v1_0.tar.bz2" "$DL_DIR/kokoro-int8-multi-lang-v1_0.tar.bz2"
if [ ! -d "$STAGED_VOICE/kokoro-int8-multi-lang-v1_0" ]; then
  tar -xjf "$DL_DIR/kokoro-int8-multi-lang-v1_0.tar.bz2" -C "$STAGED_VOICE"
fi
echo "[ok] Kokoro-82M INT8 preparado ($(du -sh "$STAGED_VOICE/kokoro-int8-multi-lang-v1_0" | cut -f1))"

# Gera manifesto SHA-256 + verificação de integridade estrutural de cada pacote
python3 - "$CACHE_ROOT" <<'PY'
import hashlib, json, os, sys

root = sys.argv[1]
hearing = os.path.join(root, "staged", "hearing")
voice = os.path.join(root, "staged", "voice")

def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()

def verify_onnx(path):
    assert os.path.isfile(path) and os.path.getsize(path) > 1024, f"ONNX inválido: {path}"
    return {"file": os.path.basename(path), "bytes": os.path.getsize(path), "sha256": sha256(path)}

manifest = {
    "sherpa_onnx_target_version": "v1.12.26",
    "verified_on_host_only": True,
    "hardware_validation_pending": True,
    "packs": {}
}

# 1. Silero VAD v5
vad_file = os.path.join(hearing, "silero_vad.onnx")
manifest["packs"]["silero_vad_v5"] = {
    "role": "VAD (início/fim de fala)",
    "license": "MIT",
    "source": "k2-fsa/sherpa-onnx asr-models/silero_vad_v5.onnx",
    "files": [verify_onnx(vad_file)],
}

# 2. Sherpa KWS
kws_dir = os.path.join(hearing, "kws")
kws_files = [
    verify_onnx(os.path.join(kws_dir, "encoder-epoch-13-avg-2-chunk-16-left-64.int8.onnx")),
    verify_onnx(os.path.join(kws_dir, "decoder-epoch-13-avg-2-chunk-16-left-64.onnx")),
    verify_onnx(os.path.join(kws_dir, "joiner-epoch-13-avg-2-chunk-16-left-64.int8.onnx")),
]
assert os.path.isfile(os.path.join(kws_dir, "tokens.txt"))
assert os.path.isfile(os.path.join(kws_dir, "keywords.txt"))
# Valida que TODOS os fonemas em keywords.txt existem em tokens.txt (evita falha silenciosa no KWS!)
valid_tokens = set()
with open(os.path.join(kws_dir, "tokens.txt"), encoding="utf-8") as tf:
    for line in tf:
        parts = line.strip().split()
        if parts:
            valid_tokens.add(parts[0])
with open(os.path.join(kws_dir, "keywords.txt"), encoding="utf-8") as kf:
    for raw in kf:
        line = raw.strip()
        if not line:
            continue
        for tok in line.split():
            if tok.startswith((":", "#", "@")):
                continue
            assert tok in valid_tokens, f"Token KWS inválido em keywords.txt (ausente em tokens.txt): {tok}"
manifest["packs"]["sherpa_kws"] = {
    "role": "Wake word configurável (NIX — fonemas ARPAbet adaptados para PT-BR)",
    "license": "Apache-2.0",
    "source": "k2-fsa/sherpa-onnx kws-models/sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20",
    "files": kws_files,
}

# 3. Whisper INT8
w_dir = os.path.join(hearing, "whisper-int8")
w_files = [
    verify_onnx(os.path.join(w_dir, "base-encoder.int8.onnx")),
    verify_onnx(os.path.join(w_dir, "base-decoder.int8.onnx")),
]
assert os.path.isfile(os.path.join(w_dir, "base-tokens.txt"))
manifest["packs"]["whisper_base_int8"] = {
    "role": "STT offline multilíngue (PT-BR)",
    "license": "MIT (OpenAI Whisper)",
    "source": "k2-fsa/sherpa-onnx asr-models/sherpa-onnx-whisper-base.tar.bz2 (somente pesos INT8)",
    "files": w_files,
}

# 4. Piper PT-BR
for v in ["vits-piper-pt_BR-faber-medium", "vits-piper-pt_BR-cadu-medium"]:
    vdir = os.path.join(voice, v)
    onnx_files = [os.path.join(vdir, f) for f in sorted(os.listdir(vdir)) if f.endswith(".onnx")]
    assert onnx_files, f"Sem ONNX em {vdir}"
    assert os.path.isfile(os.path.join(vdir, "tokens.txt"))
    assert os.path.isdir(os.path.join(vdir, "espeak-ng-data"))
    manifest["packs"][v] = {
        "role": "TTS neural PT-BR (leve/econômico)",
        "license": "MIT / Piper Voices (Rhasspy / MODEL_CARD incluído no pacote)",
        "source": f"k2-fsa/sherpa-onnx tts-models/{v}.tar.bz2",
        "files": [verify_onnx(onnx_files[0])],
    }

# 5. Kokoro-82M INT8
kdir = os.path.join(voice, "kokoro-int8-multi-lang-v1_0")
k_onnx = os.path.join(kdir, "model.int8.onnx")
k_voices = os.path.join(kdir, "voices.bin")
assert os.path.isfile(k_voices) and os.path.getsize(k_voices) > 10000
assert os.path.isfile(os.path.join(kdir, "tokens.txt"))
assert os.path.isdir(os.path.join(kdir, "espeak-ng-data"))
manifest["packs"]["kokoro_int8_multi_lang_v1_0"] = {
    "role": "TTS neural expressivo multi-idioma (PT-BR: pf_dora, pm_alex, pm_santa)",
    "license": "Apache-2.0 (Hexgrad Kokoro-82M)",
    "source": "k2-fsa/sherpa-onnx tts-models/kokoro-int8-multi-lang-v1_0.tar.bz2",
    "files": [
        verify_onnx(k_onnx),
        {"file": "voices.bin", "bytes": os.path.getsize(k_voices), "sha256": sha256(k_voices)},
    ],
}

out_path = os.path.join(root, "PACKS_MANIFEST.json")
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2, ensure_ascii=False)
print(f"MANIFEST_OK={out_path}")
for name, info in manifest["packs"].items():
    total_mb = sum(x["bytes"] for x in info["files"]) / (1024 * 1024)
    print(f"  - {name}: {total_mb:.1f} MB | {info['license']}")
PY
