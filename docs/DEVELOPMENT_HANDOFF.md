# Continuidade da build 58

## Recuperação em 10/12/2026

- O checkout de trabalho em Ubuntu 24.04 (WSL 2), no notebook ESTRELINHA, estava limpo em `5f9e0f6`. A branch `nix/1.20.0-organic-kawaii` parte desse commit e preserva a branch original.
- O Feedback Center está nos commits `47c2d06`, `ba4b3d5` e `5f9e0f6`. O motor de personalidade e as expressões contextuais estão nos commits da build 55 que os antecedem. A versão pública consultada era 1.19.0, build 54.
- Foram encontrados dois APKs locais da build 56. As buscas no histórico do Git, branches locais e remotas, worktrees e arquivos do Agente encontraram o Soft Glow de interface antigo, mas nenhum commit ou APK atribuído com segurança às builds 57 e 58. O checkpoint 147 não comprova implementação.
- A linha de base passou os testes selecionados de feedback, identidade geométrica, personalidade contextual, física e edições.
- A referência anexada define a pose Cool Charm. Os PNGs Kawaii e Ambient Glow também existem na pasta Downloads. Os logos retangulares inspecionados contêm texto e a arte Kawaii contém acessórios. O desenvolvedor enviou em seguida o PNG quadrado aprovado para o ícone.
- A keystore oficial e a configuração Firebase existem fora do Git. A senha oficial não está presente no ambiente do processo. A assinatura depende do desbloqueio seguro da chave ou de um fluxo autorizado com o certificado correto.

## Integração da build 58

- O Ambient Glow facial foi integrado ao Canvas orgânico em `2e8a7d4`. O halo acompanha olhos e boca, muda com o Online Awareness e diminui durante o sono. A aparência do menu Soft Glow permanece independente.
- Em `853f921`, os gestos foram integrados à física facial existente. A piscadinha comprime e gira o mesmo olho. A boca interpola a pílula e o triângulo arredondado. A mão usa segmentos articulados e os óculos acompanham a mão na aproximação, com lentes âmbar. As estrelas são limitadas a duas. A fala real tem prioridade sobre o desenho da boca.
- O Kawaii Studio em Aparência → Rosto e Física usa o mesmo motor e Canvas do rosto principal. Inclui reprodução, pausa, reinício, pose principal e velocidade. O desenho é uma interpretação vetorial da referência, com geometria compartilhada, e aguarda avaliação visual no aparelho.
- O PNG quadrado oficial recebido do desenvolvedor substituiu `assets/brand/nix-app-icon.png`, preservado byte a byte. O SHA-256 é `c6f04790a98f69a30691e020901b2c15f30a5c56b4fa638059314d2199a96254`. O empacotador aplica o mesmo conjunto às edições NPU e Universal. `aapt2` confirmou o manifesto, os recursos adaptativos, redondos, temáticos e de notificação. Os núcleos luminosos ficam dentro do círculo seguro da camada adaptativa.
- As suítes direcionadas passaram com 20 testes registrados pelo runner. O teste de plugins Android passou. A checagem TypeScript estrita ainda aponta quatro problemas preexistentes em `runtime/application.ts` e `runtime/google-backup.ts`. A execução ampla registrou 261 aprovações e duas falhas preexistentes. O teste de configuração do Codex espera omitir `cliVersion`, que já era emitida na base. O teste do observador de desenvolvimento exige invocação própria e, com ela, detectou uma reconstrução extra. Sem validação física, conforme autorizado.
- Os certificados dos dois APKs arquivados da build 56 correspondem à impressão oficial. A build 58 precisa ser assinada e auditada com a mesma chave antes de criar a tag pública.

## APKs de validação

- Os candidatos NPU e Universal da revisão `853f921` compilaram em `/home/nixdev/nix-build/organic-kawaii58/853f921/`. Ambos declaram `versionCode=58` com sufixos `1.20.0-npu` e `1.20.0-universal`, exclusivamente em ARM64.
- A inspeção com `aapt2`, `zipalign`, `unzip` e `apksigner` confirmou os recursos de ícone, a integridade e o alinhamento de páginas de 16 KB. A Universal não incluiu Hexagon ou OpenCL. Os dois candidatos têm assinatura de depuração e servem para validação local.
- A publicação fica condicionada à assinatura e à auditoria de ambos os candidatos oficiais com o certificado da build 56. As notas da versão estão em `RELEASE_NOTES.md`.

- A verificação abrangente `nsh check` também para na checagem de tipos de módulos herdados, como casa inteligente, agenda, controles, estado e atualizações. Os seis arquivos apontados por essa execução não foram modificados desde `5f9e0f6`.

## Revisão visual do Cool Charm

- A demonstração em Canvas do navegador reutilizou o motor, o cronograma de gestos e o renderizador da build 58. Na comparação lado a lado, a palma cobria a lateral da lente e a piscadinha estava grossa. A mão agora acompanha a armação na entrada, abre o sinal de paz afastando-se da lente e distingue os dedos recolhidos com uma dobra suave. A piscadinha ficou mais fina.
- Os testes de gestos, física e identidade facial passaram após o ajuste. A necessidade de validação física permanece.
