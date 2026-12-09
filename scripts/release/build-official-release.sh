#!/usr/bin/env bash
# Compila, assina oficialmente com o keystore de produção e valida as duas edições (NPU e Universal) do NIX.AI.
# - Nunca grava a senha em disco nem a passa na linha de comando (usa variável de ambiente em memória).
# - Valida GOOGLE_AUTH_PRODUCTION_READY=1 e atualiza release/SHA256SUMS.txt.
set -euo pipefail

PAUSE_AT_END=0
if [ "${1:-}" = "--pause" ]; then
  PAUSE_AT_END=1
fi

if [ -f "$HOME/.config/nix-dev/env.sh" ]; then
  # shellcheck disable=SC1091
  source "$HOME/.config/nix-dev/env.sh"
fi

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VERSION_BASE="${NIX_RELEASE_VERSION:-1.18.23}"
BUILD_NUMBER="${NIX_RELEASE_BUILD:-53}"
KEYSTORE_PATH="${NIX_KEYSTORE_PATH:-$HOME/.config/nix-signing/nix-release.p12}"
KEY_ALIAS="${NIX_KEY_ALIAS:-nix-release}"
GOOGLE_SERVICES="${NIX_GOOGLE_SERVICES_JSON:-$HOME/.config/nix-signing/google-services.json}"
LOG_FILE="/tmp/nix-official-build-${BUILD_NUMBER}.log"

cleanup_all() {
  local rc=$?
  unset NSH_KEYSTORE_PASSWORD NIX_KEYSTORE_PASS KS_PASS || true
  if [ "$PAUSE_AT_END" -eq 1 ]; then
    echo ""
    if [ "$rc" -eq 0 ]; then
      echo "================================================================="
      echo " COMPILAÇÃO E ASSINATURA OFICIAL CONCLUÍDAS COM SUCESSO!"
      echo "================================================================="
    else
      echo "================================================================="
      echo " ERRO NA COMPILAÇÃO OFICIAL (código $rc). Log: $LOG_FILE"
      echo "================================================================="
    fi
    read -r -p "Pressione Enter para fechar esta janela..." _ || true
  fi
}
trap cleanup_all EXIT

if [ ! -f "$GOOGLE_SERVICES" ] && [ -f "$REPO_ROOT/apps/nsh/google-services.json" ]; then
  GOOGLE_SERVICES="$REPO_ROOT/apps/nsh/google-services.json"
fi

if [ ! -f "$KEYSTORE_PATH" ]; then
  echo "Erro: keystore oficial não encontrado em $KEYSTORE_PATH." >&2
  echo "Execute primeiro: ./scripts/release/create-release-keystore.sh" >&2
  exit 1
fi

if [ ! -f "$GOOGLE_SERVICES" ]; then
  echo "Erro: google-services.json atualizado não encontrado em $GOOGLE_SERVICES." >&2
  exit 1
fi

echo "================================================================="
echo " NIX.AI v${VERSION_BASE} (build ${BUILD_NUMBER}) — Build & Assinatura Oficial"
echo "================================================================="
echo "Keystore:        $KEYSTORE_PATH (alias: $KEY_ALIAS)"
echo "Firebase config: $GOOGLE_SERVICES"
echo ""

if [ -z "${NSH_KEYSTORE_PASSWORD:-}" ]; then
  while true; do
    read -r -s -p "Informe a senha do keystore oficial (entrada oculta): " KS_PASS
    echo ""
    export NSH_KEYSTORE_PASSWORD="$KS_PASS"
    KS_PASS=""
    if keytool -list -keystore "$KEYSTORE_PATH" -storetype PKCS12 -alias "$KEY_ALIAS" -storepass:env NSH_KEYSTORE_PASSWORD >/dev/null 2>&1; then
      echo "Keystore desbloqueado com sucesso! Iniciando compilação das duas edições..."
      break
    fi
    echo "Senha incorreta ou alias inválido. Tente novamente." >&2
    unset NSH_KEYSTORE_PASSWORD
  done
else
  if ! keytool -list -keystore "$KEYSTORE_PATH" -storetype PKCS12 -alias "$KEY_ALIAS" -storepass:env NSH_KEYSTORE_PASSWORD >/dev/null 2>&1; then
    echo "Erro: senha incorreta ou alias '$KEY_ALIAS' não encontrado em $KEYSTORE_PATH." >&2
    exit 1
  fi
fi

export NIX_KEYSTORE_PATH="$KEYSTORE_PATH"
export NIX_KEY_ALIAS="$KEY_ALIAS"
export NIX_GOOGLE_SERVICES_JSON="$GOOGLE_SERVICES"

cd "$REPO_ROOT"

{
  echo "=== [1/2] Compilando e assinando oficialmente NIX.AI NPU ($VERSION_BASE · build $BUILD_NUMBER) ==="
  ./scripts/release/build-npu.sh --out "$REPO_ROOT/release/nix-npu" --version "$VERSION_BASE" --build "$BUILD_NUMBER"

  echo "=== [2/2] Compilando e assinando oficialmente NIX.AI Universal ($VERSION_BASE · build $BUILD_NUMBER) ==="
  ./scripts/release/build-universal.sh --out "$REPO_ROOT/release/nix-universal" --version "$VERSION_BASE" --build "$BUILD_NUMBER"

  echo "=== Atualizando release/docs e release/SHA256SUMS.txt ==="
  mkdir -p "$REPO_ROOT/release/docs" "$REPO_ROOT/release/screenshots"
  cp -f README.md README.en.md COMPATIBILITY.md INSTALLATION.md CHANGELOG.md PRIVACY.md THIRD_PARTY_NOTICES.md docs/GOOGLE_AUTH_SETUP.md "$REPO_ROOT/release/docs/"
  cp -f RELEASE_NOTES.md "$REPO_ROOT/release/RELEASE_NOTES.md"
  cp -f docs/screenshots/*.png "$REPO_ROOT/release/screenshots/"
  (
    cd "$REPO_ROOT/release"
    sha256sum \
      "nix-npu/NIX-AI-${VERSION_BASE}-NPU-arm64.apk" \
      "nix-universal/NIX-AI-${VERSION_BASE}-Universal-arm64.apk" \
      RELEASE_NOTES.md \
      docs/*.md \
      screenshots/*.png > SHA256SUMS.txt
  )

  echo "=== Validando Google Auth & Assinatura Oficial ==="
  ./scripts/release/check-google-auth.sh \
    --google-services "$GOOGLE_SERVICES" \
    --apk-npu "$REPO_ROOT/release/nix-npu/NIX-AI-${VERSION_BASE}-NPU-arm64.apk" \
    --apk-universal "$REPO_ROOT/release/nix-universal/NIX-AI-${VERSION_BASE}-Universal-arm64.apk"

  echo ""
  echo "=== release/SHA256SUMS.txt ==="
  cat "$REPO_ROOT/release/SHA256SUMS.txt"
} 2>&1 | tee "$LOG_FILE"
