![NIX.AI pré-alpha](assets/brand/nix-pre-alpha-banner.png)


<img width="1774" height="887" alt="nix-ai-pre-alpha" src="https://github.com/user-attachments/assets/46a3c0eb-9826-4b44-821f-2ee63162ef80" />
O NIX.AI é um companheiro de mesa para Android. Em paisagem, o celular exibe um rosto animado que reage a toques e movimentos. Você pode conversar pelo microfone, receber respostas em voz ou texto e marcar eventos em uma miniagenda. Basta o telefone para usar o NIX.

Este projeto deriva do [Super-LOOI](https://github.com/GrinZero/super-looi) e usa a licença GPL-3.0. A base do aplicativo fica em `apps/nsh`. Veja também o [contexto do projeto](CONTEXT.md).

## Versão de teste

| Item | Valor |
| --- | --- |
| APK Android | [NIX-Teste-1.18.1-arm64.apk](https://github.com/ELRAPOZITO/NIX-Android-Releases/releases/download/v1.18.1-teste/NIX-Teste-1.18.1-arm64.apk) |
| Versão Android | `1.18.1`, build `26` |
| Arquitetura | `arm64-v8a` |
| Identificador do NIX Teste | `com.nixdesk.app.teste` |
| Identificador do NIX | `com.nixdesk.app` |
| Aparelho principal de teste | Moto G84 5G, Galaxy S23 Ultra |

O NIX Teste pode ser instalado ao lado do NIX. Para atualizar uma instalação existente, o APK deve manter o identificador e a assinatura daquela variante. Veja [Atualizações Android](docs/android-updates.md).

O canal público do NIX Teste reúne os APKs assinados, as notas e o código-fonte de cada pré-alpha. [Releases públicas do NIX Teste](https://github.com/ELRAPOZITO/NIX-Android-Releases/releases)

## O que dá para testar

- **Conversa e tarefas.** Em **Conexões → Gemini**, cole a chave do Google AI Studio. A aba configura o serviço para chat e tarefas. Em **Conexões → Voz**, selecione Gemini Live para conversar pelo microfone. Ative **Configurações → Interações → Responder por texto** para ler as respostas na tela. O reconhecimento local da palavra de ativação usa **Nix**.
- **Miniagenda.** Diga **Nix, marcar na agenda** ou toque no ícone na tela do rosto. Escolha o dia, escreva o nome e salve o evento no aparelho. O NIX comemora com confetes após salvar.
- **Interações.** Os olhos variam o ritmo das piscadas, do olhar e das reações ao toque e ao repouso. Durante a conversa, o Gemini Live pode solicitar uma expressão escolhida pelo NIX no aparelho. O app também oferece personalidades, cores de olhos, relógio em espera, reações ao movimento, memória de texto e o jogo Prisma.
- **Câmera e S Pen.** O NIX pode tirar selfie ou foto traseira, guardar fotos no álbum local e receber um desenho no Android. Recursos de análise por Gemini usam a chave configurada pelo usuário.
- **Conta Google.** Quando o APK foi compilado com Firebase configurado, a conta permite salvar e restaurar preferências de idioma, tema, personalidade e reação ao movimento.
- **Casa inteligente.** O NIX mantém os caminhos Xiaomi Home e Home Assistant. Na variante com o SDK do Google Home, é possível conceder acesso a uma casa e listar os dispositivos compartilhados com seus cômodos. O controle de lâmpadas e telas por essa integração, inclusive por voz, ainda está pendente. Veja [Google Home no NIX](docs/google-home-android.md).

## Desenvolvimento

Use Node.js 24.9 ou superior, pnpm 9.15.9, Rust e as ferramentas do Android. O script usa NSH 0.5.0 na revisão `f4d68f7`. O [README original do Super-LOOI](README.upstream.md) descreve as dependências da base. O [guia do Google Home](docs/google-home-android.md) cobre o SDK opcional e o registro OAuth.

```sh
pnpm install --frozen-lockfile
pnpm --filter '@super-looi/nsh^...' --recursive run build
pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts check
pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts package --target android --abi arm64-v8a
```

O identificador e a versão do empacotamento vêm de [nsh.json](apps/nsh/nsh.json). O arquivo versionado usa o identificador do NIX. Para um APK que conviva com ele, use o identificador do NIX Teste na cópia de compilação.

## Documentação e licença

- [Arquitetura do NIX](ARCHITECTURE.md)
- [Instruções para trabalhar no projeto](AGENTS.md)
- [Instalação das ferramentas, compilação e assinatura](SETUP.md)
- [Histórico de versões](CHANGELOG.md)
- [Contexto do projeto](CONTEXT.md)
- [Próximos passos](ROADMAP.md)
- [Licença GPL-3.0](LICENSE) e [licenças dos componentes distribuídos](LICENSES/)
