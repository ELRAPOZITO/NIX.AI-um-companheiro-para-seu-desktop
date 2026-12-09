# NIX.AI v1.19.0 — Public Beta | NPU & Universal

> 🇧🇷 **Português (Brasil)** abaixo · 🇺🇸 **[English section below](#-english--nixai-v1190--public-beta)**
>
> 🚀 **Lançamento Principal (`Latest` · Beta Pública):** a versão **1.19.0 (build 54)** consolida a **NIX Unified Face Identity** em todas as telas do aplicativo e marca o novo lançamento público principal do **NIX.AI** para Android nas edições **NPU** e **Universal**, assinadas com o certificado oficial de produção (`CN=NIX.AI Official Release`).

---

## 🇧🇷 Português (Brasil)

### O que é o NIX.AI?

O **NIX.AI** é um companheiro digital com **inteligência artificial prioritariamente local (*local-first*)** para Android — criado para conversar por texto e voz offline, enxergar com visão artificial local, pesquisar na internet somente quando autorizado e expressar emoções com física facial orgânica, sem exigir conta obrigatória nem APIs pagas.

### Capturas reais (Samsung Galaxy S23 Ultra)

| Tela cheia (True Fullscreen) | Chat Lateral (~35%) | Menu Rápido Compacto | Organic Sleeping Mode (pílula + Zzz) |
| :---: | :---: | :---: | :---: |
| ![Acordado](https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/main/docs/screenshots/nix-awake-fullscreen.png) | ![Chat Lateral](https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/main/docs/screenshots/nix-compact-side-chat.png) | ![Menu Rápido](https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/main/docs/screenshots/nix-quick-menu.png) | ![Dormindo](https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/main/docs/screenshots/nix-sleeping-mode.png) |

---

### Novidades da versão 1.19.0 (build 54)

- **NIX Unified Face Identity (Identidade Facial Unificada):**
  - Todas as telas do NIX — **Boas-vindas**, **Tela Principal**, **Cabeçalho das Configurações**, **Cartão de Aparência** e **Seletor de Cores** — agora utilizam uma única fonte de verdade geométrica (`UNIFIED_FACE_GEOMETRY`: olhos retangulares verticais arredondados `58×90`, raio `19`, boca original em formato de pílula horizontal `26×5,2` e gradiente creme `#FFF8DB → #FFF0B1`).
  - **Fim definitivo dos olhos redondos legados:** a apresentação inicial agora exibe exatamente o mesmo personagem da tela principal, utilizando o componente real `NixOrganicFace` com física orgânica leve (piscadas naturais e reação sutil ao avançar o onboarding), sem carregar motores neurais pesados durante a apresentação.
- **Consolidação Dual Edition (`1.19.0`):**
  - Atualização sincronizada das edições **NIX.AI NPU** (`1.19.0-npu`) e **NIX.AI Universal** (`1.19.0-universal`) com a **mesma assinatura oficial de produção** (`CN=NIX.AI Official Release`), permitindo atualizar diretamente por cima da `1.18.23` sem perder modelos, memórias, histórico ou conta Google.
  - Novo lançamento principal (`Latest`) no GitHub com `README.md` renovado e links diretos para ambas as edições.

---

### Funcionalidades consolidadas (série 1.18.x → 1.19.0)

- **Inteligência artificial offline e modelos locais (GGUF):** suporte a `Qwen3-0.6B-Q8_0`, `Qwen3-4B-Instruct-2507-Q4_0`, `Gemma 4 E4B IT Q4_0` e `Qwen3-8B-Q4_0` via `llama.cpp b13045`, com **download nativo direto dentro do aplicativo** (progresso, cancelamento e verificação GGUF/SHA-256 — sem PC nem ADB).
- **Conversação por texto e voz 100% offline:** audição com **Whisper Base INT8 (PT-BR)**, **Silero VAD v5** e **Sherpa ONNX KWS** (`"NIX"`), e síntese de voz neural com **Piper (Faber / Cadu)** e **Kokoro INT8 (Dora, Alex e Santa)** — todos baixáveis com um toque no app.
- **Visão artificial offline:** suporte ao projetor multimodal `mmproj-gemma-4-E4B-it-Q8_0.gguf`.
- **Pesquisa inteligente na internet & Device Agent:** roteamento automático híbrido (previsão do tempo Open-Meteo, notícias, busca web configurável e dados reais do aparelho), com **NIX Permission Manager** (*Não acessar*, *Perguntar sempre*, *Acesso a tudo*) e **Online Awareness** (transição suave para azul-bebê `#E0F6FF → #97D3FF`).
- **Rosto vivo e expressões orgânicas:** **Organic Face Physics**, **Thinking Mode 3.0** (linguinha + 3 pontinhos), **Thinking & Discovery** ("Tive uma ideia!"), **Organic Sleeping Mode 1.0** (respiração suave na pílula + `Zzz` flutuantes + despertar orgânico) e personalização completa de cores e nome.
- **Memória local & Login opcional com Google:** histórico, memórias e modelos ficam salvos no seu aparelho. O login Google em **Configurações → Conta** (*Android Credential Manager*) é **100% opcional**, solicita apenas identificação básica (`openid`, `email`, `profile`), não ativa sincronização automática e não exige assinatura.
- **Interface minimalista:** **True Fullscreen** edge-to-edge, **Compact Side Chat** (~35%), **Links clicáveis (`#97D3FF`)** e **Menu Rápido Compacto Unificado**.

### Funcionalidades validadas vs. experimentais (Beta Pública)

- **Validadas fisicamente no dispositivo de referência (Samsung Galaxy S23 Ultra · Snapdragon 8 Gen 2 · Hexagon HTP v73):** **NIX Unified Face Identity**, motor local `llama.cpp b13045` (NPU HTP0 + fallback CPU), 4 modelos GGUF, audição/voz/visão offline, Organic Face Physics, Thinking Mode 3.0, Sleeping Mode 1.0, Compact Side Chat, True Fullscreen, Menu Rápido Compacto, coexistência lado a lado das duas edições (`1.19.0-npu` e `1.19.0-universal`), atualização in-place sem perda de dados sobre a `1.18.23` e assinatura oficial de produção (`GOOGLE_AUTH_PRODUCTION_READY=1`).
- **Em validação comunitária (Beta Pública):** execução da edição **Universal** em outros chipsets ARM64 (Exynos, MediaTek, Google Tensor e outros Snapdragon) e compatibilidade da edição **NPU** em chipsets Qualcomm além do Snapdragon 8 Gen 2.

---

### Tutorial obrigatório: qual edição baixar?

O NIX.AI é distribuído em **duas edições independentes** (mesmo visual e mesmas funções; podem até ser instaladas juntas no mesmo celular):

| Edição | Arquivo APK | Pacote Android | Indicação |
| --- | --- | --- | --- |
| **NIX.AI NPU** | `NIX-AI-1.19.0-NPU-arm64.apk` | `com.nixdesk.app.nora` | Apenas para celulares com aceleração neural compatível com **Qualcomm Hexagon HTP v73** (referência testada: Galaxy S23 Ultra / Snapdragon 8 Gen 2). |
| **NIX.AI Universal** | `NIX-AI-1.19.0-Universal-arm64.apk` | `com.nixdesk.app.nora.universal` | Para todos os demais celulares Android ARM64 (Exynos, MediaTek, Google Tensor, outros Snapdragon) ou quando a compatibilidade NPU for desconhecida. |

> **Atenção:** possuir uma NPU ou recursos de "IA" no celular **não** significa automaticamente compatibilidade com a edição NPU. Se tiver dúvida, baixe **NIX.AI Universal**!

#### Como descobrir o processador do seu celular
1. **Configurações do Android:** abra *Configurações → Sobre o telefone* e anote o modelo exato (ex.: `SM-S918B`).
2. **Especificações oficiais do fabricante:** confirme o chipset/SoC do seu modelo (atenção a modelos vendidos com versões diferentes por região, como Exynos vs. Snapdragon).
3. **CPU-Z** ou **AIDA64** (gratuitos na Play Store): abra a aba *SoC / CPU* e verifique o nome do processador e se a arquitetura é **ARM64 (`arm64-v8a` / `aarch64`)**.

#### Resumo de compatibilidade (matriz completa em `COMPATIBILITY.md`)

| Categoria | Chipset / Exemplo | Edição recomendada | Estado |
| --- | --- | --- | --- |
| **Testado em silício** | Samsung Galaxy S23 Ultra (Snapdragon 8 Gen 2 · Hexagon HTP v73) | **NIX.AI NPU** e **Universal** | Validado fisicamente |
| **Não testado (teórico)** | Outros Snapdragon 8 Gen 2 / 8 Gen 3 / 8 Elite | **NIX.AI Universal** (ou testar NPU c/ fallback CPU) | Não certificado ainda |
| **Incompatível com NPU** | Samsung Exynos, MediaTek Dimensity/Helio, Google Tensor, Kirin, Unisoc | **NIX.AI Universal** | NPU Hexagon incompatível |
| **Incompatível com ambas** | Celulares 32-bit (`armeabi-v7a`), Android < 8.0, RAM física < 4 GB | — | Abaixo do mínimo |

---

### Tutorial de instalação (sem computador, sem ADB, sem programação)

1. **Baixe o APK correto** nos anexos abaixo (`NIX-AI-1.19.0-NPU-arm64.apk` ou `NIX-AI-1.19.0-Universal-arm64.apk`) e, se desejar, confira o hash em `SHA256SUMS.txt`.
2. **Instale o aplicativo:** toque no APK baixado, autorize temporariamente a instalação por fontes desconhecidas para o navegador/gerenciador de arquivos e, após instalar, **desative novamente** essa permissão (nunca desative o Google Play Protect). *(Se você já usa a `1.18.23` oficial, basta instalar por cima sem desinstalar — todos os dados e modelos serão preservados.)*
3. **Faça a configuração inicial:** abra o NIX.AI e siga o **Assistente Inicial** (verifica hardware, backend e RAM física real automaticamente).
4. **Selecione e baixe um modelo de IA:** no Assistente (ou depois em *Configurações → Inteligência Artificial → Downloads Offline*), toque em **Baixar** no modelo recomendado para a RAM física do seu celular (4 GB: `Qwen3-0.6B`; 8 GB: `Qwen3-4B`; 12 GB+: `Gemma 4 E4B` ou `Qwen3-8B`).
5. **Baixe audição e voz (opcional):** toque em **Baixar** em **Silero VAD v5**, **Whisper Base INT8 (PT-BR)** e **Piper Faber/Cadu** ou **Kokoro INT8**.
6. **Configure o acesso à internet:** escolha *Não acessar*, *Perguntar sempre* (padrão) ou *Acesso a tudo* no Assistente, no Menu Rápido (**Internet**) ou em *Configurações → Inteligência Artificial*.
7. **Entre opcionalmente com uma conta Google:** em *Configurações → Conta*, toque em **Entrar com o Google** (Android 14+ com Google Play Services) ou em **Continuar sem conta**.
8. **Comece a conversar:** abra o chat lateral no botão superior direito ou toque no microfone para falar offline com o NIX!

---

## 🇺🇸 English — NIX.AI v1.19.0 — Public Beta

> 🚀 **Main Public Release (`Latest` · Public Beta):** **NIX.AI 1.19.0 (build 54)** introduces **NIX Unified Face Identity** across every screen and promotes the dual-edition Android distribution (**NPU** & **Universal**) to the repository's primary public release, signed with the official production certificate (`CN=NIX.AI Official Release`).

### What's New in 1.19.0
- **NIX Unified Face Identity:** Welcome screen, Main Stage, Settings header, Appearance preview cards, and Color Picker now all render from a single canonical geometry source (`58×90` rounded vertical eyes, `26×5.2` horizontal pill mouth, `#FFF8DB → #FFF0B1` cream gradient), completely eliminating legacy circular eyes.
- **Unified Welcome Presentation:** The welcome screen mounts the real `NixOrganicFace` component with lightweight spring-physics blinking and gentle step reactions without spinning up heavy neural backends.
- **Seamless Update Continuity:** Signed with the exact same production key as `v1.18.23` so existing users can update directly in place without losing models, history, memories, or Google sign-in state.

### Consolidated Highlights
- **Local-First Offline AI (GGUF):** Supports `Qwen3-0.6B`, `Qwen3-4B-Instruct`, `Gemma 4 E4B IT`, and `Qwen3-8B` via `llama.cpp b13045`, with **built-in in-app downloads** (no PC or ADB required).
- **Offline Speech & Vision:** One-tap in-app downloads for **Whisper Base INT8**, **Silero VAD v5**, **Sherpa ONNX KWS**, **Piper (Faber / Cadu)**, **Kokoro INT8 (Dora / Alex / Santa)**, and **Gemma 4 E4B `mmproj`**.
- **Organic Face & Animations:** Spring-physics eyes & horizontal pill mouth, Thinking Mode 3.0, Thinking & Discovery, Online Awareness (`#E0F6FF → #97D3FF`), and Organic Sleeping Mode 1.0 (gentle pill breathing + floating `Zzz`).
- **Smart Automatic Routing & Permission Manager:** Permission-gated internet search (Open-Meteo weather, news, configurable web search) and official Android device tools (no root).
- **Optional Google Sign-In:** Native Android Credential Manager (`openid`, `email`, `profile` only — no automatic cloud sync, no mandatory account, and never confused with free Gemini API quota).

### Which Edition Should You Download?
- **`NIX-AI-1.19.0-NPU-arm64.apk`** (`com.nixdesk.app.nora`): Only for devices with confirmed **Qualcomm Hexagon HTP v73** compatibility (reference tested device: Samsung Galaxy S23 Ultra / Snapdragon 8 Gen 2).
- **`NIX-AI-1.19.0-Universal-arm64.apk`** (`com.nixdesk.app.nora.universal`): Multi-ISA ARM64 CPU edition (**zero Qualcomm Hexagon/OpenCL dependencies**). Recommended for Exynos, MediaTek, Google Tensor, other Snapdragons, or whenever NPU compatibility is unknown. Both editions can be installed side by side with isolated Android storage.

### Quick Setup (No PC or ADB Needed)
1. Download the right APK below and verify `SHA256SUMS.txt` if desired.
2. Install the APK on Android 8.0+ ARM64 (4 GB+ physical RAM, excluding RAM Plus). Existing `v1.18.23` users can update directly in place without uninstalling.
3. Follow the First-Run Setup Wizard to check hardware and tap **Download** for your recommended GGUF model and optional voice/hearing packs directly inside the app.
4. Configure Internet & Device permissions, optionally sign in with Google under *Settings → Account*, and start chatting!

---

## Licenças / Licenses

Distribuído sob **GPL-3.0**. Componentes open-source verificados: `llama.cpp` (MIT), `sherpa-onnx` (Apache-2.0), `ONNX Runtime` (MIT), `Whisper` (MIT), `Silero VAD` (MIT), `Piper` (MIT/CC-BY), `Kokoro` (Apache-2.0), `Apache Commons Compress` (Apache-2.0) e `AndroidX Credentials` (Apache-2.0). Veja `THIRD_PARTY_NOTICES.md` e `PRIVACY.md`.
