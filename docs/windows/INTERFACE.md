# Interface e rosto do NIX

A barra lateral reúne chats locais, pesquisa, fixados, projetos e opções de perfil. O painel de ferramentas abre sob demanda e contém arquivos, etapas, alterações e terminal. A versão Windows usa perfil local sem cadastro. Preferências e conversas ficam no computador, separadas por chat e workspace.

| Rosto | Atividade observada |
| --- | --- |
| Creme e dourado | Repouso ou pensamento local. A linguinha e os pontos aparecem durante o pensamento. |
| Azul | Consulta real à Wikipédia, com aprovação da consulta pública. |
| Verde | Ferramenta local em andamento, como edição, PowerShell, WSL, Git ou testes. |
| Espera | O agente aguarda a decisão sobre a operação. |
| Descoberta | Um teste real conferiu uma alteração. |
| Erro e sucesso | O rosto reage ao resultado informado pelo motor. |
| Sono | O mesmo ciclo do Android usa inatividade configurável e fica bloqueado enquanto há atividade. |

O rosto requer Microsoft Edge WebView2 Runtime. O host local bloqueia navegação externa e a superfície não recebe código do projeto, mensagens ou credenciais. A ferramenta de pesquisa envia à Wikipédia somente o texto exibido na aprovação. O agente recebe títulos e links públicos.

## Validação física

O NASA executou o pacote Windows x64 com WebView2. Foram observados repouso e pensamento, verde durante PowerShell e WSL, azul em buscas reais à Wikipédia, erro, recuperação e cancelamento. Os testes do Canvas conferiram geometria, linguinha, três pontos e sono. A interface abriu em dimensões de 1350 × 820 e 790 × 610.

- [Interface compacta](screenshots/interface-compacta.jpg)
- [Rosto em repouso](screenshots/rosto-repouso.png)
- [Pesquisa na internet](screenshots/rosto-online.png)
- [Execução no PowerShell](screenshots/rosto-execucao-power.png)
- [Execução no WSL](screenshots/rosto-execucao-wsl.png)

A tela é própria do NIX. O briefing anexado nesta sessão descreveu a organização. A imagem de referência precisa ser anexada separadamente para a comparação lado a lado.
