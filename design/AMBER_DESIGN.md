# Amber Design System 1.0 — especificação

Identidade visual aprovada para NIX Amber. O kit original NIX-Amber-Design-Kit.zip contém o HTML conceitual, 19 SVGs, tokens e quatro capturas. Os tokens e SVGs desta pasta derivam do kit. Os valores são referências em pixels lógicos, não dimensões físicas fixas.

## Paleta

Espresso #211C18 (fundo profundo); Cocoa #393029 (superfícies); Amber #EFD39A (seleção e ação); Vanilla #FFF8DB (luz e face). Surface #29231F, texto #EEE4D8 e texto secundário #BDA98E. Consulte design-tokens.json para gradientes e transparências. Use Segoe UI Variable, fallback Segoe UI. Não substituir por azul/cinza padrão.

## Amber Surface

Janela com camadas quentes, gradiente discreto #42352A → #29231F → #25201C; área de conteúdo #1D1916B8 no protótipo. Usar Mica nativo se suportado pelo framework e Windows; respeitar preferências do sistema, alto contraste e fallback opaco. Mica não é sinônimo de blur de janela nem de um gradiente CSS. Não declarar efeitos nativos sem verificação.

## Amber Glass

Menus, perfil, seletores e popovers: tom #3D332BE8, cantos 12, borda #CAA16F25, sombra 0 9px 28px #0006; blur de 24px no conceito CSS. Usar Acrylic nativo onde apropriado e possível. Manter texto legível, atalhos alinhados à direita, separadores finos, foco visível, Escape e clique fora, navegação por teclado. Fallback sólido Cocoa quando transparência indisponível.

## NIX Icons

Usar SVGs da pasta icons. Grade 24, stroke 1.65, extremos e junções arredondados; renderização usual 16–20px. Casinha preenchida creme, botão arredondado com gradiente #66503A → #42352A, raio 12, tamanho lógico 42, ícone 25. Não trocar curvas por ícones aleatórios. Novos ícones devem seguir essa linguagem.

## Layout

- Title bar única, menus Arquivo / Editar / Exibir / Ajuda, controles de navegação e janela integrados; preservar drag, Snap, DPI, resize e acessibilidade.
- Rail 54 e sidebar 278 no protótipo, adaptáveis. Casinha como destino principal e avatar na base; um único painel integrado de chats, tarefas e projetos. Projetos expansíveis, recentes e fixados. Ações secundárias em hover/foco; sem duplicações.
- Marca NIX em creme e Amber discreto ao lado. A mudança de Code para Amber é aprovada; não altera por si só a versão do software.
- Conversa: mensagem à direita acima, rosto animado, atividade recolhível, resposta abaixo e compositor fixo inferior. Histórico e streaming funcionais, Markdown e logs úteis. Não criar dashboard.
- Compositor: superfície #54443765, raio 22, borda #D8AD7720, blur conceitual 18px, botão dourado com seta vertical, anexos, permissões e seletor real de modelos. Largura máxima de referência 840px.
- Configurações integradas à janela, navegação de categorias e busca, seções contínuas, controles Fluent, sem janela técnica antiga. Preservar todos os recursos realmente existentes; não inventar páginas ou planos.

## NIX Motion

Transições sutis de hover, seleção e abertura, sem atraso artificial. Respeitar movimento reduzido. O motor facial tem regras próprias em ORGANIC_FACE.md; não substituir por animações de interface.

## Referências oficiais de plataforma

- https://learn.microsoft.com/windows/apps/design/
- https://github.com/microsoft/WinUI-Gallery
- https://github.com/microsoft/fluentui-system-icons
