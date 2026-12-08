#!/usr/bin/env bash
# Transfere TODOS os pacotes neurais multimodais (Visão mmproj + Audição + Voz) para o S23 Ultra via ADB Wi-Fi.
# TRAVA DE SEGURANÇA: executar SOMENTE após o Maicon confirmar a instalação e validação do novo módulo de alimentação!
set -euo pipefail

if [ "${NIX_POWER_MODULE_VALIDATED:-0}" != "1" ]; then
  echo "BLOQUEADO POR SEGURANÇA: defina NIX_POWER_MODULE_VALIDATED=1 somente após confirmar a validação do novo módulo de alimentação no S23 Ultra." >&2
  exit 1
fi

CACHE_ROOT="${NIX_AUDIO_PACKS_DIR:-$HOME/.cache/nix-s23-audio-packs}"
STAGED="$CACHE_ROOT/staged"
DEST="/sdcard/Android/data/com.nixdesk.app.nora/files/models"

if [ ! -f "$CACHE_ROOT/PACKS_MANIFEST.json" ]; then
  echo "Erro: execute scripts/s23/prepare-multimodal-packs.sh primeiro no notebook." >&2
  exit 1
fi

WIN_HEARING="$(wslpath -w "$STAGED/hearing")"
WIN_VOICE="$(wslpath -w "$STAGED/voice")"
WIN_MMPROJ="$(wslpath -w "$CACHE_ROOT/downloads/mmproj-gemma-4-E4B-it-Q8_0.gguf")"

/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile -Command "
\$adb = 'C:\Users\foxne\Downloads\platform-tools-latest-windows\platform-tools\adb.exe'
\$devLine = (& \$adb devices -l) | Where-Object { \$_ -match 'SM_S918B' } | Select-Object -First 1
if (-not \$devLine) { throw 'SM-S918B nao conectado via ADB Wi-Fi.' }
\$serial = (\$devLine -split '\s+')[0]
Write-Host \"Dispositivo detectado: \$serial\"
& \$adb -s \$serial shell 'mkdir -p $DEST/hearing $DEST/voice'
Write-Host '=== 1. Enviando pacotes de Audicao (Silero VAD, Sherpa KWS PT-BR, Whisper INT8) ==='
& \$adb -s \$serial push '$WIN_HEARING\.' '$DEST/hearing/'
Write-Host '=== 2. Enviando pacotes de Voz (Piper PT-BR Faber/Cadu, Kokoro-82M INT8) ==='
& \$adb -s \$serial push '$WIN_VOICE\.' '$DEST/voice/'
Write-Host '=== 3. Enviando projetor visual (mmproj-gemma-4-E4B-it-Q8_0.gguf) ==='
& \$adb -s \$serial push '$WIN_MMPROJ' '$DEST/mmproj-gemma-4-E4B-it-Q8_0.gguf'
Write-Host '=== 4. Conferindo instalacao no S23 Ultra ==='
& \$adb -s \$serial shell 'ls -lh $DEST $DEST/hearing $DEST/voice'
" < /dev/null
echo "DEPLOY_MULTIMODAL_PACKS_OK=$DEST"
