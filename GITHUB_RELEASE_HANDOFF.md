# NIX.AI — GitHub Release Handoff (Codex)

> **Status:** Pronto para revisão final do Codex e decisão de publicação pelo mantenedor.
> **Nenhuma publicação foi realizada nesta etapa** (nenhum `git push`, nenhuma tag criada, nenhuma GitHub Release publicada).

---

## 1. Metadados da Release

| Campo | Valor |
|---|---|
| **Repositório destino** | `ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop` |
| **Branch de trabalho** | `experimental/s23-ultra-ai-engine` |
| **Branch `main`** | Intacta (`6dd9fe0`) |
| **Versão sincronizada** | `1.18.22` (`1.18.22-npu` / `1.18.22-universal`) |
| **Build incremental** | `52` (Build 51 preservada em arquivo) |
| **Tag sugerida** | `v1.18.22-experimental` |
| **Tipo de release sugerido** | **Pre-Release** (`--prerelease`) |
| **Título sugerido** | `NIX.AI v1.18.22 — Android Experimental Release \| NPU & Universal` |

### Commits desta entrega (sobre a referência `39068c3`, build 51)

1. `734280d` — `feat(dual): add NIX Hardware Compatibility Detector and Model Recommendation Manager`
2. `3f823d2` — `feat(dual): add 8-step First-Run Setup Wizard, incompatible NPU notice, and Settings -> About`
3. `a238df7` — `build(dual): add single-codebase Dual Edition build system (NIX.AI NPU & Universal)`
4. `db33e12` — `docs(release): add Dual Edition public documentation, compatibility matrix, privacy policy, and licenses`
5. `4568abb` — `test(dual): add Dual Edition hardware compatibility, model recommendation, onboarding, and privacy tests`
6. *(este commit)* — `docs(release): add GITHUB_RELEASE_HANDOFF.md for Codex`

---

## 2. Artefatos Preparados em `release/` (fora do histórico Git via `/release/`)

> A pasta `release/` está explicitamente ignorada em `.gitignore` (`/release/`) para não inflar o repositório Git com binários de ~665–708 MB. Os artefatos estão prontos no disco para upload como *Release Assets* no GitHub.

### 2.1. APKs Compilados e Verificados (ARM64)

| Edição | Arquivo | Pacote Android | `versionCode` / `versionName` | Tamanho | SHA-256 (assinatura atual local) |
|---|---|---|---|---|---|
| **NIX.AI NPU** | `release/nix-npu/NIX-AI-1.18.22-NPU-arm64.apk` | `com.nixdesk.app.nora` | `52` / `1.18.22-npu` | 665 MB | `9399ea3c0074f6c56c449b603690c4876377d2715152135b5a05e03f64e29cae` |
| **NIX.AI Universal** | `release/nix-universal/NIX-AI-1.18.22-Universal-arm64.apk` | `com.nixdesk.app.nora.universal` | `52` / `1.18.22-universal` | 708 MB | `009b4d2d7dad1f676a827596fed9f46ff6f11a0b9474060095d8be029b8d62fc` |

- **Coexistência:** `com.nixdesk.app.nora` e `com.nixdesk.app.nora.universal` podem ser instaladas lado a lado no mesmo aparelho Android, com diretórios de dados e permissões totalmente isolados.
- **Zero modelos GGUF/ONNX embutidos nos APKs:** verificado via `unzip -l` (`ZERO_BUNDLED_MODELS=1` em ambos).
- **Edição Universal livre de Qualcomm Hexagon/OpenCL:** verificado via `readelf -d` + `unzip -l` (`UNIVERSAL_ZERO_HEXAGON_OPENCL=1`). Empacota 7 bibliotecas dinâmicas ARM64 CPU ISA (`libggml-cpu-android_armv8.0_1.so` até `armv9.2_2.so`), `libmtmd.so` (visão) e pipeline de áudio offline (`libsherpa-onnx-c-api.so`, `libonnxruntime.so`, `libnix_sherpa_jni.so`).
- **Alinhamento 16 KB (`zipalign -c -P 16 4`):** `PASS` em ambos os APKs.

### 2.2. Demais arquivos em `release/`

- `release/RELEASE_NOTES.md` (cópia sincronizada de `RELEASE_NOTES.md`)
- `release/SHA256SUMS.txt` (hashes SHA-256 de todos os arquivos de `release/`)
- `release/docs/` (`README.md`, `README.en.md`, `COMPATIBILITY.md`, `INSTALLATION.md`, `CHANGELOG.md`, `PRIVACY.md`, `THIRD_PARTY_NOTICES.md`)
- `release/screenshots/` (4 capturas reais limpas do Galaxy S23 Ultra, sem dados pessoais):
  - `nix-awake-fullscreen.png`
  - `nix-compact-side-chat.png`
  - `nix-quick-menu.png`
  - `nix-sleeping-mode.png`

---

## 3. Pendência Crítica Antes da Publicação Pública (Assinatura)

> **ATENÇÃO — TRANSPARÊNCIA DE ASSINATURA:**
> Os dois APKs atualmente em `release/` foram assinados com a **chave de debug padrão local do Android SDK** (`CN=Android Debug`, SHA-256 `a23e4537727504f0ef1475fdd06da0e8b9e965da16747c5727e131f10532e991`), pois nenhum keystore privado de produção existe neste ambiente.
>
> **Nunca publique APKs assinados com chave de debug como release oficial de produção.**

### O que fazer antes de publicar no GitHub:

1. Gerar ou fornecer o **keystore oficial de release** (mantido fora do Git, com backup seguro) e definir:
   ```bash
   export NIX_KEYSTORE_PATH="/caminho/seguro/nix-release.jks"
   export NIX_KEYSTORE_PASS="..."
   export NIX_KEY_ALIAS="nix-release"
   export NIX_KEY_PASS="..."
   ```
2. Recompilar ou reassinar ambas as edições usando os scripts oficiais da base única:
   ```bash
   ./scripts/release/build-npu.sh --out ./release/nix-npu --version 1.18.22 --build 52
   ./scripts/release/build-universal.sh --out ./release/nix-universal --version 1.18.22 --build 52
   ```
   *(Nota: se instalações existentes da edição NPU `com.nixdesk.app.nora` precisarem fazer upgrade direto via `adb install -r` sem reinstalação limpa, confirme a continuidade do certificado de assinatura.)*
3. Recalcular `release/SHA256SUMS.txt` após a assinatura final:
   ```bash
   (cd release && sha256sum nix-npu/*.apk nix-universal/*.apk RELEASE_NOTES.md docs/*.md screenshots/*.png > SHA256SUMS.txt)
   ```

---

## 4. Resumo de Validações e Testes Executados

| Verificação | Resultado | Escopo |
|---|---|---|
| **Suítes Node automatizadas** | **28 / 28 PASS** (`./node_modules/.bin/tsx tests/nix-*.node.ts`) | Inclui a nova suíte `tests/nix-dual-edition.node.ts` (12 asserções: detecção NPU vs Universal, compatibilidade testada vs teórica vs incompatível, RAM física vs RAM Plus, recomendação de 4 modelos, download/pausa/cancelamento/SHA-256/exclusão confirmada, assistente de 8 etapas com auto-skip para upgrades, auditoria estática de privacidade). |
| **TypeScript (`tsc --noEmit`)** | **0 erros** nos módulos Dual Edition | `nix-hardware-compatibility.ts`, `nix-model-manager.ts`, `nix-onboarding.ts`, `NixAboutSettings.tsx`, `NixOnboardingWizard.tsx`, `SettingsSpaceView.tsx`, `App.tsx`, `nix-dual-edition.node.ts`. |
| **Compilação Dual Edition** | **PASS** (NPU + Universal) | Base única via `scripts/release/build-npu.sh` e `scripts/release/build-universal.sh`. |
| **ELF & Bibliotecas Nativas** | **PASS** | NPU contém `libggml-hexagon.so`, `libggml-htp-v73.so`, `libggml-opencl.so`, `libmtmd.so`, Sherpa/ONNX. Universal contém 7 ISAs CPU ARM64 (`armv8.0`–`armv9.2`), `libmtmd.so`, Sherpa/ONNX e **zero** Hexagon/OpenCL. |
| **Zipalign 16 KB & `apksigner verify`** | **PASS** (ambos os APKs) | Verificado com Android SDK Build-Tools. |
| **Auditoria de Privacidade (Docs + APKs)** | **CLEAN** | Zero chaves de API, zero tokens, zero senhas, zero IPs privados (`192.168.*`), zero seriais de aparelho, zero caminhos pessoais, zero conversas ou memórias pessoais embutidas na documentação ou nos bundles dos APKs. |
| **Validação física em hardware** | **Build 51 validada no Galaxy S23 Ultra** | Build 51 (Organic Sleeping Mode, Compact Side Chat, Voice/Whisper/Piper/Kokoro, 4 modelos GGUF, True Fullscreen) foi validada fisicamente no Galaxy S23 Ultra (Snapdragon 8 Gen 2 / Hexagon HTP v73). **Build 52 (NPU e Universal) ainda não foi instalada em hardware físico** para preservar a instalação atual da Build 51 até autorização explícita. |

---

## 5. Matriz de Compatibilidade (Resumo Honesto)

- **Testado e funcional (Edição NPU):** Samsung Galaxy S23 Ultra (`SM-S918B`, Snapdragon 8 Gen 2 / `SM8550`, Qualcomm Hexagon HTP v73, 12 GB RAM física, Android 16).
- **Compatibilidade teórica (não certificada em silício):** outros aparelhos Snapdragon 8 Gen 2 com Hexagon HTP v73 e driver Qualcomm FastRPC acessível (`libcdsprpc.so`), e Snapdragons mais recentes (8 Gen 3 / 8 Elite) onde o backend `htp-v73` pode falhar na inicialização e acionar o diagnóstico + fallback seguro em CPU.
- **Incompatível com NPU Edition (usar Edição Universal):** Samsung Exynos, MediaTek Dimensity/Helio, Google Tensor, Kirin, Unisoc e dispositivos ARM64 sem FastRPC/HTP v73.
- **Edição Universal:** projetada para qualquer Android 8.0+ (API 26+) com CPU ARM64 (`arm64-v8a`) e mínimo recomendado de 4 GB de RAM física (sem contar RAM Plus/swap). Recomendação automática de modelos respeita estritamente a RAM física e armazenamento disponível.

---

## 6. Licenças e Terceiros Conferidos

Detalhados em [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md):
- `llama.cpp` (`b13045`, MIT)
- `sherpa-onnx` (Apache-2.0) e `ONNX Runtime` (MIT)
- `OpenAI Whisper Base` (MIT), `Silero VAD v5` (MIT), `Piper TTS` (MIT), `Kokoro-82M` (Apache-2.0)
- `Qwen3` (`0.6B`, `4B`, `8B` — Apache-2.0, baixados separadamente pelo usuário)
- `Gemma 4 E4B IT` & `mmproj` (Gemma Terms of Use — **não redistribuídos no APK**; baixados diretamente pelo usuário mediante aceite dos termos)
- Nenhum SDK proprietário restrito da Qualcomm é redistribuído fora das bibliotecas compiladas do runtime `llama.cpp` na edição NPU (e zero bibliotecas Qualcomm existem na edição Universal).

---

## 7. Comandos Prontos para o Codex (NÃO EXECUTADOS)

> **Execute somente após:** (1) aprovação explícita do mantenedor, (2) assinatura final dos dois APKs com o keystore oficial de release, (3) atualização de `release/SHA256SUMS.txt` e (4) decisão sobre merge ou publicação direta a partir da branch/commit aprovado.

### 7.1. Conferência final de assinatura e hashes
```bash
apksigner verify --print-certs release/nix-npu/NIX-AI-1.18.22-NPU-arm64.apk
apksigner verify --print-certs release/nix-universal/NIX-AI-1.18.22-Universal-arm64.apk
(cd release && sha256sum -c SHA256SUMS.txt)
```

### 7.2. Criar tag anotada e enviar ao GitHub (somente quando autorizado)
```bash
git tag -a v1.18.22-experimental -m "NIX.AI v1.18.22 (build 52) — Dual Edition (NPU & Universal)"
git push origin experimental/s23-ultra-ai-engine
git push origin v1.18.22-experimental
```

### 7.3. Criar GitHub Pre-Release com ambos os APKs e checksums (somente quando autorizado)
```bash
gh release create v1.18.22-experimental \
  --repo ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop \
  --prerelease \
  --title "NIX.AI v1.18.22 — Android Experimental Release | NPU & Universal" \
  --notes-file release/RELEASE_NOTES.md \
  release/nix-npu/NIX-AI-1.18.22-NPU-arm64.apk \
  release/nix-universal/NIX-AI-1.18.22-Universal-arm64.apk \
  release/SHA256SUMS.txt
```
