#!/usr/bin/env bash
# Gerador seguro do keystore oficial de produção do NIX.AI (PKCS#12 · RSA 4096 · validade 10.000 dias).
# - Nunca armazena o keystore ou senhas dentro do repositório Git.
# - Solicita a senha de forma oculta (sem ecoar, sem passar na linha de comando).
# - Gera backup verificado fora do repositório e exporta apenas o certificado público + SHA-1/SHA-256.
set -euo pipefail

PAUSE_AT_END=0
if [ "${1:-}" = "--pause" ]; then
  PAUSE_AT_END=1
fi

KEYSTORE_DIR="${NIX_SIGNING_DIR:-$HOME/.config/nix-signing}"
BACKUP_DIR="${NIX_SIGNING_BACKUP_DIR:-$HOME/nix-signing-backup}"
KEYSTORE_PATH="$KEYSTORE_DIR/nix-release.p12"
ALIAS="${NIX_KEY_ALIAS:-nix-release}"
DNAME="${NIX_KEY_DNAME:-CN=NIX.AI Official Release, OU=Android Distribution, O=NIX.AI, L=Sao Paulo, ST=SP, C=BR}"

# Garante que nem KEYSTORE_DIR nem BACKUP_DIR estejam dentro de um repositório Git
for dir_check in "$KEYSTORE_DIR" "$BACKUP_DIR"; do
  parent="$dir_check"
  while [ "$parent" != "/" ] && [ "$parent" != "." ]; do
    if [ -d "$parent/.git" ]; then
      echo "ERRO DE SEGURANÇA: '$dir_check' está dentro de um repositório Git. Escolha um diretório fora do Git." >&2
      exit 1
    fi
    parent="$(dirname "$parent")"
  done
done

if [ -f "$KEYSTORE_PATH" ]; then
  echo "Keystore oficial já existe em: $KEYSTORE_PATH"
  echo "Por segurança, este script nunca sobrescreve um keystore existente."
  if [ -f "$KEYSTORE_DIR/public-fingerprints.txt" ]; then
    echo ""
    cat "$KEYSTORE_DIR/public-fingerprints.txt"
  fi
  exit 0
fi

if ! command -v keytool >/dev/null 2>&1; then
  echo "Erro: 'keytool' (JDK) não encontrado no PATH." >&2
  exit 1
fi

echo "================================================================="
echo " NIX.AI — Geração do Keystore Oficial de Produção (Android)"
echo "================================================================="
echo "Destino:  $KEYSTORE_PATH"
echo "Backup:   $BACKUP_DIR"
echo "Alias:    $ALIAS"
echo "Algoritmo: RSA 4096-bit · SHA256withRSA · PKCS#12 · 10.000 dias"
echo ""
echo "IMPORTANTE: guarde esta senha em um gerenciador de senhas seguro."
echo "Se perder o keystore ou a senha, não será possível assinar atualizações"
echo "compatíveis futuras do NIX.AI."
echo ""

PASS1=""
PASS2=""
cleanup_pass() {
  PASS1=""
  PASS2=""
  unset NIX_TMP_KS_PASS || true
}
trap cleanup_pass EXIT

while true; do
  read -r -s -p "Defina a senha oficial do keystore (mín. 12 caracteres): " PASS1
  echo ""
  if [ "${#PASS1}" -lt 12 ]; then
    echo "Senha muito curta. Use pelo menos 12 caracteres (letras, números e símbolos)." >&2
    continue
  fi
  read -r -s -p "Confirme a senha oficial do keystore: " PASS2
  echo ""
  if [ "$PASS1" != "$PASS2" ]; then
    echo "As senhas não coincidem. Tente novamente." >&2
    continue
  fi
  break
done

umask 077
mkdir -p "$KEYSTORE_DIR" "$BACKUP_DIR"
chmod 700 "$KEYSTORE_DIR" "$BACKUP_DIR"

export NIX_TMP_KS_PASS="$PASS1"

keytool -genkeypair \
  -v \
  -storetype PKCS12 \
  -keystore "$KEYSTORE_PATH" \
  -storepass:env NIX_TMP_KS_PASS \
  -keypass:env NIX_TMP_KS_PASS \
  -alias "$ALIAS" \
  -keyalg RSA \
  -keysize 4096 \
  -sigalg SHA256withRSA \
  -validity 10000 \
  -dname "$DNAME" >/dev/null

chmod 600 "$KEYSTORE_PATH"

# Exporta certificado público (não secreto) e extrai SHA-1 e SHA-256
PUB_CERT="$KEYSTORE_DIR/nix-release-public.crt"
keytool -exportcert \
  -rfc \
  -keystore "$KEYSTORE_PATH" \
  -storetype PKCS12 \
  -storepass:env NIX_TMP_KS_PASS \
  -alias "$ALIAS" \
  -file "$PUB_CERT" >/dev/null
chmod 644 "$PUB_CERT"

CERT_INFO="$(keytool -printcert -file "$PUB_CERT")"
SHA1="$(printf '%s\n' "$CERT_INFO" | awk '/SHA1:/ {print $2; exit}')"
SHA256="$(printf '%s\n' "$CERT_INFO" | awk '/SHA256:/ {print $2; exit}')"
OWNER="$(printf '%s\n' "$CERT_INFO" | grep -m1 '^Owner:' || true)"
VALID="$(printf '%s\n' "$CERT_INFO" | grep -m1 '^Valid from:' || true)"

FINGERPRINTS_FILE="$KEYSTORE_DIR/public-fingerprints.txt"
cat > "$FINGERPRINTS_FILE" <<EOF
NIX.AI Official Release Certificate (Public Metadata Only)
==========================================================
Alias:   $ALIAS
$OWNER
$VALID
SHA-1:   $SHA1
SHA-256: $SHA256

Pacotes para cadastrar no Firebase Console (projeto nix-desk):
- NIX.AI NPU:       com.nixdesk.app.nora
- NIX.AI Universal: com.nixdesk.app.nora.universal
EOF
chmod 644 "$FINGERPRINTS_FILE"

# Cria backup íntegro fora do repositório Git
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/nix-release-backup-${STAMP}.p12"
cp -f "$KEYSTORE_PATH" "$BACKUP_FILE"
chmod 600 "$BACKUP_FILE"
cp -f "$PUB_CERT" "$BACKUP_DIR/nix-release-public.crt"
cp -f "$FINGERPRINTS_FILE" "$BACKUP_DIR/public-fingerprints.txt"
(
  cd "$BACKUP_DIR"
  sha256sum "$(basename "$BACKUP_FILE")" nix-release-public.crt public-fingerprints.txt > BACKUP_SHA256SUMS.txt
)
chmod 600 "$BACKUP_DIR/BACKUP_SHA256SUMS.txt"

# Verifica integridade do backup comparando hashes
ORIG_HASH="$(sha256sum "$KEYSTORE_PATH" | awk '{print $1}')"
BAK_HASH="$(sha256sum "$BACKUP_FILE" | awk '{print $1}')"
if [ "$ORIG_HASH" != "$BAK_HASH" ]; then
  echo "ERRO: integridade do backup falhou!" >&2
  exit 1
fi

echo ""
echo "================================================================="
echo " KEYSTORE OFICIAL CRIADO E BACKUP VERIFICADO COM SUCESSO!"
echo "================================================================="
cat "$FINGERPRINTS_FILE"
echo ""
echo "Arquivos locais (FORA do Git):"
echo "  Keystore ativo: $KEYSTORE_PATH (chmod 600)"
echo "  Backup íntegro: $BACKUP_FILE (chmod 600)"
echo "  Cert. público:  $PUB_CERT"
echo ""
echo "PRÓXIMO PASSO DE SEGURANÇA:"
echo "  Copie '$BACKUP_FILE' para uma mídia externa / cofre criptografado"
echo "  e salve a senha separadamente no seu gerenciador de senhas."
if [ "$PAUSE_AT_END" -eq 1 ]; then
  echo ""
  read -r -p "Pressione Enter para fechar esta janela..." _ || true
fi
