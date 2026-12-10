# Arquitetura Windows

| Módulo | Responsabilidade |
| --- | --- |
| Desktop | Interface WinForms, rosto, editor, árvore de arquivos, chat, diagnóstico e terminal. |
| Core / Intelligence | Transporte Chat Completions, ciclo de vida do servidor llama.cpp e seleção de GGUF. |
| Core / Agent | Planejamento, limites por tarefa, análise dos envelopes JSON, registro das ferramentas e verificação explícita. |
| Core / Workspace | Validação, permissões de caminho, edição UTF-8, hashes e recuperação de alterações. |
| Core / ProcessRunner | Execução consciente de PowerShell, WSL e Git, saída limitada, tempo máximo e cancelamento. |
| Core / Memory | Checkpoints e histórico separados por caminho de projeto. |
| Checks / installer | Verificações executáveis e empacotamento Inno Setup, independentes do Android. |

O protótipo iniciou com o SDK .NET 8 que já estava no NASA. A compilação de distribuição migrou para o .NET 10 LTS após o fim do suporte ao .NET 8. WinForms permite empacotar um cliente x64 nativo com a mesma linguagem para UI e componentes de execução. Os processos e as permissões ficam no Core e podem ser testados sem a interface. O caminho Android continua em `apps/nsh`.

O ícone Windows empacota a arte aprovada em `assets/brand/nix-app-icon.png` no commit `44ba108` de Cool Charm V2. O Canvas no WebView2 executa os módulos TypeScript do Android levados à edição Windows, preservando o desenho do Cool Charm V2, as molas, o sono e a linguagem facial. A interface WinForms envia apenas opções de aparência e eventos do agente. Confira [a revisão reaproveitada](../../apps/nix-code/Face/ORIGEM.md).
