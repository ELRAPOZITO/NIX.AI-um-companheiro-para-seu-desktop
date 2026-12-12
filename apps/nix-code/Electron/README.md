# NIX Amber Electron

Experimento das etapas 1 e 2. A interface, os menus, a navegação, as preferências visuais da sessão e o Organic Face rodam no mesmo renderer Chromium. O Core em C# permanece disponível para a etapa de integração. O compositor e o painel de Ferramentas já têm apresentação gráfica. Envio e ações de sistema entram nas próximas etapas.

## Compilar no Windows

Com Node 24.12 ou superior e npm, na pasta deste projeto:

```powershell
npm ci
npx install-electron
npm run build
npm start
```

Para preparar um executável local, use `node build.mjs --portable <pasta-nova>` e execute `NIX Amber Electron.exe` dentro da pasta. O build compila o Canvas a partir da mesma fonte facial usada pelo desktop WinForms e copia os SVGs, as fontes e os tokens oficiais. A opção `--amber-material=mica` ou `--amber-material=acrylic` seleciona a experiência de material nativo no Windows 11 compatível.

## Ponte local

A página usa `nix-amber://shell` com lista de recursos de build, CSP e renderer em sandbox. O preload permite fechar a janela e mudar os símbolos da barra nativa conforme o modo. O processo principal valida a origem, a janela e os argumentos. O perfil Electron tem armazenamento próprio. Histórico, modelos, credenciais, workspace e terminal ficam fora desta prévia.
