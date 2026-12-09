# NIX.AI — Companheiro de Inteligência Artificial Local para Android

> 🇧🇷 **Português (Brasil)** · [🇺🇸 English Version (README.en.md)](./README.en.md)

O **NIX.AI** é um companheiro de inteligência artificial **local-first** para Android, com rosto orgânico animado por física de molas (Spring Physics), conversação por texto e voz offline, visão multimodal local, acesso controlado à internet e ferramentas do dispositivo — sem exigir conta obrigatória nem APIs pagas.

Esta distribuição pública experimental oferece **duas edições independentes compiladas a partir da mesma base de código**: **NIX.AI NPU** e **NIX.AI Universal**.

---

## Capturas reais (Samsung Galaxy S23 Ultra)

> Capturas reais registradas no dispositivo de referência (`SM-S918B`, tela cheia edge-to-edge).

| Tela principal (True Fullscreen) | Compact Side Chat (~35%) | Menu Rápido Unificado | Organic Sleeping Mode (pílula + Zzz) |
| :---: | :---: | :---: | :---: |
| ![Acordado](docs/screenshots/nix-awake-fullscreen.png) | ![Chat Lateral](docs/screenshots/nix-compact-side-chat.png) | ![Menu Rápido](docs/screenshots/nix-quick-menu.png) | ![Dormindo](docs/screenshots/nix-sleeping-mode.png) |

---

## Principais funcionalidades

- **Rosto vivo e expressivo:** **NIX Organic Face Physics** (olhos retangulares arredondados + boquinha original em formato de pílula horizontal), **Thinking Mode 3.0** (linguinha + 3 pontinhos), **Thinking & Discovery** ("Tive uma ideia!"), **Online Awareness** (transição suave para azul-bebê `#E0F6FF → #97D3FF` apenas durante consultas reais à internet) e **Organic Sleeping Mode 1.0** (sonolento → adormecendo → dormindo com respiração suave na pílula original + `Zzz` flutuantes → despertar orgânico).
- **Inteligência local em primeiro lugar:** suporte a modelos `.gguf` (`Qwen3-0.6B-Q8_0`, `Qwen3-4B-Instruct-2507-Q4_0`, `Gemma 4 E4B IT Q4_0` multimodal e `Qwen3-8B-Q4_0`) via `llama.cpp b13045`, com recomendação baseada na RAM física real do aparelho.
- **Audição, voz e visão offline:** Whisper Base INT8 (PT-BR), Silero VAD v5, Sherpa ONNX KWS (`"nix"`), Piper (Faber / Cadu), Kokoro INT8 (Dora / Alex / Santa) e projetor visual `mmproj` para Gemma 4 E4B — independentes de NPU.
- **NIX Device Agent & Smart Automatic Routing:** roteamento automático entre resposta local, dados do dispositivo (bateria, armazenamento, RAM, hardware via APIs oficiais sem root), previsão do tempo (Open-Meteo), notícias e busca web configurável (Tavily, Brave Search, SearXNG).
- **NIX Permission Manager:** três níveis independentes (*Não acessar*, *Perguntar sempre* padrão, *Acesso a tudo*) para Internet, Dispositivo, Arquivos e Compartilhamento.
- **Interface minimalista:** **True Fullscreen** edge-to-edge sem molduras artificiais, **Compact Side Chat** (~35% em paisagem, painel inferior em retrato), **Interactive Links** clicáveis em azul-bebê `#97D3FF` e **Compact Unified Quick Menu**.

---

## NIX.AI NPU vs NIX.AI Universal

As duas edições possuem **exatamente a mesma aparência, animações e funcionalidades**, diferindo apenas no motor de execução nativo e no identificador de pacote Android (podem coexistir instaladas lado a lado no mesmo aparelho, cada uma com armazenamento e permissões próprios):

| Característica | **NIX.AI NPU** | **NIX.AI Universal** |
| --- | --- | --- |
| **Pacote Android** | `com.nixdesk.app.nora` | `com.nixdesk.app.nora.universal` |
| **Backend nativo** | Qualcomm Hexagon HTP v73 + OpenCL + CPU ARM64 | CPU ARM64 multi-ISA (`armv8.0` a `armv9.2`, sem Hexagon/OpenCL) |
| **Indicação** | Dispositivos com compatibilidade confirmada com Hexagon HTP v73 | Demais dispositivos Android ARM64 (Exynos, MediaTek, Tensor, outros Snapdragon) |
| **Fallback seguro** | Detecta incompatibilidade na abertura e permite continuar em CPU ou baixar a Universal | Inicia sempre em CPU ARM64 sem depender de NPU |
| **Dispositivo validado** | Samsung Galaxy S23 Ultra (`SM-S918B`, Snapdragon 8 Gen 2) | Compilado e verificado via ELF (zero libs Hexagon/OpenCL); validação em aparelhos diversos em andamento |

---

## Qual versão do NIX.AI devo baixar? (Meu celular tem uma NPU compatível?)

1. **Descubra o processador do seu celular:** abra *Configurações → Sobre o telefone* (ou use **CPU-Z** / **AIDA64**) e identifique o SoC/chipset exato.
2. **Consulte a tabela de compatibilidade:** veja [COMPATIBILITY.md](./COMPATIBILITY.md). Nem todo Snapdragon é automaticamente compatível com Hexagon HTP v73, e aceleradores Exynos, MediaTek Dimensity/Helio e Google Tensor **não** usam o backend Qualcomm Hexagon.
3. **Escolha a edição:**
   - Compatibilidade confirmada com Hexagon HTP v73 → **NIX.AI NPU** (`NIX-AI-1.18.23-NPU-arm64.apk`).
   - Sem compatibilidade confirmada ou na dúvida → **NIX.AI Universal** (`NIX-AI-1.18.23-Universal-arm64.apk`).

Consulte o guia passo a passo completo em [INSTALLATION.md](./INSTALLATION.md).

---

## Requisitos mínimos

- **Sistema:** Android 8.0 (API 26) ou superior · Arquitetura **ARM64 (`arm64-v8a`)**.
- **RAM física (excluindo RAM Plus / swap):**
  - **4 GB+:** `Qwen3-0.6B-Q8_0` (~610 MB).
  - **8 GB+:** `Qwen3-4B-Instruct-2507-Q4_0` (~2,2 GB).
  - **12 GB+:** `Gemma 4 E4B IT Q4_0` (~4,3 GB) e `Qwen3-8B-Q4_0` (~4,5 GB).
- **Armazenamento livre:** mínimo 2 GB para o aplicativo + modelo leve (6–12 GB recomendados para modelos maiores e pacotes de voz/visão).

---

## Modelos, audição, voz e privacidade

- Os **modelos GGUF não são embutidos nos APKs** para respeitar licenças e evitar downloads desnecessários. O assistente inicial e o gerenciador recomendam o modelo adequado à RAM física real do seu celular.
- Os pacotes opcionais de **audição (Whisper Base INT8 / Silero VAD v5 / Sherpa KWS)**, **voz (Piper / Kokoro)** e **visão (`mmproj`)** funcionam 100% offline sem exigir NPU.
- **Conta Google opcional (`NIX Google Account Integration 1.0`):** você pode conectar uma conta Google em **Configurações → Conta** usando Android Credential Manager (*Sign in with Google*) apenas para identificação básica (nome, e-mail e foto) e backup **manual** opcional. O login não é obrigatório, não ativa sincronização automática de conversas/memórias e não concede acesso gratuito à API do Gemini — todos os recursos locais continuam disponíveis sem login.
- Leia nossa política em [PRIVACY.md](./PRIVACY.md) e todas as licenças em [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).

---

## Limitações conhecidas (versão experimental)

- Apenas o **Samsung Galaxy S23 Ultra (Snapdragon 8 Gen 2 · Hexagon HTP v73)** foi testado fisicamente em silício até o momento; outros dispositivos constam como *compatibilidade teórica* ou *não testado* em [COMPATIBILITY.md](./COMPATIBILITY.md).
- O download automatizado integrado de modelos GGUF está em evolução; nesta pré-release, os arquivos `.gguf` e pacotes neurais podem ser instalados seguindo [INSTALLATION.md](./INSTALLATION.md).
- O teste humano de transcrição falada ao vivo (Whisper + alto-falante Piper/Kokoro) e abertura de links em navegador externo varia conforme a configuração do aparelho e está em validação comunitária.

---

## Documentação e Licenças

- [COMPATIBILITY.md](./COMPATIBILITY.md) — Matriz de compatibilidade e como enviar relatórios.
- [INSTALLATION.md](./INSTALLATION.md) — Guia completo de instalação e configuração inicial.
- [PRIVACY.md](./PRIVACY.md) — Privacidade, permissões e armazenamento local.
- [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) — Licenças e créditos de bibliotecas, modelos e vozes.
- [CHANGELOG.md](./CHANGELOG.md) — Histórico de versões.
- [RELEASE_NOTES.md](./RELEASE_NOTES.md) — Notas da pré-release experimental Dual Edition.

Licença do projeto: [LICENSE](./LICENSE) (GPL-3.0).
