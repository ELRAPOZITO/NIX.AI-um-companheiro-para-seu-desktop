# Distribuição Android do NIX

A edição pública do código oferece testes e compilação ARM64 de depuração pelo [GitHub Actions](../.github/workflows/android.yml). O workflow roda em mudanças de código na branch principal e também pode ser executado manualmente para as variantes NIX e NIX Teste.

## Baixar e atualizar

- [NIX.AI 1.18.4, build 29, com APK e fonte correspondente](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/tag/v1.18.4)
- [Manifesto usado pelo atualizador](https://raw.githubusercontent.com/ELRAPOZITO/NIX-Android-Releases/main/android-updates.json)
- [Como funciona a atualização Android](android-updates.md)

A atualização de uma instalação existente exige o mesmo identificador de pacote, o mesmo certificado de assinatura e um código de versão maior. A versão NIX Teste usa o identificador `com.nixdesk.app.teste` e a ABI `arm64-v8a`. O certificado SHA-256 usado nas versões distribuídas do NIX Teste é `71238ad03550bc2f4d024487e988613ed6b272190bbca64f533655020848e467`.

## Entrega assinada pela equipe

Os fluxos de [candidato](../.github/maintainer-workflows/android-candidate.yml) e [distribuição](../.github/maintainer-workflows/android-publish.yml) são mantidos aqui como referência. A equipe executa os fluxos no repositório privado sob sua administração. A chave de assinatura, a configuração Firebase de distribuição e o token do canal ficam em GitHub Secrets no repositório privado.

1. Na cópia privada, busque a revisão aprovada deste repositório público e mescle-a na branch `main` de assinatura. Confira a versão, o código Android e eventuais conflitos antes de enviar.
2. Execute **Candidato Android NIX** na revisão privada que contém o código aprovado. Verifique o APK e registre o SHA-256 do arquivo.
3. Execute **Distribuição Android NIX** com a publicação desmarcada. Após validar a assinatura, o pacote e a fonte, publique pelo fluxo de distribuição com a tag `v<versão>-teste` e a aprovação aplicável.
4. No repositório principal, execute [Publicar APK no repositório principal](../.github/workflows/android-public-mirror.yml). Informe a versão, o commit público correspondente e o SHA-256 do APK. O workflow confere o manifesto, publica o mesmo APK e inclui o link para o código-fonte correspondente.

O canal verifica os arquivos publicados antes de atualizar o índice usado pelo app. O pacote de fonte de cada release contém a revisão de compilação, o overlay da variante e as licenças.

### Trazer uma revisão aprovada para assinatura

Na cópia privada, configure o remoto `codigo-publico` uma vez. Busque a `main` pública e confira a revisão antes de mesclar. Envie a mesclagem somente ao remoto do repositório privado.

```sh
git remote add codigo-publico https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop.git
git fetch --no-tags codigo-publico main
git log --oneline HEAD..FETCH_HEAD
git merge --no-ff <commit-publico-aprovado>
```

## Compilação independente

Siga os requisitos de ferramentas do [SETUP.md](../SETUP.md). O manifesto do pacote de fonte de cada release usa o identificador da variante publicada. Para restaurar uma chave de assinatura mantida pela equipe, use o procedimento privado e criptografado descrito em [Configuração e compilação](../SETUP.md).
