# Acompanhamento das versões

## NIX Amber Windows · polimento visual

O protocolo visual do criador foi aplicado aos menus de Perfil e Sessão e às oito categorias de Configurações. O cliente registra o caminho de material dos menus e usa as setas de rolagem do WinForms com desenho Amber. Em janela compacta baixa, Arquivos passa para o lado quando há largura suficiente, preservando espaço para o Canvas e o compositor.

O pacote de inspeção traz os PNGs comparativos, a revisão Git e a conferência do portátil com o instalador. A avaliação estética permanece com o criador.

## NIX Amber Windows · segundo ciclo do Protocol III

O ciclo revisou AMBER-UI-001 a AMBER-UI-004 sobre a revisão local `3d10bd4`. Sessão restaura o foco no segundo Escape, com o submenu mantendo o primeiro retorno à linha Permissões. O host inicializa o WebView2 já transparente sobre o gradiente do painel. Arquivo usa o renderizador Amber Glass e Permissões mostra as quatro opções a 430 × 550 DIP. Aparência alinha steppers, amostras e interruptores pelo mesmo eixo.

O handoff do segundo candidato inclui os retestes no ESTRELINHA. O instalador Windows continua sendo candidato local para revisão do Amber Inspector.

## Android

## NIX.AI 1.18.5 · build 30

O GitHub Actions compilou as duas variantes Android ARM64. O APK de distribuição foi assinado com o certificado da versão anterior e teve assinatura, pacote, ABI, versão e alinhamento conferidos. A release principal e o manifesto do atualizador têm o mesmo SHA-256. O download da release principal respondeu sem login. O microfone e a atualização em aparelho físico permanecem pendentes nesta pré-alpha. [Release do NIX.AI 1.18.5](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/tag/v1.18.5)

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

## NIX Code · revisão de interface Windows

Redesign com motor facial da branch Cool Charm V2, 23 verificações de Core, dois testes do Canvas e validação física de processo, pesquisa, instalador e desinstalação. Consulte [a validação Windows](docs/windows/INTERFACE.md).

## NIX Code · Fluent V2

O Windows ganhou interface Fluent marrom e dourada, o turno em torno do rosto Android e streaming SSE. A troca entre pensamento, consulta pública e execução preserva a expressão original. Em 125% de escala, o aplicativo concluiu um turno com Qwen local, e o instalador x64 foi conferido em instalação isolada. A bateria passou em 24 verificações do núcleo e quatro do Canvas. [Capturas e validação](docs/windows/FLUENT-V2.md)

## NIX Code · Fluent V3

A interface usa o protótipo aprovado como referência, com navegação em duas faixas, rolagem escura, Markdown nativo com cópia por bloco, faixa superior Mica e menus Acrylic nas condições compatíveis. O pacote Windows passou na conferência SHA-256 e abriu após instalação isolada. O turno real e o motor facial foram confirmados no Windows a 125%. [Comparação e evidências](docs/windows/FLUENT-V3.md)

## NIX Code · Fluent V4

A navegação lateral ganhou uma única superfície, projetos expansíveis e ações por conversa. A faixa superior integra os menus às operações Win32. Foram testados Snap Layouts, a troca de tamanho da janela e o menu Editar no compositor. Os pacotes passaram na conferência SHA-256 e o instalador abriu e foi removido em ensaio isolado. [Capturas e verificação](docs/windows/FLUENT-V4.md)

## NIX Code · Janela compacta

A referência do NIX orientou a proporção da lateral, a posição do rosto e o compositor compacto. O DWM fornece Mica na barra de título inteira. A inspeção real foi feita a 125% e o ensaio verificou o layout em 430 e 550 DIP, o Canvas original e o turno local com ferramentas. [Capturas e validação](docs/windows/FLUENT-COMPACTO.md)
## 2026-12-11 — Renderização e movimento da janela Amber no Windows

- A moldura personalizada preserva `WS_CAPTION` e calcula a área cliente via `WM_NCCALCSIZE`. O layout inicial cabe na área útil e é preparado antes da apresentação. O leiaute conserva a geometria útil enquanto a janela está minimizada.
- O gradiente manual passa a ter cache por janela, com reutilização durante o arraste. A área de conversa reutiliza a máscara do canto superior esquerdo e a barra de título e o compositor recalculam métricas quando necessário.
- A comparação local usou o Amber anterior com o cache manual, uma prova com moldura padrão, o candidato x64 e a Calculadora do Windows, a 96 DPI. O rastreio identificou repinturas e reflows com geometria icônica. Registros e candidatos ficaram no ESTRELINHA.

## 2026-12-11 — Blocos pretos ao restaurar a janela Amber

- Reproduzidos no ESTRELINHA a 96 DPI após minimizar e restaurar; a troca do modo de aceleração do WebView2 no ensaio manteve o defeito. A ocorrência atingia fundos de mais de um controle WinForms.
- AmberTheme preserva um fundo opaco da mesma paleta quando a geometria temporária do cliente não comporta o degradê. O ensaio eliminou os blocos persistentes da restauração. A captura ainda mostrou um flash breve durante a maximização; as variantes mais invasivas não foram integradas.
- A mudança nativa de estado agrupa as medidas da barra e dos painéis e repinta a árvore após o layout. O caso compacto com Ferramentas abertas estabiliza mais cedo, com quadros transitórios ainda visíveis na maximização.

## 2026-12-11 — Transições compacta e ampla no Windows

- A gravação de referência mostrou sobreposição de superfícies ao maximizar com Ferramentas abertas. O layout dos painéis de conversa e navegação passou a ser suspenso e retomado em conjunto. O ensaio com buffer global foi descartado após alterar a pintura estável do compositor e do filtro de arquivos.
- A pintura opaca do gradiente usa cópia nativa em escala 1:1 quando a transformação do destino é compatível. As transições mantêm os comandos, estilos e animações do Windows. A gravação e a medição de cada quadro ficam no ESTRELINHA.

## 2026-12-11 — Fidelidade e navegação interna do Amber

- O HTML original e o protótipo V3 foram renderizados a 96 DPI em área cliente equivalente. A barra de título foi alinhada ao início dos menus e os campos de Configurações usam as medidas e a superfície do protótipo.
- Ferramentas usa abas Amber no lugar da moldura nativa de TabControl, com navegação pelo teclado, páginas e editores preservados e rolagem nas áreas compactas.
- Configurações e Ferramentas agrupam as mudanças de layout antes da repintura. As transições nativas da janela e os recursos do Organic Face mantêm a revisão-base.
