# NIX Code Fluent V4

A comparação usou V4-01, com a aplicação anterior, V4-02, com a barra lateral marcada e a faixa superior visível, e o protótipo Fluent V3. A captura separada V4-03 ainda não estava disponível.

| Área | V3 observada | Fluent V4 |
| --- | --- | --- |
| Navegação | A faixa estreita repetia projetos, tarefas e conversas. | Uma superfície lateral reúne a trilha de 55 DIP e o painel de conversas. Início é o único destino da trilha, com configurações e perfil na parte inferior. A borda do painel permite ajustar a largura preferida de 250 a 300 DIP. |
| Histórico | Os projetos abriam uma conversa por clique. Os itens usavam ícones por linha. | Projetos expansíveis, títulos recuados, estados de seleção discretos, fixados e recentes sem workspace. As ações de fixar, renomear e arquivar aparecem no hover ou foco. O filtro Arquivadas permite desarquivar e Mostrar mais abre lotes adicionais. |
| Título | A moldura convencional ficava acima do conteúdo WinForms. | Uma faixa de 35 DIP integra barra lateral, Voltar, Avançar, Arquivo, Editar, Exibir, Ajuda e os comandos da janela. O cabeçalho da conversa identifica o projeto e a sessão. |
| Ícones | Os glifos de navegação tinham peso irregular e alguns títulos precisavam de ícone repetido. | Formas do NIX em grade de 24 unidades, com traços e junções arredondados. Controles complementares usam Segoe Fluent Icons. |

A barra é desenhada pelo aplicativo e encaminha controle de janela ao Win32. O botão Maximizar responde com `HTMAXBUTTON` para o shell do Windows. A faixa livre funciona como caption para arrastar e dar duplo clique. O Win32 respeita a área de trabalho do monitor ao maximizar. Os menus são controles nativos, com mnemonics, Acrylic onde o DWM permite e fundo marrom como alternativa. [Snap Layouts no Win32](https://learn.microsoft.com/en-us/windows/apps/desktop/modernize/apply-snap-layout-menu) · [Custom Frame](https://learn.microsoft.com/en-us/windows/win32/dwm/customframe) · [TitleBar da WinUI](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/title-bar)

O catálogo continua endereçando cada conversa por workspace e ID. Renomear ou arquivar altera os metadados, com arquivamento reversível. Os rascunhos ficam disponíveis ao voltar à conversa durante a sessão. Arquivo separa projetos já conhecidos da escolha de outra pasta. Editar atua no texto focado. Ajuda usa a documentação e o repositório oficiais e a rotina de atualização existente.

## Evidências

- [Captura do candidato V4](screenshots/fluent-v4-layout.jpg)
- [Menu Exibir na barra integrada](screenshots/fluent-v4-menu.jpg)

A inspeção no aplicativo ocorreu com a tela em 1920 × 1080 a 125% (120 DPI). Foram observados a janela restaurada e maximizada, o duplo clique na faixa de título, a abertura do painel de Snap Layouts, os menus por teclado, Desfazer e Refazer no compositor, o painel lateral recolhido, e um projeto fechado e reaberto. O histórico adicional da captura é de ensaio. O turno aberto é real.

A conversa com o Qwen local leu o README, consultou a Wikipédia, executou o teste em PowerShell e produziu `TESTE_OK` em uma resposta SSE. O ensaio também passou por WSL, cancelamento e recuperação. Foram aprovadas 24 verificações do núcleo e quatro do Canvas. O pacote x64 e o ZIP passaram na conferência SHA-256, e a instalação isolada abriu e foi removida. O instalador está sem assinatura Authenticode. O candidato permanece local para aprovação.
