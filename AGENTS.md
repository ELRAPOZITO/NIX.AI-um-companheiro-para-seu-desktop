# Instruções para trabalhar no NIX

## Escopo

- Escreva comentários de tarefa e documentação do NIX em português do Brasil. Preserve os nomes de APIs, símbolos do código e avisos de licença.
- Trabalhe sobre o monorepo Super-LOOI em `apps/nsh`. O OpenCompanion é o protótipo anterior. As instruções originais do projeto-base estão em [docs/AGENTS.upstream.md](docs/AGENTS.upstream.md).
- O aparelho principal de teste é o Moto G84 5G em paisagem, com APK ARM64. Use um Galaxy compatível para os testes de S Pen. Valide microfone, câmera, sensores, instalação e integrações Android em aparelho físico.
- As interações do NIX são feitas no telefone. Mantenha a interface e a inicialização do runtime independentes do carrinho e do Bluetooth da base.

## Implementação

- Use pnpm e preserve o lockfile. Antes de adicionar ou reestruturar código, leia [.agents/skills/codebase-design/SKILL.md](.agents/skills/codebase-design/SKILL.md) e examine os chamadores e o ciclo de vida do recurso.
- O agente principal implementa as mudanças de código e interface. Encaminhe a revisão independente a um subagente. Revise os caminhos afetados, com atenção a dados existentes e operações que podem falhar ou ser repetidas.
- Use `apps/nsh/nsh.json`, o overlay de empacotamento e os componentes nativos registrados para alterações Android. Preserve as permissões e os identificadores necessários aos fluxos existentes.
- Mantenha o identificador `com.nixdesk.app.teste` nos APKs que precisam conviver com o NIX `com.nixdesk.app`. Atualizações de cada variante usam o mesmo identificador e a mesma assinatura. Verifique a versão, o código de versão, a ABI, o identificador e a assinatura no artefato final.
- O aplicativo se conecta diretamente às integrações que oferece. Use o computador de desenvolvimento para compilar, instalar e depurar. Mantenha chaves de provedores e tokens no cofre nativo e materiais privados de assinatura e configuração fora do Git.
- Preserve etapa, código e causa das falhas nas mensagens e recibos. Remova credenciais dos detalhes exibidos. Informe sucesso após a confirmação da operação correspondente, inclusive em comandos de casa inteligente.
- Valide a alteração pelos comandos existentes mais próximos do fluxo afetado. Registre separadamente o que foi validado por compilação, em testes automatizados e no dispositivo físico.

## GitHub Actions e distribuição

- Continue a sequência de versões do NIX a partir da `1.18.0`: use `1.18.1`, `1.18.2`, `1.18.3` e assim por diante nas próximas entregas. Ao preparar uma atualização Android, aumente também o `build` em `apps/nsh/nsh.json` para um valor maior que o da última versão distribuída da variante.
- O workflow [NIX Android ARM64](.github/workflows/android.yml) testa e compila as duas variantes a cada push na `main` que tenha mudanças além de Markdown. Use **Run workflow** para validar uma revisão e pedir, quando necessário, um APK de depuração por um dia.
- Prepare o candidato de distribuição na main. Valide o APK assinado em uma atualização real e use o workflow manual de distribuição com a soma do mesmo arquivo.
- Atualize o índice do canal público somente após conferir os APKs assinados e publicados. Inclua o acesso ao código-fonte correspondente na release pública. Use este repositório para desenvolvimento público. Mantenha os ambientes de assinatura e distribuição no repositório privado da equipe.
- Mantenha material de assinatura nos Secrets de `nix-signing` e o token público em `nix-distribution`, ambos restritos à `main`. Use runners hospedados para candidatos. O perfil sem Google Home preserva o código da integração. Restaure o Firebase para candidaturas à distribuição.
- Antes de publicar uma entrega, confirme a revisão, o build, a validação em aparelho e o estado dos workflows. Use [Distribuição Android do NIX](docs/releases-android.md) como referência. Execute a conferência privada antes de pedir autorização de publicação.

## Registros do projeto

Atualize [progress.md](progress.md) para trabalhos longos e [todo.md](todo.md) para problemas pendentes. Use `docs/plans/` para planos e siga [ARCHITECTURE.md](ARCHITECTURE.md) ao documentar mudanças de arquitetura. Preserve as atribuições e licenças do Super-LOOI e de suas dependências.

## Identidade visual NIX — leitura obrigatória

- Antes de modificar interface, ícones, rosto, animações, temas ou nomes comerciais, leia [design/README.md](design/README.md) e os documentos de identidade pertinentes. A pasta design registra decisões de produto; não substitui as regras de arquitetura, segurança, teste e distribuição acima.
- NIX Amber é o nome aprovado para a futura edição Windows anteriormente denominada NIX Code. Não renomeie identificadores, pacotes, branches ou releases Android por causa dessa decisão. Não declare a edição Windows publicada sem verificar os artefatos reais.
- Preserve as referências aprovadas e os componentes reais. Não substitua o motor facial por um mockup HTML. Não crie outra direção visual sem aprovação. Registre alterações de design e mostre comparações reais antes de publicar.
