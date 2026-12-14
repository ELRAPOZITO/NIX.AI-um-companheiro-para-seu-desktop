# Nix Amber BETA — Official Microsoft Store Listing (English — en-US)

> **Publisher:** NIX LABS · **Identity:** `NIXLABS.NixAmberBETA` · **PFN:** `NIXLABS.NixAmberBETA_cetxg9466d9ej`  
> **Channel:** Microsoft Store Edition (MSIX x64 · `1.0.0.0`) · **Price:** Free ($0) · **License:** GNU GPL-3.0

---

## App Name
**Nix Amber BETA**

## Short Description (up to 200 characters)
Local-first AI companion for Windows with an animated organic face, built-in facial Micro-AI, hardware-aware GGUF model recommender (CPU/Vulkan), and NIX Code developer tools.

## Full Description
**Nix Amber BETA** (by **NIX LABS**) is a free, open-source (GNU GPL-3.0), local-first AI assistant for Windows 10 and Windows 11, designed for privacy, transparency, and smooth on-device execution.

Featuring its signature animated organic face — complete with its original visual identity, feminine eyeliner, Ambient Glow, and expressive animations — Nix Amber BETA comes alive immediately right after installation thanks to its **built-in zero-download facial Micro-AI**.

Whenever you want full offline conversations with local Large Language Models, the **Hardware-Aware GGUF Recommender** automatically detects your CPU, RAM, disk space, and GPU (including Vulkan acceleration), recommends the best GGUF models for your PC, and performs user-authorized, SHA-256-verified downloads. Both `llama.cpp` CPU and Vulkan runtimes are already pre-bundled read-only inside the package.

Need coding tools? Open **File → Open NIX Code (Workspace & Terminal)** to launch the integrated local-first developer environment with UTF-8 file editing, diff preview and safe undo, Git integration, PowerShell, WSL, and granular permission profiles.

### Privacy-First by Design
- Runs **100% offline** with the built-in facial Micro-AI and after downloading any local GGUF model.
- No mandatory account, no hidden telemetry, and no ads.
- Optional cloud integrations (such as Google AI Studio / Gemini or Wikipedia search) are disabled by default and activate only when you explicitly configure or approve them.
- Optional API keys are stored locally using Windows DPAPI encryption — never bundled in the package.
- Free and open-source software under **GNU GPL-3.0**, with corresponding source code published on GitHub.

## Product Features
- **100% Local AI (GGUF / llama.cpp)** with automatic **Vulkan GPU** acceleration and **x64 CPU** fallback bundled read-only inside the MSIX package.
- **Hardware-Aware GGUF Model Recommender**: inspects CPU, RAM, disk, and GPU VRAM to recommend optimal models, showing download size upfront, verifying SHA-256 integrity, and letting you remove local models anytime.
- **Built-in Zero-Download Facial Micro-AI**: drives 14 expressive color and animation reactions locally right out of the box.
- **Original NIX Amber Organic Face**: expressive eyes with feminine eyeliner, adjustable Ambient Glow, seamless **NIX Amber / NIX AI** modes, Expression Lab, and reduced-motion accessibility support.
- **Integrated NIX Code (Workspace & Terminal)**: authorized folder access, UTF-8 editor preserving BOM/CRLF, safe undo, Git, PowerShell, WSL, and four granular permission profiles (Read-only, Assisted, Autonomous in workspace, Advanced).
- **Persistent Memory & Local History**: user settings, chat history, and downloaded GGUF models are stored outside the read-only install directory and survive Microsoft Store updates.
- **Store-Managed Updates & Clean Uninstall**.

## Minimum System Requirements
- **OS:** Windows 10 version 2004 (Build 19041) or higher / Windows 11 (64-bit — x64)
- **Architecture:** x64
- **Processor:** Dual-core x64 CPU or better (SSE4.2 / AVX recommended)
- **Memory:** 8 GB RAM
- **Storage:** 1 GB free for app installation (+ 1 GB to 10 GB depending on user-selected GGUF models)
- **Graphics:** DirectX 11 compatible / integrated graphics (CPU inference)
- **Internet:** Optional (only required when downloading GGUF models on demand or using optional cloud APIs)

## Recommended System Requirements
- **OS:** Windows 11 (64-bit — x64)
- **Processor:** 6-core x64 CPU or better (e.g., AMD Ryzen 5 / Intel Core i5 or higher)
- **Memory:** 16 GB or 32 GB RAM
- **Graphics:** Dedicated **Vulkan-capable GPU with 8 GB+ VRAM** (e.g., AMD Radeon RX 5700 XT / NVIDIA RTX or equivalent)
- **Storage:** NVMe SSD with 15 GB+ free space

## Release Notes (1.0.0.0 — Nix Amber BETA · Microsoft Store Edition)
- First official **Nix Amber BETA** release by **NIX LABS** packaged as **MSIX x64** for the Microsoft Store.
- Dedicated **Windows Store Runtime** layer (`NIXLABS.NixAmberBETA_cetxg9466d9ej`) keeping user data and models persistent across Store updates and disabling external updaters.
- Pre-bundled read-only **llama.cpp b12992 (CPU + Vulkan)** runtimes — zero executable downloads at runtime.
- Hardware-aware GGUF model manager with upfront size disclosure, SHA-256 verification, and one-click local removal.
- Built-in facial Micro-AI with 14 animated reactions preserving the original NIX Amber visual identity.
- Integrated access to **NIX Code** via **File → Open NIX Code (Workspace & Terminal)**.

## Official Public Links (Verified Without Authentication)
- **Publisher:** NIX LABS
- **Suggested Category:** Productivity / Developer Tools
- **Price:** Free
- **Privacy Policy (GitHub Pages — Public HTTPS):** https://elrapozito.github.io/nix-ai-website/privacy-policy.html
- **Corresponding Source Code (GNU GPL-3.0):** https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/tree/feature/microsoft-store-edition
- **Support / Issues:** https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues

## Notes for Certification (Microsoft Partner Center — Copy & Paste)
Paste the exact text below into Partner Center's **Notes for certification** field:

> **Technical Justification for `runFullTrust`, Local AI Engines, PowerShell & WSL (`NIXLABS.NixAmberBETA`):**
>
> 1. **Why `runFullTrust` is required:** Nix Amber BETA (by NIX LABS) is a packaged Desktop Bridge (MSIX x64) local-first AI assistant and developer workspace. It requires `runFullTrust` to spawn and coordinate its bundled local processes: (a) the local stdio bridge `NIX.ChatBridge.exe`, (b) the pre-bundled local LLM inference server `llama-server.exe` (CPU & Vulkan GPU), (c) the integrated developer tool `NIX Code.exe`, and (d) Windows DPAPI encryption for optional user-supplied API credentials.
>
> 2. **Local AI inference engines — zero runtime executable downloads (Policy 10.2.2 / 10.2.3 compliance):** Both `llama.cpp b12992` runtimes (`runtimes\llama-cpu\llama-server.exe` and `runtimes\llama-vulkan\llama-server.exe`) are pre-packaged read-only inside the MSIX. The application never downloads executable code at runtime. Only non-executable `.gguf` neural-network weight files are downloaded on demand from Hugging Face after explicit user click, with upfront file-size disclosure, SHA-256 integrity verification, and local deletion controls. All mutable data and models are stored outside `WindowsApps` in the user's `LocalCache` profile.
>
> 3. **PowerShell & WSL usage (integrated NIX Code developer tool):** From *File → Open NIX Code (Workspace & Terminal)*, developers can open an authorized local folder and optionally run Git, PowerShell (`powershell.exe`), or WSL (`wsl.exe`) commands on their own projects. All shell, WSL, and file-modification actions are strictly gated by user-configurable permission profiles (defaulting to safe approval-gated modes) and are never executed automatically on startup or without user action. This explains why WACK's optional S-Mode static check (`Blocked Executables`, `Optional=TRUE`) detects process-launch APIs in `.NET 10`, `Electron`, `llama.cpp`, and `NIX Code`; WACK overall certification passed (`OVERALL_RESULT: PASS`, 13/13 mandatory checks passed, 0 warnings).
>
> 4. **Store updates, offline testing & open-source compliance:** External updaters are disabled in the Microsoft Store Edition (`UpdatesManagedByStore=true`); all app updates come exclusively from the Microsoft Store. No account, sign-in, or API key is required to test the application — it launches offline immediately with its built-in facial Micro-AI. Corresponding GNU GPL-3.0 source code is publicly hosted at https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/tree/feature/microsoft-store-edition and the bilingual Privacy Policy is live at https://elrapozito.github.io/nix-ai-website/privacy-policy.html.
