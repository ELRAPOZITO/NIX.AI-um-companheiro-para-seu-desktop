#!/usr/bin/env bash
# Harness de telemetria e verificação para a Suíte Integrada de Validação Multimodal do NIX (1.18.13-s23npu) no SM-S918B.
#
# TRAVA DE SEGURANÇA:
#   NÃO executa no S23 Ultra sem NIX_POWER_MODULE_VALIDATED=1 (somente após o Maicon confirmar a instalação
#   e validação do novo módulo de alimentação!).
#
# Modos:
#   --preflight   : valida segurança elétrica/térmica, permissões, pacotes locais e ausência de órfãos
#   --sensors     : audita desligamento imediato de microfone (audio_flinger) e câmera (media.camera)
#   --telemetry   : captura snapshot contínuo (RAM, Swap, PSI, PIDs, GPU busy, bateria, temp, FDs)
#   --latency     : acompanha logcat em tempo real medindo VAD -> Whisper -> LLM SSE -> AudioTrack
set -euo pipefail

if [ "${NIX_POWER_MODULE_VALIDATED:-0}" != "1" ]; then
  echo "BLOQUEADO POR SEGURANÇA ELÉTRICA:" >&2
  echo "  Defina NIX_POWER_MODULE_VALIDATED=1 somente após confirmar a instalação e validação do novo módulo de alimentação no S23 Ultra." >&2
  exit 1
fi

ADB_BIN="${ADB_BIN:-adb}"
PKG="com.nixdesk.app.nora"
MODE="${1:---preflight}"

check_safety_gate() {
  echo "=== [GATE] Verificação elétrica e térmica do SM-S918B ==="
  local temp_raw volt_mv
  temp_raw="$("$ADB_BIN" shell "cat /sys/class/power_supply/battery/temp 2>/dev/null || echo -999" | tr -d '\r')"
  volt_mv="$("$ADB_BIN" shell "cat /sys/class/power_supply/battery/voltage_now 2>/dev/null || echo 0" | tr -d '\r')"
  if [ "$volt_mv" -gt 100000 ]; then
    volt_mv=$((volt_mv / 1000))
  fi
  echo "  Bateria: temp_deciC=$temp_raw | voltage_mV=$volt_mv"
  if [ "$temp_raw" -lt 100 ] || [ "$temp_raw" -gt 430 ]; then
    echo "ERRO [GATE]: temperatura da bateria fora da faixa segura ($temp_raw deci-°C). Abortando!" >&2
    exit 2
  fi
  if [ "$volt_mv" -lt 3550 ]; then
    echo "ERRO [GATE]: tensão da bateria baixa demais (${volt_mv} mV). Abortando!" >&2
    exit 2
  fi
  echo "  [OK] Gate elétrico/térmico aprovado."
}

cmd_preflight() {
  check_safety_gate
  echo "=== [PREFLIGHT] Versão instalada, bibliotecas, modelos e órfãos ==="
  "$ADB_BIN" shell "dumpsys package $PKG | grep -E 'versionCode=|versionName=' | head -n 4"
  echo "--- Processos ativos ($PKG / libnix_server.so) ---"
  "$ADB_BIN" shell "ps -A | grep -E '$PKG|libnix_server' || echo '(nenhum processo ativo)'"
  echo "--- Pacotes de audição e voz ---"
  "$ADB_BIN" shell "ls -la /sdcard/Android/data/$PKG/files/models/hearing /sdcard/Android/data/$PKG/files/models/voice 2>/dev/null || echo '(ainda não implantados)'"
  echo "--- Permissões concedidas ---"
  "$ADB_BIN" shell "dumpsys package $PKG | grep -E 'android\.permission\.(RECORD_AUDIO|CAMERA|POST_NOTIFICATIONS)' | head -n 12"
  echo "--- Memória atual ---"
  "$ADB_BIN" shell "grep -E 'MemTotal|MemAvailable|SwapTotal|SwapFree' /proc/meminfo && cat /proc/pressure/memory"
}

cmd_sensors() {
  echo "=== [SENSORES] Verificação de desligamento físico (Mic & Câmera) ==="
  echo "--- AudioRecord / clientes ativos (audio_flinger) ---"
  "$ADB_BIN" shell "dumpsys media.audio_flinger | grep -i -E 'RecordThread|$PKG|Active tracks' | head -n 20" || true
  echo "--- Câmera / clientes ativos (media.camera) ---"
  "$ADB_BIN" shell "dumpsys media.camera | grep -i -E 'Active Camera Clients|$PKG|Client:' | head -n 20" || true
}

cmd_telemetry() {
  check_safety_gate
  local interval="${2:-5}"
  echo "=== [TELEMETRIA] Amostragem a cada ${interval}s (Ctrl+C para encerrar) ==="
  while true; do
    ts="$(date '+%H:%M:%S')"
    "$ADB_BIN" shell "
      mem=\$(awk '/MemAvailable/{a=\$2}/SwapFree/{s=\$2}END{printf \"MemAvail=%dMB SwapFree=%dMB\", a/1024, s/1024}' /proc/meminfo)
      psi=\$(awk '/^full/{print \$2}' /proc/pressure/memory 2>/dev/null)
      gpu=\$(cat /sys/class/kgsl/kgsl-3d0/gpu_busy_percentage 2>/dev/null || echo 'n/a')
      temp=\$(cat /sys/class/power_supply/battery/temp 2>/dev/null || echo 'n/a')
      volt=\$(cat /sys/class/power_supply/battery/voltage_now 2>/dev/null || echo 'n/a')
      srv_pids=\$(pidof libnix_server.so 2>/dev/null || echo 'none')
      app_pid=\$(pidof $PKG 2>/dev/null || echo 'none')
      app_fds='n/a'
      if [ \"\$app_pid\" != 'none' ]; then app_fds=\$(ls /proc/\$app_pid/fd 2>/dev/null | wc -l); fi
      echo \"[$ts] \$mem | PSI_full=\$psi | GPU=\$gpu | batt_dC=\$temp | uV=\$volt | app_pid=\$app_pid(fds=\$app_fds) | srv_pids=\$srv_pids\"
    "
    sleep "$interval"
  done
}

cmd_latency() {
  check_safety_gate
  echo "=== [LATÊNCIA] Logcat em tempo real (NixAudioPipeline / NixSherpaJni / NixLocalEngine) ==="
  "$ADB_BIN" logcat -v time -s NixAudioPipeline:I NixSherpaJni:I NixLocalEngine:I AndroidRuntime:E libc:F
}

case "$MODE" in
  --preflight) cmd_preflight ;;
  --sensors)   cmd_sensors ;;
  --telemetry) cmd_telemetry "$@" ;;
  --latency)   cmd_latency ;;
  *)
    echo "Uso: NIX_POWER_MODULE_VALIDATED=1 $0 [--preflight|--sensors|--telemetry [seg]|--latency]" >&2
    exit 1
    ;;
esac
