#!/usr/bin/env bash
# NIX Neural Pack Installer — Instala pacotes neurais multimodais (Audição, Voz e Visão)
# em qualquer dispositivo Android ARM64 conectado via ADB (USB ou Wi-Fi), validando SHA-256,
# espaço livre e preservando integralmente modelos GGUF, dados e memórias existentes.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CACHE_ROOT="${NIX_AUDIO_PACKS_DIR:-$HOME/.cache/nix-s23-audio-packs}"
STAGED="$CACHE_ROOT/staged"
APP_PKG="${NIX_ANDROID_PACKAGE:-com.nixdesk.app.nora}"
DEST="/sdcard/Android/data/${APP_PKG}/files/models"

if [ ! -f "$CACHE_ROOT/PACKS_MANIFEST.json" ]; then
  echo "Erro: execute scripts/s23/prepare-multimodal-packs.sh primeiro para preparar os pacotes." >&2
  exit 1
fi

echo "=== 1. Validando integridade SHA-256 dos pacotes neurais ==="
"$REPO_ROOT/scripts/s23/verify-multimodal-packs.sh"

if command -v wslpath >/dev/null 2>&1 && [ -x "/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe" ]; then
  WIN_HEARING="$(wslpath -w "$STAGED/hearing")"
  WIN_VOICE="$(wslpath -w "$STAGED/voice")"
  WIN_MMPROJ="$(wslpath -w "$CACHE_ROOT/downloads/mmproj-gemma-4-E4B-it-Q8_0.gguf")"
  ADB_WIN="${NIX_ADB_WIN:-C:\Users\foxne\Downloads\platform-tools-latest-windows\platform-tools\adb.exe}"

  /mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile -Command "
\$adb = '$ADB_WIN'
\$devLine = (& \$adb devices -l) | Where-Object { \$_ -match '\sdevice\s' } | Select-Object -First 1
if (-not \$devLine) { throw 'Nenhum dispositivo Android conectado via ADB.' }
\$serial = (\$devLine -split '\s+')[0]
Write-Host \"Dispositivo Android detectado: \$serial\"
\$abi = (& \$adb -s \$serial shell getprop ro.product.cpu.abi).Trim()
if (\$abi -ne 'arm64-v8a') { throw \"ABI incompatível: \$abi (requer arm64-v8a).\" }
Write-Host '=== 2. Conferindo espaço livre e preparando pastas (preservando modelos existentes) ==='
& \$adb -s \$serial shell 'df -h /sdcard | tail -n 1; mkdir -p $DEST/hearing $DEST/voice'
Write-Host '=== 3. Instalando pacotes de Audição (Silero VAD v5, Sherpa KWS PT-BR, Whisper Base INT8) ==='
& \$adb -s \$serial push '$WIN_HEARING\.' '$DEST/hearing/'
Write-Host '=== 4. Instalando pacotes de Voz (Piper Faber/Cadu PT-BR, Kokoro-82M INT8 + Dora/Alex/Santa) ==='
& \$adb -s \$serial push '$WIN_VOICE\.' '$DEST/voice/'
Write-Host '=== 5. Instalando projetor visual (mmproj-gemma-4-E4B-it-Q8_0.gguf) ==='
& \$adb -s \$serial push '$WIN_MMPROJ' '$DEST/mmproj-gemma-4-E4B-it-Q8_0.gguf'
Write-Host '=== 6. Conferindo estrutura instalada no aparelho ==='
& \$adb -s \$serial shell 'ls -lh $DEST $DEST/hearing $DEST/hearing/whisper-int8 $DEST/hearing/kws $DEST/voice'
" < /dev/null
else
  ADB_BIN="${ADB:-adb}"
  SERIAL="$("$ADB_BIN" devices | awk '$2 == "device" { print $1; exit }')"
  if [ -z "$SERIAL" ]; then
    echo "Erro: nenhum dispositivo Android conectado via ADB." >&2
    exit 1
  fi
  ABI="$("$ADB_BIN" -s "$SERIAL" shell getprop ro.product.cpu.abi | tr -d '\r')"
  if [ "$ABI" != "arm64-v8a" ]; then
    echo "Erro: ABI incompatível ($ABI; requer arm64-v8a)." >&2
    exit 1
  fi
  "$ADB_BIN" -s "$SERIAL" shell "mkdir -p '$DEST/hearing' '$DEST/voice'"
  "$ADB_BIN" -s "$SERIAL" push "$STAGED/hearing/." "$DEST/hearing/"
  "$ADB_BIN" -s "$SERIAL" push "$STAGED/voice/." "$DEST/voice/"
  "$ADB_BIN" -s "$SERIAL" push "$CACHE_ROOT/downloads/mmproj-gemma-4-E4B-it-Q8_0.gguf" "$DEST/mmproj-gemma-4-E4B-it-Q8_0.gguf"
  "$ADB_BIN" -s "$SERIAL" shell "ls -lh '$DEST' '$DEST/hearing' '$DEST/voice'"
fi

echo "DEPLOY_MULTIMODAL_PACKS_OK=$DEST"
