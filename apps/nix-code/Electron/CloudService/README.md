# Gemini pelo NIX

A prévia do NIX conversa com o Gemini 3.5 Flash-Lite por um Worker. O Google recebe as mensagens enviadas nesse modo e seu contexto recente. O Worker conserva contadores e registros de ativação, sem guardar o texto das conversas.

## Ativar no NIX

No seletor **Inteligência**, escolha **Gemini 3.5 Flash-Lite · NIX**. Na primeira vez, o NIX pede um convite individual. Depois da ativação, o Windows guarda a sessão criptografada no perfil. O convite vence após um dia e pode ativar um dispositivo. Uma nova tentativa no mesmo dispositivo recupera a ativação se a resposta tiver sido interrompida. A sessão dura 180 dias.

O modo com chave própria do Google e os modelos locais continuam disponíveis. As conversas mantêm o contexto separado por modo e provedor.

## Hospedagem e operação

O Worker usa Durable Objects com SQLite, disponível no Workers Free. Cadastre **GEMINI_API_KEY** de um projeto gratuito no painel da Cloudflare como **Secret**. Cadastre também **NIX_AUTH_SECRET**, um valor aleatório de 32 bytes em hexadecimal. A chave do Google e o segredo de assinatura ficam fora do aplicativo.

O script `emitir-convite.mjs` recebe o identificador estável da pessoa como argumento e o segredo de assinatura pela entrada padrão. Ele emite o convite pela saída padrão. Use um canal privado para entregar convites. Reutilize o identificador ao emitir novos convites para a mesma pessoa para que ela mantenha o mesmo limite. No Windows de desenvolvimento, o segredo de assinatura está no arquivo protegido por DPAPI em `%LOCALAPPDATA%/NIX Amber Cloud/invite-signing.dpapi`.

A configuração inicial permite 8 pedidos por pessoa e 20 no total por dia, com contadores diários no fuso do Pacífico. Há também limites por minuto e de tamanho das mensagens. Os pedidos que chegam à chamada do Google contam para a reserva local. Ao atingir a cota do NIX ou do Google, o aplicativo mostra a indisponibilidade até a renovação. O projeto da API Gemini deve permanecer na faixa gratuita.

## Compilação

Na pasta Electron, informe a URL pública do Worker na variável de ambiente `NIX_CLOUD_ORIGIN` e use o comando de build normal. O pacote incorpora somente a origem HTTPS. O script `Abrir-NIX-com-Gemini-Cloud.cmd` abre a entrega do ESTRELINHA em um perfil de avaliação separado.
