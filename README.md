<picture>
  <source media="(max-width: 620px)" srcset="https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/1145b752450cf683103df450d05225040395f860/assets/dupla/dupla-mobile.svg">
  <img src="https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/1145b752450cf683103df450d05225040395f860/assets/dupla/dupla.svg" alt="NIX &amp; Amber • Sua dupla de IA para Windows e Android" width="100%">
</picture>

<p align="center">
  <a href="https://elrapozito.github.io/NIX.AI-um-companheiro-para-seu-desktop/"><b>✨ Versão interativa</b></a> &nbsp; · &nbsp; <a href="#baixar"><b>Baixar</b></a> &nbsp; · &nbsp; <a href="#dupla"><b>Conheça a dupla</b></a> &nbsp; · &nbsp; <a href="#recursos"><b>Recursos</b></a> &nbsp; · &nbsp; <a href="#ajuda"><b>Ajuda</b></a>
</p>

<a name="baixar"></a>
<p align="center">
  <a href="https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.21.6/NIX-Amber-1.21.6-arm64.apk"><img src="https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/1145b752450cf683103df450d05225040395f860/assets/dupla/android.svg" alt="Baixar APK para Android ARM64" width="264"></a>
  <a href="https://apps.microsoft.com/detail/9nkkg6bsmd4k"><img src="https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/1145b752450cf683103df450d05225040395f860/assets/dupla/store.svg" alt="Abrir na Microsoft Store" width="264"></a>
  <a href="https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/amber-windows-d96f9f5/NIX-Amber-Setup-x64.exe"><img src="https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/1145b752450cf683103df450d05225040395f860/assets/dupla/windows.svg" alt="Baixar instalador Windows x64 em prévia" width="264"></a>
</p>

<p align="center"><a href="https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/tag/v1.21.6">Android v1.21.6</a> &nbsp; · &nbsp; <a href="https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases">Todas as versões</a> &nbsp; · &nbsp; <a href="LICENSE">GPL-3.0</a></p>

<a name="dupla"></a>
## Conheça a dupla

<picture>
  <source media="(max-width: 620px)" srcset="https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/1145b752450cf683103df450d05225040395f860/assets/dupla/conversa-mobile.svg">
  <img width="100%" src="https://raw.githubusercontent.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/1145b752450cf683103df450d05225040395f860/assets/dupla/conversa.svg" alt="NIX pergunta se eles poderiam criar um jogo. Amber já criou e ele perdeu na fase um.">
</picture>

**NIX** é o curioso da dupla. Pergunte como alguma coisa funciona, peça uma história ou chame para conversar por voz.

**Amber** gosta de colocar ideias em prática. Conte o que quer criar e ela ajuda a organizar as tarefas, pensar na solução e escrever código.

<a name="recursos"></a>
## Recursos

Escolha um recurso para ver como começar no Android.

<details>
<summary><strong>Conversa por texto e voz</strong></summary>

Abra **Conversa** para escrever. Para falar, configure **Voz e microfone** e permita o uso do microfone.

</details>

<details>
<summary><strong>Modelos locais e serviços na nuvem</strong></summary>

Em **Inteligência**, escolha um modelo GGUF compatível com o aparelho. Depois de baixar o modelo, você pode conversar sem internet. Os provedores de nuvem são opcionais e podem exigir uma chave própria.

</details>

<details>
<summary><strong>Agenda e lembretes</strong></summary>

Confira as tarefas do dia em **Agenda**. Para receber avisos, ative as notificações do aplicativo.

</details>

<details>
<summary><strong>Rostos, expressões e personalidade</strong></summary>

Alterne entre NIX e Amber pelo seletor. Explore as reações em **Expressões** e ajuste o comportamento em **Personalidade e movimento**.

</details>

<details>
<summary><strong>Minha casa</strong></summary>

Conecte os serviços compatíveis para acessar seus dispositivos. Veja o [guia do Google Home](docs/google-home-android.md).

</details>

<a name="ajuda"></a>
## Ajuda

**Android** · Baixe o APK ARM64 e abra o arquivo no celular. A versão 1.21.6 reúne CPU e NPU compatível no mesmo pacote. [Conferir SHA-256](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.21.6/NIX-Amber-1.21.6-SHA256.txt).

**Windows** · Instale pela [Microsoft Store](https://apps.microsoft.com/detail/9nkkg6bsmd4k) ou experimente a prévia x64 do GitHub. Também há uma [versão portátil](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/amber-windows-d96f9f5/NIX-Amber-Portable-Windows-x64.zip) e [somas de verificação](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/amber-windows-d96f9f5/SHA256SUMS.txt).

[Relatar um problema](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new/choose) · [Consultar lançamentos anteriores](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases)

---

Este projeto deriva do [Super-LOOI](https://github.com/GrinZero/super-looi), sob licença **GPL-3.0**. A base do aplicativo fica em `apps/nsh`.

## Desenvolvimento

Para compilar a base do monorepo localmente, use Node.js 24.9+, pnpm 9.15.9, Rust e Android SDK/NDK. O [README original do Super-LOOI](README.upstream.md) descreve as dependências da base e o [guia do Google Home](docs/google-home-android.md) cobre o SDK opcional.

```sh
pnpm install --frozen-lockfile
pnpm --filter '@super-looi/nsh^...' --recursive run build
pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts check
pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts package --target android --abi arm64-v8a
```

## Documentação e licença

- [Relatar um bug ou sugerir uma melhoria no GitHub](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new/choose)
- [Todas as versões no GitHub](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases)
- [Guia da versão anterior (1.20.0)](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/blob/24d6862235bfcf24e7128b8d9fc195630eef8cc8/README.md)
- [Arquitetura do NIX](ARCHITECTURE.md)
- [Instruções para trabalhar no projeto](AGENTS.md)
- [Instalação das ferramentas, compilação e assinatura](SETUP.md)
- [Histórico de versões](CHANGELOG.md)
- [Contexto do projeto](CONTEXT.md)
- [Próximos passos](ROADMAP.md)
- [Atualizações Android](docs/android-updates.md)
- [Licença GPL-3.0](LICENSE) e [licenças dos componentes distribuídos](LICENSES/)
