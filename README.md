<img width="7680" height="4320" alt="NIX-AI-Ambient-Glow-8K-Nitido" src="https://github.com/user-attachments/assets/fecdbaf9-51e9-4b63-88ff-618c2bab7ce2" />



# NIX.AI — Companheiro de Inteligência Artificial Local para Android

> 🚀 **Lançamento Principal (`Latest`):** **`NIX.AI 1.20.0 — Organic & Kawaii Edition`** (`build 58`) · [Ver Release Oficial (`Latest`)](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/latest) · [Notas da versão (`RELEASE_NOTES.md`)](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.20.0/RELEASE_NOTES.md)

O **NIX.AI** é um companheiro de mesa e assistente de inteligência artificial **prioritariamente local (*local-first*)** para Android. Com **identidade facial unificada** (*NIX Unified Face Identity*), física orgânica de molas, conversação por texto e voz 100% offline, visão artificial local, pesquisa inteligente na internet controlada por permissões e ferramentas nativas do dispositivo, o NIX funciona sem exigir conta obrigatória nem APIs pagas.

Este projeto deriva do [Super-LOOI](https://github.com/GrinZero/super-looi) sob licença **GPL-3.0**. A base do aplicativo fica em `apps/nsh`. Veja também o [contexto do projeto](CONTEXT.md).

---

## Downloads oficiais — NIX.AI v1.20.0 (Public Beta)

O NIX.AI é distribuído em **duas edições independentes compiladas a partir da mesma base de código**, assinadas com o certificado oficial de produção (`CN=NIX.AI Official Release`). As duas edições têm exatamente o mesmo visual e funcionalidades e podem até coexistir instaladas lado a lado no mesmo aparelho:

| Edição | APK Android ARM64 | Pacote Android | Para quem é |
| --- | --- | --- | --- |
| **NIX.AI NPU** | [⬇️ Baixar NIX-AI-1.20.0-NPU-arm64.apk](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.20.0/NIX-AI-1.20.0-NPU-arm64.apk) | `com.nixdesk.app.nora` | Celulares com compatibilidade confirmada com **Qualcomm Hexagon HTP v73** (referência testada: Galaxy S23 Ultra / Snapdragon 8 Gen 2). |
| **NIX.AI Universal** | [⬇️ Baixar NIX-AI-1.20.0-Universal-arm64.apk](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.20.0/NIX-AI-1.20.0-Universal-arm64.apk) | `com.nixdesk.app.nora.universal` | Demais celulares Android ARM64 (Exynos, MediaTek, Google Tensor, outros Snapdragon) ou quando a compatibilidade NPU for desconhecida. |

- **Verificação de integridade:** [`SHA256SUMS.txt`](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.20.0/SHA256SUMS.txt)
- **Guia de compatibilidade:** [`COMPATIBILITY.md`](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.20.0/COMPATIBILITY.md)
- **Guia completo de instalação:** [`INSTALLATION.md`](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.20.0/INSTALLATION.md)

---

## Capturas reais (Samsung Galaxy S23 Ultra)

| Tela principal (True Fullscreen) | Compact Side Chat (~35%) | Menu Rápido Unificado | Organic Sleeping Mode (pílula + Zzz) |
| :---: | :---: | :---: | :---: |
| ![Acordado](docs/screenshots/nix-awake-fullscreen.png) | ![Chat Lateral](docs/screenshots/nix-compact-side-chat.png) | ![Menu Rápido](docs/screenshots/nix-quick-menu.png) | ![Dormindo](docs/screenshots/nix-sleeping-mode.png) |

---

## Qual versão do NIX.AI devo baixar? (Meu celular tem uma NPU compatível?)

1. **Descubra o processador do seu celular:** abra *Configurações → Sobre o telefone* (ou use **CPU-Z** / **AIDA64**) e confirme o modelo do chipset/SoC e a arquitetura **ARM64 (`arm64-v8a` / `aarch64`)**.
2. **Nem todo Snapdragon ou NPU é compatível com a edição NPU:** o backend atual usa **Qualcomm Hexagon HTP v73** (validado em silício no Samsung Galaxy S23 Ultra / Snapdragon 8 Gen 2). Processadores **Samsung Exynos**, **MediaTek Dimensity/Helio** e **Google Tensor** não utilizam Qualcomm Hexagon.
3. **Na dúvida, baixe `NIX.AI Universal`** — ela executa em CPU ARM64 multi-ISA otimizada sem depender de bibliotecas Qualcomm e mantém 100% da aparência e recursos do NIX.

---

## Destaques do NIX.AI 1.20.0
<img width="7680" height="4320" alt="NIX-Kawaii-8K-UHD" src="https://github.com/user-attachments/assets/3f0f8a48-efbb-4b93-b553-39e0a786cfa2" />

> Arte promocional do NIX.AI. As capturas de tela acima são de uma versão anterior à build 58.

<img src="https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/v1.20.0/assets/brand/nix-app-icon.png" width="100" height="100" alt="Novo ícone oficial dourado do NIX.AI">

- **Ambient Glow facial:** o halo acompanha olhos e boca e pode ser ajustado em Aparência.
- **Gestos orgânicos e Kawaii:** reações animadas como aceno, sinal de paz e Cool Charm. O Kawaii Studio permite pré-visualizar as poses em **Aparência → Rosto e Física**.
- **Feedback e suporte:** relate bugs, envie sugestões e informe a compatibilidade do seu aparelho em **Configurações → Feedback e suporte**.

- **NIX Unified Face Identity:** geometria facial única e consistente em todas as telas — boas-vindas, tela principal, Configurações e personalização — com olhos retangulares arredondados (`58×90`), boca em formato de pílula horizontal (`26×5,2`) e paleta creme (`#FFF8DB → #FFF0B1`).
- **Expressões orgânicas vivas:** **Organic Face Physics**, **Thinking Mode 3.0** (linguinha + 3 pontinhos), **Thinking & Discovery** ("Tive uma ideia!"), **Online Awareness** (azul-bebê `#E0F6FF → #97D3FF` apenas durante consultas reais à internet) e **Organic Sleeping Mode 1.0** (respiração suave na pílula + `Zzz` flutuantes + despertar orgânico).
- **IA local offline (GGUF) com download direto no app:** suporte a `Qwen3-0.6B-Q8_0` (4 GB+ RAM), `Qwen3-4B-Instruct-2507-Q4_0` (8 GB+ RAM), `Gemma 4 E4B IT Q4_0` e `Qwen3-8B-Q4_0` (12 GB+ RAM) via `llama.cpp`, sem precisar de PC ou ADB.
- **Audição, voz e visão offline:** download em um toque no app de **Whisper Base INT8 (PT-BR)**, **Silero VAD v5**, **Sherpa ONNX KWS** (`"NIX"`), **Piper (Faber / Cadu)**, **Kokoro INT8 (Dora / Alex / Santa)** e projetor visual `mmproj`.
- **NIX Device Agent, Smart Automatic Routing & Permission Manager:** roteamento automático entre resposta local, previsão do tempo (Open-Meteo), notícias, busca web configurável e dados oficiais do dispositivo (sem root), com permissões granulares (*Não acessar*, *Perguntar sempre* padrão, *Acesso a tudo*).
- **Conta Google opcional:** login nativo via Android Credential Manager em **Configurações → Conta** apenas para identificação básica (`openid`, `email`, `profile`) e backup manual opcional — nunca obrigatório para uso offline.
- **Miniagenda, câmera, S Pen e casa inteligente:** mantém a miniagenda local, câmera/álbum, personalidades, memória local e integrações opcionais (Gemini Live, Xiaomi Home, Home Assistant e módulo opcional Google Home — veja [Google Home no NIX](docs/google-home-android.md)).

---

## Instalação rápida (sem computador, sem ADB)

1. Baixe `NIX-AI-1.20.0-NPU-arm64.apk` ou `NIX-AI-1.20.0-Universal-arm64.apk` nos links acima (requisitos mínimos: Android 8.0+, ARM64, 4 GB+ de RAM física excluindo RAM Plus).
2. Toque no APK para instalar (autorize temporariamente a instalação por fontes desconhecidas e **desative novamente** após instalar; nunca desative o Google Play Protect).
3. Abra o NIX.AI, conclua o **Assistente Inicial** e toque em **Baixar** no modelo GGUF recomendado e nos pacotes opcionais de audição/voz diretamente dentro do aplicativo.
4. Configure as permissões de internet/dispositivo, conecte opcionalmente sua conta Google em **Configurações → Conta** e comece a conversar.

*Se você já usa uma edição oficial, instale a mesma edição da build 58 por cima da instalação atual para manter seus dados.*

---

## Desenvolvimento

O desenvolvimento ativo do motor Android Dual Edition (`1.20.0`) acontece na branch [`nix/1.20.0-organic-kawaii`](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/tree/nix/1.20.0-organic-kawaii). Para compilar a base do monorepo localmente, use Node.js 24.9+, pnpm 9.15.9, Rust e Android SDK/NDK. O [README original do Super-LOOI](README.upstream.md) descreve as dependências da base e o [guia do Google Home](docs/google-home-android.md) cobre o SDK opcional.

```sh
pnpm install --frozen-lockfile
pnpm --filter '@super-looi/nsh^...' --recursive run build
pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts check
pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts package --target android --abi arm64-v8a
```

## Documentação e licença

- [Relatar um bug ou sugerir uma melhoria no GitHub](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new/choose)
- [Releases oficiais no GitHub (`v1.20.0 Latest`)](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases)
- [Arquitetura do NIX](ARCHITECTURE.md)
- [Instruções para trabalhar no projeto](AGENTS.md)
- [Instalação das ferramentas, compilação e assinatura](SETUP.md)
- [Histórico de versões](CHANGELOG.md)
- [Contexto do projeto](CONTEXT.md)
- [Próximos passos](ROADMAP.md)
- [Atualizações Android](docs/android-updates.md)
- [Licença GPL-3.0](LICENSE) e [licenças dos componentes distribuídos](LICENSES/)
