# Privacy Policy — Nix Amber BETA (Microsoft Store Edition)

**Last updated:** December 14, 2026  
**Publisher:** NIX LABS  
**Application:** Nix Amber BETA (`NIXLABS.NixAmberBETA`, PFN `NIXLABS.NixAmberBETA_cetxg9466d9ej`, including the integrated NIX Code module)  
**Official Public URL (GitHub Pages):** https://elrapozito.github.io/nix-ai-website/privacy-policy.html

---

## 1. Local-First Commitment
**Nix Amber BETA** by **NIX LABS** is built with a **local-first** architecture under **GNU GPL-3.0**. The application works offline right out of the box with its **built-in facial Micro-AI** and, once you optionally download `.gguf` language models of your choice, executes all inference locally on your Windows PC using pre-bundled read-only `llama.cpp` (CPU and Vulkan GPU) runtimes.

## 2. Data We Do NOT Collect
**NIX LABS** does **not** collect, store on remote servers, sell, or share with third parties:
- Chat messages, prompts, or local AI outputs;
- Local files or source code opened in NIX Code;
- Behavioral telemetry, hidden analytics, or advertising identifiers;
- Microphone audio, camera video, biometrics, geolocation, or financial data *(this Windows BETA edition does not access your microphone or camera)*.

## 3. Data Stored Locally on Your Device
All user data stays strictly inside your local Windows user profile (outside the read-only MSIX installation directory), persists across Microsoft Store updates, and is cleanly removed on uninstall:
- Visual and accessibility settings (NIX Amber / NIX AI palette, Ambient Glow, face scale, reduced motion);
- Local conversation history and project memory (NIX Code);
- Optional `.gguf` AI model weight files downloaded at your explicit request (deletable anytime from Settings);
- Optional API keys (if you choose to configure them), encrypted locally using Windows **DPAPI**.

## 4. Optional Network Connections & Explicit Consent
Nix Amber BETA requires no account/login and only connects to the internet when you explicitly initiate or authorize one of the following:
1. **User-Authorized `.gguf` Model Downloads (Hugging Face):** only when you click to download a hardware-recommended model (file size shown upfront and verified with SHA-256). No executable binaries are downloaded at runtime.
2. **Optional Cloud AI Providers (Google AI Studio / Gemini or a user-configured NIX Cloud endpoint):** disabled by default. Messages are sent only if you provide your own credential/invite and explicitly select that cloud provider, subject to that provider's privacy policy.
3. **Wikipedia Lookup (NIX Code):** disabled by default and requires explicit user approval.

## 5. File System, Terminal, PowerShell & WSL Access (NIX Code)
In the integrated **NIX Code** module (*File → Open NIX Code*), file access, Git, PowerShell, and WSL commands are scoped to workspaces you authorize and governed by granular permission profiles (Read-only, Assisted, Autonomous in workspace, or Advanced). No workspace files are transmitted over the network without your explicit authorization.

## 6. Security & Open Source (GNU GPL-3.0)
No API keys, tokens, or private credentials are embedded in the MSIX package. Corresponding source code is publicly available under **GNU GPL-3.0** at:  
https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/tree/feature/microsoft-store-edition

## 7. Contact & Support
For privacy questions or support requests, please use:  
https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues
