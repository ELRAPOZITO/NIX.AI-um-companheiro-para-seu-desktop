# Arquitetura do NIX

O NIX reaproveita a base GPL-3.0 do Super-LOOI. O código do app fica em `apps/nsh`. O candidato 1.18.0 tem build 25. O APK de teste usa `com.nixdesk.app.teste` e a ABI `arm64-v8a`. O identificador padrão em `nsh.json` é `com.nixdesk.app`.

## Aplicativo e runtime

| Área | Código | Responsabilidade |
| --- | --- | --- |
| Interface | [App.tsx](apps/nsh/App.tsx), [ui/](apps/nsh/ui/) | Tela do rosto, chat, navegação em paisagem, Conexões, Companheiro e Configurações. |
| Estado | [store.ts](apps/nsh/store.ts), [nix-journal.ts](apps/nsh/nix-journal.ts) | Navegação, preferências, pedidos de voz e tarefas, memória de texto e álbum local. |
| Execução | [runtime/application.ts](apps/nsh/runtime/application.ts), [packages/looi-runtime/](packages/looi-runtime/) | Registro de modelos, execução do agente Pi, histórico, aprovações e ferramentas. |
| Compatibilidade NSH | [packages/nsh-node-compat/](packages/nsh-node-compat/) | Implementa as APIs Node exigidas pelo runtime sobre QuickJS e a ponte nativa. |
| Android | [src/](apps/nsh/src/), [native/android/](apps/nsh/native/android/) | Áudio, ativação local, câmera, sensores, S Pen, cofre nativo, login Google e instalação de APK. |
| Empacotamento | [scripts/nsh.ts](apps/nsh/scripts/nsh.ts), [scripts/native-plugins.mjs](apps/nsh/scripts/native-plugins.mjs) | Gera o bundle NSH, aplica componentes e recursos Android e prepara o APK para assinatura. |

Os módulos de driver e testes da base física permanecem no monorepo herdado. O aplicativo NIX em execução usa a tela, o áudio, a câmera e os sensores do próprio telefone.

## Voz, modelos e dados

O app recebe a chave do Google AI Studio na aba Gemini e a guarda no cofre nativo. O executor consulta a API Gemini para chat e tarefas. O [adaptador Gemini Live](apps/nsh/runtime/voice/gemini-protocol.ts) mantém a sessão de voz via WebSocket e usa o runtime de voz separado. A ativação local usa Sherpa-ONNX com a palavra **Nix**, definida em [kws.rs](apps/nsh/src/audio/kws.rs).

| Provedor | Modelo ou caminho padrão neste código |
| --- | --- |
| Gemini texto | `gemini-flash-latest` |
| ChatGPT / OpenAI | `gpt-5.4` |
| Claude | `claude-sonnet-4-6` |
| Gemini Live | `gemini-3.8-live` quando o adaptador não recebe um ID explícito |
| OpenAI Realtime | SDK `@openai/agents-realtime`, separado do chat digitado |

O provedor pode anunciar modelos adicionais compatíveis. Os padrões da revisão compilada ficam no [registro de provedores](packages/looi-runtime/src/agent/llm-providers.ts) e no [transporte de voz](apps/nsh/runtime/voice/).

Álbum, memória de texto e preferências ficam no armazenamento do app. Quando o usuário habilita o compartilhamento de uma nota, ela pode entrar no contexto de uma nova sessão Gemini Live. O backup manual do Firebase usa a conta Google autenticada para salvar e restaurar as preferências listadas na tela Conta. A autenticação, o perfil e o backup estão em [google-backup.ts](apps/nsh/runtime/google-backup.ts).

## Recursos e animação

- [RobotFace.tsx](apps/nsh/ui/RobotFace.tsx), [nix-eye-animation.ts](apps/nsh/nix-eye-animation.ts) e [nix-motion.ts](apps/nsh/nix-motion.ts) controlam o desenho dos olhos, a abertura, o olhar interpolado e as reações aos sensores.
- [nix-interactions.ts](apps/nsh/nix-interactions.ts) e [nix-catalog-data.json](apps/nsh/nix-catalog-data.json) organizam cenas e o repertório de 627 sequências do NIX.
- Os recursos versionados incluem o [ícone do NIX](assets/brand/nix-app-icon.png), os [recursos de voz](assets/voice/) e o [tema](apps/nsh/theme.json). Os recursos baixados no build Android, como Sherpa-ONNX e imagens do ambiente Linux, têm versões e verificações descritas em [SETUP.md](SETUP.md).

## Casa inteligente

O [runtime de casa](apps/nsh/runtime/home.ts) mantém os caminhos Xiaomi Home, Home Assistant e demonstração. Os adaptadores e a agregação de dispositivos estão em [packages/home-assistant/](packages/home-assistant/) e [packages/home-devices/](packages/home-devices/).

O Google Home tem uma integração Android própria. [NixGoogleHome.kt](apps/nsh/native/android/home/NixGoogleHome.kt) usa o SDK oficial para solicitar a permissão de uma casa, consultar estruturas, cômodos e dispositivos e entregar a lista ao [painel Google Home](apps/nsh/ui/NixGoogleHomeSettings.tsx). O empacotamento do SDK é opcional e depende do pacote Android, da assinatura OAuth registrada e da conta autorizada. O painel atual cobre autorização e descoberta. Comandos em dispositivos e controle pelo Gemini ou pela voz ainda estão pendentes. Veja o [guia de configuração](docs/google-home-android.md).

## Atualizações Android

O [painel de atualização](apps/nsh/ui/NixUpdateSettings.tsx) informa a versão instalada e consulta o índice público HTTPS. O [componente de instalação](apps/nsh/native/android/com/superlooi/nsh/NixApkUpdate.java) baixa o APK da variante instalada, confere tamanho, SHA-256, pacote e código de versão e prepara a sessão Android. O sistema verifica a assinatura e pede confirmação. O seletor local continua disponível. O GitHub atualiza o índice depois de verificar os arquivos de uma release autorizada. Consulte [Atualizações Android](docs/android-updates.md).

## NIX Unified Face Identity (`1.19.0+`)

A partir da versão `1.19.0` (build `54`), toda representação do rosto do NIX deriva de uma **única fonte de verdade** em [nix-unified-face-identity.ts](apps/nsh/nix-unified-face-identity.ts):

- **Geometria canônica (`UNIFIED_FACE_GEOMETRY`):** olhos retangulares verticais arredondados (`58×90`, raio `19`, distância entre centros `102`, vão `44`), boquinha original em formato de pílula horizontal (`26×5,2`, afastamento `24`) e paleta padrão creme (`#FFF8DB → #FFF0B1`).
- **Renderizador unificado:** [NixOrganicFace.tsx](apps/nsh/ui/NixOrganicFace.tsx) lê diretamente `UNIFIED_FACE_GEOMETRY` e é reutilizado tanto no palco principal (`MorphableStage.tsx`, com `NixOrganicFacePhysics`, Thinking Mode 3.0, Online Awareness e Organic Sleeping Mode 1.0) quanto na tela de boas-vindas ([NixWelcomeView.tsx](apps/nsh/ui/NixWelcomeView.tsx), em modo leve `createPresentationFaceEngine()` sem inicializar motores neurais).
- **Prévias em Configurações:** [SettingsControls.tsx](apps/nsh/ui/SettingsControls.tsx) (`NixSettingsEyes`) renderiza em Canvas/Skia usando `computeProportionalFaceMetrics()` e `resolveUnifiedFacePalette()`, garantindo consistência visual entre cabeçalho, cartão de aparência e seletor de cores.

## Arquitetura Dual Edition, Downloads Nativos e Conta Google

- **Base única, dois APKs:** [scripts/release/build-edition.sh](scripts/release/build-edition.sh) e [scripts/release/build-official-release.sh](scripts/release/build-official-release.sh) empacotam **NIX.AI NPU** (`com.nixdesk.app.nora`, Qualcomm Hexagon HTP v73 + OpenCL + CPU ARM64) e **NIX.AI Universal** (`com.nixdesk.app.nora.universal`, CPU ARM64 multi-ISA sem bibliotecas Hexagon/OpenCL) a partir do mesmo código-fonte.
- **Gerenciador de modelos nativo:** [NixModelDownloader.java](apps/nsh/native/android/com/superlooi/nsh/NixModelDownloader.java) realiza download HTTPS direto no celular com progresso, cancelamento, validação de cabeçalho GGUF/SHA-256 e descompactação `.tar.bz2` via Apache Commons Compress — eliminando necessidade de PC ou ADB para o usuário final.
- **Agente local e permissões:** `nix-agent-orchestrator.ts`, `nix-smart-router.ts`, `nix-internet-engine.ts`, `nix-device-agent.ts` e `nix-permission-manager.ts` separam decisão do modelo, política de permissão (*Não acessar*, *Perguntar sempre*, *Acesso a tudo*) e execução segura.
- **Autenticação Google opcional:** [GoogleCredential.java](apps/nsh/native/android/com/superlooi/nsh/GoogleCredential.java) e [nix-google-auth.ts](apps/nsh/nix-google-auth.ts) integram o Android Credential Manager (*Sign in with Google*) apenas para identificação básica e backup manual opt-in, sem obrigar conta para uso offline.

## NIX Organic Personality Engine 1.0 (`1.19.1+`)

- **Inteligência conversacional e memória em 4 camadas:** [nix-personality-engine.ts](apps/nsh/nix-personality-engine.ts) e [nix-personality-runtime.ts](apps/nsh/nix-personality-runtime.ts) fornecem 5 perfis, escalas 0–100, análise determinística de contexto social (9 contextos + continuidade de brincadeiras multi-turno), recuperação seletiva de memórias locais e parâmetros de amostragem (`temperature`, `top_p`, `top_k`, `repeat_penalty`) calibrados por modelo local.
- **Expressões contextuais integradas à física facial:** [nix-contextual-expressions.ts](apps/nsh/nix-contextual-expressions.ts) compõe 10 expressões autorizadas (receptivas e expressivas) sobre `NixOrganicFaceEngine` usando deformações puras da geometria oficial (`UNIFIED_FACE_GEOMETRY`), com filtro de streaming (`NixExpressiveStreamFilter`) que garante zero vazamento de metadados no chat ou TTS e prioridade estrita para áudio RMS, Thinking Mode 3.0, Online Awareness e Sleeping Mode.

## NIX Feedback Center 1.0 (`1.19.2+`)

- **Canal comunitário local-first:** [nix-feedback-center.ts](apps/nsh/nix-feedback-center.ts), [nix-feedback-runtime.ts](apps/nsh/nix-feedback-runtime.ts) e [NixFeedbackCenterView.tsx](apps/nsh/ui/NixFeedbackCenterView.tsx) estruturam bug reports, sugestões, avaliações e relatos de compatibilidade (NPU e Universal) sem tokens do GitHub no APK e sem envio automático.
- **Privacidade & SAF:** sanitização determinística de e-mails, tokens, IPs, caminhos locais e IMEI antes da prévia obrigatória, coleta técnica somente leitura removível campo a campo, rascunhos offline locais e seleção manual de captura + compartilhamento nativo via [NixNora.java](apps/nsh/native/android/com/superlooi/nsh/NixNora.java).

## Rosto orgânico e recursos Android da build 58

O `NixOrganicFaceEngine` avança a física facial e a sequência de gestos no mesmo relógio. As escolhas contextuais reaproveitam metadados já filtrados da conversa. O motor suprime gestos durante fala e inferência e preserva o retorno do gesto ao repouso. O Kawaii Studio instancia o mesmo motor com controle manual para inspecionar a sequência. As preferências são normalizadas junto à aparência existente.

O Canvas desenha o halo separadamente do núcleo geométrico. O halo segue o movimento, a escala e o gradiente do rosto. As edições Android compartilham as imagens geradas a partir do PNG mestre do ícone. O empacotador associa ao manifesto os recursos legados, adaptativos, redondos e temáticos.
