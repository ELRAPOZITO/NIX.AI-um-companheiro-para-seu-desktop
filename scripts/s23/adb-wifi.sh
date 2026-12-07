#!/usr/bin/env bash
# Wrapper portatil WSL2/Linux para o gerenciador ADB sem fio do NIX (SM-S918B).
# Em WSL2, delega para o adb.exe do Windows para reutilizar o pareamento existente em %USERPROFILE%\.android.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if grep -qi microsoft /proc/version 2>/dev/null && command -v wslpath >/dev/null 2>&1; then
  PS_SCRIPT="$(wslpath -w "$SCRIPT_DIR/adb-wifi.ps1")"
  exec /mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe \
    -NoProfile -ExecutionPolicy Bypass -File "$PS_SCRIPT" "$@" < /dev/null
fi

# Fallback Linux nativo
ADB_BIN="${NIX_ADB_PATH:-$(command -v adb || true)}"
if [ -z "$ADB_BIN" ]; then
  echo "Erro: adb nao encontrado no PATH nem em NIX_ADB_PATH." >&2
  exit 1
fi

ACTION="${1:-status}"
shift || true

case "$ACTION" in
  status)
    "$ADB_BIN" version
    "$ADB_BIN" mdns services
    "$ADB_BIN" devices -l
    ;;
  connect)
    "$ADB_BIN" connect "${1:?Informe IP:PORTA}"
    "$ADB_BIN" devices -l
    ;;
  pair)
    "$ADB_BIN" pair "${1:?Informe IP:PORTA}" "${2:?Informe CODIGO}"
    ;;
  shell)
    "$ADB_BIN" shell "$@"
    ;;
  *)
    "$ADB_BIN" "$ACTION" "$@"
    ;;
esac
