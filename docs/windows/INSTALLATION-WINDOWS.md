# Instalação do NIX Code no Windows

Use o Windows x64. O instalador e o ZIP incluem o [runtime .NET 10 LTS](https://dotnet.microsoft.com/download/dotnet/10.0). Modelos GGUF e o executável llama.cpp são baixados separadamente. O rosto usa [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

1. Compare o SHA-256 do arquivo com SHA256SUMS-Windows.txt usando `Get-FileHash -Algorithm SHA256 -LiteralPath CAMINHO`. O instalador local pode aparecer com editor desconhecido no Windows quando não tem assinatura Authenticode.
2. Execute o instalador por usuário ou extraia o ZIP. Abra NIX Code pelo menu Iniciar ou rode `NIX Code.exe` na pasta extraída.
3. Abra Configurações → Downloads, baixe o runtime CPU ou Vulkan e selecione um GGUF para o perfil. Quem já tem o llama.cpp e um modelo pode selecioná-los em Configurações → Inteligência.
4. Abra uma pasta de projeto. Use **NIX Code** para tarefas de desenvolvimento ou **NIX Companion** para conversar. Configure Git e WSL se forem necessários.
5. No Windows, desinstale pelo painel de aplicativos instalados. O histórico e os modelos são mantidos em `%LOCALAPPDATA%\NIX Code`.

## Compilação

O build utiliza SDK .NET **10.0.405**, Git for Windows, Node.js 24, PowerShell e **Inno Setup 6.4.3**. Execute pelo terminal do repositório:

```powershell
pwsh -File apps/nix-code/build.ps1 -InnoCompiler 'C:\caminho\ISCC.exe'
```

O script executa os testes primeiro e gera o instalador, o ZIP e os hashes em `apps/nix-code/dist`. O fluxo GitHub Actions Windows empacota artefatos de CI. A publicação da beta depende das verificações registradas no handoff.
