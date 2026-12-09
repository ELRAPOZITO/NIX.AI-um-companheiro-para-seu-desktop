#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "=== [1/2] Compilando NIX.AI NPU Edition ==="
"$SCRIPT_DIR/build-npu.sh" "$@"
echo "=== [2/2] Compilando NIX.AI Universal Edition ==="
"$SCRIPT_DIR/build-universal.sh" "$@"
echo "BUILD_ALL_EDITIONS_OK=1"
