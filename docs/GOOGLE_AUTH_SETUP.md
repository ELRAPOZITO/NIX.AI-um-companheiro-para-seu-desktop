# Guia Técnico — Configuração do Login Google (Firebase / Google Cloud OAuth) para Distribuição Pública no GitHub

Este guia descreve exatamente o que o mantenedor precisa configurar no **Firebase Console** e no **Google Cloud Console** para que o login com Google (*Android Credential Manager · Sign in with Google*) funcione para todos os usuários que baixarem os APKs **NIX.AI NPU** e **NIX.AI Universal** pelo GitHub.

> **Segurança:** nunca faça commit de `google-services.json`, keystores (`.jks`, `.p12`, `.keystore`), senhas, OAuth Client Secrets ou contas de serviço no GitHub.

---

## 1. Arquitetura de Autenticação Compartilhada

Ambas as edições utilizam o mesmo projeto Firebase (`nix-desk`) e o mesmo **Web Client ID** (`client_type: 3`), porém o Android exige um **Cliente OAuth Android** separado para cada Package ID + impressão digital SHA-1 do certificado que assina o APK:

| Edição | Package ID | Tipo de distribuição |
| --- | --- | --- |
| **NIX.AI NPU** | `com.nixdesk.app.nora` | GitHub Releases (assinatura oficial de release, independente da Google Play Store) |
| **NIX.AI Universal** | `com.nixdesk.app.nora.universal` | GitHub Releases (assinatura oficial de release, independente da Google Play Store) |

---

## 2. Obter as Impressões Digitais SHA-1 e SHA-256 do Certificado Oficial de Release

Com o keystore oficial de produção armazenado **fora do repositório Git** (por exemplo, `$HOME/cofre-nix/nix-release.p12` ou `.jks`):

```bash
keytool -list -v -keystore /caminho/seguro/nix-release.p12 -alias nix-release
```

Ou diretamente a partir dos APKs assinados com a chave oficial:

```bash
apksigner verify --print-certs release/nix-npu/NIX-AI-1.18.23-NPU-arm64.apk
apksigner verify --print-certs release/nix-universal/NIX-AI-1.18.23-Universal-arm64.apk
```

Anote os valores públicos **SHA-1** e **SHA-256**. *(Se você também quiser testar em desenvolvimento com o keystore de debug local, cadastre o SHA-1 de debug como segundo fingerprint no mesmo app Android — e nunca distribua APKs assinados com debug.)*

---

## 3. Cadastrar as Duas Edições no Firebase Console

1. Acesse **Firebase Console → Projeto `nix-desk` → Configurações do projeto → Geral**:
   `https://console.firebase.google.com/project/nix-desk/settings/general`
2. Em **Seus aplicativos**, clique em **Adicionar app → Android** duas vezes (uma para cada edição):
   - **App 1 (NIX.AI NPU):**
     - Nome do pacote Android: `com.nixdesk.app.nora`
     - Apelido: `NIX.AI NPU`
     - Certificado de assinatura SHA-1: `<SHA-1 do keystore oficial de release>`
   - **App 2 (NIX.AI Universal):**
     - Nome do pacote Android: `com.nixdesk.app.nora.universal`
     - Apelido: `NIX.AI Universal`
     - Certificado de assinatura SHA-1: `<SHA-1 do keystore oficial de release>`
3. Em ambos os aplicativos recém-criados, clique em **Adicionar impressão digital** e adicione também:
   - O **SHA-256** do keystore oficial de release (e, opcionalmente para testes internos, o SHA-1/SHA-256 de debug).
4. Em **Authentication → Sign-in method** (`https://console.firebase.google.com/project/nix-desk/authentication/providers`), confirme que **Google** está **Ativado** e que o **Web SDK configuration / Web client ID** existe.
5. Volte em **Configurações do projeto → Geral** e clique em **Fazer download de `google-services.json`**.
   - Salve esse arquivo localmente (fora do Git) em `apps/nsh/google-services.json` ou informe seu caminho em `NIX_GOOGLE_SERVICES_JSON`.
   - O arquivo baixado conterá os dois aplicativos (`com.nixdesk.app.nora` e `com.nixdesk.app.nora.universal`), os respectivos clientes OAuth Android (`client_type: 1`) e o Web Client ID compartilhado (`client_type: 3`).

---

## 4. Configurar a Tela de Consentimento OAuth para Uso Público

1. Acesse **Google Cloud Console → Google Auth Platform → Público-alvo (Audience)** do projeto `nix-desk`:
   `https://console.cloud.google.com/auth/audience?project=nix-desk`
2. Verifique em **Branding / Tela de consentimento OAuth**:
   - **Nome público do aplicativo:** `NIX.AI`
   - **E-mail de suporte ao usuário:** e-mail oficial de suporte do mantenedor
   - **Link da Política de Privacidade:** `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/blob/main/PRIVACY.md`
   - **Link da Página inicial:** `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop`
3. Verifique em **Escopos (Data Access)**:
   - Mantenha apenas escopos básicos não sensíveis: `openid`, `email`, `profile`.
   - **Não** adicione escopos restritos (Gmail, Drive, Fotos, Agenda) para evitar exigência de auditoria de segurança restrita e respeitar a privacidade local-first do NIX.
4. Em **Público-alvo (Publishing Status)**:
   - Se o projeto ainda estiver em **Testando (Testing)**, apenas contas listadas em *Usuários de teste* conseguirão fazer login!
   - Para liberar o login para futuros usuários públicos do GitHub, altere o tipo para **Externo (External)** e clique em **Publicar aplicativo (Publish App / Em produção)**.
5. Verifique em **APIs e Serviços → Credenciais** (`https://console.cloud.google.com/apis/credentials?project=nix-desk`):
   - Confirme que existem os **Clientes OAuth 2.0 Android** correspondentes a `com.nixdesk.app.nora` e `com.nixdesk.app.nora.universal` com o SHA-1 oficial e o **Cliente Web** compartilhado.

---

## 5. Validar Localmente e Recompilar com Assinatura Oficial

Antes de publicar no GitHub, rode o validador automático:

```bash
./scripts/release/check-google-auth.sh \
  --google-services /caminho/seguro/google-services.json \
  --apk-npu release/nix-npu/NIX-AI-1.18.23-NPU-arm64.apk \
  --apk-universal release/nix-universal/NIX-AI-1.18.23-Universal-arm64.apk
```

O comando deve finalizar com **`GOOGLE_AUTH_PRODUCTION_READY=1`** (ambos os pacotes registrados no `google-services.json`, ambos os APKs assinados com o certificado oficial de release — não debug — e SHA-1 compatível).

Para recompilar e assinar ambas as edições com as credenciais oficiais (fora do Git):

```bash
export NIX_GOOGLE_SERVICES_JSON="/caminho/seguro/google-services.json"
export NIX_KEYSTORE_PATH="/caminho/seguro/nix-release.p12"
./scripts/release/build-npu.sh --out ./release/nix-npu --version 1.18.23 --build 53
./scripts/release/build-universal.sh --out ./release/nix-universal --version 1.18.23 --build 53
```
