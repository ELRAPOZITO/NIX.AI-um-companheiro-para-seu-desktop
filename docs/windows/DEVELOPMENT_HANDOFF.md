# Continuidade do NIX Code

## Estado inicial

- A cópia Android aberta em `NIX-AI-1.20.0` estava em `experimental/s23-ultra-ai-engine`, commit `345df07`, com `docs/DEVELOPMENT_HANDOFF.md` local não rastreado.
- A branch Windows `nix/code-windows` foi criada em worktree separado e avançada até a revisão oficial `24d6862` da main.
- Cool Charm V2 foi localizado na branch `nix/1.20.0-cool-charm-v2`, revisão `44ba108`. O ícone aprovado veio desse commit. Os cinco arquivos de física, gestos e desenho foram localizados. Android 1.20.0 tem tag pública própria.
- A consulta das referências oficiais mostrou que `nix-code-v1.0.0` estava livre.

## Implementação

Aplicativo Windows x64 em C# com WinForms, .NET 10 LTS e Inno Setup. Inferência GGUF via servidor llama.cpp local, opção API compatível com Chat Completions, ferramentas nativas de arquivos, Git e shell, editor, rosto responsivo, ações aprovadas e checkpoints por projeto. O aplicativo mantém o código e o empacotamento separados do Android.

## Ambiente

NASA com Windows 11 Pro x64, AMD Ryzen 5 5500, Radeon RX 5700 XT, 31,9 GiB de RAM utilizável e aproximadamente 259 GiB livres no C: durante a auditoria. O ambiente já continha o SDK .NET 8.0.423 e WSL2 NIX-Build. O SDK .NET 10.0.405 foi preparado localmente para a distribuição. A distribuição Ubuntu-24.04 do ESTRELINHA é outro ambiente.

## Validação

- O build de distribuição a partir do worktree oficial levou 46,5 s com SDK 10.0.405, runtime 10.0.16 e Inno Setup 6.4.3. Os dois pacotes são autônomos e incluem os avisos do runtime .NET. Os pesos GGUF e o runtime llama.cpp são instalados separadamente.
- 21 verificações passaram no NASA. A suíte cobriu caminhos, nomes reservados, junções, links físicos, arquivos sensíveis, exclusões do workspace, entradas inválidas, autorização, cancelamento, checkpoint, desfazer, Git, PowerShell e WSL.
- O WSL NIX-Build executou Bash em um workspace Windows montado. A suíte criou, leu, editou e desfez um arquivo em um workspace Linux acessado por UNC. O compartilhamento não implementa ReplaceFileW e usa renomeações com backup no mesmo diretório.
- O agente real leu arquivos, corrigiu uma soma e executou o teste. O Qwen3 4B concluiu em Vulkan e em CPU. O teste confirmou conteúdo alterado, leitura de múltiplos arquivos e a saída TESTE_OK. Os modelos menores responderam ao chat, mas ficaram abaixo do critério de programação nessa tarefa.
- Revisão estática independente identificou problemas de checagem, concorrência, consentimento e cancelamento. A implementação separa as operações shell e verify, preserva pendências no checkpoint, protege diretórios ancestrais e mantém backup para concorrência. O encerramento de processos Linux destacados continua sendo uma limitação documentada.

## Benchmark no NASA

| Modelo | Backend | Chat | Velocidade no chat | Tarefa | Chamadas | Aprovações | Pico de RAM do processo | Resultado |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Qwen3 0.6B Q8 | Vulkan | 0,30 s | 201,0 tokens/s | 5,94 s | 5 | 1 | 0,96 GiB | Falhou |
| Qwen3 0.6B Q8 | CPU | 1,02 s | 53,7 tokens/s | 11,05 s | 3 | 1 | 1,65 GiB | Falhou |
| Qwen3 1.7B Q8 | Vulkan | 0,41 s | 118,6 tokens/s | 1,75 s | 4 | 0 | 2,23 GiB | Falhou |
| Qwen3 4B Instruct Q4 | Vulkan | 0,71 s | 80,4 tokens/s | 13,01 s | 6 | 1 | 2,86 GiB | Passou |
| Qwen3 4B Instruct Q4 | CPU | 3,92 s | 11,9 tokens/s | 59,91 s | 6 | 1 | 3,68 GiB | Passou |

O teste usou llama.cpp b12992 e um projeto isolado. O Pico de RAM é o working set do processo Windows e não inclui memória dedicada da GPU. O llama.cpp detectou a RX 5700 XT com 8176 MiB. A medição é uma rodada por combinação, sem pretensão de probabilidade geral de sucesso. A tarefa usou instruções em português e aprovou apenas o comando de teste esperado.

## Artefatos de distribuição

| Arquivo | Bytes | SHA-256 |
| --- | ---: | --- |
| NIX-Code-1.0.0-Windows-x64-Setup.exe | 37417120 | `95ac57a26aa09a476ffdd05483b75f761139923f461d361251c3ad3700c405aa` |
| NIX-Code-1.0.0-Windows-x64-Portable.zip | 51854642 | `687c700015c068bf524e6f07573558b1dc2d88a2dd8e3b2996fabb691fe72e56` |

A máquina consultada não apresentou um certificado de assinatura de código Windows utilizável. O instalador tem hashes públicos de integridade. O Windows pode indicar editor desconhecido. O EXE é o instalador padrão. O pacote portátil é extraído como pasta. O conjunto Inno Setup não inclui um MSI.

## Limites e continuidade

- O preset OpenCode Go usa o endpoint oficial de Chat Completions. A conta e a cota do usuário não foram utilizadas nos testes.
- A validação física ocorreu no NASA. Compatibilidade gráfica e consumo de RAM no ESTRELINHA continuam pendentes.
- Automação gráfica, automação de navegador, voz, visão, MCP, Kawaii Studio completo e integrações avançadas com GitHub permanecem no roadmap. Linux nativo, NIX Connect, controle remoto autorizado, múltiplos agentes e integrações com IDEs são possibilidades futuras.
- São executados processos independentes para cada comando PowerShell e Bash. A edição de arquivos verifica UTF-8 e caminhos. O reconhecimento de `.gitignore` cobre curinghas e negações comuns.
- A branch Android do checkout inicial e os arquivos de Android permaneceram íntegros. O novo workflow tem escopo Windows.

## Redesign Windows

A revisão de interface manteve o núcleo do NIX Code e levou o desenho e as molas originais do Android ao Windows. O Canvas usa WebView2, com recursos locais. O histórico agora é por conversa e workspace. A pesquisa pública usa a API da Wikipédia com autorização explícita. Atividade local e online são sinalizadas pelo início da ferramenta, após as permissões.

A bateria final passou em 23 verificações no Core, incluindo Git, PowerShell e WSL em pastas Windows e Linux. Os dois testes do rosto passaram. O teste físico do WebView2 validou as cores durante processos reais, pesquisa pública, cancelamento, recuperação e janela compacta. O instalador por usuário abriu com todos os arquivos faciais. A desinstalação da cópia temporária terminou com código zero, removendo o programa e a pasta. Esta compilação não tem assinatura Authenticode.

| Arquivo atual | Bytes | SHA-256 |
| --- | ---: | --- |
| NIX-Code-1.0.0-Windows-x64-Setup.exe | 37751446 | e6bea1eed4232cfd016921388c2e9a61653892cd5b6ed1e9d48df810c6b1aa34 |
| NIX-Code-1.0.0-Windows-x64-Portable.zip | 52406657 | 0b4ccd64f0a6843236c042ab36a08d5034d48cb91d2ed354e6d3db9d29da7a52 |

As [capturas](INTERFACE.md) foram obtidas da execução real. A comparação com a imagem mencionada no briefing está pendente porque o anexo recebido contém somente texto. A tag Windows oficial continuava disponível durante a auditoria. O repositório do site segue com os downloads Android até haver uma release Windows confirmada. Nenhum arquivo Android foi alterado.

## Revisão Fluent V2

As capturas, o diagnóstico do problema de animação e os testes atuais estão em [Fluent V2](FLUENT-V2.md). Os hashes acima pertencem ao candidato anterior. Use SHA256SUMS-Windows.txt da pasta da entrega V2 para conferir o candidato atual.

## Fluent V3

Consulte a [comparação com o protótipo e os ensaios no Windows](FLUENT-V3.md). O pacote de revisão V3 tem seu arquivo SHA256SUMS-Windows.txt ao lado do instalador e do ZIP portátil. As somas registradas nas seções anteriores pertencem a candidatos anteriores.

## Fluent V4

A [comparação visual e a validação do Windows](FLUENT-V4.md) documentam as mudanças de navegação, menus, moldura e Snap Layouts. O SHA256SUMS-Windows.txt na pasta do candidato V4 é o manifesto dos pacotes atuais.
