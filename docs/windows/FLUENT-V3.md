# NIX Code Fluent V3

A V3 usa o PNG e o HTML do protótipo aprovado como referência da interface. O HTML descreve a geometria da composição e os estados de exemplo. A aplicação usa controles WinForms para navegação, composição e Markdown. O WebView2 continua restrito à animação do rosto. A captura separada do Codex Desktop ainda não estava entre os arquivos fornecidos. A [referência pública do Codex](https://openai.com/index/introducing-the-codex-app/) serviu para conferir a organização geral.

## Comparação visual

| Área | Diferença observada na V2 | Fluent V3 |
| --- | --- | --- |
| Navegação | O painel de 230 DIP reunia atalhos, histórico e perfil. | Trilha de 55 DIP, painel de conversas separado, grupos de fixados, projetos e recentes, perfil circular e seleção discreta. Projetos e fixados acompanham dados reais da sessão. |
| Topo | A faixa superior repetia o controle lateral e mostrava dois botões com texto. | Cabeçalho da conversa com ícone de pasta, menu e painel de ferramentas. A moldura mantém comandos nativos, redimensionamento e Snap Layouts. |
| Coluna | A largura e o bloco de atividade eram diferentes da referência. | Limite de 890 DIP, largura proporcional à janela, balão à direita, Canvas centralizado e detalhes centralizados abaixo do status. |
| Compositor | Borda e raios de 16 DIP, barra branca, controles concentrados e envio lateral. | Raio de 25 DIP, campo de altura variável sem barra externa, permissões à esquerda, seletor à direita e seta vertical de envio. O cancelamento continua disponível durante a execução. |
| Rolagem | Faixa branca na conversa e barra nativa no campo de digitação. | Indicadores escuros, arredondados e expansíveis na conversa e no histórico. O texto longo do compositor continua acompanhando o cursor. |
| Markdown | Formatação parcial por padrões e URLs expostas como texto. | Markdig analisa CommonMark e o WinForms exibe títulos, listas, formatação inline, links HTTP/HTTPS e blocos com cópia individual. |
| Materiais | Os preenchimentos do cliente e dos menus cobriam o backdrop solicitado. | A faixa superior e os menus compatíveis permitem a composição pelo DWM. As áreas de leitura mantêm o marrom da identidade do NIX. |

## Windows e materiais

O Windows 11 22H2 ou posterior recebe Mica na moldura/faixa superior e Desktop Acrylic nos menus e submenus. A implementação usa `DWM_SYSTEMBACKDROP_TYPE` e `DwmExtendFrameIntoClientArea` com a área que expõe o material. O DWM controla a intensidade, o tom e a resposta à política de transparência. Os fundos marrons de compatibilidade entram em versões anteriores, alto contraste, transparência desligada e falha da API. [Amostra de backdrops da WinUI Gallery](https://github.com/microsoft/WinUI-Gallery/blob/main/WinUIGallery/SampleSupport/SamplePages/SampleSystemBackdropsWindow.xaml.cs) · [Material DWM](https://learn.microsoft.com/en-us/windows/win32/api/dwmapi/ne-dwmapi-dwm_systembackdrop_type) · [NavigationView](https://github.com/microsoft/WinUI-Gallery/blob/main/WinUIGallery/Samples/NavigationView/NavigationViewPage.xaml) · [Indicadores de rolagem](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/scroll-controls)

## Evidências

- [Turno em execução no aplicativo Windows](screenshots/fluent-v3-layout.jpg)
- [Markdown e botão de copiar](screenshots/fluent-v3-markdown.jpg)
- [Menu do perfil](screenshots/fluent-v3-perfil.jpg)
- [Pensamento dourado](screenshots/fluent-v3-thinking.png), [pesquisa azul](screenshots/fluent-v3-online.png) e [execução verde](screenshots/fluent-v3-execution.png)

O Windows de ensaio usava 1920 × 1080 a 125% (120 DPI). A captura aprovada mede 1914 × 1018 e não informa o DPI. O aplicativo foi observado maximizado e restaurado. A inspeção interativa confirmou rolagem, abertura e fechamento do painel, foco e digitação após Ctrl+K, menu de perfil e a confirmação de cópia no bloco de código.

O Qwen local fez um turno real com streaming, leitura do README, consulta pública à Wikipédia e teste via PowerShell com `TESTE_OK`. A validação local também exerceu WSL, recuperação e cancelamento. A compilação de release aprovou 24 verificações do núcleo e quatro casos do Canvas, entre eles a preservação de fase, língua e três pontos durante a troca de paleta. O instalador por usuário e o ZIP portátil passaram pela conferência SHA-256. A instalação isolada abriu a janela com os arquivos de Markdown e Canvas e foi removida ao fim.

A navegação visual a 100% e 150%, o fallback em alto contraste e os materiais em outros temas do Windows continuam sem conferência visual nesta rodada. O Windows ainda não expõe ditado no NIX Code. O instalador local permanece sem assinatura Authenticode. A mídia e os arquivos originais do motor Android não foram alterados.
