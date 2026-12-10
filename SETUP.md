# Configuração e compilação do NIX

Este guia cobre o NIX Teste Android ARM64. O código atual está em `apps/nsh` no monorepo. A fase anterior do OpenCompanion usava uma árvore Gradle separada. Veja [Contexto](CONTEXT.md) e [Arquitetura](ARCHITECTURE.md).

## 1. Restaurar o projeto

Clone o repositório público do NIX.

```sh
git clone https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop.git nix
cd nix
git status --short
git log -1 --oneline
```

No Windows, use WSL 2 com Ubuntu 24.04. Para o build, extraia ou clone dentro do sistema de arquivos Linux da distribuição, como `~/src/nix`. No Windows PowerShell, confira a distribuição com `wsl --list --verbose`. No Linux, execute os passos a seguir direto no terminal. O empacotamento original usa ferramentas Unix. O alvo iOS exige macOS e Xcode e tem instruções próprias no [guia do aplicativo NSH](apps/nsh/README.md).

Se for reaproveitar uma árvore antiga copiada do Windows, recrie o checkout pelo Git no Linux. Os wrappers de empacotamento em `apps/nsh/scripts/native-bin/` precisam de finais de linha LF e modo executável. A cópia direta de um checkout antigo com CRLF faz o Linux interpretar o executável como `node\r`. A regra em [.gitattributes](.gitattributes) protege novos checkouts.

## 2. Instalar as ferramentas

| Componente | Versão do ambiente Android de referência |
| --- | --- |
| Node.js | 24.11.1, mínimo do projeto 24.9 |
| pnpm | 9.15.9, fixado em `package.json` |
| Rust e Cargo | 1.97 ou superior, com o alvo `aarch64-linux-android`. Migração testada com Rust 1.100.0 |
| NSH CLI | 0.5.0 na revisão `f4d68f7f9f31eb7b3ecc8a4cbc31096d5c6238a1` |
| Java | OpenJDK 21 |
| Android SDK | Platform Tools, plataforma android-35, Build Tools 36.0.0, Build Tools 35.0.0 para o Gradle e NDK 28.2.13676358 |
| Google Home no APK | Home APIs Android SDK 1.12.0, Gradle 8.11.1, Android Gradle Plugin 8.9.1, Kotlin 2.2.0, coroutines 1.11.0 |

Em um Ubuntu recém-instalado, instale os utilitários de compilação:

```sh
sudo apt update
sudo apt install git curl ca-certificates build-essential pkg-config python3 \
  clang libclang-dev lld cmake libssl-dev libdbus-1-dev libudev-dev \
  libasound2-dev zlib1g-dev zip unzip bzip2 openjdk-21-jdk
```

Instale Node.js e Rust pelo gerenciador de versões de sua preferência. Com `rustup` e Node disponíveis:

```sh
npm install --global pnpm@9.15.9
rustup target add aarch64-linux-android
node --version
pnpm --version
rustc --version
```

Instale as [Android SDK Command-Line Tools](https://developer.android.com/tools/sdkmanager) sob o diretório escolhido para o SDK Linux. Ajuste a variável `ANDROID_HOME` ao local em que instalou o SDK. Os valores abaixo são exemplos para uma instalação dentro do usuário Linux.

```sh
export ANDROID_HOME="$HOME/Android/Sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
export JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"

sdkmanager --licenses
sdkmanager "platform-tools" "platforms;android-35" \
  "build-tools;36.0.0" "build-tools;35.0.0" "ndk;28.2.13676358"
```

O script [nsh.ts](apps/nsh/scripts/nsh.ts) obtém e compila a revisão fixada do NSH se o binário correspondente estiver ausente. Para reaproveitar um binário compatível, defina `NSH_CLI_PATH` no ambiente do shell ou no `.env` local. A primeira compilação baixa dependências dos registros npm, crates.io e Maven e do GitHub. O script também prepara o detector local Sherpa-ONNX v1.12.26, o modelo KWS `sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20` e o ambiente Linux embarcado. As versões e somas esperadas estão em [prepare-sherpa-kws.mjs](apps/nsh/scripts/prepare-sherpa-kws.mjs) e [sources.lock.json](apps/nsh/native/linux/sources.lock.json).

## 3. Restaurar Google e provedores de IA

### Conta Google e backup

Use o mesmo projeto Firebase, **NIX Desk**, para reencontrar as preferências existentes. Em **Configurações do projeto → Geral**, obtenha a configuração do app Android `com.nixdesk.app` e salve em `apps/nsh/google-services.json` na árvore em que vai compilar. O build seleciona essa entrada e exige o cliente OAuth do tipo Web. O arquivo é local e está no `.gitignore`. O build sem ele deixa login e backup indisponíveis. [Login Google no Firebase para Android](https://firebase.google.com/docs/auth/android/google-signin)

Confira em **Authentication → Sign-in method** se Google está habilitado. Para o **NIX Teste**, confira no mesmo projeto o registro Android de `com.nixdesk.app.teste` e a impressão SHA-1 do certificado que assina o APK. Use `apksigner verify --print-certs` para obter as impressões do APK. Confirme as regras publicadas do Firestore com [firestore.rules](apps/nsh/firestore.rules). Elas permitem que cada conta Google acesse apenas as próprias preferências de idioma, aparência, personalidade e reações ao movimento.

### Google Home

Obtenha o SDK Google Home Android **1.12.0** com a conta autorizada a baixá-lo. Extraia `home.android.sdk_1_12_0.zip` em uma pasta local. A variável deve apontar para a raiz do repositório Maven extraído, com `com/google/android/gms/play-services-home/17.12.0` e `com/google/android/gms/play-services-home-types/17.12.0`. Instale também o Gradle 8.11.1 e informe o executável. [SDK oficial do Google Home](https://developers.home.google.com/apis/android/sdk) · [Distribuição do Gradle](https://gradle.org/releases/)

SHA-256 do ZIP do SDK usado no build de referência: `dcd09dfe71b726a1caddf0a5c72785c0dabb324d5d77a71090173da91c3aabc6`.

```sh
export NIX_GOOGLE_HOME_SDK="$HOME/sdk/google-home-android-1.12.0"
export NIX_GRADLE="$HOME/tools/gradle-8.11.1/bin/gradle"
test -d "$NIX_GOOGLE_HOME_SDK/com/google/android/gms/play-services-home/17.12.0"
"$NIX_GRADLE" --version
```

Essas duas variáveis são lidas do ambiente do processo. Quando `NIX_GOOGLE_HOME_SDK` está ausente, a compilação Android segue sem o módulo do Google Home. A configuração Gradle da integração está em [native/android/home](apps/nsh/native/android/home).

Para testar o acesso à casa, use Google Play Services e Google Home no telefone, a conta Google que tem acesso à casa e o consentimento em **Casa → Serviços → Google Home**. Em um projeto OAuth em teste, cadastre a conta em Usuários de teste e confira o cliente OAuth Android da variante instalada com o pacote e o SHA-1 corretos. O login do Firebase permite mostrar o perfil e acessar o backup. O acesso à casa requer o consentimento do Home APIs. A compilação 1.17.3 incorpora a autorização e consulta de dispositivos. A confirmação com a TV e a lâmpada está em [Roadmap](ROADMAP.md). [Autorização do Google Home para Android](https://developers.home.google.com/apis/android/sample-app/authorization)

### IA e serviços domésticos

Configure as credenciais de Gemini, OpenAI/ChatGPT, Claude e Live em **Modelos**, **Gemini** ou **Voz**, de acordo com o serviço escolhido. Configure Xiaomi Home ou Home Assistant em **Casa → Serviços**. Em uma instalação nova elas precisam ser vinculadas novamente. Guarde as chaves de API e tokens no cofre do aplicativo ou no seu gerenciador de senhas. As preferências do Firestore têm escopo próprio e as credenciais dos provedores ficam no armazenamento seguro do aparelho. O ambiente de desenvolvimento pode usar uma cópia local de [.env.example](.env.example) para caminhos e serviços de teste, mantida fora do Git.

## 4. Compilar o APK de teste

A árvore registra `NIX`, `com.nixdesk.app`, versão `1.18.1` e código `26` em [nsh.json](apps/nsh/nsh.json). O candidato testado no Moto usa `NIX Teste` e `com.nixdesk.app.teste`. Faça a troca temporária do nome e pacote em uma cópia isolada do commit que vai compilar, mantendo a versão e o código do manifesto.

```sh
git worktree add --detach ../nix-teste-build HEAD
cd ../nix-teste-build
node --input-type=module <<'NODE'
import { readFileSync, writeFileSync } from "node:fs";
const path = "apps/nsh/nsh.json";
const manifest = JSON.parse(readFileSync(path, "utf8"));
manifest.name = "NIX Teste";
manifest.id = "com.nixdesk.app.teste";
writeFileSync(path, JSON.stringify(manifest, null, 2) + "\n");
NODE
pnpm install --frozen-lockfile
pnpm --filter '@super-looi/nsh^...' --recursive run build
```

Esse último comando gera o `dist/` dos pacotes internos que o empacotador importa. Restaure a configuração Firebase nessa árvore conforme o passo 3. Com a configuração de ferramentas e do Home SDK no shell, rode:

```sh
mkdir -p "$HOME/nix-build/1.18.1"
pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts package \
  --target android --abi arm64-v8a --out "$HOME/nix-build/1.18.1"
find "$HOME/nix-build/1.18.1" -type f -name '*.apk'
```

O APK gerado pelo empacotador precisa da assinatura da variante para distribuição ou atualização local. Caches, código em `generated/`, saídas em `.nsh/` e arquivos de build podem ser recriados no computador novo.

## 5. Transferir a chave e assinar

1. Preserve **uma cópia protegida** do keystore PKCS#12 que já assina `com.nixdesk.app.teste`. O alias usado no build documentado é `nix-release`. Transfira a cópia em mídia ou canal criptografado e compartilhe a senha à parte, por um gerenciador de senhas. Deixe a chave, a senha e a cópia protegida fora do ZIP geral e do Git.
2. Se o computador anterior guardou a senha com Windows DPAPI, use a conta Windows original para recuperá-la pelo cofre local ou reexportar o mesmo par de chave e certificado num PKCS#12 com senha nova. Um arquivo DPAPI copiado sozinho depende da conta e do ambiente Windows que o protegeram.
3. Verifique a impressão pública do certificado após a transferência. Para atualizar o NIX Teste instalado, preserve o pacote, preserve a assinatura e aumente o código de versão para uma nova entrega. A chave da variante antiga `com.nixdesk.app` se perdeu com a remoção do WSL anterior. A assinatura nova preserva a continuidade da variante `.teste`.

Com o keystore restaurado, substitua os valores de exemplo pelas localizações reais mantidas fora do repositório:

```sh
tools="$ANDROID_HOME/build-tools/36.0.0"
apk="$HOME/nix-build/1.17.3/arquivo-gerado.apk"
signed="$HOME/nix-build/1.17.3/NIX-Teste-1.17.3.apk"
keystore="$HOME/cofre-nix/nix-release.p12"

"$tools/zipalign" -c -P 16 4 "$apk"
"$tools/apksigner" sign --ks "$keystore" --ks-type PKCS12 \
  --ks-key-alias nix-release --out "$signed" "$apk"
"$tools/apksigner" verify --verbose --print-certs "$signed"
"$tools/aapt2" dump badging "$signed"
```

Digite a senha no prompt do `apksigner`. Se o primeiro comando indicar desalinhamento, gere um arquivo alinhado com `zipalign -P 16 4 entrada.apk alinhado.apk` e use o alinhado no passo de assinatura. [zipalign](https://developer.android.com/tools/zipalign) · [apksigner](https://developer.android.com/tools/apksigner)

### Conferir o APK preservado

| Item | Valor |
| --- | --- |
| Artefato | `NIX-Teste-1.17.3.apk` |
| Versão e build | `1.17.3` / `23` |
| Pacote e ABI | `com.nixdesk.app.teste` / `arm64-v8a` |
| SDK mínimo e alvo | 26 e 35 |
| SHA-256 do arquivo original | `eeeba93f4a4a265da15b31260d55449870c8528d646bdee9ce036164f45334e5` |
| SHA-256 do certificado de assinatura | `71238ad03550bc2f4d024487e988613ed6b272190bbca64f533655020848e467` |

Use a soma do arquivo para verificar a cópia preservada com `sha256sum NIX-Teste-1.17.3.apk` ou `Get-FileHash -Algorithm SHA256 -LiteralPath NIX-Teste-1.17.3.apk` no Windows. Confira um novo build pelos metadados, certificado e testes. A soma do arquivo original identifica aquele binário.

## 6. Rodar os testes e instalar

A partir da raiz com dependências instaladas:

```sh
pnpm --filter @super-looi/nsh build:probe
pnpm --filter @super-looi/nsh exec node --import tsx scripts/nsh.ts check
pnpm --filter @super-looi/nsh exec node --import tsx --test \
  tests/nix-motion.node.ts tests/nix-sketch.node.ts tests/nix-update-channel.node.ts
NSH_REAL_ANDROID_SDK="$ANDROID_HOME" pnpm --filter @super-looi/nsh test:plugins
```

Os quatro fluxos de interface documentados no histórico podem ser repetidos no ambiente Linux depois da geração do runtime:

```sh
cd apps/nsh
cargo test --locked --test app_ui -- \
  brazilian_portuguese_and_gemini_setup \
  language_and_appearance_preferences_survive_reopening \
  navigation_preserves_model_draft_and_selection \
  back_traverses_home_subpages_before_leaving_management
```

Na migração de 01/12/2026, passaram a geração dos pacotes internos, `nsh check`, os 17 testes de movimento e desenho e o teste do overlay Android com o SDK real. Depois de restaurar os wrappers LF, o empacotamento Android com o SDK Google Home e o Firebase local gerou a variante ARM64 `com.nixdesk.app.teste`, 1.17.3 (23), no WSL. O manifesto confirmou as atividades `CloudLinkManagementActivity` e `CloudLinkRedirectActivity`. A assinatura de depuração do novo APK passou em `apksigner verify`. O APK de distribuição preservado é o binário já assinado descrito acima.

A checagem estrita separada com `tsc --noEmit -p tsconfig.runtime.json` apontou um argumento opcional em `runtime/application.ts` e três caminhos de importação em `runtime/google-backup.ts` para a resolução NodeNext. Os arquivos foram preservados como na fonte do APK de referência.

Veja [progress.md](progress.md) para testes anteriores e [CHANGELOG.md](CHANGELOG.md) para o histórico das entregas. Com o telefone em depuração USB e autorizado, instale a partir do computador que vê o dispositivo:

```sh
adb devices
adb install -r "/caminho/do/NIX-Teste-1.17.3.apk"
```

No Windows, o `adb.exe` de Platform Tools pode fazer a instalação usando um caminho Windows. Confirme presencialmente a abertura, idioma, cor dos olhos, chat, microfone, câmera, motion e conexões. O Moto G84 é a referência para a atualização e a conta Google. Valide a prancheta num Galaxy com S Pen.

## 7. Atualizar pelo próprio app

No NIX Teste, abra **Ajustes → Atualizações → Instalar APK**, selecione o arquivo da mesma variante e confirme no instalador Android. O Android pode pedir **Permitir desta fonte** no primeiro uso. A migração de 1.17.0 para 1.17.1 por esse fluxo foi verificada no Moto G84.

O canal opcional `NIX_ANDROID_UPDATE_MANIFEST_URL` aceita um endereço HTTPS no ambiente do empacotamento. O app consulta o JSON abaixo e avisa quando o código supera o da variante. O exemplo ilustra o formato, com uma versão futura fictícia:

```json
{
  "com.nixdesk.app.teste": {
    "version": "1.17.4",
    "versionCode": 24
  }
}
```

O índice acima apenas anuncia a versão. O canal público padrão também fornece a URL e os metadados que habilitam o download dentro do app. **Instalar APK** continua funcionando por arquivo local. O botão da Play Store depende da publicação futura de `com.nixdesk.app`. Veja [Atualizações Android](docs/android-updates.md).

## 8. GitHub Actions e Releases

A `main` roda o workflow de validação hospedado do Android. O candidato assinado também pode ser compilado e verificado no GitHub. A publicação fica em um workflow manual distinto e começa desativada. O APK com Google Home depende da aprovação de produção do serviço. Veja [Distribuição Android do NIX](docs/releases-android.md).

### Limites e custos

- A validação usa um runner Linux padrão por até 90 minutos. O candidato soma até 90 minutos de build e 15 de assinatura. Uma validação mais recente cancela a anterior na mesma referência. O fluxo não grava caches do Actions. O GitHub mede runner privado contra a franquia do proprietário, como US$ 12 de computação por mês no GitHub Free e US$ 18 no Pro. A US$ 0,006 por minuto, o teto calculado por execução do candidato é US$ 0,63. Consulte [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) e [Actions limits](https://docs.github.com/en/actions/reference/limits).
- O armazenamento incluído de artefatos é 500 MB no Free e 1 GB no Pro. A validação guarda um APK apenas por solicitação manual. O candidato transfere um artefato temporário entre runners e tenta removê-lo após a assinatura. O artefato assinado é opcional. Cada artefato tem teto local de 480 MB e retenção de um dia. Outras execuções, artefatos e pacotes também podem consumir a franquia. Cada arquivo do Releases precisa ter menos de 2 GiB. Consulte [About releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases).
- Confira o consumo da conta em **Billing and licensing → Usage**. Para bloquear uso pago além da franquia, configure um orçamento de GitHub Actions com **Stop usage when budget limit is reached** na conta proprietária. O limite de minutos deste workflow controla apenas cada execução. Consulte [Budgets and alerts](https://docs.github.com/en/billing/how-tos/set-up-budgets).

### Recursos do ícone da build 58

O PNG mestre aprovado está em `assets/brand/nix-app-icon.png`. As duas edições usam `apps/nsh/native/android/icons/`. Para regenerar apenas os derivados, use Python com Pillow e execute `python3 scripts/release/generate-android-icons.py`. Os arquivos gerados são versionados e o empacotador utiliza esses arquivos diretamente. Confira o manifesto com `aapt2 dump xmltree` e a camada monocromática nos recursos a partir da API 33.
