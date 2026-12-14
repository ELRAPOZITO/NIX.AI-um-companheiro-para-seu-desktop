# Política de Privacidade — Nix Amber BETA (Microsoft Store Edition)

**Última atualização:** 14 de dezembro de 2026  
**Publicador:** NIX LABS  
**Aplicativo:** Nix Amber BETA (`NIXLABS.NixAmberBETA`, incluindo o módulo integrado NIX Code)

---

## 1. Compromisso Local-First
O **Nix Amber BETA** é desenvolvido pela **NIX LABS** com arquitetura **local-first**. O aplicativo funciona offline com sua Micro-IA facial embutida e, após o download opcional de modelos GGUF escolhidos por você, executa toda a inferência de inteligência artificial localmente no seu computador (CPU ou GPU Vulkan), sem enviar suas conversas, arquivos ou histórico para servidores externos.

## 2. Dados que NÃO coletamos
A **NIX LABS** **não** coleta, **não** armazena em servidores próprios, **não** vende e **não** compartilha com terceiros:
- Conteúdo de conversas, prompts ou respostas locais;
- Arquivos do seu computador ou códigos-fonte abertos no NIX Code;
- Telemetria comportamental, dados analíticos ocultos ou identificadores de publicidade;
- Dados biométricos, localização ou dados financeiros.

## 3. Dados armazenados localmente no seu dispositivo
Todos os dados do usuário ficam exclusivamente no perfil local da sua conta do Windows (fora do diretório somente-leitura da instalação MSIX):
- Configurações e preferências visuais (paleta, Ambient Glow, movimento reduzido);
- Histórico de conversas e memórias locais de projetos (NIX Code);
- Modelos de IA `.gguf` baixados mediante sua ação explícita;
- Chaves de API opcionais (caso configuradas por você), armazenadas localmente com proteção criptográfica do Windows (**DPAPI**).

Você pode excluir modelos GGUF diretamente nas configurações do aplicativo ou remover todos os dados locais desinstalando o aplicativo pelo Windows.

## 4. Conexões de rede opcionais e consentimento explícito
O Nix Amber BETA só acessa a internet nas situações abaixo, sempre iniciadas ou autorizadas pelo usuário:
1. **Download de modelos GGUF (Hugging Face):** somente quando você escolhe baixar um modelo recomendado (com tamanho informado previamente e verificação SHA-256).
2. **Provedores de IA em nuvem opcionais (ex.: Google AI Studio / Gemini ou endpoint NIX Cloud configurado pelo usuário):** desativados por padrão. Só enviam mensagens se você cadastrar sua própria credencial/convite e selecionar o provedor explicitamente, passando a ser regidos pela política de privacidade do respectivo provedor.
3. **Pesquisa na Wikipédia (no NIX Code):** desativada por padrão e executada apenas mediante aprovação explícita.

## 5. Acesso a arquivos, terminal e WSL (NIX Code)
No módulo integrado **NIX Code**, o acesso a arquivos, Git, PowerShell e WSL é limitado às pastas autorizadas por você e controlado por perfis de permissão granulares (Somente leitura, Assistido, Autônomo no workspace ou Avançado). Nenhum arquivo do workspace é transmitido pela internet sem sua autorização expressa.

## 6. Segurança e código aberto (GNU GPL-3.0)
O Nix Amber BETA é software livre distribuído sob a licença **GNU GPL-3.0**, com código-fonte correspondente disponibilizado para auditoria pública. Nenhuma chave de API, token ou credencial privada é embutida no pacote MSIX.

## 7. Contato e suporte
Dúvidas sobre privacidade ou solicitações de suporte podem ser abertas no repositório público oficial:  
https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues
