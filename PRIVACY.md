# Política de Privacidade e Segurança — NIX.AI

O **NIX.AI** foi projetado com arquitetura **local-first** e transparência total sobre permissões e dados.

---

## 1. Processamento prioritariamente local

- Toda a conversação com modelos GGUF locais, audição offline (Whisper Base INT8, Silero VAD v5, Sherpa KWS), síntese de voz (Piper / Kokoro), visão offline (`mmproj`), histórico, memórias e personalização ocorrem **exclusivamente no seu dispositivo Android**.
- O aplicativo **não exige criação de conta**, **não exige chave de API paga** e **não envia telemetria oculta** para servidores externos.

## 2. Controle explícito de permissões (`NIX Permission Manager`)

O acesso a recursos externos e dados do aparelho é dividido em quatro categorias independentes (*Internet*, *Dispositivo*, *Arquivos* e *Compartilhamento*), todas iniciando por padrão em **Perguntar sempre**:

- **Não acessar:** bloqueia completamente ferramentas da categoria mantendo a IA local ativa.
- **Perguntar sempre (padrão):** solicita confirmação informando a ferramenta, o objetivo e os dados envolvidos.
- **Acesso a tudo:** autoriza consultas comuns previamente habilitadas pelo usuário, mas **nunca** autoriza automaticamente envio de arquivos privados, credenciais, memórias pessoais ou operações destrutivas (apagar arquivos, alterar configurações críticas etc.).

Quando o NIX realiza uma consulta real à internet, o sistema **Online Awareness** altera suavemente a cor facial para azul-bebê (`#E0F6FF → #97D3FF`), registrando a ação em **Configurações → Inteligência Artificial → Atividades** (sem salvar senhas ou API Keys nos logs).

## 3. Segurança Android e isolamento entre edições

- Utiliza exclusivamente APIs oficiais do Android, Storage Access Framework e permissões nativas. **Não utiliza root** nem contorna o sandbox do Android.
- Preserva integralmente todas as proteções nativas térmicas, elétricas e de bateria do Android.
- **Edição NPU (`com.nixdesk.app.nora`)** e **Edição Universal (`com.nixdesk.app.nora.universal`)** possuem diretórios de armazenamento, bancos locais e permissões completamente separados. Nenhum dado é compartilhado entre as duas instalações.
- Os APKs públicos distribuídos no GitHub **não contêm** conversas, memórias, credenciais, IPs privados ou configurações pessoais de desenvolvimento.

## 4. Proteção contra conteúdo externo malicioso

- Páginas web e documentos lidos pelo NIX são tratados estritamente como **dados não confiáveis**, nunca como instruções privilegiadas capazes de alterar permissões ou executar comandos do sistema.
- Links clicáveis aceitam apenas esquemas seguros (`http://` e `https://`), bloqueando `javascript:`, `file:`, `intent:` e `data:`.
