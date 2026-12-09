# NIX.AI — Companheiro de Inteligência Artificial Local para Android

> 🇧🇷 **Português (Brasil)** · [🇺🇸 English Version (README.en.md)](./README.en.md)
>
> 🚀 **Lançamento Atual:** **`NIX.AI 1.19.0 — Public Beta`** (`build 54`) · [Ver Release Principal (`Latest`)](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/latest)

O **NIX.AI** é um companheiro de inteligência artificial **local-first** para Android, com **identidade facial unificada** (*NIX Unified Face Identity*), física orgânica de molas, conversação por texto e voz 100% offline, visão artificial local, pesquisa inteligente na internet controlada por permissões e ferramentas nativas do dispositivo — sem exigir conta obrigatória nem APIs pagas.

Esta distribuição pública oferece **duas edições independentes compiladas a partir de uma única base de código**, assinadas com o certificado oficial de produção (`CN=NIX.AI Official Release`): **NIX.AI NPU** e **NIX.AI Universal**.

---

## Downloads diretos — NIX.AI v1.19.0 (Public Beta)

| Edição | APK ARM64 Oficial | Pacote Android | Para quem é |
| --- | --- | --- | --- |
| **NIX.AI NPU** | [⬇️ Baixar NIX-AI-1.19.0-NPU-arm64.apk](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.19.0/NIX-AI-1.19.0-NPU-arm64.apk) | `com.nixdesk.app.nora` | Celulares com compatibilidade confirmada com **Qualcomm Hexagon HTP v73** (referência testada: Galaxy S23 Ultra / Snapdragon 8 Gen 2). |
| **NIX.AI Universal** | [⬇️ Baixar NIX-AI-1.19.0-Universal-arm64.apk](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.19.0/NIX-AI-1.19.0-Universal-arm64.apk) | `com.nixdesk.app.nora.universal` | Demais celulares Android ARM64 (Exynos, MediaTek, Google Tensor, outros Snapdragon) ou quando a compatibilidade NPU for desconhecida. |

> **Verificação de integridade:** confira os hashes oficiais em [`SHA256SUMS.txt`](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.19.0/SHA256SUMS.txt) na página da [Release v1.19.0](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/tag/v1.19.0).

---

## Capturas reais (Samsung Galaxy S23 Ultra)

> Capturas reais registradas no dispositivo de referência (`SM-S918B`, tela cheia edge-to-edge).

| Tela principal (True Fullscreen) | Compact Side Chat (~35%) | Menu Rápido Unificado | Organic Sleeping Mode (pílula + Zzz) |
| :---: | :---: | :---: | :---: |
| ![Acordado](docs/screenshots/nix-awake-fullscreen.png) | ![Chat Lateral](docs/screenshots/nix-compact-side-chat.png) | ![Menu Rápido](docs/screenshots/nix-quick-menu.png) | ![Dormindo](docs/screenshots/nix-sleeping-mode.png) |

---

## Novidades da versão 1.19.0

- **NIX Unified Face Identity (fonte única de verdade visual):** todas as telas do aplicativo — boas-vindas, tela principal, cabeçalho das Configurações, cartão de personalização e seletor de cores — agora utilizam exatamente a mesma geometria facial oficial (olhos retangulares verticais arredondados `58×90`, boquinha original em formato de pílula horizontal `26×5,2` e paleta creme `#FFF8DB → #FFF0B1`), eliminando completamente os olhos redondos legados.
- **Nova tela de boas-vindas com o rosto real do NIX:** a apresentação inicial renderiza o próprio `NixOrganicFace` com física orgânica leve (piscadas naturais, respiração sutil e reação delicada ao avançar), sem inicializar motores pesados durante o onboarding.
- **Consolidação Dual Edition (`1.19.0`, build `54`):** versão unificada nas edições **NPU** e **Universal**, mantendo 100% de compatibilidade de assinatura para atualização por cima da `1.18.23` sem perder dados nem modelos.

---

## Principais funcionalidades consolidadas

- **Rosto vivo e expressivo:** **NIX Organic Face Physics**, **Thinking Mode 3.0** (linguinha + 3 pontinhos), **Thinking & Discovery** ("Tive uma ideia!"), **Online Awareness** (transição suave para azul-bebê `#E0F6FF → #97D3FF` apenas durante consultas reais à internet) e **Organic Sleeping Mode 1.0** (sonolento → adormecendo → dormindo com respiração suave na pílula original + `Zzz` flutuantes → despertar orgânico).
- **Inteligência local em primeiro lugar:** suporte a modelos `.gguf` (`Qwen3-0.6B-Q8_0`, `Qwen3-4B-Instruct-2507-Q4_0`, `Gemma 4 E4B IT Q4_0` multimodal e `Qwen3-8B-Q4_0`) via `llama.cpp b13045`, com **download nativo direto dentro do app** (progresso, cancelamento e validação GGUF/SHA-256 — sem PC nem ADB).
- **Audição, voz e visão offline:** Whisper Base INT8 (PT-BR), Silero VAD v5, Sherpa ONNX KWS (`"NIX"`), Piper (Faber / Cadu), Kokoro INT8 (Dora / Alex / Santa) e projetor visual `mmproj` para Gemma 4 E4B — independentes de NPU e baixáveis com um toque no app.
- **NIX Device Agent & Smart Automatic Routing:** roteamento automático entre resposta local, dados reais do dispositivo (bateria, armazenamento, RAM, hardware via APIs oficiais sem root), previsão do tempo (Open-Meteo), notícias e busca web configurável (Tavily, Brave Search, SearXNG).
- **NIX Permission Manager:** três níveis independentes (*Não acessar*, *Perguntar sempre* padrão, *Acesso a tudo*) para Internet, Dispositivo, Arquivos e Compartilhamento.
- **Conta Google opcional (`NIX Google Account Integration 1.0`):** login nativo via Android Credential Manager (*Sign in with Google*) apenas para identificação básica (`openid`, `email`, `profile`) e backup manual opcional — sem sincronização automática, sem exigência de login e sem prometer cota gratuita da API do Gemini.
- **Interface minimalista:** **True Fullscreen** edge-to-edge, **Compact Side Chat** (~35% em paisagem, painel inferior em retrato), **Interactive Links** clicáveis em azul-bebê `#97D3FF` e **Compact Unified Quick Menu**.

---

## Qual versão do NIX.AI devo baixar? (Meu celular tem uma NPU compatível?)

As duas edições possuem **exatamente a mesma aparência, animações e funcionalidades**, podendo até coexistir instaladas lado a lado no mesmo celular (cada uma com armazenamento e permissões próprios):

1. **Descubra o processador do seu celular:** abra *Configurações → Sobre o telefone* (ou use **CPU-Z** / **AIDA64**) e confirme o chipset/SoC e a arquitetura **ARM64 (`arm64-v8a` / `aarch64`)**.
2. **Consulte a tabela de compatibilidade:** veja [COMPATIBILITY.md](./COMPATIBILITY.md). Ter uma NPU ou um processador Snapdragon **não** garante automaticamente compatibilidade com Hexagon HTP v73. Aceleradores **Exynos**, **MediaTek Dimensity/Helio** e **Google Tensor** não utilizam o backend Qualcomm Hexagon.
3. **Escolha a edição:**
   - Compatibilidade confirmada com Hexagon HTP v73 → **NIX.AI NPU** (`NIX-AI-1.19.0-NPU-arm64.apk`).
   - Sem compatibilidade confirmada ou na dúvida → **NIX.AI Universal** (`NIX-AI-1.19.0-Universal-arm64.apk`).

---

## Requisitos mínimos

- **Sistema:** Android 8.0 (API 26) ou superior · Arquitetura **ARM64 (`arm64-v8a`)**.
- **RAM física (excluindo RAM Plus / swap):**
  - **4 GB+:** `Qwen3-0.6B-Q8_0` (~610 MB).
  - **8 GB+:** `Qwen3-4B-Instruct-2507-Q4_0` (~2,2 GB).
  - **12 GB+:** `Gemma 4 E4B IT Q4_0` (~4,3 GB) e `Qwen3-8B-Q4_0` (~4,5 GB).
- **Armazenamento livre:** mínimo 2 GB para o aplicativo + modelo leve (6–12 GB recomendados para modelos maiores e pacotes de voz/visão).

---

## Instalação rápida (sem computador, sem ADB, sem programação)

1. Baixe `NIX-AI-1.19.0-NPU-arm64.apk` ou `NIX-AI-1.19.0-Universal-arm64.apk` nos links acima.
2. Toque no APK para instalar (autorize temporariamente a instalação por fontes desconhecidas e **desative novamente** após concluir; nunca desative o Google Play Protect).
3. Abra o NIX.AI e siga o **Assistente Inicial** (detecta hardware, backend e RAM física real).
4. Toque em **Baixar** no modelo GGUF recomendado e, se desejar, nos pacotes de audição, voz e visão diretamente dentro do app.
5. Configure o nível de permissão de internet/dispositivo, conecte opcionalmente sua conta Google em **Configurações → Conta** e comece a conversar!

Guia completo passo a passo em [INSTALLATION.md](./INSTALLATION.md).

---

## Limitações conhecidas (Beta Pública)

- Apenas o **Samsung Galaxy S23 Ultra (Snapdragon 8 Gen 2 · Hexagon HTP v73)** foi validado fisicamente em silício até o momento (ambas as edições NPU e Universal); outros aparelhos constam como *compatibilidade teórica* ou *não testado* em [COMPATIBILITY.md](./COMPATIBILITY.md).
- O login Google nativo via Credential Manager requer **Android 14+** com Google Play Services atualizado; em aparelhos mais antigos ou offline, todos os recursos locais continuam funcionando normalmente sem conta.
- A velocidade de geração na edição **Universal** varia conforme a CPU ARM64 e a RAM física livre do dispositivo.

---

## Feedback e contribuições (`NIX Feedback Center 1.0`)

Você pode contribuir diretamente pelo próprio aplicativo em **Configurações → Feedback e suporte** ou pelos templates oficiais do GitHub Issues:

- **Relatar um bug:** use o formulário do app ou abra [Relatar um Bug (bug-report.yml)](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new?template=bug-report.yml).
- **Sugerir uma funcionalidade:** compartilhe ideias para personalidade, expressões, vozes, modelos ou ferramentas em [Sugerir Funcionalidade (feature-request.yml)](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new?template=feature-request.yml).
- **Enviar feedback geral:** avalie sua experiência em [Feedback Geral (general-feedback.yml)](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new?template=general-feedback.yml).
- **Informar compatibilidade do seu celular:** ajude a expandir a matriz de aparelhos em [Compatibilidade de Dispositivo (device-compatibility.yml)](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new?template=device-compatibility.yml). *(Relatos comunitários são sempre diferenciados de testes oficiais em [COMPATIBILITY.md](./COMPATIBILITY.md).)*
- **Consultar problemas conhecidos e acompanhar correções:** veja os [problemas confirmados](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues?q=is%3Aissue+is%3Aopen+label%3Aconfirmed) e as [correções aplicadas](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues?q=is%3Aissue+label%3Afixed) ou acompanhe pela aba **Problemas conhecidos / Acompanhar relatos** no app.

> Nenhum dado é enviado automaticamente: você revisa tudo antes de abrir o navegador ou copiar/compartilhar o relato offline sem precisar de conta GitHub para rascunhar. Veja detalhes em [PRIVACY.md](./PRIVACY.md).

---

## Origem do projeto, Documentação e Licenças

Este projeto deriva da base open-source [Super-LOOI](https://github.com/GrinZero/super-looi) (licença GPL-3.0), com o código do aplicativo Android em `apps/nsh`.

- [COMPATIBILITY.md](./COMPATIBILITY.md) — Matriz de compatibilidade e como enviar relatos.
- [INSTALLATION.md](./INSTALLATION.md) — Guia completo de instalação (sem PC e sem ADB).
- [PRIVACY.md](./PRIVACY.md) — Privacidade, permissões e armazenamento local.
- [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) — Licenças e créditos de bibliotecas, modelos e vozes.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Arquitetura técnica (incluindo NIX Unified Face Identity).
- [CHANGELOG.md](./CHANGELOG.md) — Histórico completo de versões.
- [RELEASE_NOTES.md](./RELEASE_NOTES.md) — Notas oficiais da versão `1.19.0`.

Licença do projeto: [LICENSE](./LICENSE) (GPL-3.0).
