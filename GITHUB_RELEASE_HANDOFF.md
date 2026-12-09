# NIX.AI — GitHub Release Handoff (`v1.19.0`)

> **Status:** **ASSINADO OFICIALMENTE EM PRODUÇÃO (`GOOGLE_AUTH_PRODUCTION_READY=1`)** — `NIX.AI v1.19.0` (build `54`), pronto para promoção a lançamento principal (`Latest`) no GitHub.

---

## 1. Metadados da Release

| Campo | Valor |
|---|---|
| **Repositório destino** | `ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop` |
| **Branch de trabalho** | `experimental/s23-ultra-ai-engine` |
| **Versão sincronizada** | `1.19.0` (`1.19.0-npu` / `1.19.0-universal`) |
| **Build incremental** | `54` (`v1.18.23` build `53` arquivada com segurança) |
| **Tag oficial** | `v1.19.0` |
| **Tipo de release** | **Release Principal (`--latest` · claramente identificada como Public Beta)** |
| **Título** | `NIX.AI v1.19.0 — Public Beta \| NPU & Universal` |

---

## 2. Assinatura Oficial de Produção & Google OAuth (`GOOGLE_AUTH_PRODUCTION_READY=1`)

- **Certificado oficial de assinatura (keystores e senhas mantidos 100% fora do Git):**
  - **DN:** `CN=NIX.AI Official Release, OU=Android Distribution, O=NIX.AI, L=Sao Paulo, ST=SP, C=BR`
  - **Algoritmo:** RSA 4096-bit · `SHA256withRSA` · PKCS#12 · validade até `2054`
  - **SHA-1 público:** `5F:98:E7:0D:9C:82:81:BC:52:40:19:68:F3:DF:7F:08:85:C6:53:D9`
  - **SHA-256 público:** `31:86:AF:DC:0A:3C:EF:F7:9A:9F:4E:F5:0F:61:08:78:C3:1C:5E:7A:33:36:B3:11:95:F0:92:68:1D:F8:A4:33`
- **Projeto Firebase (`nix-desk` · `231394661324`):**
  - `com.nixdesk.app.nora` (`NIX.AI NPU`) — **SHA-1 e SHA-256 oficiais cadastrados e autorizados**
  - `com.nixdesk.app.nora.universal` (`NIX.AI Universal`) — **SHA-1 e SHA-256 oficiais cadastrados e autorizados**
  - **Google Auth Platform (`External`, `In Production`):** apenas escopos básicos (`openid`, `email`, `profile`).
  - **Validação automática (`./scripts/release/check-google-auth.sh`):** **`GOOGLE_AUTH_PRODUCTION_READY=1`** nos dois APKs.

---

## 3. Artefatos Oficiais em `release/` (fora do histórico Git via `/release/`)

| Edição | Arquivo | Pacote Android | `versionCode` / `versionName` | Tamanho | SHA-256 Oficial (assinatura de produção) |
|---|---|---|---|---|---|
| **NIX.AI NPU** | `release/nix-npu/NIX-AI-1.19.0-NPU-arm64.apk` | `com.nixdesk.app.nora` | `54` / `1.19.0-npu` | 665,2 MiB (`697482399` bytes) | `4dcb6a63f9b1369a782de80f1e2a17873fd9a73ba9e57947c203c85f3e607ec7` |
| **NIX.AI Universal** | `release/nix-universal/NIX-AI-1.19.0-Universal-arm64.apk` | `com.nixdesk.app.nora.universal` | `54` / `1.19.0-universal` | 707,7 MiB (`742030832` bytes) | `be7544c1454b8e72431d609ce4ead402bf1e0dacc50d7bac48204f9061de7e1d` |

- `release/RELEASE_NOTES.md`
- `release/SHA256SUMS.txt` (15/15 arquivos conferidos via `sha256sum -c`)
- `COMPATIBILITY.md`, `INSTALLATION.md`, `RELEASE_NOTES.md`

---

## 4. Verificações Concluídas

| Verificação | Resultado |
|---|---|
| **Suítes Node automatizadas** | **30 / 30 PASS** (inclui `nix-unified-face-identity.node.ts`, `nix-dual-edition.node.ts` e `nix-google-auth.node.ts`) |
| **Compilação TypeScript & Java** | **PASS** (0 erros nos módulos novos/modificados) |
| **`zipalign -c -P 16 4` & `apksigner verify`** | **PASS** em ambos os APKs com certificado `CN=NIX.AI Official Release` |
| **`GOOGLE_AUTH_PRODUCTION_READY`** | **`1`** (ambos os pacotes + SHA-1 oficial + certificado `[RELEASE]` verificados) |
| **Edição Universal sem Qualcomm Hexagon/OpenCL** | **`UNIVERSAL_APK_ZERO_HEXAGON_VERIFIED=1`** |
| **Zero modelos GGUF/ONNX embutidos nos APKs** | **`ZERO_BUNDLED_MODELS=1`** |
| **Auditoria de Privacidade & Segredos no Git** | **CLEAN** (`ZERO_SECRETS_OR_APKS_IN_GIT=1`) |
