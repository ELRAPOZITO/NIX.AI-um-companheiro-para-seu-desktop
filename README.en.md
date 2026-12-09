# NIX.AI — Local-First AI Companion for Android

> 🇺🇸 **English** · [🇧🇷 Versão em Português (README.md)](./README.md)

**NIX.AI** is a **local-first** Android AI companion featuring a spring-physics organic face, offline text & voice conversation, local multimodal vision, permission-gated web search & device tools, and zero mandatory accounts or paid APIs.

This experimental public distribution ships **two independent Android editions built from a single shared codebase**: **NIX.AI NPU** and **NIX.AI Universal**.

---

## Two Editions, One Identical Experience

Both editions share the exact same visual identity, organic face physics, Thinking Mode 3.0, Online Awareness, Organic Sleeping Mode 1.0, Compact Side Chat, Interactive Links, True Fullscreen, Compact Unified Quick Menu, and Agent/Permission systems. They use separate Android package IDs so both can be installed side by side with independent storage and permissions:

| Feature | **NIX.AI NPU** | **NIX.AI Universal** |
| --- | --- | --- |
| **Android Package ID** | `com.nixdesk.app.nora` | `com.nixdesk.app.nora.universal` |
| **Native Engine** | Qualcomm Hexagon HTP v73 + OpenCL + ARM64 CPU | Multi-ISA ARM64 CPU (`armv8.0`–`armv9.2`, zero Hexagon/OpenCL) |
| **Target Devices** | Devices with confirmed Hexagon HTP v73 support | General ARM64 Android phones (Exynos, MediaTek, Tensor, other Snapdragons) |
| **Incompatible Fallback** | Shows hardware diagnostic notice + Universal download link + safe CPU fallback | Starts directly on ARM64 CPU without NPU dependencies |
| **Silicon Validation** | Verified on Samsung Galaxy S23 Ultra (`SM-S918B`, Snapdragon 8 Gen 2) | ELF-verified zero Hexagon/OpenCL libs; community multi-device testing open |

---

## Which Edition Should I Download?

1. Check your phone's exact SoC/chipset under *Settings → About phone* (or via **CPU-Z** / **AIDA64**).
2. Review [COMPATIBILITY.md](./COMPATIBILITY.md). Having a Snapdragon chip or "AI NPU" marketing does **not** automatically guarantee Hexagon HTP v73 compatibility. Exynos, MediaTek, and Google Tensor NPUs are **not** compatible with the Qualcomm Hexagon backend.
3. Download **NIX.AI NPU** only if your chipset has confirmed compatibility; otherwise download **NIX.AI Universal**.

Full installation instructions are available in [INSTALLATION.md](./INSTALLATION.md).

---

## Minimum Requirements

- **OS & ABI:** Android 8.0 (API 26)+ · **ARM64 (`arm64-v8a`)**.
- **Physical RAM (excluding RAM Plus / swap):**
  - **4 GB+:** `Qwen3-0.6B-Q8_0` (~610 MB).
  - **8 GB+:** `Qwen3-4B-Instruct-2507-Q4_0` (~2.2 GB).
  - **12 GB+:** `Gemma 4 E4B IT Q4_0` (~4.3 GB) and `Qwen3-8B-Q4_0` (~4.5 GB).
- **Models & Multimodal Packs:** GGUF models are **not** bundled inside the APKs. Optional offline hearing (Whisper Base INT8, Silero VAD v5, Sherpa KWS), voice (Piper, Kokoro), and vision (`mmproj`) packs run independently of the NPU.
- **Optional Google Sign-In (`NIX Google Account Integration 1.0`):** You may optionally connect a Google account under **Settings → Account** via Android Credential Manager (*Sign in with Google*) for basic profile identity (name, email, avatar) and **manual** opt-in preference backup. Signing in is never mandatory, never enables automatic cloud sync of conversations or memories, and does not grant free Gemini API usage. All local features work 100% offline without an account.

---

## Documentation, Privacy & Licenses

- [COMPATIBILITY.md](./COMPATIBILITY.md) — Hardware matrix & community report guide
- [INSTALLATION.md](./INSTALLATION.md) — Step-by-step setup guide
- [PRIVACY.md](./PRIVACY.md) — Privacy & permission architecture
- [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) — Open-source licenses & attributions
- [CHANGELOG.md](./CHANGELOG.md) — Release history
- [RELEASE_NOTES.md](./RELEASE_NOTES.md) — Experimental Dual Edition release notes

Project license: [LICENSE](./LICENSE) (GPL-3.0).
