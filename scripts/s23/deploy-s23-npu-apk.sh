#!/usr/bin/env bash
# Instala o APK experimental NIX.AI S23 NPU (com.nixdesk.app.nora) no SM-S918B via ADB Wi-Fi
# e disponibiliza os modelos GGUF locais em /sdcard/Android/data/com.nixdesk.app.nora/files/models/.
set -euo pipefail

APK="${1:-$HOME/nix-build/s23-npu-exp/NIX.AI S23 NPU.apk}"
if [ ! -f "$APK" ]; then
  echo "Erro: APK não encontrado em $APK" >&2
  exit 1
fi

WIN_APK="$(wslpath -w "$APK")"

/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile -Command "
\$adb = 'C:\Users\foxne\Downloads\platform-tools-latest-windows\platform-tools\adb.exe'
Write-Host '=== 1. Verificando dispositivo SM-S918B ==='
\$dev = (& \$adb devices -l) -join \"\`n\"
Write-Host \$dev
if (\$dev -notmatch 'SM_S918B') { throw 'SM-S918B nao conectado via ADB Wi-Fi.' }

Write-Host '=== 2. Instalando APK experimental com.nixdesk.app.nora ==='
& \$adb install -r '$WIN_APK'

Write-Host '=== 3. Preparando modelos GGUF no diretorio do app ==='
& \$adb shell '
MOD_DST=/sdcard/Android/data/com.nixdesk.app.nora/files/models
MOD_SRC=/data/local/tmp/nix-ai/models
mkdir -p \"\$MOD_DST\"
for m in Qwen3-4B-Instruct-2507-Q4_0.gguf Qwen3-0.6B-Q8_0.gguf; do
  if [ -f \"\$MOD_SRC/\$m\" ] && [ ! -f \"\$MOD_DST/\$m\" ]; then
    cp \"\$MOD_SRC/\$m\" \"\$MOD_DST/\$m\"
  fi
done
ls -lh \"\$MOD_DST\"
'
Write-Host '=== 4. Conferindo pacotes instalados ==='
& \$adb shell 'pm list packages --user 0 | grep -i nix'
" < /dev/null
