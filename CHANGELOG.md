# Histórico de versões do NIX

## 1.20.0 · build 58 · Organic & Kawaii Edition

- Feedback e suporte, iluminação ambiente facial e motor de gestos reunidos nas edições NPU e Universal.
- Cool Charm e demais poses Kawaii executadas no mesmo motor do rosto, com prévia interativa no Kawaii Studio e suporte a movimento reduzido.
- Novo ícone oficial Android, com versões adaptativas, redondas, temáticas e mipmaps. A imagem mestre aprovada permanece no repositório.
- Consulte as [notas da versão](RELEASE_NOTES.md) para detalhes de compatibilidade e validação.

## 1.19.2 · build 56 · NIX Feedback Center 1.0 — Community & Support (Test Build)

- **NIX Feedback Center 1.0 (NPU & Universal):**
  - Nova categoria **Configurações → Feedback e suporte** ([NixFeedbackCenterView.tsx](apps/nsh/ui/NixFeedbackCenterView.tsx)) com apresentação usando o rosto oficial do NIX (`UNIFIED_FACE_GEOMETRY`, zero inferência de IA).
  - Formulários estruturados para **Relatar um bug** (15 categorias), **Sugerir uma funcionalidade** (9 áreas), **Enviar feedback geral** (avaliação opcional 1–5 estrelas e por aspecto) e **Programa de Compatibilidade Comunitária** (diferenciando relatos comunitários de validação oficial em silício).
  - **Coleta técnica opcional somente leitura** e **Privacidade absoluta** ([nix-feedback-center.ts](apps/nsh/nix-feedback-center.ts)): remoção individual de campos técnicos, sanitização automática de e-mails, tokens, IPs, caminhos e IMEI, prévia obrigatória antes de compartilhar e zero envio automático.
  - **Funcionamento 100% offline** com rascunhos locais ([nix-feedback-runtime.ts](apps/nsh/nix-feedback-runtime.ts)), cópia formatada, compartilhamento nativo no Android (`Intent.ACTION_SEND`) e seletor manual de captura via SAF (`NixNora.java`) sem pedir acesso amplo à galeria.
  - **Problemas conhecidos** (lista oficial local + atualização opcional cacheada da API pública do GitHub) e links oficiais filtrados em **Acompanhar relatos**.
  - Templates oficiais em `.github/ISSUE_TEMPLATE/` (`bug-report.yml`, `feature-request.yml`, `general-feedback.yml`, `device-compatibility.yml`, `config.yml`), labels de triagem no repositório e documentação atualizada (`README.md`, `README.en.md`, `PRIVACY.md`).

## 1.19.1 · build 55 · NIX Organic Personality Engine 1.0 (Test Build)

- **NIX Organic Personality Engine 1.0:**
  - Novo módulo [nix-personality-engine.ts](apps/nsh/nix-personality-engine.ts) com 5 perfis reais (*NIX Original*, *NIX Brincalhão*, *NIX Assistente*, *NIX Tranquilo*, *NIX Personalizado*), escalas 0–100, interpretação determinística de contexto social (<1 ms, zero inferência extra), continuidade de brincadeiras multi-turno, suspensão automática de humor em situações sérias/desabafos e parâmetros de geração (`temperature`, `top_p`, `top_k`, `repeat_penalty`, `historyTurns`) adaptados aos 4 modelos locais (`Qwen3-0.6B`, `Qwen3-4B`, `Gemma 4 E4B`, `Qwen3-8B`).
  - **NIX Conversational Memory** em 4 camadas (imediata, tópico/resumo de conversa longa, persistente e referências humorísticas opcionais), 100% local e gerenciável pelo usuário.
  - **NIX Contextual Expression Engine 1.0** ([nix-contextual-expressions.ts](apps/nsh/nix-contextual-expressions.ts)): catálogo de 10 expressões contextuais parametrizadas, variações naturais controladas, limitador anti-spam, filtro de streaming blindado (`NixExpressiveStreamFilter`) impedindo qualquer vazamento de metadados no chat ou TTS, e integração orgânica ao `NixOrganicFaceEngine` preservando integralmente a geometria oficial (`58×90` + pílula `26×5,2`), Thinking Mode 3.0, Discovery, Online Awareness, Sleeping Mode e lip-sync RMS.
  - **Voz & TTS natural:** `cleanTextForSpeech()` atualizado para remover tags expressivas, blocos longos de risadas (`KKKKKK`), emojis e símbolos Markdown sem perder o humor falado; `NixNora.java` atualizado para suportar `top_p`, `top_k`, `repeat_penalty` e até 8 turnos de contexto.
  - **Configurações dedicadas:** nova aba **Configurações → Inteligência Artificial → Personalidade** ([NixPersonalitySettings.tsx](apps/nsh/ui/NixPersonalitySettings.tsx)) e seção **Expressões contextuais** com prévias ao vivo e modo de diagnóstico em **Configurações → Aparência → Rosto e Física**.

## 1.19.0 · build 54 · NIX Unified Face Identity & Public Release Evolution

- **NIX Unified Face Identity (fonte única de verdade visual):**
  - Novo módulo canônico [nix-unified-face-identity.ts](apps/nsh/nix-unified-face-identity.ts) centralizando `UNIFIED_FACE_GEOMETRY` (olhos retangulares verticais arredondados `58×90`, raio `19`, distância entre centros `102`, boca original em formato de pílula horizontal `26×5,2`), `computeProportionalFaceMetrics()`, `resolveUnifiedFacePalette()` (`#FFF8DB → #FFF0B1`) e `createPresentationFaceEngine()`.
  - `NixOrganicFace.tsx` passa a consumir diretamente `UNIFIED_FACE_GEOMETRY` e aceita `fitToContainer` para escalonamento proporcional consistente em qualquer tela.
  - Remoção completa dos olhos circulares legados em `NixWelcomeView.tsx` (agora renderizando o `NixOrganicFace` real com piscadas naturais e reação delicada de mola ao avançar o onboarding, sem inicializar motores neurais pesados) e em `SettingsControls.tsx` (`NixSettingsEyes` no cabeçalho de Configurações, cartão de Aparência e seletor de cores, renderizando via Canvas/Skia com a geometria proporcional oficial e boca em pílula).
  - Suíte automatizada [nix-unified-face-identity.node.ts](apps/nsh/tests/nix-unified-face-identity.node.ts) com guardas de regressão impedindo o retorno de olhos circulares.
- **Consolidação Pública Dual Edition (`1.19.0`, build `54`):**
  - Versionamento sincronizado (`1.19.0-npu` e `1.19.0-universal`, build `54`), mantendo a assinatura oficial de produção (`CN=NIX.AI Official Release`) para atualização direta sem perda de dados sobre a `1.18.23`.
  - Promoção da versão `1.19.0` como lançamento principal (`Latest`) no GitHub com documentação bilíngue atualizada (`README.md`, `README.en.md`, `ARCHITECTURE.md`, `COMPATIBILITY.md`, `INSTALLATION.md`, `RELEASE_NOTES.md`).

## 1.18.23 · build 53 · NIX Google Account Integration 1.0 & Dual Edition Release

- **NIX Google Account Integration 1.0 (NPU & Universal):**
  - Upgrade completo da ponte nativa Android Credential Manager (`GoogleCredential.java`) com suporte a `signin`, `clear` (`ClearCredentialStateRequest` ao sair ou trocar de conta) e `probe` diagnóstico (Android SDK, Google Play Services, conectividade de rede e impressões SHA-1/SHA-256 do certificado do APK).
  - Novo módulo [nix-google-auth.ts](apps/nsh/nix-google-auth.ts) com classificação específica de erros (offline, Google Play Services ausente, Android < 14, cancelamento, divergência de certificado/SHA-1, OAuth não configurado, sessão expirada/revogada, timeout) — substituindo definitivamente a mensagem genérica anterior.
  - Remoção de sincronização automática ao fazer login: entrar com Google agora solicita apenas identificação básica, preserva privacidade local-first e mantém backup em nuvem estritamente manual e opt-in.
  - Experiência renovada em **Configurações → Conta**: *Entrar com o Google*, *Continuar sem conta*, perfil conectado (foto, nome, e-mail e estado), *Trocar de conta*, *Sair da conta* (preservando todos os dados locais) e *Diagnóstico de autenticação* (sem expor tokens ou segredos), espelhado em **Configurações → Avançado → Diagnóstico**.
  - Renovação segura de sessão em segundo plano com tratamento de expiração/revogação sem perder dados locais e sem deslogar em reinicializações offline.
  - Script de pré-verificação OAuth/SHA-1 [scripts/release/check-google-auth.sh](scripts/release/check-google-auth.sh) e suporte a `NIX_GOOGLE_SERVICES_JSON` nas duas edições.
- **Documentação pública atualizada:** `README.md`, `README.en.md`, `INSTALLATION.md`, `PRIVACY.md`, `RELEASE_NOTES.md`, `docs/GOOGLE_AUTH_SETUP.md` e `GITHUB_RELEASE_HANDOFF.md`.

## 1.18.22 · build 52 · Dual Edition Experimental (NPU & Universal)

- **Duas edições a partir de uma única base de código:** **NIX.AI NPU** (`com.nixdesk.app.nora`, Qualcomm Hexagon HTP v73 + OpenCL + CPU) e **NIX.AI Universal** (`com.nixdesk.app.nora.universal`, CPU ARM64 multi-ISA `armv8.0`–`armv9.2` sem dependências Qualcomm/Hexagon/OpenCL), podendo coexistir lado a lado no mesmo aparelho.
- **NIX Hardware Compatibility Detector:** verificação real de fabricante, modelo, SoC, ABI, RAM física (sem RAM Plus), armazenamento e disponibilidade efetiva de backends; aviso diagnóstico amigável com fallback seguro em CPU e link da edição Universal caso a edição NPU seja instalada em hardware incompatível.
- **Recomendação inteligente de modelos & Assistente Inicial (8 etapas):** recomenda modelos GGUF com base na RAM física e espaço livre reais, sem exigir conta nem API paga e sem reabrir o assistente em atualizações de usuários existentes.
- **Configurações → Sobre:** exibe edição instalada, pacote, versão, build, commit, hardware detectado, RAM física, backend/modelo ativos, link do GitHub, licenças e botão de verificação manual de compatibilidade.
- **Documentação pública completa:** `README.md`, `README.en.md`, `COMPATIBILITY.md`, `INSTALLATION.md`, `PRIVACY.md`, `THIRD_PARTY_NOTICES.md` e `RELEASE_NOTES.md`.

## 1.18.21 · build 51 · NIX Organic Sleeping Mode 1.0

- Adicionado **NIX Organic Sleeping Mode 1.0** com 5 fases (`awake`, `drowsy`, `falling_asleep`, `sleeping`, `waking_up`), controlador monotônico de inatividade com prioridade inferior a todas as atividades reais, respiração suave usando a boquinha original em formato de pílula horizontal, `z → Z → Z` vetoriais nativos em Canvas/Skia com zona segura adaptativa e despertar orgânico.
- Adicionada seção **Sleeping Mode** em *Configurações → Aparência → Rosto e Física* com tempos configuráveis, personalização e prévias visuais.

## 1.18.20 · build 50 · Voice Unlock, Interactive Links, True Fullscreen & Compact Unified Quick Menu

- Desacoplamento completo de variáveis personalizadas de protótipo; diagnóstico neural baseado exclusivamente em critérios técnicos reais.
- Desbloqueio do microfone offline com Whisper Base INT8 (PT-BR), Silero VAD v5, Sherpa KWS, Piper (Faber/Cadu), Kokoro INT8 (Dora/Alex/Santa) e `mmproj` Gemma 4 E4B.
- **NIX Interactive Links:** URLs HTTP/HTTPS e links Markdown clicáveis em azul-bebê `#97D3FF` com abertura no navegador padrão, cópia por toque prolongado, seção de fontes e bloqueio de esquemas perigosos.
- **NIX True Fullscreen:** remoção da moldura artificial externa e modo edge-to-edge imersivo nativo do Android.
- **NIX Compact Unified Quick Menu:** alinhado à identidade visual das Configurações preservando o formato flutuante compacto.

## 1.18.19 · build 49 · NIX Smart Automatic Routing

- Roteamento automático híbrido (5 categorias) integrando previsão do tempo (Open-Meteo), notícias, data/hora, Device Agent e provedores de busca web configuráveis, mais atalho **Internet** no menu rápido.

## 1.18.18 · build 48 · NIX Agent Evolution 1.0

- Remoção definitiva do antigo balão horizontal de resposta com chat fechado; introdução de **NIX Device Agent**, **NIX Permission Manager**, **NIX Internet Engine**, **NIX Online Awareness** (azul-bebê `#E0F6FF → #97D3FF`) e registro de atividades.

## 1.18.6 · build 31 · pré-alpha Android

- A barra de mensagem e a dica de toque ficam centralizadas na parte inferior em retrato e paisagem. A barra sobe acima do teclado.
- Novas variações de olhar, piscada e reação dos olhos. O NIX reage também a mudanças na carga da bateria.
- Clima, lembretes e leitura optativa de notificações ficam em Companheiro. A câmera pode acompanhar rosto e gestos, descrever a cena e ler texto.
- A agenda pode sincronizar eventos com um calendário Google no Android. O código do Google Home inclui controle Matter com confirmação de estado.

## 1.18.5 · build 30 · pré-alpha Android

- A tela do NIX ganha uma barra flutuante com campo de mensagem, envio e microfone em retrato e paisagem. O texto usa o modelo ativo e a chamada usa o provedor configurado em Voz. O rascunho é mantido ao girar a tela.
- Os olhos ficam maiores no primeiro acesso e na tela de interação. A voz de boas-vindas lê apenas as perguntas, e o perfil fica salvo no aparelho quando o Firestore recusa a sincronização.
- Conexões e Companheiro ficam no menu principal de Configurações. Os cartões ficam translúcidos, os interruptores ganham transições e os campos de credenciais usam a tipografia do NIX.

## 1.18.4 · build 29 · pré-alpha Android

- O primeiro acesso, o rosto do NIX e as Configurações agora seguem o mesmo visual em retrato e paisagem.
- No rosto, toque na engrenagem para abrir as Configurações. Segure a engrenagem para abrir voz, conversa e agenda.
- Em Aparência, as abas Cores e Texto mostram uma prévia do NIX e permitem testar a piscada. Conexões, tarefas e plugins ficam na mesma janela de Configurações, em Avançado.

## 1.18.3 · build 28 · pré-alpha Android

- Rosto com fundo roxo, olhos animados e controles flutuantes para voz, conversa, agenda e configurações.
- Primeiro acesso com narração, seis perguntas opcionais e transformação dos olhos em cartão de perfil e botão de login Google. A sincronização do novo perfil depende da publicação das regras do Firestore.
- Configurações com conta Google no cabeçalho, busca, atalhos e cartão do NIX. A navegação usa menu lateral em paisagem e se adapta a retrato.

## 1.18.2 · build 27 · pré-alpha Android

- O aplicativo aparece como **NIX.AI**. O pacote e a assinatura permanecem compatíveis com a instalação que recebe atualizações pelo GitHub.
- Retrato e paisagem no rosto, nas configurações, na agenda e no primeiro acesso. A rotação usa a preferência do Android.
- Olhos circulares com tamanho proporcional ao aparelho no rosto e no primeiro acesso.
- Primeiro acesso com apresentação, narração por voz local quando disponível, perguntas puláveis, transição para o cartão de perfil e login Google. A gravação na conta requer as regras do novo documento de perfil no Firebase.
- Perfil Google no topo das configurações e ajustes de cores, tipografia e nome exibido.

## 1.18.1 · build 26 · pré-alpha Android

O NIX.AI é um companheiro de mesa para Android. Ele conversa pelo microfone, organiza eventos locais e reage com um rosto animado enquanto o telefone está em paisagem.

- Miniagenda pelo comando **Nix, marcar na agenda** ou pelo ícone do rosto. Escolha o dia e envie o nome do evento. Depois de salvar no aparelho, o NIX comemora com confetes.
- Opção **Responder por texto** em **Configurações → Interações**. Fale normalmente e leia a resposta na tela. Desative a opção para voltar à resposta falada.
- Novas variações dos olhos para toque, repouso e conversa. O Gemini Live pode pedir expressões de atenção, pensamento, descoberta ou alegria. O NIX escolhe a variação e executa o movimento localmente.
- APK ARM64 da variante **NIX Teste**, com Firebase. Este pacote é o perfil de distribuição sem o SDK do Google Home.

## 1.18.0 · build 25 · candidato Android

- Atualizador com download integrado e validação de tamanho, SHA-256, pacote e versão. A confirmação e a verificação da assinatura continuam no Android.
- O Moto G84 aceitou os builds 24 e 25 como atualizações da instalação existente. O build 25 passou em 19 testes automatizados, na validação de integridade e na comparação do certificado com o build 23.
- Fonte correspondente empacotada a partir da revisão de build. O fluxo no GitHub separa a validação da publicação do APK e preserva o repositório principal privado.


Este registro sintetiza [progress.md](progress.md), o código atual e os APKs localizados. As versões são as dos builds Android. A base upstream recuperada termina em `2cb07d9`, e as mudanças locais do NIX ainda aguardavam um histórico próprio na origem da migração.

## 1.17.3 · build 23

- Empacotamento ARM64 do NIX Teste com Home APIs 1.12 para autorização e listagem de dispositivos e cômodos.
- Atualização de Kotlin Coroutines para `1.11.0` no módulo Android do Google Home para corrigir incompatibilidade de runtime do SDK.
- O manifesto do APK `NIX-Teste-1.17.3.apk` confirma `com.nixdesk.app.teste`, versão `1.17.3` e build `23`. A descoberta da TV e da lâmpada da casa ainda requer verificação física. Os comandos por Google Home ficam para uma etapa posterior.

## 1.17.0 a 1.17.2

- Ajustes de tipografia, superfícies, fundo em movimento e transições em Configurações.
- Instalação manual de APK pelo seletor do Android, com progresso e confirmação do sistema. Canal HTTPS de versões quando configurado e atalho para a Play Store.
- Perfil Google e cadastro da assinatura do NIX Teste no Firebase. O registro de testes confirma login no Moto G84 e a atualização de 1.17.0 para 1.17.1 pelo seletor do app.
- Primeira variante empacotada com Home APIs 1.12 e atividade de consentimento Android. Os registros recuperados agrupam essas mudanças da série 1.17 e não detalham todas as diferenças de 1.17.2.

## 1.14.0 a 1.16.0 · Configurações

- **1.14.0.** Nova hierarquia de Aparência, Interações, Conta e Avançado, com paletas clara e escura. Teste da preservação do rascunho entre 568 × 320 e 844 × 390.
- **1.15.0.** Índice de ajustes com busca, grupos e subpáginas, com retorno ao índice. Navegação compacta e barra lateral em paisagem.
- **1.16.0.** Três destinos principais, acesso às Configurações pela engrenagem e busca pela lupa. Cartões translúcidos e fundo em movimento inspirados na referência Morphe Manager.

## 1.10.0 a 1.13.0 · Rosto e S Pen

- **1.10.0.** Vinte sequências próprias dos olhos e cinco reações ao movimento. A piscadela por toque foi conferida no Moto G84.
- **1.11.0.** Biblioteca com 627 sequências próprias, incluindo as vinte anteriores e novas interpretações dos eventos de referência. Teste do salto do primeiro ao último item no Moto G84.
- **1.12.0.** Nova abertura do rosto, inclinação com olhar interpolado e opções de cor dos olhos. O NIX Teste foi instalado em paralelo com a versão 1.11.0 no Moto G84.
- **1.13.0.** Prancheta Android para o Galaxy com S Pen, olhar seguindo a ponta e análise com o modelo visual configurado. Novo ícone com os olhos do NIX. A validação do S Pen físico fica registrada no [roadmap](ROADMAP.md).

## 1.3.0 a 1.9.0 · Interações de mesa

- **1.3.0.** Álbum local, memória editável, relógio em espera e o jogo Prisma por toque.
- **1.4.0 a 1.5.0.** Cenas sincronizadas com o olhar, reações mais longas e painel de voz ao vivo da OpenAI.
- **1.6.0 a 1.7.0.** Reorganização dos Ajustes com rolagem e hierarquia visual, aplicada aos formulários e painéis.
- **1.8.0.** Reações ao acelerômetro com preferência de ativação. O teste no Moto G84 registrou atividade do sensor na tela do rosto e pausa nos Ajustes.
- **1.9.0.** Novo chat, expressões e cenas do rosto, modelos Gemini, ChatGPT e Claude, e configuração inicial do backup privado via Firebase.

## Primeira série Android

- A primeira adaptação do Super-LOOI lançou o NIX ARM64 em paisagem. Foram retirados o painel, as permissões Bluetooth e os comandos do carrinho. Voz, câmera, expressões e os caminhos de casa inteligente continuaram disponíveis.
- **1.1.0.** Interface em pt-BR e aba Gemini com campo mascarado, validação de acesso e armazenamento da chave no Android.
- **1.1.1.** Validação ajustada para o formato de chave então emitido pelo AI Studio. A verificação automatizada usou uma chave de teste.
- **1.2.0.** Ativação local com **Nix**, sons curtos de reação, personalidades, interações em espera, Google Home e Google em seções próprias e Gemini Live reaproveitando a chave configurada.
- **1.2.1.** Correção da forma `models/…` enviada no campo `setup.model` do Gemini Live após o erro WebSocket `WS_1007`.
