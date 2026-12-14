# Privacy Policy — Nix Amber BETA (Microsoft Store Edition)

**Last updated:** December 14, 2026  
**Publisher:** NIX LABS  
**Application:** Nix Amber BETA (`NIXLABS.NixAmberBETA`, including the integrated NIX Code module)

---

## 1. Local-First Commitment
**Nix Amber BETA** by **NIX LABS** is built with a **local-first** architecture. The application runs offline with its built-in facial Micro-AI and, once you optionally download GGUF language models of your choice, executes all AI inference locally on your Windows PC (CPU or Vulkan GPU) without sending your conversations, files, or history to remote servers.

## 2. Data We Do NOT Collect
**NIX LABS** does **not** collect, store on remote servers, sell, or share with third parties:
- Chat messages, prompts, or local AI outputs;
- Local files or source code opened in NIX Code;
- Behavioral telemetry, hidden analytics, or advertising identifiers;
- Biometric, location, or financial data.

## 3. Data Stored Locally on Your Device
All user data stays strictly inside your local Windows user profile (outside the read-only MSIX installation directory):
- App preferences and visual settings (palette, Ambient Glow, reduced motion);
- Local conversation history and project memory (NIX Code);
- Optional `.gguf` AI model weight files downloaded at your explicit request;
- Optional API keys (if you choose to configure them), encrypted locally using Windows **DPAPI**.

You can delete downloaded GGUF models directly in Settings or remove all local app data cleanly by uninstalling the app via Windows.

## 4. Optional Network Connections & Explicit Consent
Nix Amber BETA only connects to the internet when you explicitly trigger or authorize one of the following:
1. **User-Authorized GGUF Model Downloads (Hugging Face):** only when you click to download a recommended model (file size shown upfront and verified with SHA-256).
2. **Optional Cloud AI Providers (e.g., Google AI Studio / Gemini or a user-configured NIX Cloud endpoint):** disabled by default. Messages are sent only if you provide your own credential/invite and explicitly select that cloud provider, subject to that provider's privacy policy.
3. **Wikipedia Lookup (NIX Code):** disabled by default and requires explicit user approval.

## 5. File System, Terminal & WSL Access (NIX Code)
In the integrated **NIX Code** module, file access, Git, PowerShell, and WSL commands are scoped to workspaces you authorize and governed by granular permission profiles (Read-only, Assisted, Autonomous in workspace, or Advanced). No workspace files are transmitted over the network without your explicit authorization.

## 6. Security & Open Source (GNU GPL-3.0)
Nix Amber BETA is free open-source software licensed under **GNU GPL-3.0**, with corresponding source code publicly available for independent audit. No API keys, tokens, or private credentials are embedded in the MSIX package.

## 7. Contact & Support
For privacy questions or support requests, please use the official public repository:  
https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues
