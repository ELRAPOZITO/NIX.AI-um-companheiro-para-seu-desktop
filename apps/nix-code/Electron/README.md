# NIX Amber

O compositor conversa com o Core em C#. NIX e Amber usam instruções de personalidade distintas e mantêm contextos separados durante a sessão. O modelo selecionado atende aos dois modos. A conversa desta etapa funciona sem ferramentas.

## Compilar no Windows

Com Node 24.12 ou superior, npm e .NET SDK 10 ou superior, na pasta deste projeto:

```powershell
npm ci
npx install-electron
npm run build
npm start
```

Para preparar um executável local, use `node build.mjs --portable <pasta-nova>` e execute `NIX Amber.exe`. A ponte de conversa usa o runtime .NET 10 x64. A opção `--amber-material=mica` ou `--amber-material=acrylic` seleciona o material nativo em versões compatíveis do Windows 11.

## Ponte local

A página usa `nix-amber://shell` com lista de recursos de build, CSP e renderer em sandbox. O processo principal valida a origem e os argumentos, abre os seletores nativos e troca mensagens JSON com a ponte C# por entrada e saída padrão.

Abra **Inteligência**, selecione o `llama-server.exe` de uma distribuição local do llama.cpp e escolha o arquivo GGUF. As duas seleções pertencem ao perfil deste aplicativo. O primeiro envio pode levar mais tempo enquanto o runtime carrega o modelo. O histórico desta etapa fica em memória até fechar o aplicativo.

Para desenvolvimento, `NIX_CHAT_ENDPOINT` e `NIX_CHAT_MODEL` podem apontar a um servidor compatível com Chat Completions em `http://127.0.0.1:<porta>/v1/` ou `[::1]`. A configuração fica no processo nativo.

## Gemini na nuvem

Em **Inteligência → Gemini 3.5 Flash-Lite**, cole uma [chave do Google AI Studio](https://aistudio.google.com/api-keys) e escolha **Salvar e selecionar**. O Windows protege a chave no perfil local. Use **Chave do Gemini…** para trocar ou remover a credencial.

Ao enviar com o Gemini selecionado, a ponte C# envia ao Google a mensagem atual e o contexto recente do mesmo modo e provedor. O histórico dos modelos locais fica no computador. Selecione um modelo local no mesmo menu para voltar a conversar pelo llama.cpp.
