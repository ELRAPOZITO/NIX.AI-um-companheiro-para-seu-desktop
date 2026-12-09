#!/usr/bin/env bash
# Valida google-services.json e certificados SHA-1/SHA-256 das duas edições do NIX.AI (NPU e Universal).
# Nunca imprime chaves de API, senhas ou segredos.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
GOOGLE_SERVICES="${NIX_GOOGLE_SERVICES_JSON:-$REPO_ROOT/apps/nsh/google-services.json}"
APK_NPU=""
APK_UNIVERSAL=""

while [ $# -gt 0 ]; do
  case "$1" in
    --google-services) GOOGLE_SERVICES="${2:-}"; shift 2 ;;
    --apk-npu) APK_NPU="${2:-}"; shift 2 ;;
    --apk-universal) APK_UNIVERSAL="${2:-}"; shift 2 ;;
    *) echo "Uso: $0 [--google-services PATH] [--apk-npu PATH] [--apk-universal PATH]" >&2; exit 2 ;;
  esac
done

ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
APKSIGNER=""
if [ -d "$ANDROID_HOME/build-tools" ]; then
  BT="$(ls -d "$ANDROID_HOME/build-tools"/* 2>/dev/null | sort -V | tail -n1 || true)"
  [ -n "$BT" ] && [ -x "$BT/apksigner" ] && APKSIGNER="$BT/apksigner"
fi

python3 - "$GOOGLE_SERVICES" "$APK_NPU" "$APK_UNIVERSAL" "$APKSIGNER" <<'PY'
import json, pathlib, re, subprocess, sys

gs_path = pathlib.Path(sys.argv[1])
apk_npu = sys.argv[2]
apk_uni = sys.argv[3]
apksigner = sys.argv[4]

def norm_sha1(s: str) -> str:
    return re.sub(r"[^0-9a-fA-F]", "", s or "").lower()

def fmt_colon(h: str) -> str:
    h = h.upper()
    return ":".join(h[i:i+2] for i in range(0, len(h), 2)) if h else "(ausente)"

def apk_certs(apk: str):
    if not apk or not pathlib.Path(apk).is_file() or not apksigner:
        return None
    out = subprocess.check_output([apksigner, "verify", "--print-certs", apk], text=True, stderr=subprocess.STDOUT)
    dn = re.search(r"Signer #1 certificate DN:\s*(.+)", out)
    s1 = re.search(r"Signer #1 certificate SHA-1 digest:\s*([0-9a-fA-F:]+)", out)
    s256 = re.search(r"Signer #1 certificate SHA-256 digest:\s*([0-9a-fA-F:]+)", out)
    return {
        "dn": dn.group(1).strip() if dn else "",
        "sha1": norm_sha1(s1.group(1) if s1 else ""),
        "sha256": norm_sha1(s256.group(1) if s256 else ""),
    }

print("=== NIX.AI Google Auth & OAuth Preflight ===")
if not gs_path.is_file():
    print(f"STATUS: AUSENTE — google-services.json não encontrado em {gs_path}")
    sys.exit(1)

data = json.loads(gs_path.read_text("utf-8"))
proj = data.get("project_info", {})
print(f"Firebase Project ID:     {proj.get('project_id', '(ausente)')}")
print(f"Firebase Project Number: {proj.get('project_number', '(ausente)')}")

clients = data.get("client", [])
web_clients = [
    o.get("client_id", "")
    for c in clients
    for o in c.get("oauth_client", [])
    if o.get("client_type") == 3 and o.get("client_id")
]
web_id = web_clients[0] if web_clients else ""
web_masked = (web_id[:12] + "…" + ".apps.googleusercontent.com") if web_id.endswith(".apps.googleusercontent.com") else ("presente" if web_id else "AUSENTE")
print(f"Web OAuth Client (type 3): {web_masked}")

targets = [
    ("NIX.AI NPU", "com.nixdesk.app.nora", apk_npu),
    ("NIX.AI Universal", "com.nixdesk.app.nora.universal", apk_uni),
]

all_ready = bool(web_id)
for label, pkg, apk in targets:
    print(f"\n--- {label} ({pkg}) ---")
    entry = next((c for c in clients if c.get("client_info", {}).get("android_client_info", {}).get("package_name") == pkg), None)
    sha1s = []
    if entry:
        sha1s = sorted({
            norm_sha1(o.get("android_info", {}).get("certificate_hash", ""))
            for o in entry.get("oauth_client", [])
            if o.get("client_type") == 1 and o.get("android_info", {}).get("certificate_hash")
        })
        print(f"  App registrado no google-services.json: SIM")
        print(f"  SHA-1 Android OAuth cadastrados ({len(sha1s)}): {', '.join(fmt_colon(h) for h in sha1s) if sha1s else '(nenhum)'}")
    else:
        print(f"  App registrado no google-services.json: NÃO (pendente de cadastro no Firebase Console)")
        all_ready = False

    certs = apk_certs(apk)
    if certs:
        is_debug = "Android Debug" in certs["dn"]
        matched = certs["sha1"] in sha1s
        print(f"  APK analisado: {apk}")
        print(f"  Certificado DN:     {certs['dn']} {'[DEBUG - NÃO USAR EM PRODUÇÃO]' if is_debug else '[RELEASE]'}")
        print(f"  APK SHA-1:          {fmt_colon(certs['sha1'])}")
        print(f"  APK SHA-256:        {fmt_colon(certs['sha256'])}")
        print(f"  SHA-1 autorizado no google-services.json: {'SIM' if matched else 'NÃO'}")
        if not matched or is_debug:
            all_ready = False

print(f"\nGOOGLE_AUTH_PRODUCTION_READY={'1' if all_ready else '0'}")
PY
