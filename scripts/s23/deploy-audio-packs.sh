#!/usr/bin/env bash
# Envia os pacotes neurais de Audição & Voz já validados para o armazenamento do app no S23 Ultra.
# ATENÇÃO: executar SOMENTE após o Maicon confirmar a instalação e validação do novo módulo de alimentação!
set -euo pipefail

if [ "${NIX_POWER_MODULE_VALIDATED:-0}" != "1" ]; then
  echo "BLOQUEADO POR SEGURANÇA: defina NIX_POWER_MODULE_VALIDATED=1 somente após validar o novo módulo de alimentação no S23 Ultra." >&2
  exit 1
fi

CACHE_ROOT="${NIX_AUDIO_PACKS_DIR:-$HOME/.cache/nix-s23-audio-packs}"
STAGED="$CACHE_ROOT/staged"
ADB_BIN="${ADB_BIN:-adb}"
DEST="/sdcard/Android/data/com.nixdesk.app.nora/files/models"

if [ ! -f "$CACHE_ROOT/PACKS_MANIFEST.json" ]; then
  echo "Erro: execute scripts/s23/prepare-audio-packs.sh primeiro no notebook." >&2
  exit 1
fi

"$ADB_BIN" shell "mkdir -p '$DEST/hearing' '$DEST/voice'"
"$ADB_BIN" push "$STAGED/hearing/." "$DEST/hearing/"
"$ADB_BIN" push "$STAGED/voice/." "$DEST/voice/"
echo "DEPLOY_AUDIO_PACKS_OK=$DEST"
