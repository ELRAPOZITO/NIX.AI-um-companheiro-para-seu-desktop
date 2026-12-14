# Licenças e Avisos de Terceiros / Licenses & Third-Party Notices

## Licença Principal — GNU GPL-3.0
**NIX Amber** e **NIX Code** são softwares livres licenciados sob a **GNU General Public License v3.0 (GPL-3.0)**.
- Texto completo da licença: `LICENSE-GPL-3.0.txt` (nesta pasta e em `licenses/` dentro do pacote MSIX).
- Código-fonte correspondente: mantido no repositório oficial do projeto, preservando integralmente os termos da GPL-3.0 e permitindo redistribuição e auditoria pública.
- **Compatibilidade com a Microsoft Store:** A Microsoft Store permite aplicativos open source sob licença GPL-3.0 desde que os avisos legais completos sejam incluídos e o código-fonte correspondente seja disponibilizado (conforme os termos da GPL-3.0).

## Componentes e Bibliotecas de Terceiros Incluídos no Pacote MSIX
| Componente | Licença | Uso no Pacote MSIX |
|---|---|---|
| **llama.cpp** (`b12992`, CPU & Vulkan) | MIT License | Motor de inferência local GGUF pré-empacotado em `runtimes/` |
| **LLVM OpenMP** (`libomp.dll`) | Apache-2.0 with LLVM Exception (`LICENSE-LLVM-OpenMP`) | Paralelismo CPU do `llama.cpp` |
| **Electron** (`v45`) & **Chromium** | MIT / BSD-3-Clause (`ELECTRON-LICENSE`, `ELECTRON-LICENSES.chromium.html`) | Interface desktop da NIX Amber |
| **.NET 10 Runtime & WinForms** | MIT License (`DOTNET-LICENSE.txt`, `DOTNET-THIRD-PARTY-NOTICES.txt`) | Runtime self-contained do `NIX Code` e `NIX.ChatBridge` |
| **Microsoft.Web.WebView2** | Microsoft WebView2 SDK License | Renderização do Organic Face no `NIX Code` |
| **Markdig** | BSD-2-Clause | Renderização Markdown local no `NIX Code` |
| **Fredoka Font** | SIL Open Font License 1.1 (`OFL.txt`) | Tipografia da identidade visual NIX Amber |

## Modelos de Inteligência Artificial (Download Opcional Pós-Instalação)
Nenhum modelo `.gguf` é embutido no pacote MSIX. Os modelos recomendados pelo Hardware Advisor são baixados sob demanda mediante ação explícita do usuário a partir do Hugging Face:
- **Família Qwen3 (0.6B, 1.7B, 4B, 8B, 14B — quantizações GGUF oficiais/comunitárias):** Apache-2.0 License (Alibaba Qwen Team).

Todos os avisos originais de direitos autorais e licenças estão preservados integralmente na pasta `LICENSES/`.
