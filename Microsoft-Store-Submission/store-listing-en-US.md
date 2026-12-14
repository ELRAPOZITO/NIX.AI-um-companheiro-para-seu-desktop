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
- Free and open-source software under **GNU GPL-3.0**, with corresponding source code available on GitHub.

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

## Support, Privacy & Source Code (GPL-3.0)
- **Publisher:** NIX LABS
- **Suggested Category:** Productivity / Developer Tools
- **Price:** Free
- **Public GPL-3.0 Source Code & Support:** https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop
- **Privacy Policy URL (after free GitHub publication):**
  - Option A (GitHub repo): `https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/blob/feature/microsoft-store-edition/Microsoft-Store-Submission/PRIVACY-POLICY-en-US.md`
  - Option B (GitHub Pages): `https://elrapozito.github.io/nix-ai-website/privacy-policy.html` *(ready HTML in `github-pages/privacy-policy.html`)*

## Notes for Certification (Microsoft Partner Center)
Paste this directly into Partner Center's **Notes for certification** field:

> **Justification for `runFullTrust` and local AI architecture (`NIXLABS.NixAmberBETA`):**
> 1. **Packaged Win32/Desktop Local-First AI & Developer Tool (MSIX x64):** Nix Amber BETA by NIX LABS uses `runFullTrust` to run the pre-bundled local `llama-server.exe` inference engine (CPU/Vulkan) inside `runtimes/`, launch the included `NIX Code.exe` workspace tool (user-authorized folder access, Git, PowerShell, and WSL under explicit user approval), and protect optional user API keys with Windows DPAPI.
> 2. **No executable binaries are downloaded at runtime:** Both `llama.cpp` CPU and Vulkan runtimes are pre-bundled read-only inside the MSIX package. Only non-executable `.gguf` model weight data files are downloaded on demand after explicit user confirmation, with upfront file-size disclosure and SHA-256 verification.
> 3. **Microsoft Store Update Compliance:** External updaters are disabled in the Microsoft Store Edition; all application updates are delivered exclusively through the Microsoft Store.
> 4. **No account required to test:** The app launches immediately without sign-in or API keys. The built-in facial Micro-AI and UI work offline out of the box.
