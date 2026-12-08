#!/usr/bin/env bash
# Instala a versão 1.18.18-s23npu (build 48 — NIX Agent Evolution 1.0: Remoção ResponsePreview, Device Agent, Permission Manager, Internet Engine, Online Awareness e Atividades) no Galaxy S23 Ultra (SM-S918B) via ADB Wi-Fi
# utilizando `adb install -r` (preservando 100% dos dados, modelos GGUF, memórias e histórico).
#
# NÃO envia pacotes neurais nem inicia testes intensivos sem NIX_POWER_MODULE_VALIDATED=1.
set -euo pipefail

APK="${1:-$HOME/nix-build/s23-npu-exp/NIX.AI S23 NPU.apk}"
if [ ! -f "$APK" ]; then
  echo "Erro: APK não encontrado em $APK" >&2
  exit 1
fi

TOOLS="${ANDROID_HOME:-$HOME/Android/Sdk}/build-tools/36.0.0"
echo "=== 1. Verificando assinatura e alinhamento 16 KB do APK ==="
"$TOOLS/apksigner" verify --print-certs "$APK" >/dev/null
"$TOOLS/zipalign" -c -P 16 4 "$APK"
"$TOOLS/aapt2" dump badging "$APK" | grep -E '^(package:|native-code:|application-label:)'

WIN_APK="$(wslpath -w "$APK")"
echo "=== 2. Instalando via ADB Wi-Fi (adb install -r, preservando dados) ==="
/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile -Command "
\$adb = 'C:\Users\foxne\Downloads\platform-tools-latest-windows\platform-tools\adb.exe'
\$dev = (& \$adb devices -l) -join \"\`n\"
Write-Host \$dev
if (\$dev -notmatch 'SM_S918B') { throw 'SM-S918B nao conectado via ADB Wi-Fi.' }
& \$adb install -r '$WIN_APK'
if (\$LASTEXITCODE -ne 0) { throw \"adb install -r falhou (\$LASTEXITCODE)\" }
(& \$adb shell dumpsys package com.nixdesk.app.nora) | Select-String -Pattern 'versionCode=|versionName=|lastUpdateTime='
" < /dev/null

echo "INSTALL_1_18_14_OK=$APK"
echo "Nota: pacotes neurais (mmproj + audição + voz) permanecem bloqueados até NIX_POWER_MODULE_VALIDATED=1."
