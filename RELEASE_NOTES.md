# NIX.AI — Android Experimental Release | NPU & Universal (`v1.18.23`, build 53)

> ⚠️ **Pré-lançamento experimental (Pre-Release):** distribuição pública experimental do **NIX.AI** em duas edições Android ARM64 compiladas a partir de uma única base de código. Até o momento, o **Samsung Galaxy S23 Ultra (Snapdragon 8 Gen 2 · Hexagon HTP v73)** é o dispositivo de referência fisicamente validado; o suporte em outros dispositivos Android está em validação comunitária.

---

## O que é o NIX.AI?

O **NIX.AI** é um companheiro de inteligência artificial **local-first** para Android com rosto orgânico animado por física de molas, voz e audição 100% offline, visão multimodal local, ferramentas do dispositivo e pesquisa na internet sob seu controle de permissões — sem obrigar conta nem API paga.

---

## Novidades desta versão (`1.18.23` · build 53)

- **NIX Google Account Integration 1.0 (opcional, nas duas edições):**
  - Autenticação nativa via **Android Credential Manager** (*Sign in with Google*) com suporte a **Entrar com o Google**, **Continuar sem conta**, **Trocar de conta** e **Sair da conta** (preservando todos os dados locais).
  - Exibe foto de perfil, nome, e-mail e estado da conexão em **Configurações → Conta**, sem ativar sincronização automática de conversas/memórias e sem confundir login Google com acesso gratuito à API do Gemini.
  - Mensagens de erro específicas e úteis (sem internet, Play Services ausente, Android < 14, cancelamento, certificado/OAuth incompatível, sessão expirada) e painel **Diagnóstico de autenticação** (sem expor tokens ou segredos).
  - Todas as funções locais (IA offline, modelos GGUF, voz, audição, visão, memórias e histórico) continuam funcionando 100% sem login.
- **Dual Edition (base de código única):**
  - **NIX.AI NPU (`com.nixdesk.app.nora`)** — aceleração Qualcomm Hexagon HTP v73 + OpenCL + fallback seguro em CPU ARM64.
  - **NIX.AI Universal (`com.nixdesk.app.nora.universal`)** — compilação independente com CPU ARM64 multi-ISA (`armv8.0`–`armv9.2`), **zero dependências de bibliotecas Qualcomm Hexagon/OpenCL**, podendo coexistir instalada junto com a edição NPU.
- **NIX Hardware Compatibility Detector, Assistente Inicial (8 etapas) & Configurações → Sobre.**
- **Todos os recursos recentes preservados nas duas edições:**
  - **NIX Organic Sleeping Mode 1.0** (respiração suave na pílula original + `Zzz` flutuantes + despertar orgânico).
  - **NIX Organic Face Physics**, **Thinking Mode 3.0**, **Thinking & Discovery** e **Online Awareness** (azul-bebê `#E0F6FF → #97D3FF`).
  - **NIX Compact Side Chat (~35%)**, **Interactive Links (`#97D3FF`)**, **True Fullscreen** e **Compact Unified Quick Menu**.
  - **NIX Device Agent**, **Permission Manager**, **Internet Engine** e **Smart Automatic Routing**.
  - **Audição, Voz e Visão Offline** (Whisper Base INT8 PT-BR, Silero VAD v5, Sherpa KWS, Piper Faber/Cadu, Kokoro INT8 + Dora/Alex/Santa, `mmproj` Gemma 4 E4B).

---

## Qual APK devo baixar?

| Arquivo | Edição | Pacote Android | Para quem é indicado |
| --- | --- | --- | --- |
| **`NIX-AI-1.18.23-NPU-arm64.apk`** | **NIX.AI NPU** | `com.nixdesk.app.nora` | Dispositivos com compatibilidade confirmada com **Qualcomm Hexagon HTP v73** (referência validada: Galaxy S23 Ultra / Snapdragon 8 Gen 2). |
| **`NIX-AI-1.18.23-Universal-arm64.apk`** | **NIX.AI Universal** | `com.nixdesk.app.nora.universal` | Demais dispositivos Android ARM64 (Exynos, MediaTek, Google Tensor, outros Snapdragon não validados para HTP v73) ou quem prefere execução em CPU ARM64 sem NPU. |

### Como descobrir o processador do seu celular

1. Abra **Configurações → Sobre o telefone** (ou use **CPU-Z** / **AIDA64**) e identifique o modelo e o SoC/chipset exatos.
2. Consulte a matriz completa em **`COMPATIBILITY.md`**.
3. Não presuma que qualquer Snapdragon ou aparelho com "NPU/IA" seja compatível com Hexagon HTP v73 — em caso de dúvida, baixe a edição **Universal**.

---

## Requisitos mínimos

- Android 8.0 (API 26) ou superior · Arquitetura **ARM64 (`arm64-v8a`)**.
- *(Login Google nativo via Android Credential Manager requer Android 14+ com Google Play Services; o uso offline sem login funciona normalmente a partir do Android 8.0+.)*
- **RAM física (excluindo RAM Plus):** 4 GB+ (`Qwen3-0.6B`), 8 GB+ (`Qwen3-4B`), 12 GB+ (`Gemma 4 E4B` / `Qwen3-8B`).
- **Modelos GGUF não estão embutidos nos APKs** — siga **`INSTALLATION.md`** após instalar.

---

## Instalação resumida

1. Baixe exclusivamente desta página oficial de Releases o APK da edição escolhida e confira o hash em **`SHA256SUMS.txt`**.
2. Instale o APK autorizando temporariamente a fonte solicitada pelo Android; após concluir, **desative novamente** a permissão de fontes externas (**nunca desative o Google Play Protect**).
3. Abra o NIX.AI, aguarde a verificação de hardware e conclua o assistente inicial. O login Google em **Configurações → Conta** é totalmente opcional.

---

## Limitações conhecidas

- Apenas o **Galaxy S23 Ultra (`SM-S918B`)** passou por validação física completa em silício até esta pré-release; outros aparelhos precisam de validação real da comunidade (veja como reportar em `COMPATIBILITY.md`).
- Modelos GGUF e pacotes opcionais de áudio/voz/visão são instalados separadamente do APK (detalhes em `INSTALLATION.md`).
- A versão Universal utiliza CPU ARM64 multi-ISA (sem backend Hexagon/OpenCL); velocidades de geração variam conforme o processador e o tamanho do modelo.

---

## Créditos e Licenças

Projeto distribuído sob **GPL-3.0**. Componentes de terceiros incluem `llama.cpp` (MIT), `sherpa-onnx` (Apache-2.0), `ONNX Runtime` (MIT), `Whisper` (MIT), `Silero VAD` (MIT), `Piper` (MIT/CC-BY) e `Kokoro` (Apache-2.0). Veja `THIRD_PARTY_NOTICES.md` e `PRIVACY.md` no repositório.
