# Regras para agentes e colaboradores

## Antes de editar

Leia AGENTS.md e a documentação da área afetada. Confira branch, commit, arquivos locais e mudanças paralelas. Não sobrescreva o trabalho de outro agente. Identifique framework e componentes reais; não imponha migração de stack para um ajuste visual. Centralize tokens, estilos, ícones e animações compartilhados. Preserve licenças e atribuições existentes.

## Limites

- Não reinterpretar design aprovado sem explicar a necessidade e obter aprovação para uma nova direção.
- Não modificar o motor de IA, permissões ou infraestrutura para mudanças exclusivamente visuais.
- Não alterar Android por causa de mudanças Windows.
- Não substituir Organic Face por SVG de demonstração; portar motor real quando aplicável.
- Não inventar modelos, assinaturas, execução de ferramentas, resultados de testes ou disponibilidade de recursos. Não expor credenciais ou dados pessoais em imagens, logs ou commits.
- Não simular Mica/Acrylic e declarar que são nativos. Identificar fallback e testar transparência desligada, alto contraste e movimento reduzido.
- Não publicar antes de aprovação visual e validação exigida pelas instruções do projeto.

## Aceitação

Executar a aplicação real, capturar tela inicial, conversa, Thinking, pesquisa, execução, menus e configurações. Comparar com a referência em escala equivalente; registrar divergências e motivo. Testar teclado, foco, Escape, clique externo, escala DPI, resize, persistência, seleção de modelos e navegação. Verificar regressões em agent engine, WSL, PowerShell, permissões, credenciais e cancelamento quando afetados. Reportar separadamente testes executados, não executados e limitações; capturas de protótipo não são evidência de aplicação real.

## Manutenção da memória

Ao aprovar mudança de identidade, atualizar a especificação, tokens e referências pertinentes e adicionar entrada ao DESIGN_HISTORY.md com data, decisão, motivo, escopo, estado e evidência. Diferenciar aprovado, proposto, implementado e validado. Não gravar conversas privadas, credenciais ou dados pessoais desnecessários no repositório público.
