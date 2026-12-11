# Interface Fluent V2 do NIX Code

A V2 continua sobre WinForms e .NET 10. A superfície facial é o único WebView do cliente. Na auditoria, os controles quadrados vieram de botões WinForms com borda integral e caixas de texto padrão, não do Canvas nem do CSS do navegador. A revisão centraliza tokens, raios, contraste, espaçamento e estados de foco, pressionado e hover. A barra lateral usa ícones oficiais da fonte Segoe Fluent Icons e tipografia Segoe UI Variable. A fonte de ícones de compatibilidade é Segoe MDL2 Assets. O ícone do aplicativo permanece o oficial do NIX.AI.

A moldura e os comandos de janela são nativos. No Windows 11 compatível, o cliente solicita Mica ao DWM para a janela principal e Desktop Acrylic para janelas transitórias. WinForms continua pintando o conteúdo dessas superfícies com cores sólidas e a intensidade visível do efeito depende do sistema. O cliente segue a preferência de transparência e o alto contraste e mantém o preenchimento opaco de compatibilidade. Mica Alt foi avaliado. A barra de título não usa abas. [Materiais do Windows](https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/materials)

Atalhos disponíveis. Ctrl+L leva ao compositor, Ctrl+K à pesquisa de conversas e Ctrl+Enter envia. O teclado continua acessando os comandos de janela e os menus nativos. O perfil local fica no rodapé da barra lateral. Os painéis técnicos permanecem recolhíveis.

## Turno e streaming

A mensagem mais recente do usuário fica no balão à direita, acima do rosto. O agente apresenta status e etapas abaixo da animação e a resposta aparece em seguida. O histórico anterior é rolável. O cliente reutiliza uma instância do motor facial. Respostas SSE de endpoints compatíveis chegam à linha do tempo como texto em andamento. Em tarefas, o projetor aceita somente a resposta final identificada pela chave `answer` e descarta prévias inválidas. O Markdown final renderiza títulos, negrito, blocos de código e links HTTP/HTTPS. O texto não é inserido como HTML.

## Paridade Android

A fonte de verdade continua no commit `44ba108` de Cool Charm V2. O defeito foi localizado no adaptador Windows. Ele mandava `idle` e chamava `setAgentState` a cada mudança de atividade, reiniciando a fase Android. O adaptador agora entra no Thinking Mode uma vez e atualiza sondas operacionais e pesos do gradiente separadamente. Dourado, azul e verde transitam preservando as molas da língua e a onda dos pontos. Espera, descoberta, resposta, erro e repouso voltam a usar os estados faciais correspondentes.

A geometria original está em `apps/nix-code/Face/android/ui/NixOrganicFace.tsx`. Base da língua de 13,5 × 16,5 unidades, três pontos separados por 17 unidades e raio-base de 4,2 unidades, na referência de 28 unidades abaixo da posição da boca. Os arquivos Android originais ficaram intactos.

## Referências

- [Fluent 2](https://fluent2.microsoft.design/)
- [WinUI Gallery](https://github.com/microsoft/WinUI-Gallery)
- [Tipografia Windows](https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/typography)
- [Segoe Fluent Icons](https://learn.microsoft.com/en-us/windows/apps/design/iconography/segoe-fluent-icons-font)

O briefing disponibilizado nesta sessão contém texto. A comparação com a captura marcada continua dependente de a imagem ser anexada. A edição Windows permanece na primeira versão em desenvolvimento.

## Evidências no Windows

- [Janela maximizada e turno completo](screenshots/fluent-v2-layout.jpg)
- [Thinking Mode dourado](screenshots/fluent-v2-thinking.png)
- [Online Awareness azul](screenshots/fluent-v2-online.png)
- [Execution Awareness verde](screenshots/fluent-v2-execution.png)

Capturas do aplicativo executado no Windows a 125% (120 DPI). A imagem dourada veio do turno real. As imagens azul e verde mostram a expressão estabilizada em uma consulta à Wikipédia e uma execução PowerShell durante o mesmo ensaio. O teste de continuidade observa a fase da língua, a onda dos três pontos e os arcos desenhados pelo Canvas.

A release compilou, com 24 verificações do núcleo e quatro testes faciais aprovados. O WSL foi exercitado em workspace Windows montado e em workspace Linux nativo. No WebView2, um turno SSE com Qwen local concluiu a leitura do README, a busca pública por Vulkan e o teste node test.mjs com TESTE_OK. O ensaio também conferiu cancelamento, recuperação, layout maximizado e compacto, recolhimento da barra lateral, menu de perfil e expansão das etapas. Os hashes do instalador e do portátil conferem. A instalação por usuário, a abertura da janela instalada e a desinstalação foram exercitadas em cópia isolada.

A inspeção visual cobriu 125%. A validação física em 100% e 150% e a conferência dedicada de alto contraste e movimento reduzido seguem pendentes. O instalador está sem assinatura Authenticode.
