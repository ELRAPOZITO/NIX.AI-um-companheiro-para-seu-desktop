#!/usr/bin/env bash
# Atalho compatível que delega ao NIX Neural Pack Installer (scripts/s23/deploy-multimodal-packs.sh).
set -euo pipefail
exec "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/deploy-multimodal-packs.sh" "$@"
