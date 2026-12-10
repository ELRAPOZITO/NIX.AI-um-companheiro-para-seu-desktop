# NIX.AI v1.20.0 — Organic & Kawaii Edition | Public Beta

A build 58 reúne o Feedback Center, a iluminação do rosto e os gestos Kawaii nas duas edições do NIX.AI para Android ARM64.

## Novidades

- **Feedback e suporte** em Configurações reúne relatos de bugs, sugestões, problemas conhecidos e compatibilidade comunitária. Os rascunhos ficam locais. Você pode revisar e remover dados técnicos antes de compartilhar.
- **Ambient Glow** acompanha o contorno dos olhos e da boca. Em **Aparência → Rosto e Física**, ajuste intensidade e alcance ou escolha um preset. O efeito diminui durante o sono e acompanha a paleta do estado online.
- **Organic Gesture System e Kawaii Expression Engine** animam braços, mãos, olhos e boca no mesmo motor do rosto. As reações incluem aceno, sinal de paz, joia, comemoração e timidez. O detector de movimento reduzido afeta os gestos e a fala mantém prioridade.
- **Cool Charm** combina piscadinha, mão em sinal de paz, óculos de lentes âmbar e estrelas. O **Kawaii Studio**, em **Aparência → Rosto e Física**, permite reproduzir, pausar, reiniciar e ajustar a velocidade das poses.
- **Novo ícone oficial** usa a arte aprovada de olhos dourados e fundo escuro. Ambas as edições incluem ícones adaptativos, redondos e temáticos para launchers compatíveis.

## Edições e instalação

| APK | Pacote Android | Quando escolher |
| --- | --- | --- |
| `NIX-AI-1.20.0-NPU-arm64.apk` | `com.nixdesk.app.nora` | Aparelhos ARM64 com Qualcomm Hexagon HTP v73 compatível, como o Galaxy S23 Ultra com Snapdragon 8 Gen 2 |
| `NIX-AI-1.20.0-Universal-arm64.apk` | `com.nixdesk.app.nora.universal` | Demais aparelhos Android ARM64 ou quando houver dúvida sobre a compatibilidade da NPU |

Para manter os dados, instale por cima da mesma edição que já está no celular. As duas edições usam pacotes separados e mantêm históricos e configurações independentes. Consulte as instruções de instalação e a matriz de compatibilidade nos anexos. Os hashes SHA-256 dos arquivos de distribuição estão em `SHA256SUMS.txt`.

## Validação e limitações

- As duas edições ARM64 compilaram. Passaram os 20 testes direcionados à integração visual, à preservação de funcionalidade e às duas edições, além dos testes dos plugins Android.
- A auditoria automatizada verificou o manifesto, os recursos de launcher, a integridade do APK, o alinhamento e a separação dos backends NPU e Universal.
- A suíte ampla registrou 261 aprovações e duas falhas já presentes na base, nas verificações do plugin Codex e do observador de desenvolvimento. As checagens de tipos do workspace e de `nsh check` apontam erros em arquivos herdados e sem alterações na build 58.
- A build 58 ainda aguarda validação física pelo desenvolvedor. A aparência do ícone temático depende do launcher e da paleta do sistema.

## English

Build 58 brings together the Feedback Center, facial Ambient Glow, Organic Gestures, Kawaii expressions and Studio, and the new launcher icon for both Android ARM64 editions. Choose **NPU** for a compatible Qualcomm Hexagon HTP v73 device or **Universal** for other ARM64 devices. Install over the same edition to keep its data. Both editions were built and checked with automated Android tooling. Physical validation of this build is pending.
