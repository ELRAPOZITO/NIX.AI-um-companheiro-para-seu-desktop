# Nix Amber BETA — Ficha Oficial da Microsoft Store (Português do Brasil — pt-BR)

> **Publicador:** NIX LABS · **Identidade:** `NIXLABS.NixAmberBETA` · **PFN:** `NIXLABS.NixAmberBETA_cetxg9466d9ej`  
> **Canal:** Microsoft Store Edition (MSIX x64 · `1.0.0.0`) · **Preço:** Gratuito (R$ 0) · **Licença:** GNU GPL-3.0

---

## Nome do aplicativo
**Nix Amber BETA**

## Descrição curta (até 200 caracteres)
Assistente de IA local-first para Windows com rosto orgânico animado, Micro-IA facial embutida, recomendador GGUF por hardware (CPU/Vulkan) e ferramentas de programação NIX Code.

## Descrição completa
**Nix Amber BETA** (por **NIX LABS**) é um assistente de inteligência artificial local-first e de código aberto (GNU GPL-3.0) para Windows 10 e Windows 11, desenvolvido para oferecer privacidade, controle transparente e resposta fluida diretamente no seu computador.

Com o seu rosto orgânico animado — preservando integralmente a identidade visual com delineado feminino, Ambient Glow e animações kawaii — a Nix Amber BETA ganha vida desde o primeiro segundo graças à **Micro-IA facial embutida**, que reage localmente às suas interações sem precisar baixar nada.

Quando você quiser conversar com modelos de linguagem completos totalmente offline, o **Recomendador de Hardware GGUF** identifica automaticamente seu processador, memória RAM, armazenamento e placa de vídeo (incluindo aceleração Vulkan), sugere o modelo GGUF ideal para a sua máquina e realiza o download verificado (SHA-256) apenas com a sua autorização explícita. Os runtimes `llama.cpp` (CPU e Vulkan) já vêm incluídos em modo somente-leitura dentro do pacote.

Precisa programar? Pelo menu **Arquivo → Abrir NIX Code (Workspace & Terminal)** você acessa o ambiente de programação local-first com editor UTF-8, diffs com desfazer seguro, integração com Git, PowerShell, WSL e permissões granulares por pasta autorizada.

### Privacidade em primeiro lugar
- Funciona **100% offline** com a Micro-IA facial embutida e após baixar qualquer modelo GGUF local.
- Nenhuma conta obrigatória, nenhuma telemetria oculta e nenhum anúncio.
- Conexões externas opcionais (como Google AI Studio / Gemini ou pesquisa na Wikipédia) ficam desativadas por padrão e só são usadas quando você escolhe e autoriza explicitamente.
- Chaves de API opcionais são armazenadas localmente com proteção criptográfica do Windows (DPAPI) — nunca embutidas no pacote.
- Software livre sob licença **GNU GPL-3.0**, com código-fonte correspondente publicado no GitHub.

## Lista de funcionalidades (Product Features)
- **IA 100% local (GGUF / llama.cpp)** com aceleração automática por **GPU Vulkan** e fallback **CPU x64**, pré-empacotados em modo somente-leitura no MSIX.
- **Recomendador automático de modelos por hardware**: analisa CPU, RAM, disco e VRAM da GPU para sugerir modelos GGUF ideais, com tamanho informado antes do download, verificação SHA-256 e remoção direta pela interface.
- **Micro-IA facial embutida (zero download)**: controla 14 reações de expressão e cor do rosto instantaneamente desde a instalação.
- **Rosto Orgânico NIX Amber**: olhos expressivos com delineado feminino, Ambient Glow ajustável, modos **NIX Amber** e **NIX AI**, laboratório de expressões e suporte a movimento reduzido.
- **NIX Code integrado (Workspace & Terminal)**: acesso a pastas autorizadas, editor UTF-8 com preservação de BOM/CRLF, desfazer seguro, Git, PowerShell, WSL e 4 perfis de permissão (Somente leitura, Assistido, Autônomo no workspace e Avançado).
- **Memória persistente e histórico local**: configurações, histórico e modelos GGUF ficam fora do diretório de instalação e são preservados automaticamente nas atualizações pela Microsoft Store.
- **Atualizações gerenciadas exclusivamente pela Microsoft Store** e desinstalação limpa.

## Requisitos mínimos
- **Sistema operacional:** Windows 10 versão 2004 (Build 19041) ou superior / Windows 11 (64 bits — x64)
- **Arquitetura:** x64
- **Processador:** Processador x64 dual-core ou superior (SSE4.2 / AVX recomendado)
- **Memória RAM:** 8 GB de RAM
- **Armazenamento:** 1 GB livre para o aplicativo (+ 1 GB a 10 GB conforme os modelos GGUF baixados pelo usuário)
- **Placa de vídeo:** Compatível com DirectX 11 / gráficos integrados (execução em CPU)
- **Internet:** Opcional (apenas para download de modelos GGUF sob demanda ou provedores de nuvem opcionais)

## Requisitos recomendados
- **Sistema operacional:** Windows 11 (64 bits — x64)
- **Processador:** Processador x64 de 6 núcleos ou superior (ex.: AMD Ryzen 5 / Intel Core i5 ou superior)
- **Memória RAM:** 16 GB ou 32 GB de RAM
- **Placa de vídeo:** GPU dedicada compatível com **Vulkan** com **8 GB de VRAM ou mais** (ex.: AMD Radeon RX 5700 XT / NVIDIA RTX ou equivalente)
- **Armazenamento:** SSD NVMe com 15 GB ou mais livres

## Notas da versão (1.0.0.0 — Nix Amber BETA · Microsoft Store Edition)
- Primeira versão oficial **Nix Amber BETA** publicada pela **NIX LABS** no formato **MSIX x64** para a Microsoft Store.
- Camada **Windows Store Runtime** dedicada (`NIXLABS.NixAmberBETA_cetxg9466d9ej`), com armazenamento persistente em `LocalCache` preservado em atualizações e entrega exclusiva de updates pela Microsoft Store.
- Runtimes **llama.cpp b12992 (CPU e Vulkan)** embutidos em modo somente-leitura, sem download de executáveis em tempo de execução.
- Recomendador de modelos GGUF por hardware com aviso de tamanho, verificação SHA-256 e remoção direta nas configurações.
- Micro-IA facial embutida com 14 reações orgânicas, delineado feminino e Ambient Glow preservados.
- Acesso integrado ao **NIX Code** pelo menu **Arquivo → Abrir NIX Code (Workspace & Terminal)**.

## Links oficiais públicos (verificados sem autenticação)
- **Publicador:** NIX LABS
- **Categoria sugerida:** Produtividade / Ferramentas de desenvolvedor
- **Preço:** Gratuito
- **Política de Privacidade (GitHub Pages — HTTPS público):** https://elrapozito.github.io/nix-ai-website/privacy-policy.html
- **Código-Fonte Correspondente (GNU GPL-3.0):** https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/tree/feature/microsoft-store-edition
- **Suporte / Issues:** https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues

## Notas para a equipe de certificação (Partner Center — versão PT-BR)
*(No campo "Notes for certification" do Partner Center recomenda-se colar a versão em inglês contida em `store-listing-en-US.md`.)*

> **Justificativa técnica de `runFullTrust`, motores locais de IA, PowerShell e WSL (`NIXLABS.NixAmberBETA`):**
> 1. **Aplicativo desktop de IA local-first e desenvolvimento (`runFullTrust`):** o Nix Amber BETA (NIX LABS) requer `runFullTrust` porque coordena processos filhos locais essenciais: (a) a ponte local `NIX.ChatBridge.exe`, (b) o servidor de inferência local `llama-server.exe` embutido no pacote, (c) o módulo de programação integrado `NIX Code.exe`, e (d) proteção de chaves de API opcionais via Windows DPAPI.
> 2. **Motores locais de IA sem download de executáveis:** os runtimes `llama.cpp b12992` (CPU em `runtimes\llama-cpu\` e GPU Vulkan em `runtimes\llama-vulkan\`) estão pré-empacotados em modo somente-leitura dentro do MSIX. Nenhum binário executável é baixado em tempo de execução. Apenas arquivos de dados de pesos de modelos (`.gguf`, não executáveis) são baixados sob demanda mediante clique explícito do usuário, com aviso prévio de tamanho e verificação SHA-256.
> 3. **PowerShell e WSL sob aprovação explícita (NIX Code):** o módulo `NIX Code.exe` (acessível em *Arquivo → Abrir NIX Code*) é uma ferramenta de desenvolvimento para pastas autorizadas pelo usuário. Ele pode invocar `powershell.exe`, `git.exe` e `wsl.exe` exclusivamente quando o usuário abre um workspace e autoriza a ação segundo o perfil de permissão selecionado (o padrão seguro exige aprovação antes de comandos ou edições). Nenhum comando é executado automaticamente na inicialização.
> 4. **Conformidade com atualizações e testes sem login:** na edição Microsoft Store, atualizadores externos ficam desativados (`UpdatesManagedByStore=true`). O aplicativo inicia imediatamente sem login, sem chave de API e funciona offline com a Micro-IA facial embutida.
