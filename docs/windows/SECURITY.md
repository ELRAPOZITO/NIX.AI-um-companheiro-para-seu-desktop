# Segurança e permissões

A leitura e as edições são limitadas à pasta escolhida. O registro de ferramentas usa nomes e argumentos fechados. O serviço valida caminhos relativos, recusa links e junções, verifica o caminho aberto pelo Windows e recusa arquivos UTF-8 acima de 256 KiB. A busca considera regras comuns de exclusão do projeto. O seletor de pasta autoriza leitura de arquivos de código, portanto use uma pasta dedicada ao projeto.

Somente leitura bloqueia edição e comandos. Assistido pede aprovação para editar. A autonomia no workspace permite edições de arquivos restritas à pasta. Git e comandos externos pedem aprovação explícita por ação. O perfil Avançado também pode criar uma branch local após aprovação.  A operação de teste é registrada separadamente de outros comandos.

PowerShell e WSL executam com a conta do usuário e podem acessar recursos fora da pasta. A aprovação exibe o comando proposto. O cancelamento tenta encerrar o processo iniciado e a árvore Windows. Processos separados ou iniciados no Linux podem exigir verificação adicional. O código trata conteúdo de arquivos e respostas de ferramentas como dados. Saídas de operações autorizadas entram no contexto do modelo.

O backend gerenciado escuta em loopback e tem um token temporário. Provedores remotos dependem de consentimento por tarefa e de configuração explícita. Chaves ficam no Gerenciador de Credenciais do Windows. Conversas, checkpoints e até doze edições recentes são mantidos localmente, incluindo trechos para desfazer. Evite inserir segredos no chat ou nos comandos.

As edições validam SHA-256 antes de substituir o conteúdo. No Windows, a substituição mantém temporariamente uma cópia e confere seu hash. Uma corrida de gravação preserva essa cópia para revisão manual. O checkpoint marca operações em andamento para revalidação após interrupção.
