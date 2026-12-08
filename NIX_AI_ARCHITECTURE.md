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
3. **Motor Residente Multi-Modelo Implementado (`NixNora.java` + `llama.cpp b13045`):**
   - `NixNora.java` foi evoluído do subprocesso descartável (`b12992` CPU) para um **servidor residente `libnix_server.so` (`llama-server b13045`)** em `127.0.0.1:<porta-efêmera>` autenticado com `--api-key` aleatória de 128 bits por sessão.
   - **Prioridade automática de backend:** inicializa em **`HTP0` (`libggml-hexagon.so` + `libggml-htp-v73.so`, `-ngl 99 -t 4 -c 2048`)** quando `/dev/adsprpc-smd` está disponível, com fallback automático e transparente para **CPU Kryo (`-dev none -ngl 0 -t 4`)** caso `HTP0` seja bloqueado/indisponível no contexto do app (reportando causa real em `fallbackReason`).
   - **Intercâmbio de modelos sem perda de identidade/memórias:** descobre todos os `.gguf` em `externalFilesDir("models")` e `filesDir("models")` (além de importação via SAF `ACTION_OPEN_DOCUMENT`), prefere `Qwen3-4B-Instruct-2507-Q4_0.gguf` por padrão, permite trocar de modelo/backend em tempo real via Painel de Diagnóstico e recebe o `systemPrompt` dinâmico do NIX Core (`buildNixLocalSystemPrompt` com nome, personalidade, perfil e memórias persistentes de `store.nixJournal`).
   - **Pronto para a Opção 2 (Multimodal/Visão):** o runtime empacotado já inclui `libmtmd.so` (`b13045`), preparando o terreno para modelos com visão (`Gemma 4 E4B` / `Qwen3-VL`) na próxima fase.


---

## 4. Sistema de Níveis de Inteligência Intercambiáveis (`NIX Intelligence Router`)

Implementado na branch `experimental/s23-ultra-ai-engine` preservando integralmente o rosto, expressões, animações e linguagem visual do NIX:

### 4.1 Componentes Criados / Atualizados

| Módulo | Arquivo | Papel |
| --- | --- | --- |
| **Seletor `Nível do NIX`** | [NixLevelSelector.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixLevelSelector.tsx) + [MorphableStage.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/stage/MorphableStage.tsx) | Pílula discreta e recolhível no **lado esquerdo** da tela principal com opções **Baixa**, **Média**, **Alta** e **Automática**, exibindo nível ativo, modelo, backend (`NPU HTP0` / `CPU`) e avisos de troca/fallback sem interferir nas animações. |
| **NIX Intelligence Router** | [nix-intelligence-router.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-intelligence-router.ts) | Mapeamento dinâmico de `.gguf` para níveis (com suporte a atribuições manuais por nível), modo **Automático** baseado em complexidade com histerese anti-oscilação (`90 s`), atalhos locais sem inferência (horário, data, bateria e temperatura via telemetria real), guardrails de RAM/temperatura/bateria e reconstrução textual limpa do contexto na troca de arquitetura (sem reutilizar KV Cache incompatível). |
| **Memória Universal Seletiva** | `selectContextualMemories` + `buildUniversalNixSystemPrompt` em [nix-intelligence-router.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-intelligence-router.ts) | Memórias pertencem ao NIX (não ao modelo). Recuperação estritamente contextual por interseção de termos de conteúdo (com stopwords PT-BR), impedindo que jogos, comidas, frutas ou hobbies sejam injetados em conversas irrelevantes. Instrui também contra saudações formais repetitivas. |
| **Motor Residente 1-Modelo-por-Vez + `--no-host`** | [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) | Encerra o processo residente anterior (`stopServerLocked()`) antes de carregar outro `.gguf` (garantindo 1 único modelo em RAM), adapta `-c` por nível (`1024 / 2048 / 3072`), mede `swapMs`, aplica **`--no-host` automaticamente em `HTP0` para modelos > 2,5 GB** (solução do limite IOVA 32 bits do Hexagon v73), passa `chat_template_kwargs: { enable_thinking: false }` e limpa `<think>`/`<|thought|>`. |
| **Estado Persistente + Comparação 0–10 + Mapeamento Manual** | [nix-local-ai-state.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-local-ai-state.ts) + [NixDiagnosticsView.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixDiagnosticsView.tsx) + [App.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/App.tsx) | Persiste nível selecionado, atribuições manuais (`customTierOverrides` para Baixa/Média/Alta após importar qualquer `.gguf`) e notas **0 a 10** por modelo no novo painel **Comparação de Modelos (Lado a Lado · Sequencial)** dentro de `Configurações → Avançado`. |


---

## 5. Estratégia de Aproveitamento de Memória Virtual (12 GB RAM Física + 12 GB RAM Plus / 16 GiB zRAM)

Validada empiricamente no SM-S918B com modelos de `0,6B` a `14B` (sem root e preservando todas as proteções):

1. **Separação de papéis entre RAM física e zRAM (`lzo-rle` + UFS `loop34`):**
   - Os `16 GiB` de `zram0` (12 GB RAM Plus + 4 GB base) comprimem apps/processos do Android a **`3,78× – 4,24×`**, liberando até **`~7,5 – 8,0 GiB`** de LPDDR5X física limpa para o motor do NIX.
   - Pesos quantizados (`Q4_0`) são incompressíveis em `lzo-rle` (`huge_pages` cresceu `9×` sob `Qwen3-14B -lm none`) e causam colapso de throughput (`3,07 t/s` pp, `< 0,27 t/s` tg, `PSI full 31,8%`) ao exceder a RAM física livre.
2. **Regras operacionais da camada `NIX Hardware Manager` / `NixNora.java`:**
   - **Carregamento dinâmico estrito:** 1 único modelo residente na RAM por vez (`stopServerLocked()` antes de carregar o próximo).
   - **`load-mode mmap`** em modelos maiores sobre F2FS interno (`filesDir`, `+26%` mais rápido que `/sdcard` FUSE).
   - **Política de IOVA Hexagon HTP v73 (`SM8550`, teto prático `~3,2 – 3,4 GiB`):**
     - Modelos até `~2,5 GB` (`0.6B`, `4B`): `HTP0 -ngl 99`.
     - Modelos de `2,5 – 4,3 GiB` com embeddings pesados no host (`Gemma 4 E4B`): `HTP0 -ngl 99 --no-host`.
     - Modelos densos `~4,4 – 5,5 GiB` (`Qwen3-8B Q4_0`): **offload parcial `HTP0 -ngl 24..28 --no-host`** (`~3,1 GiB` na NPU + restante na CPU Kryo, mantendo GPU Adreno 740 em `0%`).
   - **Otimização de KV Cache & Contexto Adaptativo:** `-fa on` + `-ctv q8_0` (reduzindo metade da RAM do cache V com `< 1%` de impacto no decode) e contexto adaptativo por nível (`1024 / 2048 / 3072`).


---

## 9. NIX Hearing & Voice Offline (Arquitetura Preparatória — `1.18.12-s23npu`, build `37`)

Documentação técnica completa em [NIX_HEARING_VOICE_ARCHITECTURE.md](file:///home/nixdev/src/nix-s23-ai-engine/NIX_HEARING_VOICE_ARCHITECTURE.md).

- **Reaproveitamento nativo sem bloat:** `libsherpa-onnx-c-api.so` (`v1.12.26`, `4,57 MB`) + `libonnxruntime.so` (`15,9 MB`) já empacotados e alinhados em 16 KB no APK, com suporte compilado a **Silero VAD**, **Sherpa KWS** (wake word configurável), **Whisper ONNX**, **Zipformer**, **Kokoro-82M INT8** e **Piper VITS**.
- **Pipeline conversacional streaming + anti-eco (`5 camadas`):**
  - `NixNora.java` passa a suportar `stream: true` (SSE `/v1/chat/completions`), emitindo tokens em tempo real para `StreamingSentenceBuffer` em [nix-hearing-voice.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-hearing-voice.ts).
  - [NixAudioPipeline.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixAudioPipeline.java) fornece captura `VOICE_COMMUNICATION` com `AcousticEchoCanceler` + `NoiseSuppressor` + `AGC`, RMS para animações do rosto e TTS 100% offline PT-BR com fila de frases e interrupção imediata (barge-in).
  - `NixAudioEchoGuard` bloqueia eco durante/pós-fala (`450 ms`) e descarta auto-eco lexical, aceitando interrupção humana sustentada (`>= 280 ms`).
- **Orquestrador de RAM multimodal (`planMultimodalMemoryBudget`):** em modo **Alta (`Gemma 4 E4B`)** força execução sequencial estrita (`Piper VITS ~125 MB` + STT sob demanda com descarregamento imediato), promove **Kokoro-82M INT8 (`~480 MB`)** em **Baixa/Média** (`MemAvailable >= 3,2 GiB`) e preserva a **GPU Adreno 740 em `0%` para IA**.
- **Privacidade por padrão:** microfone e câmera iniciam bloqueados (`micAllowed = false`, `cameraAllowed = false`), com kill switches e indicadores discretos em [NixAudioPrivacyBar.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixAudioPrivacyBar.tsx), [NixVisionBar.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixVisionBar.tsx) e [NixDiagnosticsView.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixDiagnosticsView.tsx).
