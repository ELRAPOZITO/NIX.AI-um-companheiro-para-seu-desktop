# Compatibilidade do NIX Code

| Recurso | Ambiente |
| --- | --- |
| Aplicativo | Windows x64. O pacote inclui o runtime .NET 10 LTS. A validação física registrada foi em Windows 11. |
| Inferência | llama.cpp b12992 com CPU x64. O perfil Vulkan tenta aceleração e usa CPU se o servidor não carregar o modelo. |
| Rosto | Microsoft Edge WebView2 Runtime. Interface e operação do agente continuam disponíveis com aviso caso o runtime esteja ausente. |
| Git | Git for Windows selecionado em Configurações ou padrão de instalação em Program Files. |
| PowerShell | Windows PowerShell nativo. Cada operação inicia um processo independente. |
| WSL | Opcional. Selecione uma distribuição detectada. Drives Windows usam a montagem padrão `/mnt/<drive>`. |
| ESTRELINHA | Ambiente alvo com 12 GB de RAM. A execução física e a Iris Xe ainda precisam de validação. |

Consulte Diagnóstico para arquitetura, RAM, espaço livre, GPU e presença das bibliotecas de aceleração. A presença da DLL indica disponibilidade para investigação. A aceleração efetiva deve ser medida executando um GGUF.

Em caso de **Wsl/E_ACCESSDENIED**, confirme que a sessão do aplicativo usa a mesma conta Windows que registrou a distribuição. Compare com `wsl --list --verbose` em uma sessão dessa conta. A suíte criou, leu, editou e restaurou arquivos em um workspace Linux UNC no NIX-Build. Outras distribuições podem recusar operações se o compartilhamento não fornecer os metadados de segurança requeridos. O terminal WSL roda com a conta Linux efetiva da distribuição.
