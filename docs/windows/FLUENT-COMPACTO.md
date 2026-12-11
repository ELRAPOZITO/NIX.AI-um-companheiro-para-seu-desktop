# NIX Code · janela compacta

O ajuste segue a imagem de referência do NIX de 567 × 689 px. A imagem demonstra a distribuição da interface. A proporção foi trabalhada em unidades lógicas e conferida no aplicativo a 125% de escala.

A janela estreita mantém a trilha e o painel de conversas, aproxima a largura lateral da referência, dá mais espaço à coluna central e usa um compositor arredondado com envio circular. Quando falta espaço para a legenda Permissões, o botão conserva o ícone e o nome acessível. A lista de projetos oferece um botão para abrir uma pasta e o menu do chat mantém disponíveis os detalhes e as expressões do NIX.

Os menus e comandos da janela compartilham a barra superior. A geometria dos controles de janela alimenta o hit test Win32 e o encaixe do Windows. No Windows 11 compatível, o DWM desenha Mica em toda a altura do título e o aplicativo desenha ícones e rótulos por cima. O Windows determina o tom do Mica. O Acrylic permanece nos menus flutuantes. O marrom substitui o material quando a transparência está desativada ou indisponível. [Materiais do Windows](https://learn.microsoft.com/en-us/windows/apps/develop/ui/materials) · [Moldura DWM](https://learn.microsoft.com/en-us/windows/win32/dwm/customframe)

- [Janela compacta do NIX Code](screenshots/fluent-compacto.jpg)
- [Menu da barra integrada](screenshots/fluent-compacto-menu.jpg)

A compilação de release verificou 24 casos no núcleo e quatro testes do Canvas. O ensaio real validou PowerShell, WSL, pesquisa pública, cancelamento, recuperação e uma conversa SSE com verificação do projeto. O ensaio de redimensionamento conferiu 430 e 550 unidades lógicas, incluindo a separação entre os menus e os botões do Windows e o espaço de cada controle do compositor. A captura usa um workspace e um histórico de demonstração. O motor facial e os arquivos do Android permanecem intactos. O candidato fica disponível localmente para revisão.
