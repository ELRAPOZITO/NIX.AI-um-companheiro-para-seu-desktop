# WSL no NIX Code

1. Em **Configurações → Sistema**, clique em **Detectar WSL** e selecione a distribuição desejada.
2. Abra uma pasta do Windows ou use o caminho UNC da distribuição, por exemplo `\\wsl.localhost\Ubuntu-24.04\home\usuario\projeto`.
3. O terminal aceita Bash para a distribuição selecionada. Para a pasta Windows, a edição usa a montagem padrão da letra de drive em `/mnt`.
4. Revise a distribuição, o workspace e cada comando proposto antes de aprovar.

A GUI de arquivos valida metadados fornecidos pelo sistema. Algumas combinações de compartilhamento WSL e versão do Windows podem limitar a abertura por UNC. O diagnóstico preserva o código `Wsl/E_ACCESSDENIED` quando aparece. Confira se a conta Windows escolhida tem acesso à distribuição antes de alterar sua instalação.
