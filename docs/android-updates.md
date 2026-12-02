# Atualizações Android do NIX

Em **Configurações → Atualizações**, **Instalar APK** abre o seletor de arquivos do Android. O anel acompanha a cópia para a sessão de instalação. O instalador do Android valida o pacote e a assinatura e pede confirmação. O APK precisa corresponder ao aplicativo instalado. Para NIX Teste, use outro APK de `com.nixdesk.app.teste` assinado com a mesma chave.

**Buscar atualizações** consulta o índice HTTPS do [canal público do NIX](https://github.com/ELRAPOZITO/NIX-Android-Releases). Quando o índice anuncia um build mais recente da variante instalada, **Baixar atualização** baixa o APK do GitHub dentro do app. O app confere tamanho, SHA-256, pacote e código da versão. Depois, **Continuar instalação** abre a confirmação do Android, que também verifica a assinatura. O seletor de APK local continua disponível.

Instale manualmente a primeira compilação que traz esse recurso, assinada pela chave compatível com a instalação atual. O Moto G84 já recebeu o build 25, com o atualizador integrado. Nesse aparelho, a verificação do download pelo canal exige uma entrega assinada com código de versão maior do que 25.

O canal padrão pode ser substituído no build por `NIX_ANDROID_UPDATE_MANIFEST_URL`. Um índice legado HTTPS com apenas `version` e `versionCode` continua anunciando versões. A instalação via download exige os metadados abaixo e uma URL do repositório público do NIX.

```json
{
  "com.nixdesk.app.teste": {
    "versionCode": 24,
    "version": "1.18.0",
    "apkUrl": "https://github.com/ELRAPOZITO/NIX-Android-Releases/releases/download/v1.18.0-teste/NIX-Teste-1.18.0-arm64.apk",
    "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "size": 420000000
  }
}
```

Para uma distribuição pela Play Store, crie uma variante sem a instalação de APK e use o fluxo de atualização da loja, conforme a [política de permissões do Google Play](https://support.google.com/googleplay/android-developer/answer/12085295).
