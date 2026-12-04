<img width="1672" height="941" alt="Olhos Luminosos NIX AI" src="https://github.com/user-attachments/assets/268c0cde-1d10-427e-a051-90f1df6bffe2" />

O NIX.AI é um companheiro de mesa para Android. Em retrato ou paisagem, o celular exibe um rosto animado que reage a toques e movimentos. Você pode conversar pelo microfone, receber respostas em voz ou texto e marcar eventos em uma miniagenda. Basta o telefone para usar o NIX.

Este projeto deriva do [Super-LOOI](https://github.com/GrinZero/super-looi) e usa a licença GPL-3.0. A base do aplicativo fica em `apps/nsh`. Veja também o [contexto do projeto](CONTEXT.md).

## NIX.AI pré-alpha

| Item | Valor |
| --- | --- |
| APK Android | [NIX.AI-1.18.5-arm64.apk](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.18.5/NIX.AI-1.18.5-arm64.apk) |
| Versão Android | `1.18.5`, build `30` |
| Arquitetura | `arm64-v8a` |

Quem já instalou a versão distribuída pelo GitHub pode buscar a nova versão em **Configurações → Atualizações**. O APK mantém o identificador e a assinatura desse canal. [Atualizações Android](docs/android-updates.md)

Os APKs assinados e as notas estão nas [Releases do NIX.AI](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases).

## O que dá para testar

- **Primeiro acesso e aparência.** Na primeira instalação, o NIX se apresenta com voz, texto e uma animação dos olhos. Você pode preencher um perfil opcional e escolher as cores, a tipografia e o nome exibido em **Configurações → Aparência**.
- **Conversa e tarefas.** Use o campo na parte inferior da tela do NIX para escrever ao modelo ativo. O microfone na mesma barra abre uma sessão com o provedor configurado em **Configurações → Conexões → Voz**. Ative **Configurações → Interações → Responder por texto** para ler as respostas às perguntas feitas em voz. O reconhecimento local da palavra de ativação usa **Nix**.
- **Miniagenda.** Diga **Nix, marcar na agenda** ou segure a engrenagem no rosto e toque no ícone da agenda. Escolha o dia, escreva o nome e salve o evento no aparelho. O NIX comemora com confetes após salvar.
- **Interações.** Os olhos variam o ritmo das piscadas, do olhar e das reações ao toque e ao repouso. Durante a conversa, o Gemini Live pode solicitar uma expressão escolhida pelo NIX no aparelho. O app também oferece personalidades, cores de olhos, relógio em espera, reações ao movimento, memória de texto e o jogo Prisma.
- **Câmera e S Pen.** O NIX pode tirar selfie ou foto traseira, guardar fotos no álbum local e receber um desenho no Android. Recursos de análise por Gemini usam a chave configurada pelo usuário.
- **Conta Google.** O APK com Firebase permite salvar e restaurar preferências de idioma, tema, personalidade e reação ao movimento. O novo perfil de primeiro acesso fica disponível no aparelho. A sincronização desse perfil depende da publicação das regras no Firebase.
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
