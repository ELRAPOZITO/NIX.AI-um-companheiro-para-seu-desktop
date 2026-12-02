# Próximos passos do NIX

A referência de desenvolvimento é o NIX Teste 1.18.1, build 26, ARM64. O [contexto da migração](CONTEXT.md) registra as fontes e o [histórico](CHANGELOG.md) descreve o que já foi entregue.

## Movimentos dos olhos na versão 1.18.1

- [x] Variar as reações dos dois olhos ao toque com orientação para o lado tocado, recuo, piscada de reconhecimento e segunda olhada.
- [x] Usar pausas e ritmos próprios para concentração, descoberta e repouso, com variações sem repetição consecutiva.
- [x] Executar as animações localmente e aceitar do Gemini Live a intenção de uma expressão durante a conversa.
- [ ] Conferir no aparelho a transição entre as reações locais e as expressões solicitadas pelo Gemini Live.

## 1. Validar Google Home em um aparelho

- [ ] Instalar a variante que contém as Home APIs 1.12. Conferir o pacote de teste e sua assinatura no cadastro OAuth Android e usar uma conta habilitada para testar a integração.
- [ ] Abrir **Configurações → Conta → Google Home**, conceder acesso à casa escolhida e conferir se a TV, a lâmpada e seus cômodos aparecem na lista do NIX.
- [ ] Reabrir o app, atualizar a listagem e verificar os estados de consentimento cancelado, casa sem dispositivos compartilhados e troca da casa autorizada. Registrar em [progress.md](progress.md) o comportamento observado.
- [ ] Tratar o acesso como verificado após o consentimento e a descoberta real. O APK empacotado e a atividade de consentimento confirmam apenas a presença do SDK.

Veja [Google Home no NIX](docs/google-home-android.md).

## 2. Ligar e desligar a lâmpada

- [ ] Usar a capacidade liga/desliga exposta pela Home API para a lâmpada descoberta. Identificar cada alvo pelos dados do SDK e usar nome e cômodo na interface.
- [ ] Incluir um controle manual no painel Casa. Validar o comando, a leitura do estado retornado pelo serviço e o estado exibido quando a lâmpada está offline ou sem permissão.
- [ ] Ligar a ação ao fluxo de voz e ao Gemini, usando a casa que o usuário autorizou. Quando houver mais de uma lâmpada compatível, pedir que o usuário indique qual delas quer controlar. Relatar o resultado devolvido pelo serviço.
- [ ] Avaliar separadamente as ações da TV que a Home API realmente expõe para o modelo encontrado.
- [ ] Exercitar a navegação e os fluxos Xiaomi Home e Home Assistant após integrar o novo controle.

## 3. Validar o companheiro no Galaxy S23 Ultra

- [ ] Conferir em paisagem a abertura, a ativação por **Nix**, as interrupções durante Gemini Live e as reações ao toque e à inclinação.
- [ ] Testar selfie, câmera traseira e álbum, além da prancheta com S Pen físico, borracha e análise do desenho usando a conta configurada.
- [ ] Conferir os temas claro e escuro, a busca de Configurações e o retorno entre páginas, com atenção aos recortes da tela.
- [ ] Exercitar o ciclo completo de salvar e restaurar preferências na Conta Google e registrar os resultados junto aos testes físicos já feitos no Moto G84.

## 4. Manter as atualizações reproduzíveis

- [ ] Registrar a revisão do código, o identificador, o build, a ABI e a assinatura de cada APK entregue. Manter os pacotes de teste e padrão atualizáveis dentro das respectivas variantes.
- [ ] Validar em aparelho o download de um APK assinado pelo canal público, partindo de uma instalação compatível com código de versão inferior.
- [ ] Concluir a distribuição autorizada e a transferência CMS da chave original para o notebook. Veja [Distribuição Android](docs/releases-android.md).
- [ ] Tratar publicação na Play Store como distribuição própria, com o mecanismo de atualização da loja. Veja [Atualizações Android](docs/android-updates.md).

## Ideias discutidas

- Avaliar uma prévia visual editável para cores, fontes e hierarquia dos Ajustes. Hoje a interface NSH é mantida no código e no tema.
- Exercitar mais combinações entre gestos na câmera, personalidade, olhar e sons curtos em aparelho físico. Registrar as reações que podem ser feitas localmente.
