# NIX.AI — GitHub Release Handoff (Codex)

> **Status:** **ASSINADO OFICIALMENTE EM PRODUÇÃO (`GOOGLE_AUTH_PRODUCTION_READY=1`)** — pronto para validação final em dispositivo e publicação no GitHub pelo Codex mediante aprovação explícita do mantenedor.
> **Nenhuma publicação foi realizada nesta etapa** (nenhum `git push`, nenhuma tag criada, nenhuma GitHub Release publicada).

---

## 1. Metadados da Release

| Campo | Valor |
|---|---|
| **Repositório destino** | `ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop` |
| **Branch de trabalho** | `experimental/s23-ultra-ai-engine` |
| **Branch `main`** | Intacta (`6dd9fe0`) |
| **Versão sincronizada** | `1.18.23` (`1.18.23-npu` / `1.18.23-universal`) |
| **Build incremental** | `53` (Builds 51 e 52 arquivadas com segurança) |
| **Tag sugerida** | `v1.18.23-experimental` |
| **Tipo de release sugerido** | **Pre-Release** (`--prerelease`) |
| **Título sugerido** | `NIX.AI v1.18.23 — Android Experimental Release \| NPU & Universal` |

---

## 2. Assinatura Oficial de Produção & Google OAuth (`GOOGLE_AUTH_PRODUCTION_READY=1`)

- **Certificado oficial de assinatura (keystores e senhas mantidos 100% fora do Git):**
  - **DN:** `CN=NIX.AI Official Release, OU=Android Distribution, O=NIX.AI, L=Sao Paulo, ST=SP, C=BR`
  - **Algoritmo:** RSA 4096-bit · `SHA256withRSA` · PKCS#12 · validade até `2054`
  - **SHA-1 público:** `5F:98:E7:0D:9C:82:81:BC:52:40:19:68:F3:DF:7F:08:85:C6:53:D9`
  - **SHA-256 público:** `31:86:AF:DC:0A:3C:EF:F7:9A:9F:4E:F5:0F:61:08:78:C3:1C:5E:7A:33:36:B3:11:95:F0:92:68:1D:F8:A4:33`
- **Projeto Firebase (`nix-desk` · `231394661324`):**
  - `com.nixdesk.app.nora` (`NIX.AI NPU`, App ID `1:231394661324:android:905e9b91e30b832bec4369`) — **SHA-1 e SHA-256 oficiais cadastrados e autorizados**
  - `com.nixdesk.app.nora.universal` (`NIX.AI Universal`, App ID `1:231394661324:android:49530b8331cce138ec4369`) — **SHA-1 e SHA-256 oficiais cadastrados e autorizados**
  - **Authentication → Google:** **Ativado**, com Web Client ID compartilhado (`231394661324-38t3v...apps.googleusercontent.com`)
- **Google Cloud Console — Google Auth Platform (`nix-desk`):**
  - **Tipo de usuário:** **Externo (`External`)**
  - **Status de publicação:** **Em produção (`In Production`)** — aberto para futuros usuários públicos do GitHub
  - **Escopos:** zero escopos confidenciais ou restritos (apenas identificação básica `openid`, `email`, `profile`)
  - **Validação automática (`./scripts/release/check-google-auth.sh`):** **`GOOGLE_AUTH_PRODUCTION_READY=1`** nos dois APKs!

---

## 3. Artefatos Prontos em `release/` (fora do histórico Git via `/release/`)

| Edição | Arquivo | Pacote Android | `versionCode` / `versionName` | Tamanho | SHA-256 Oficial (assinatura de produção) |
|---|---|---|---|---|---|
| **NIX.AI NPU** | `release/nix-npu/NIX-AI-1.18.23-NPU-arm64.apk` | `com.nixdesk.app.nora` | `53` / `1.18.23-npu` | 665 MB | `5703cdea17e9267a3204525015f9e12456f3aed301cd943cbeb49443d46b3474` |
| **NIX.AI Universal** | `release/nix-universal/NIX-AI-1.18.23-Universal-arm64.apk` | `com.nixdesk.app.nora.universal` | `53` / `1.18.23-universal` | 708 MB | `19b0345bf9c60b37ff8323ba38d36a0b590b2116b324dc460b4b783322ba09bb` |

- `release/RELEASE_NOTES.md`
- `release/SHA256SUMS.txt` (15/15 arquivos conferidos via `sha256sum -c`)
- `release/docs/` (`README.md`, `README.en.md`, `COMPATIBILITY.md`, `INSTALLATION.md`, `CHANGELOG.md`, `PRIVACY.md`, `THIRD_PARTY_NOTICES.md`, `GOOGLE_AUTH_SETUP.md`)
- `release/screenshots/` (4 capturas reais limpas do Galaxy S23 Ultra)

---

## 4. Verificações Concluídas

| Verificação | Resultado |
|---|---|
| **Suítes Node automatizadas** | **29 / 29 PASS** (`nix-dual-edition.node.ts` + `nix-google-auth.node.ts` + 27 suítes existentes) |
| **Compilação Java (`GoogleCredential.java`) & TypeScript** | **PASS** (0 erros nos módulos novos/modificados) |
| **`zipalign -c -P 16 4` & `apksigner verify`** | **PASS** em ambos os APKs com certificado `CN=NIX.AI Official Release` |
| **`GOOGLE_AUTH_PRODUCTION_READY`** | **`1`** (ambos os pacotes + SHA-1 oficial + certificado `[RELEASE]` verificados) |
| **Edição Universal sem Qualcomm Hexagon/OpenCL** | **`UNIVERSAL_APK_ZERO_HEXAGON_VERIFIED=1`** |
| **Zero modelos GGUF/ONNX embutidos nos APKs** | **`ZERO_BUNDLED_MODELS=1`** |
| **Auditoria de Privacidade & Segredos no Git** | **CLEAN** (`ZERO_SECRETS_TRACKED_IN_GIT=1`, zero tokens, senhas, keystores, sessões ou dados pessoais) |

---

## 5. Comandos Prontos para o Codex (NÃO EXECUTADOS)

> **Execute somente após:** (1) conclusão da validação real de login Google em aparelho físico e (2) aprovação explícita do mantenedor.

```bash
# 1. Conferência final de assinatura oficial e checksums
apksigner verify --print-certs release/nix-npu/NIX-AI-1.18.23-NPU-arm64.apk
apksigner verify --print-certs release/nix-universal/NIX-AI-1.18.23-Universal-arm64.apk
(cd release && sha256sum -c SHA256SUMS.txt)

# 2. Tag anotada e push (somente quando autorizado)
git tag -a v1.18.23-experimental -m "NIX.AI v1.18.23 (build 53) — Dual Edition + Google Account Integration 1.0 (Official Release Signed)"
git push origin experimental/s23-ultra-ai-engine
git push origin v1.18.23-experimental

# 3. GitHub Pre-Release com ambos os APKs oficialmente assinados (somente quando autorizado)
gh release create v1.18.23-experimental \
  --repo ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop \
  --prerelease \
  --title "NIX.AI v1.18.23 — Android Experimental Release | NPU & Universal" \
  --notes-file release/RELEASE_NOTES.md \
  release/nix-npu/NIX-AI-1.18.23-NPU-arm64.apk \
  release/nix-universal/NIX-AI-1.18.23-Universal-arm64.apk \
  release/SHA256SUMS.txt
```
