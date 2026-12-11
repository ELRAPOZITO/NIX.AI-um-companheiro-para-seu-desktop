# Organic Face — identidade e comportamento

A fonte de verdade para movimento é o motor real do Android, não a simulação de um HTML. Inspecionar a revisão efetiva de apps/nsh/ui/NixOrganicFace.tsx e do motor nix-organic-face-physics.ts quando disponíveis. A revisão Cool Charm V2 é uma referência candidata, não uma garantia de que esteja presente na main.

## Geometria e expressão

Referência conceitual: olhos 58×90, raio 19, distância entre centros 102; boca pílula 26×5.2. Não impor estes números se a geometria real já aprovada usar outra escala. Sem pupilas, íris ou corpo humanoide. Glow difuso e suave, ligado à geometria e à cor. Não mascarar deformações nem substituir por fades.

Thinking: linguinha saindo do canto direito da boca e três pontos animados abaixo; expressão orgânica com molas. No renderer candidato: linguinha é cápsula com vinco discreto, largura de referência 13.5 e altura 16.5 moduladas por frame; três pontos com raio de referência 4.2 e espaçamento 17. Essas medidas são pistas para auditoria, não autorização para reimplementar o motor.

| Atividade real | Paleta de referência (topo / base / halo) |
|---|---|
| Normal e pensamento local | #FFF8DB / #FFF0B1 / #DFAD5E |
| Pesquisa real na internet | #E0F6FF / #97D3FF / #65B9FF |
| Execução real de ferramentas | #E0FFE8 / #8DE8A7 / #65D98C |

Expressão e paleta são estados independentes. Manter linguinha e pontos durante atividade contínua; interpolar cor sem recriar renderer ou reiniciar física (referência 700–1200ms). Azul apenas para pesquisa real; inferência remota por si só não é pesquisa. Verde apenas para execução real; aguardar aprovação não é executar. Sucesso somente depois de confirmação. Dormir apenas ocioso, nunca durante atividade.

Kawaii: piscadinha em traço inclinado ~30°, boca triangular arredondada apenas em poses expressivas, mão flutuante e estrelas temporárias. Cool Charm: óculos de armação dourada, lentes âmbar escuras e reflexos diagonais; mão com dedos independentes, movimento contínuo e retração natural. Preserve comportamento do motor existente; não tratar acessórios como corpo permanente.

O rosto permanece o mesmo entre perfis de inteligência. Se houver identidade cromática de perfil, não confundi-la com as cores de atividade real.
