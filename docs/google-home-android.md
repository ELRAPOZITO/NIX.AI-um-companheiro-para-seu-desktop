# Google Home no NIX

No Android, entre em **Configurações → Conta** com a conta usada no Google Home. Abra **Google Home** no perfil ou vá a **Conexões → Casa → Serviços → Google Home**. Na primeira conexão, o Google pede que você escolha e autorize a casa. Depois disso, o NIX consulta os dispositivos que o Google compartilhou com o aplicativo e mostra seus nomes e cômodos. A consulta é feita pelo SDK nativo com a conta ativa no NIX. [Fluxo de permissões](https://developers.home.google.com/apis/android/permissions)

Uma compilação com Google Home requer o [SDK Android das Home APIs](https://developers.home.google.com/apis/android/sdk), extraído para um repositório Maven local. Defina `NIX_GOOGLE_HOME_SDK` com o caminho desse repositório e `NIX_GRADLE` com o executável do Gradle 8.11.1, se ele estiver fora do `PATH`. Use o comando Android habitual de empacotamento do projeto. O Gradle vincula os recursos e a tela de autorização do SDK, mantendo o identificador, a versão e a assinatura escolhidos para o NIX.

Para testar uma integração ainda em desenvolvimento, registre o pacote Android e a impressão SHA‑1 da chave no OAuth. A conta precisa estar habilitada para testar a Home API e escolher sua casa no aparelho com os serviços Google ativos. A publicação das Home APIs exige o processo de registro e verificação do Google. [Configuração de OAuth](https://developers.home.google.com/apis/android/oauth)

## Aprovação de produção

1. No projeto correto do **Google Cloud Console → Google Auth Platform**, confira **Branding**, os domínios e os contatos. Para testes, confirme os usuários autorizados em **Audience → Test users**.
2. Em **Clients**, confira o cliente Android da variante a distribuir. Para NIX Teste, use `com.nixdesk.app.teste` e o SHA-1 do certificado original de assinatura. Valide em aparelho com os serviços do Google, a conta convidada e uma casa com os dispositivos esperados.
3. No **Verification Center**, conclua as verificações de OAuth e de marca aplicáveis ao projeto. Quando o **Google Home Developer Console** abrir o cadastro para este produto, registre o app e envie os tipos de dispositivos para aprovação antes de liberar integração em produção. A documentação oficial ainda indica que o cadastro não está disponível. [OAuth Android](https://developers.home.google.com/apis/android/oauth) · [Home APIs e aprovação](https://developers.home.google.com/apis/android/permissions)
4. Depois da aprovação, registre a referência em `NIX_GOOGLE_HOME_APPROVAL` no ambiente privado `nix-distribution`. Enquanto aguarda, use um candidato sem Home. Ele omite o SDK do APK, preserva a implementação na fonte e mantém o Firebase quando configurado.
