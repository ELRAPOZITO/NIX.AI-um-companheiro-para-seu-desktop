# LOOI 2.10.0 e NIX de mesa

O XAPK enviado, `LOOI_2.10.0_APKPure.xapk`, identifica o app `com.TangibleFuture.looiRobot`, versão 2.10.0, build 59. O inventário combina o manifesto, os módulos Android, os guias e os dados de interação do próprio pacote com a documentação pública do LOOI. A análise foi feita com o app fechado. A disponibilidade de ações específicas pode variar conforme a conta, o plano, a versão do firmware e a base conectada.

## Recursos do aplicativo

| Função | O que aparece no LOOI | Equivalente para o NIX no Moto G84 |
| --- | --- | --- |
| Rosto e personalidade | Rosto animado, mudanças de expressão e de estilo, reações selecionadas conforme o evento e preferências de interação. | Perfis de personalidade, expressões e sons próprios do NIX já disponíveis. Mais estilos e personalização visual podem ser adicionados. |
| Interações espontâneas | Repertório de cenas e reações com estados de espera, áudio, toque, visão, movimento e bateria. | Cenas de borboleta, pingue-pongue e procura já existentes. Eventos do telefone podem acionar novas cenas. |
| Ativação e conversa | Reconhecimento de voz, fala, detecção de início de fala, cancelamento de eco e conversa em tempo real. | Ativação por «Nix», sons de resposta e Gemini Live. Esses recursos já existem no NIX. |
| Selfies e álbum | Captura de foto, abertura de fotos individuais e recursos de composição. | Captura frontal e traseira móvel já disponível. O NIX 1.3.0 acrescenta álbum local com até seis fotos recentes, navegação e exclusão. A foto anterior é importada. |
| Visão e gestos | Modelos e guias para rosto, mãos, objetos e gestos. A descrição pública também menciona reconhecimento de texto e de objetos. | Sessão de gestos com Gemini já disponível. Detecção local, enquadramento e leitura de texto são adaptações possíveis. O controle de posição fica restrito ao rosto virtual. |
| Memória e pessoas | Telas dedicadas a memória, pessoas e ao perfil do dono. A documentação descreve memória em conversas e dados vinculados à conta. | O NIX 1.3.0 acrescenta uma nota editável no aparelho. O envio ao Gemini Live é opcional e começa em uma nova conversa. Perfis de pessoas e aprendizado automático ficam pendentes. |
| Sonhos | Tela própria com conteúdos que o produto chama de sonhos. | Pode virar uma sequência original de cenas de descanso, salva em um diário local. |
| Relógio e modo de espera | Tela e guia dedicados ao relógio, com troca de modos. | O NIX 1.3.0 mostra a hora do aparelho no rosto em espera e permite desativá-la nos ajustes. |
| Jogos | Central de jogos, com pacotes locais de salto, quebra-blocos e pingue-pongue. Parte das interações usa o movimento do robô. | O NIX 1.3.0 estreia Prisma, um jogo de reflexo por toque. Novos jogos podem usar toque, voz ou inclinação do celular. |
| Utilidades | A documentação mostra clima, lembretes e avisos. O pacote declara acesso a calendário, notificações, sensores e estado da bateria. | As tarefas do NIX já existem. Lembretes do Android, clima e reações à bateria podem ser adaptados como funções próprias. |
| Caixa de entrada e notificações | Tela de caixa de entrada, processamento e serviço de acesso a notificações. | Avisos do NIX podem usar notificações normais do Android. Acesso a notificações de outros apps seria uma função separada e optativa. |
| Conta, planos e suporte | Login, gerenciamento de senha, encerramento de sessão, planos pagos, suporte e envio de feedback. | O NIX usa chave do Google AI Studio para o Gemini. Login Google no NIX exige configurar o OAuth do aplicativo. Assinaturas do LOOI pertencem ao serviço original. |
| Iluminação e casa | O guia de iluminação descreve os efeitos da base. A integração com lâmpadas do Google Home segue sem confirmação. | O painel Casa do NIX tem um atalho para o Google Home. O controle direto da lâmpada exige integrar as Home APIs e autorizar os dispositivos da casa. |
| Base física e firmware | Pareamento, controle remoto, motores, movimentos e giros, sensores de borda e obstáculo, luzes da base, carga sem fio e atualização do acessório. | Dependem do acessório. As interações equivalentes de olhar, observar e brincar acontecem na tela do NIX. |

## Material observado

- O pacote contém 91 arquivos JSON no grupo de eventos, incluindo regras de decisão, instruções, comportamentos, interações emocionais, voz e composição de fotos.
- O grupo de recursos tem 945 arquivos, incluindo 627 animações, 247 sons e 71 imagens. As telas, gráficos, sons e regras usados pelo NIX vêm da implementação do próprio NIX.
- Manifesto e arquivos do pacote mostram a presença de recursos e telas. Os gatilhos de todas as interações, as respostas do servidor e o comportamento com a base exigem observar o produto em uso.
- A apresentação oficial descreve conversa, memória, personalidade, sonhos, visão, gestos, jogos e acessórios. [Página oficial do LOOI](https://looirobot.com/products/looi-robot)
- A ficha do app informa reconhecimento visual e voz em tempo real. A política do fabricante explica o papel da conta e dos serviços de voz e memória. [LOOI no Google Play](https://play.google.com/store/apps/details?id=com.TangibleFuture.looiRobot) · [Política de privacidade do LOOI](https://looirobot.com/pages/privacy-policy)
