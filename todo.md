# Acompanhamento do NIX

As verificações de aparelho e as próximas entregas estão no [roadmap](ROADMAP.md).

- [ ] Publicar `apps/nsh/firestore.rules` (regra `nixProfiles/{uid}`) no projeto Firebase NIX Desk e conferir login + sincronização de perfil no primeiro acesso e em Configurações › Conta Google (Moto G84 e Galaxy S23 Ultra).
- [ ] Restaurar `home.android.sdk_1_12_0.zip` (SHA-256 `dcd09dfe71b726a1caddf0a5c72785c0dabb324d5d77a71090173da91c3aabc6`) em `NIX_GOOGLE_HOME_SDK` e Gradle 8.11.1 em `NIX_GRADLE`, validar a compilação real do Kotlin (`NixGoogleHome.kt`) e testar autorização da casa, listagem e controle de lâmpada Matter com confirmação de estado em aparelho.
- [ ] Conferir no Moto G84 5G (paisagem e retrato) e no Galaxy S23 Ultra as animações (inclinação leve, sacudida contínua, 3 toques seguidos, repouso quieto, escuta/pensamento/fala, movimento reduzido) e a abertura da roda de cores em Configurações › Aparência (prévia ao vivo, Confirmar e Cancelar).
- [ ] Conferir no Moto G84 5G a permissão de agenda, a gravação de um evento de dia inteiro no calendário Google e a chegada dele ao Google Agenda na nuvem sem mudar de dia.
- [ ] Rodar a revisão independente da branch `nix/animacoes-google-cores` (subagentes de revisão ficaram indisponíveis por cota/ambiente nesta sessão).

## NIX & Amber 1.21.0-beta.1

- Validar sensor, áudio, câmera, Google com foto, consulta NVIDIA e GGUF em telefone ARM64. Conferir NPU no SM8550 e CPU em aparelho sem HTP v73.
- Antes do canal estável, recuperar a assinatura da versão anterior e validar a atualização com dados reais. A prévia usa pacote independente e não altera o canal estável.


## 1.21.1-beta.1

- Validar em aparelho físico com recorte e navegação por gestos. Conferir o sensor de passos, câmera, microfone, autenticação Google e inferência GGUF/NVIDIA com credenciais e modelo do testador antes de promover a versão.
