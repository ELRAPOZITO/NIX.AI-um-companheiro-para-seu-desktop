# Acompanhamento das versões Android

## Prévia da Nora na conversa do NIX

- A prévia Android ARM64 da branch `poc/nora-nix-preview` usa o Qwen3 0.6B do trabalho em `poc/nix-offline`, identificado como Nora. A barra do rosto e a conversa de texto utilizam o mesmo motor local da prévia.
- O primeiro envio abre o seletor Android para importar `Qwen3-0.6B-Q8_0.gguf`. O APK inclui o runtime llama.cpp b12992. O peso fica no aparelho após a importação.
- Para compilar, use o ambiente do [SETUP.md](SETUP.md) e o [arquivo Android ARM64 do llama.cpp b12992](https://github.com/ggml-org/llama.cpp/releases/tag/b12992). Execute `python3 apps/nsh/scripts/prepare-nora-runtime.py <arquivo-tar.gz> <diretório-do-runtime>`, exporte esse diretório em `NIX_NORA_RUNTIME_DIR` e empacote o alvo `android --abi arm64-v8a` pelo NSH. Na cópia de build da prévia, use o identificador `com.nixdesk.app.nora` e o nome `NIX.AI Nora`.

## Animações naturais, login Google/Firebase, Google Home e roda de cores (branch `nix/animacoes-google-cores`)

Sobre a base da 1.18.6 · build 31 (árvore `2ed9f8e9ba73f158cbaf1b6f262401402d8db49c`, preservando a correção da barra de mensagem validada no Moto G84):

- **Animações do NIX:** `NixMotion` distingue inclinação leve de sacudida contínua única, com embalo que perde intensidade aos poucos e retorno mais calmo ao centro. O repertório de toque ganhou `surprisedPop` e `delayedPeek` (pausa antes de olhar) ao lado de olhar na direção do toque e piscar de um lado, sem repetir toques seguidos. O repouso usa `planNixIdleStep` para intercalar momentos quietos, piscadas irregulares (`nextNixBlinkDelay`, com piscada dupla ocasional) e olhares curtos. Escuta, pensamento e fala ganharam ritmos próprios (`conversationPhasePacing`, `thinkDrift`, `thinkConsider`) e transição suave de postura (`blendNixEyeMotion` em `MorphableStage.tsx` + 360 ms em `RobotFace.tsx`), mantendo os dois olhos redondos aprovados e respeitando movimento reduzido offline.
- **Login Google e Firebase:** Confirmado que `Firestore · perfil NIX · HTTP 403 · PERMISSION_DENIED` ocorre na etapa de Firestore (`nixProfiles/{uid}`), após a autenticação Google e Firebase Auth terem concluído; a causa principal é a publicação pendente de `apps/nsh/firestore.rules`. O app agora preserva a conta conectada, salva o perfil no aparelho, guarda `nixProfileSyncError`, expõe o botão “Salvar perfil no Google” em Configurações › Conta Google, renova e persiste tokens atualizados, remove credenciais de detalhes de erro e seleciona o cliente do pacote ativo (`com.nixdesk.app` ou `com.nixdesk.app.teste`) em `build-runtime.ts`.
- **Google Home:** Janela de leitura de confirmação Matter ampliada para 4 s em `NixGoogleHome.kt`; `controlGoogleHomeDevice` e `NixGoogleHomeSettings` só informam sucesso após `verified === true` e estado confirmado (caso contrário reportam `ERR_UNCONFIRMED`). `native-plugins.mjs` passou a incluir os arquivos de `native/android/home/` no hash do overlay e validar a presença do SDK 1.12.0 (`home.android.sdk_1_12_0.zip`). A compilação real do Kotlin com Gradle 8.11.1 permanece pendente da restauração local desse ZIP fora do Git.
- **Seletor de cores:** Em Configurações › Aparência, o quadrado de cor era um `<View>` sem ação e não havia roda de cores. Foi criado `nix-color-wheel.ts` + `NixColorPickerDialog.tsx` com roda HSV em `<Canvas>` usando primitivas suportadas no NSH Android (setores + gradiente radial), controle de brilho, prévia ao vivo, botão **Confirmar** (salva) e **Cancelar** (restaura a cor anterior), cabendo inteiro na tela em retrato e paisagem (Moto G84 5G e Galaxy S23 Ultra).

## Prévia local NIX.AI 1.18.6 · build 31

As mudanças do Antigravity foram integradas à branch local. A organização vertical do rosto prende a barra e a dica de toque ao rodapé e reserva o espaço do teclado pela maior das margens inferiores.

O APK ARM64 foi empacotado, teve assinatura de depuração, alinhamento e integridade conferidos e foi instalado como NIX.AI Prévia, com o identificador `com.nixdesk.app.previa`. A versão 1.18.5 permaneceu instalada. Passaram 48 testes Node, 23 testes de voz e a verificação do manifesto Android. Os novos componentes Java compilaram contra o SDK Android 35.

No Moto G84, a barra e o microfone ficaram visíveis em retrato e paisagem. “Toque para reagir” ficou acima do campo em repouso. Ao abrir o teclado, a barra ficou 25 pixels acima dele nas duas orientações. A prévia local foi compilada sem a configuração Firebase e sem o SDK do Google Home. A validação dessas integrações fica para o candidato de distribuição.

## NIX.AI 1.18.5 · build 30

O GitHub Actions compilou as duas variantes Android ARM64. O APK de distribuição foi assinado com o certificado da versão anterior e teve assinatura, pacote, ABI, versão e alinhamento conferidos. A release principal e o manifesto do atualizador têm o mesmo SHA-256. O download da release principal respondeu sem login. O microfone e a atualização em aparelho físico permanecem pendentes nesta pré-alpha. [Release do NIX.AI 1.18.5](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/tag/v1.18.5)

## Google Agenda e Google Home

Os eventos marcados pelo NIX, na agenda do rosto ou pelas ferramentas de voz `nix_schedule_agenda_event` e `nix_list_agenda_events`, podem ser gravados em um calendário Google do aparelho pelo Calendar Provider do Android. O próprio Android sincroniza o calendário com a conta Google. Os eventos de dia inteiro usam limites em UTC para não mudar de dia no fuso do Brasil. A configuração fica em Configurações › Conta Google, com permissão, calendário escolhido, sincronização automática e envio dos pendentes sem duplicar eventos. Apagar um evento no NIX também remove a cópia sincronizada.

O Google Home passou a manter o estado no store, mostra a conexão em Casa e permite ligar e desligar dispositivos com o trait Matter `OnOff`. O sucesso só é informado quando a leitura posterior confirma o novo estado. As ferramentas de voz `nix_google_home_list` e `nix_google_home_control` usam o mesmo caminho.

O `build:probe`, 48 testes Node e os testes do runtime de voz passaram. A alteração do manifesto foi conferida com um AXML sintético. A compilação Java e Kotlin com o Android SDK 35 e o SDK do Google Home fica para o GitHub Actions. A revisão independente não rodou por falta de cota do subagente e foi substituída por uma auditoria própria. A validação no Moto G84 5G está pendente.

## Conversa na tela do NIX

A barra flutuante do rosto reúne campo de mensagem, envio e microfone. O texto usa o modelo ativo e mantém o rascunho ao girar a tela ou abrir Modelos. O botão de áudio usa o provedor configurado em Voz e pode aproveitar uma credencial compatível de Gemini Live ou OpenAI Realtime quando a voz ainda estiver sem configuração. O primeiro acesso e o rosto usam o tamanho de olhos aprovado na prévia.

A verificação do NSH e a compilação do Rust passaram no WSL. Os quatro testes integrados do NIX passaram e conferiram o rascunho após girar a tela e voltar de Modelos, além da abertura da configuração de Voz pelo microfone. Os testes de personalização e voz passaram com provedores simulados. O TypeScript geral ainda acusa erros existentes em Modelos e no backup Google. A validação do microfone em aparelho Android fica pendente.

## Configurações em retrato e paisagem

Conexões e Companheiro ficam no menu principal de Configurações. Os painéis de modelos, voz, casa inteligente, tarefas e plugins usam a largura disponível após o menu. Os cartões de Configurações e Primeiro acesso são translúcidos. Os interruptores têm transição e respeitam a preferência de movimento reduzido. Os campos de credenciais e as descrições de modelos usam a fonte da interface.

O primeiro acesso mantém a conta Google conectada e guarda as respostas no aparelho se o Firestore negar a sincronização. A narração se restringe às perguntas do perfil.

O TypeScript, 19 testes de animação e personalização e 13 testes integrados passaram. O teste de rotação conferiu a navegação e a preservação do campo de credenciais em retrato e em duas larguras de paisagem. A validação em aparelho Android fica pendente.

## NIX.AI 1.18.4 · build 29

O GitHub Actions compilou as duas variantes de validação e criou o APK ARM64 assinado para distribuição. A publicação validou os metadados, o certificado, o alinhamento e a fonte correspondente. O manifesto do atualizador e a Release principal apontam para APKs com o mesmo SHA-256. A validação em aparelho físico está pendente. [Release do NIX.AI 1.18.4](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/tag/v1.18.4)

## Unificação do layout do NIX

O primeiro acesso, o rosto e as Configurações agora seguem a prévia de retrato e paisagem. As áreas de conexões, modelos, voz, casa inteligente, tarefas e plugins abrem na mesma janela de Configurações pelo menu Avançado. Segurar a engrenagem ou abrir Ações do NIX em Interações revela os controles de voz, conversa e agenda no rosto.

O TypeScript, 24 testes de animação, agenda, personalização e atualização e 15 verificações integradas passaram. O NSH headless exercitou as três telas, a rotação, o preenchimento do perfil local, o toque longo na engrenagem, a abertura da agenda e os ajustes de aparência e aprovação de tarefas. O teste separado do bridge nativo falhou na contagem de provedores, com 8 detectados e 6 esperados. A conferência visual e as integrações em um aparelho Android ficam pendentes.

## NIX.AI 1.18.3 · build 28

O APK ARM64 assinado foi publicado no canal do atualizador e no repositório principal. Os dois endereços servem o mesmo arquivo e a soma SHA-256 foi conferida. A pré-alpha foi autorizada com teste em aparelho físico pendente. [Release do NIX.AI 1.18.3](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/tag/v1.18.3)

## As três telas da prévia

A tela de configurações reúne perfil Google, busca, atalhos e cartão do NIX. As categorias ficam na lateral em paisagem e em grade em retrato. A seleção e os formulários são mantidos ao girar.

O rosto recebe o fundo roxo e os controles flutuantes da prévia. No primeiro acesso, os olhos aparecem em sequência e se transformam no cartão de perfil e no botão do seletor oficial do Google. As etapas mostram progresso e permitem responder ou pular.

A checagem TypeScript e os 24 testes selecionados de animação, agenda, personalização e atualização passaram. No NSH headless, foram exercitados o primeiro acesso com perfil simulado, a validação da idade, a rotação, o toque no rosto, a agenda, a conversa e a navegação em Configurações. O teste integrado em aparelho físico está pendente.

O GitHub Actions compilou o código da interface e a biblioteca ARM64. O empacotamento hospedado parou no limite de requisições do Maven ao obter Kotlin. No WSL, o APK de validação foi gerado com os mesmos SDKs e as dependências em cache. Foram conferidos o rótulo NIX.AI, a ABI `arm64-v8a`, o alinhamento e a assinatura de depuração.

## NIX.AI 1.18.2 · build 27

O aplicativo recebe o nome NIX.AI, com rotação Android, tela de primeiro acesso e personalização dos ajustes. O canal de atualização mantém o identificador e o certificado da instalação já distribuída.

O GitHub Actions compilou as duas variantes ARM64 e verificou a assinatura do APK distribuído. O índice do atualizador aponta para a versão 1.18.2 e registra a soma SHA-256 do artefato assinado.

O APK público usa a mesma soma SHA-256 e o download foi conferido sem login. [NIX.AI 1.18.2](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/tag/v1.18.2)

A sincronização do perfil Google depende da publicação das novas regras no Firestore. A instalação e a atualização pelo aplicativo ainda precisam ser exercitadas em aparelho físico.

## NIX Teste 1.18.1 · build 26

O GitHub compilou e assinou o APK. A instalação e os novos fluxos em aparelho físico ficaram pendentes.

- [APK assinado e fonte correspondente](https://github.com/ELRAPOZITO/NIX-Android-Releases/releases/tag/v1.18.1-teste)
- [Histórico de versões](CHANGELOG.md)

## 2026-12-16 · NIX & Amber 1.21.0-beta.1

- Pacote ARM64 único com escolha de assistente, tela translúcida, atalhos para as configurações nativas, perfil Google, rotina, IA local adaptativa e opção de chave pessoal NVIDIA. Consulte [NIX_AMBER.md](NIX_AMBER.md).
- Revisão independente e verificação de tipos concluídas. 43 testes passaram, incluindo conta, agenda, configurações e hardware simulado. A prévia HTML foi exercitada em retrato e paisagem.
- No emulador Android 14, a build instalou, exibiu o seletor, abriu os ajustes da conta e identificou CPU. O ciclo de salvar e remover uma chave fictícia retornou ao motor local. Sem testes em aparelho físico ou credenciais reais.


## Android · 1.21.1-beta.1 · build 61

- A tela inicial usa somente Duo. O Android monta os detalhes nativos sob demanda e retorna ao ponto de origem. Agenda e ditado passam pela ponte com confirmação de entrega.
- O modo imersivo continua nos menus, com recortes, retorno do teclado e rotação. Mantidos pacote e assinatura da 1.21.0.
- Testados a instalação sobre o build 60 no emulador Android 14, a navegação, o teclado em paisagem e a interface web em quatro dimensões. A checagem de tipos e a compilação ARM64 passaram.
