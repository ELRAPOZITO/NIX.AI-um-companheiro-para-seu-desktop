# NIX_AI_ARCHITECTURE.md — Arquitetura Modular do Cérebro Local do NIX

> **Branch:** `experimental/s23-ultra-ai-engine`  
> **Hardware alvo:** Samsung Galaxy S23 Ultra (`SM-S918B` · Snapdragon 8 Gen 2 · 12 GB RAM · 512 GB)  
> **Princípio central:** A identidade, memória, personalidade e autonomia do NIX pertencem ao **NIX Core**, jamais ao modelo de linguagem (LLM) específico carregado no momento.

---

## 1. Visão Geral dos 9 Módulos

```mermaid
flowchart TD
    CORE["NIX Core (Identidade, Personalidade, Regras)"]
    MEM["NIX Memory (Curto/Longo Prazo, Preferências, Busca)"]
    ENGINE["NIX Intelligence Engine (Modelos Intercambiáveis)"]
    HW["NIX Hardware Manager (CPU / Adreno 740 / Hexagon NPU)"]
    PWR["NIX Power Manager (10.000 mAh / OCV+Coulomb)"]
    THM["NIX Thermal Manager (CPU/GPU/NPU/Bateria + Throttling)"]
    VIS["NIX Vision (Câmera/Tela com permissão)"]
    HEAR["NIX Hearing (Sherpa-ONNX Wake + STT Offline)"]
    VOICE["NIX Voice (TTS Offline com identidade vocal)"]
    ACT["NIX Actions (Ferramentas + Barreira de Confirmação)"]
    INIT["NIX Initiative (Autonomia + Horário de Silêncio)"]
    DIAG["Painel de Diagnóstico (Telemetria Real)"]

    CORE <--> MEM
    CORE <--> ENGINE
    CORE <--> ACT
    CORE <--> INIT
    VIS --> CORE
    HEAR --> CORE
    CORE --> VOICE
    ENGINE <--> HW
    PWR --> HW
    THM --> HW
    PWR --> DIAG
    THM --> DIAG
    ENGINE --> DIAG
```

---

## 2. Mapeamento Direto no Código do Repositório (`apps/nsh/`)

Preservando integralmente a interface, animações (`RobotFace.tsx`, `nix-eye-animation.ts`, `nix-motion.ts`, `MorphableStage.tsx`) e o trabalho prévio do Antigravity e do Codex:

| Módulo | Implementação Atual / Nova | Status |
| --- | --- | --- |
| **NIX Core** | `apps/nsh/nix-ai-engine.ts` (`NixIdentityProfile`, `NixBrainOrchestrator`) + `store.ts` | Prototipado e testado |
| **NIX Intelligence Engine** | `apps/nsh/nix-ai-engine.ts` + evolução de `NixNora.java` (múltiplos modelos/backends, streaming, JNI/processo isolado) | Base modular criada |
| **NIX Hardware Manager** | `apps/nsh/nix-ai-engine.ts` (`selectOptimalBackend`) + `NixHardwareTelemetry.java` (`nix.HardwareTelemetry`) | Compilado e testado |
| **NIX Memory** | `apps/nsh/nix-ai-engine.ts` (`NixMemoryStore` exportável/editável) + integração futura SQLite/embedding local | Base criada |
| **NIX Vision** | `apps/nsh/nix-vision.ts` + `CameraMedia.java` + modelos VLM locais (`Gemma 4 E2B/E4B`, `Qwen3-VL`) | Integrável |
| **NIX Hearing** | `apps/nsh/src/audio/kws.rs` (**Sherpa-ONNX** já embarcado no APK com wake word `Nix`) + STT offline Sherpa-ONNX | Base nativa presente |
| **NIX Voice** | `NixWelcomeSpeech.java` + evolução para Piper/Sherpa-ONNX VITS TTS offline | Planejado |
| **NIX Actions** | `apps/nsh/nix-ai-engine.ts` (`canExecuteActionAutomatically`) + `NixSystemCompanion.java` + Google Home/HA | Barreira de confirmação validada |
| **NIX Initiative** | `apps/nsh/nix-ai-engine.ts` (`isInitiativeAllowed` com quiet hours e cooldown) | Validado |
| **NIX Power Manager** | `apps/nsh/nix-power-manager.ts` + `NixHardwareTelemetry.java` | Validado contra dados reais do SM-S918B |
| **NIX Thermal Manager** | `apps/nsh/nix-thermal-manager.ts` + `NixHardwareTelemetry.java` | Validado contra dados reais do SM-S918B |

---

## 3. Estratégia de Convivência entre IA e Animações do NIX no Snapdragon 8 Gen 2

1. **Cenário Ideal (NPU + CPU Híbrido):**
   - **Hexagon HTP v73 (NPU)** executa prefill e/ou camadas quantizadas INT4/INT8 via QNN (`libcdsprpc.so` + `/dev/adsprpc-smd`).
   - **Adreno 740 (GPU)** permanece 100% livre para renderizar o rosto e animações fluidas a 60–120 FPS.
   - **Sherpa-ONNX (CPU efficiency cores A510)** mantém wake word (`Nix`) e VAD leves com baixo consumo.
2. **Cenário Imediato (Sem SDK QNN empacotado ainda):**
   - **CPU Kryo (`i8mm` + `dotprod` + `fp16`)** executa `llama.cpp` com 4–6 threads (`Cortex-X3` + `A715`/`A710`), garantindo estabilidade térmica e zero disputa de GPU.
   - **Adreno 740 OpenCL 3.0 (`GGML_OPENCL`)** em modo híbrido (`gpuLayers = 16`, somente quando não houver throttling térmico/frio), preservando margem para animações do rosto.
3. **Evolução da ponte nativa (`NixNora.java` → `NixLocalEngine` via JNI/NDK):**
   - O `NixNora.java` atual (Codex `poc/nora-nix-preview`) dispara um subprocesso `libnix_completion.so` por turno (carregando o modelo do disco a cada mensagem!).
   - Próxima etapa de engenharia: manter o modelo residente em memória (`mmap` + sessão persistente via `llama-server` loopback `127.0.0.1` autenticado ou biblioteca JNI `libnix_llama_jni.so` com `NIX_LLM_BACKEND=cpu|opencl|vulkan|qnn`), eliminando o tempo de cold-start por turno e habilitando streaming de tokens (TTFT real).
