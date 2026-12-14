# Política de Privacidade — Nix Amber BETA (Microsoft Store Edition)

**Última atualização:** 14 de dezembro de 2026  
**Publicador:** NIX LABS  
**Aplicativo:** Nix Amber BETA (`NIXLABS.NixAmberBETA`, PFN `NIXLABS.NixAmberBETA_cetxg9466d9ej`, incluindo o módulo integrado NIX Code)  
**URL pública oficial (GitHub Pages):** https://elrapozito.github.io/nix-ai-website/privacy-policy.html

---

## 1. Compromisso Local-First
O **Nix Amber BETA** é desenvolvido pela **NIX LABS** com arquitetura **local-first** sob a licença **GNU GPL-3.0**. O aplicativo funciona imediatamente offline com sua **Micro-IA facial embutida** e, após o download opcional de modelos `.gguf` escolhidos por você, executa toda a inferência localmente no seu computador utilizando os motores `llama.cpp` (CPU e GPU Vulkan) pré-empacotados em modo somente-leitura.

## 2. Dados que NÃO coletamos
A **NIX LABS** **não** coleta, **não** armazena em servidores próprios, **não** vende e **não** compartilha com terceiros:
- Conteúdo de conversas, prompts ou respostas locais;
- Arquivos do seu computador ou códigos-fonte abertos no NIX Code;
- Telemetria comportamental, métricas ocultas ou identificadores de publicidade;
- Áudio de microfone, vídeo de câmera, dados biométricos, localização ou dados financeiros *(esta edição BETA para Windows não acessa microfone nem câmera)*.

## 3. Dados armazenados localmente no seu dispositivo
Todos os dados do usuário ficam exclusivamente no perfil local da sua conta do Windows (fora do diretório somente-leitura da instalação MSIX), sendo preservados nas atualizações da Microsoft Store e removidos em uma desinstalação limpa:
- Configurações e preferências visuais (paleta NIX Amber / NIX AI, Ambient Glow, tamanho do rosto e movimento reduzido);
- Histórico de conversas e memórias locais de projetos (NIX Code);
- Modelos de IA `.gguf` baixados mediante sua ação explícita (com opção de remoção direta nas configurações);
- Chaves de API opcionais (caso configuradas por você), armazenadas localmente com proteção criptográfica do Windows (**DPAPI**).

## 4. Conexões de rede opcionais e consentimento explícito
O Nix Amber BETA não exige conta/login e só acessa a internet nas situações abaixo, sempre iniciadas ou autorizadas pelo usuário:
1. **Download de modelos `.gguf` (Hugging Face):** somente quando você clica para baixar um modelo recomendado (com tamanho informado previamente e verificação de integridade SHA-256). Nenhum binário executável é baixado em tempo de execução.
2. **Provedores de IA em nuvem opcionais (Google AI Studio / Gemini ou endpoint NIX Cloud configurado pelo usuário):** desativados por padrão. Só enviam mensagens se você cadastrar sua própria credencial/convite e selecionar o provedor explicitamente, passando a ser regidos pela política de privacidade do respectivo provedor.
3. **Pesquisa na Wikipédia (no NIX Code):** desativada por padrão e executada apenas mediante aprovação explícita.

## 5. Acesso a arquivos, terminal, PowerShell e WSL (NIX Code)
No módulo integrado **NIX Code** (*Arquivo → Abrir NIX Code*), o acesso a arquivos, Git, PowerShell e WSL é limitado às pastas autorizadas por você e controlado por perfis de permissão granulares (Somente leitura, Assistido, Autônomo no workspace ou Avançado). Nenhum arquivo do workspace é transmitido pela internet sem sua autorização expressa.

## 6. Segurança e código aberto (GNU GPL-3.0)
Nenhuma chave de API, token ou credencial privada é embutida no pacote MSIX. O código-fonte correspondente está publicado sob a licença **GNU GPL-3.0** em:  
https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/tree/feature/microsoft-store-edition

## 7. Contato e suporte
Dúvidas sobre privacidade ou solicitações de suporte podem ser abertas em:  
https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues
