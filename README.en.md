# NIX.AI — Local-First AI Companion for Android

> 🇺🇸 **English** · [🇧🇷 Versão em Português (README.md)](./README.md)
>
> 🚀 **Current Release:** **`NIX.AI 1.19.0 — Public Beta`** (`build 54`) · [View Latest Release](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/latest)

**NIX.AI** is a **local-first** Android AI companion featuring **NIX Unified Face Identity**, spring-physics organic expressions, offline text & voice conversation, local multimodal vision, permission-gated web search & device tools, and zero mandatory accounts or paid APIs.

This public distribution ships **two independent Android editions built from a single shared codebase**, signed with the official production certificate (`CN=NIX.AI Official Release`): **NIX.AI NPU** and **NIX.AI Universal**.

---

## Direct Downloads — NIX.AI v1.19.0 (Public Beta)

| Edition | Official ARM64 APK | Android Package ID | Best For |
| --- | --- | --- | --- |
| **NIX.AI NPU** | [⬇️ Download NIX-AI-1.19.0-NPU-arm64.apk](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.19.0/NIX-AI-1.19.0-NPU-arm64.apk) | `com.nixdesk.app.nora` | Devices with confirmed **Qualcomm Hexagon HTP v73** support (reference tested: Galaxy S23 Ultra / Snapdragon 8 Gen 2). |
| **NIX.AI Universal** | [⬇️ Download NIX-AI-1.19.0-Universal-arm64.apk](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.19.0/NIX-AI-1.19.0-Universal-arm64.apk) | `com.nixdesk.app.nora.universal` | General ARM64 Android phones (Exynos, MediaTek, Google Tensor, other Snapdragons) or whenever NPU compatibility is unknown. |

> Verify APK integrity against [`SHA256SUMS.txt`](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/download/v1.19.0/SHA256SUMS.txt) on the [v1.19.0 Release page](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/releases/tag/v1.19.0).

---

## What's New in 1.19.0

- **NIX Unified Face Identity:** Every screen — Welcome, Main Stage, Settings header, Appearance preview cards, and Color Picker — now renders from a single canonical geometry source (`58×90` rounded vertical eyes, `26×5.2` horizontal pill mouth, `#FFF8DB → #FFF0B1` cream gradient), permanently removing legacy circular eyes.
- **Unified Welcome Presentation:** The first-run welcome view now mounts the real `NixOrganicFace` component with gentle spring-physics blinking and reactions without initializing heavy neural engines during onboarding.
- **Consolidated Dual Edition (`1.19.0`, build `54`):** Synchronized NPU and Universal APKs with uninterrupted official signing continuity for seamless updates over `1.18.23`.

---

## Two Editions, One Identical Experience

Both editions share the exact same visual identity, organic face physics, Thinking Mode 3.0, Online Awareness, Organic Sleeping Mode 1.0, Compact Side Chat, Interactive Links, True Fullscreen, Compact Unified Quick Menu, in-app model downloader, optional Google Sign-In, and Agent/Permission systems. They use separate Android package IDs so both can coexist side by side with isolated storage and permissions:

| Feature | **NIX.AI NPU** | **NIX.AI Universal** |
| --- | --- | --- |
| **Android Package ID** | `com.nixdesk.app.nora` | `com.nixdesk.app.nora.universal` |
| **Native Engine** | Qualcomm Hexagon HTP v73 + OpenCL + ARM64 CPU | Multi-ISA ARM64 CPU (`armv8.0`–`armv9.2`, zero Hexagon/OpenCL) |
| **Target Devices** | Devices with confirmed Hexagon HTP v73 support | General ARM64 Android phones (Exynos, MediaTek, Tensor, other Snapdragons) |
| **Incompatible Fallback** | Shows hardware diagnostic notice + Universal download link + safe CPU fallback | Starts directly on ARM64 CPU without NPU dependencies |
| **Silicon Validation** | Verified on Samsung Galaxy S23 Ultra (`SM-S918B`, Snapdragon 8 Gen 2) | ELF-verified zero Hexagon/OpenCL libs + verified launching alongside NPU on S23 Ultra; broader multi-device testing open |

---

## Which Edition Should I Download?

1. Check your phone's exact SoC/chipset under *Settings → About phone* (or via **CPU-Z** / **AIDA64**) and confirm **ARM64 (`arm64-v8a` / `aarch64`)**.
2. Review [COMPATIBILITY.md](./COMPATIBILITY.md). Having a Snapdragon chip or "AI NPU" marketing does **not** automatically guarantee Hexagon HTP v73 compatibility. Exynos, MediaTek, and Google Tensor NPUs are **not** compatible with the Qualcomm Hexagon backend.
3. Download **NIX.AI NPU** only if your chipset has confirmed compatibility; otherwise download **NIX.AI Universal**.

---

## Minimum Requirements & In-App Downloads

- **OS & ABI:** Android 8.0 (API 26)+ · **ARM64 (`arm64-v8a`)**.
- **Physical RAM (excluding RAM Plus / swap):**
  - **4 GB+:** `Qwen3-0.6B-Q8_0` (~610 MB).
  - **8 GB+:** `Qwen3-4B-Instruct-2507-Q4_0` (~2.2 GB).
  - **12 GB+:** `Gemma 4 E4B IT Q4_0` (~4.3 GB) and `Qwen3-8B-Q4_0` (~4.5 GB).
- **No PC or ADB Required:** GGUF models and optional offline hearing (Whisper Base INT8, Silero VAD v5, Sherpa KWS), voice (Piper, Kokoro), and vision (`mmproj`) packs download directly inside the app with progress, cancellation, and integrity checks.
- **Optional Google Sign-In (`NIX Google Account Integration 1.0`):** Connect an optional Google account under **Settings → Account** via Android Credential Manager (*Sign in with Google*) for basic identity (`openid`, `email`, `profile`) and manual opt-in preference backup. Signing in is never mandatory, never enables automatic cloud sync of conversations or memories, and does not grant free Gemini API usage.

---

## Feedback & Contributions (`NIX Feedback Center 1.0`)

Contribute directly inside the app under **Settings → Feedback & support**, or via the official GitHub Issue templates:

- **Report a Bug:** [`bug-report.yml`](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new?template=bug-report.yml)
- **Suggest a Feature:** [`feature-request.yml`](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new?template=feature-request.yml)
- **General Feedback:** [`general-feedback.yml`](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new?template=general-feedback.yml)
- **Report Device Compatibility:** [`device-compatibility.yml`](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/new?template=device-compatibility.yml) *(community reports are always distinguished from verified silicon tests in [COMPATIBILITY.md](./COMPATIBILITY.md))*
- **Track Known Issues & Fixes:** [Confirmed issues](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues?q=is%3Aissue+is%3Aopen+label%3Aconfirmed) · [Fixed issues](https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues?q=is%3Aissue+label%3Afixed)

Nothing is ever sent automatically — drafts work 100% offline, technical details are opt-in/read-only per field, and you always review the full preview first. See [PRIVACY.md](./PRIVACY.md).

---

## Documentation, Privacy & Licenses

- [COMPATIBILITY.md](./COMPATIBILITY.md) — Hardware matrix & community report guide
- [INSTALLATION.md](./INSTALLATION.md) — Step-by-step setup guide (zero PC / zero ADB)
- [PRIVACY.md](./PRIVACY.md) — Privacy & permission architecture
- [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) — Open-source licenses & attributions
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Technical architecture & NIX Unified Face Identity
- [CHANGELOG.md](./CHANGELOG.md) — Release history
- [RELEASE_NOTES.md](./RELEASE_NOTES.md) — Official `v1.19.0` release notes

Project license: [LICENSE](./LICENSE) (GPL-3.0).
