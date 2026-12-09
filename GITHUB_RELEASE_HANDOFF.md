# NIX.AI — GitHub Release Handoff (Codex)

> **Status:** Código, documentação pública, testes automatizados (29/29) e build `1.18.23` (build 53) das duas edições prontos para revisão do Codex.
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

### Commits recentes desta preparação (sobre build 51 `39068c3`)

1. `734280d` — `feat(dual): add NIX Hardware Compatibility Detector and Model Recommendation Manager`
2. `3f823d2` — `feat(dual): add 8-step First-Run Setup Wizard, incompatible NPU notice, and Settings -> About`
3. `a238df7` — `build(dual): add single-codebase Dual Edition build system (NIX.AI NPU & Universal)`
4. `db33e12` — `docs(release): add Dual Edition public documentation, compatibility matrix, privacy policy, and licenses`
5. `4568abb` — `test(dual): add Dual Edition hardware compatibility, model recommendation, onboarding, and privacy tests`
6. `db16603` — `docs(release): add GITHUB_RELEASE_HANDOFF.md for Codex`
7. `5a9dcf6` — `feat(auth): implement NIX Google Account Integration 1.0 (Credential Manager, diagnostics, error taxonomy, opt-in privacy)`
8. `d07ecae` — `docs(auth): document optional Google Sign-In, privacy guarantees, and Firebase/OAuth public setup`
9. `94b1ed7` — `fix(android): allow ACCESS_NETWORK_STATE in patch_manifest.py for Google Auth preflight`
10. *(este commit)* — `docs(release): update GITHUB_RELEASE_HANDOFF.md for v1.18.23 (build 53)`

---

## 2. Artefatos Preparados em `release/` (fora do histórico Git via `/release/`)

### 2.1. APKs Compilados e Verificados (ARM64 · Build 53)

| Edição | Arquivo | Pacote Android | `versionCode` / `versionName` | Tamanho | SHA-256 (assinatura atual local) |
|---|---|---|---|---|---|
| **NIX.AI NPU** | `release/nix-npu/NIX-AI-1.18.23-NPU-arm64.apk` | `com.nixdesk.app.nora` | `53` / `1.18.23-npu` | 665 MB | `5786b7034b8572eb02d5a8125c821ab697171b8e703a39e7db81792de96007c6` |
| **NIX.AI Universal** | `release/nix-universal/NIX-AI-1.18.23-Universal-arm64.apk` | `com.nixdesk.app.nora.universal` | `53` / `1.18.23-universal` | 708 MB | `fac352f46f8d62b024e916da44d7014748e3a108b4bb68196bf496f475496b97` |

- **Coexistência:** `com.nixdesk.app.nora` e `com.nixdesk.app.nora.universal` podem ser instaladas lado a lado com armazenamento e permissões totalmente isolados.
- **Zero modelos GGUF/ONNX embutidos:** `ZERO_BUNDLED_MODELS=1` em ambos os APKs.
- **Edição Universal livre de Qualcomm Hexagon/OpenCL:** `UNIVERSAL_APK_ZERO_HEXAGON_VERIFIED=1` (7 ISAs ARM64 CPU + `libmtmd.so` + Sherpa/ONNX).
- **Alinhamento 16 KB (`zipalign -c -P 16 4`):** `PASS` em ambos.
- **`ACCESS_NETWORK_STATE` presente:** `PASS` em ambos (preflight offline/online do Credential Manager).
- **Configuração Firebase incorporada externamente (fora do Git):** projeto `nix-desk` + Web Client ID (`client_type: 3`) — elimina a tela bloqueada *"Login Google indisponível nesta versão."*

### 2.2. Demais arquivos em `release/`

- `release/RELEASE_NOTES.md`
- `release/SHA256SUMS.txt` (hashes verificados de 15 arquivos)
- `release/docs/` (`README.md`, `README.en.md`, `COMPATIBILITY.md`, `INSTALLATION.md`, `CHANGELOG.md`, `PRIVACY.md`, `THIRD_PARTY_NOTICES.md`, `GOOGLE_AUTH_SETUP.md`)
- `release/screenshots/` (4 capturas reais limpas do Galaxy S23 Ultra, zero dados pessoais)

---

## 3. Pendências Obrigatórias Antes da Publicação Pública (Ação do Mantenedor)

> **TRANSPARÊNCIA TOTAL — DOIS BLOQUEIOS EXTERNOS ANTES DO PUBLIC RELEASE:**
> Nenhum keystore privado de produção existe neste ambiente e o projeto Firebase `nix-desk` ainda não possui os dois novos clientes OAuth Android cadastrados nem a confirmação de status público da tela de consentimento OAuth. **Não declare o login Google real validado em produção até concluir os 4 passos abaixo:**

1. **Keystore Oficial de Produção (fora do Git):**
   - Restaurar ou gerar o keystore oficial de release (`nix-release.p12` / `.jks`, nunca comitar no Git) e obter suas impressões **SHA-1** e **SHA-256** (`keytool -list -v`).
   - *(Os APKs atuais em `release/` usam a chave de debug local `CN=Android Debug`, SHA-1 `15:D8:08:01:87:C7:74:33:3A:F7:E0:20:4F:23:EF:26:A1:2E:A4:A1` — nunca publicar APKs debug no GitHub.)*
2. **Cadastrar as Duas Edições no Firebase Console (`nix-desk`):**
   - Página: `https://console.firebase.google.com/project/nix-desk/settings/general`
   - Adicionar app Android **`com.nixdesk.app.nora`** (`NIX.AI NPU`) com o **SHA-1** e **SHA-256** do keystore oficial de release.
   - Adicionar app Android **`com.nixdesk.app.nora.universal`** (`NIX.AI Universal`) com o **SHA-1** e **SHA-256** do keystore oficial de release.
   - Baixar o novo `google-services.json` atualizado (fora do Git) — ele conterá os clientes OAuth Android de ambas as edições + o Web Client ID compartilhado (`231394661324-38t3v...apps.googleusercontent.com`).
   - Veja guia completo em [`docs/GOOGLE_AUTH_SETUP.md`](docs/GOOGLE_AUTH_SETUP.md).
3. **Tela de Consentimento OAuth em Produção (para todos os usuários do GitHub):**
   - Página: `https://console.cloud.google.com/auth/audience?project=nix-desk`
   - Configurar **Externo (External)** + clicar em **Publicar aplicativo (In Production)**, com nome `NIX.AI`, e-mail de suporte oficial, link da política de privacidade (`PRIVACY.md`) e escopos estritamente básicos (`openid`, `email`, `profile` — sem Gmail/Drive/Fotos/Agenda).
4. **Recompilar, Assinar Oficialmente, Validar e Testar Login Real em Aparelho:**
   ```bash
   export NIX_GOOGLE_SERVICES_JSON="/caminho/seguro/google-services.json"
   export NIX_KEYSTORE_PATH="/caminho/seguro/nix-release.p12"
   ./scripts/release/build-npu.sh --out ./release/nix-npu --version 1.18.23 --build 53
   ./scripts/release/build-universal.sh --out ./release/nix-universal --version 1.18.23 --build 53
   ./scripts/release/check-google-auth.sh \
     --google-services "$NIX_GOOGLE_SERVICES_JSON" \
     --apk-npu release/nix-npu/NIX-AI-1.18.23-NPU-arm64.apk \
     --apk-universal release/nix-universal/NIX-AI-1.18.23-Universal-arm64.apk
   ```
   - Confirmar **`GOOGLE_AUTH_PRODUCTION_READY=1`**.
   - Testar login real com conta Google, seleção de conta, cancelamento, persistência após reiniciar, troca de conta, logout e modo offline nas duas edições em aparelho físico.
   - Recalcular `release/SHA256SUMS.txt` após a assinatura final.

---

## 4. Resumo de Validações e Testes Executados Nesta Etapa

| Verificação | Resultado | Escopo |
|---|---|---|
| **Suítes Node automatizadas** | **29 / 29 PASS** | Inclui `tests/nix-dual-edition.node.ts` (12 testes) e `tests/nix-google-auth.node.ts` (8 testes cobrindo taxonomia de erros, sanitização de tokens, diagnóstico NPU/Universal, SHA-1 match, expiração/revogação de sessão, ausência de auto-sync em nuvem e ponte Java). |
| **Compilação Java (`GoogleCredential.java`)** | **PASS** (`javac -source 8 -target 8`) | `signin`, `clear`, `probe`, preflight rede/GMS/API 34+, leitura de SHA-1/SHA-256 do APK. |
| **TypeScript (`tsc --noEmit`)** | **0 erros** nos módulos Dual Edition & Google Auth | `nix-google-auth.ts`, `NixGoogleAccountSettings.tsx`, `NixWelcomeView.tsx`, `NixDiagnosticsView.tsx`, `build-runtime.ts`, `nix-hardware-compatibility.ts`, `nix-model-manager.ts`, `nix-onboarding.ts`. |
| **Compilação Dual Edition Build 53** | **PASS** (NPU + Universal) | `1.18.23-npu` e `1.18.23-universal`, `versionCode=53`, `zipalign 16KB PASS`, `apksigner verify PASS`, `UNIVERSAL_APK_ZERO_HEXAGON_VERIFIED=1`. |
| **Auditoria de Privacidade (Docs + APKs)** | **CLEAN** | Zero tokens, zero senhas, zero contas/sessões pessoais, zero IPs privados, zero seriais, zero conversas ou memórias embutidas. |
| **Autenticação real em hardware (Build 53)** | **PENDENTE dos passos da Seção 3** | Requer cadastro dos 2 clientes Android OAuth (`com.nixdesk.app.nora` / `.universal`) + SHA-1 oficial no Firebase Console (`nix-desk`) e assinatura oficial de produção. |

---

## 5. Comandos Prontos para o Codex (NÃO EXECUTADOS)

> **Execute somente após:** (1) concluir a Seção 3 (`GOOGLE_AUTH_PRODUCTION_READY=1`), (2) validar login real nas duas edições em dispositivo físico, (3) atualizar `release/SHA256SUMS.txt` e (4) receber aprovação explícita do mantenedor.

```bash
# 1. Conferência final de assinatura oficial e checksums
apksigner verify --print-certs release/nix-npu/NIX-AI-1.18.23-NPU-arm64.apk
apksigner verify --print-certs release/nix-universal/NIX-AI-1.18.23-Universal-arm64.apk
(cd release && sha256sum -c SHA256SUMS.txt)

# 2. Tag anotada e push (somente quando autorizado)
git tag -a v1.18.23-experimental -m "NIX.AI v1.18.23 (build 53) — Dual Edition + Google Account Integration 1.0"
git push origin experimental/s23-ultra-ai-engine
git push origin v1.18.23-experimental

# 3. GitHub Pre-Release (somente quando autorizado)
gh release create v1.18.23-experimental \
  --repo ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop \
  --prerelease \
  --title "NIX.AI v1.18.23 — Android Experimental Release | NPU & Universal" \
  --notes-file release/RELEASE_NOTES.md \
  release/nix-npu/NIX-AI-1.18.23-NPU-arm64.apk \
  release/nix-universal/NIX-AI-1.18.23-Universal-arm64.apk \
  release/SHA256SUMS.txt
```
