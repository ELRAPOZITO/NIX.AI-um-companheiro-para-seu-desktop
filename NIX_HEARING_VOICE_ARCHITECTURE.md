# NIX_HEARING_VOICE_ARCHITECTURE.md — Audição e Voz 100% Offline (Galaxy S23 Ultra)

> **Versão base preservada:** `1.18.11-s23npu` (NIX Vision Offline arquivado em `/home/nixdev/nix-build/s23-npu-exp/archive/NIX.AI-1.18.11-s23npu-build36.apk`)  
> **Versão preparatória atual:** `1.18.12-s23npu` (build `37`)  
> **Branch:** `experimental/s23-ultra-ai-engine`  
> **Status de testes em hardware:** Implementação, compilação e testes automatizados concluídos exclusivamente no notebook (`ESTRELINHA`). **Testes intensivos no SM-S918B permanecem em pausa** até confirmação da instalação e validação do novo módulo de alimentação.

---

## 1. Descoberta-Chave no APK Atual (Zero Bloat de Runtime)

A auditoria das bibliotecas nativas já empacotadas no APK do NIX revelou que **`libsherpa-onnx-c-api.so` (`v1.12.26`, `4,57 MB`)** e **`libonnxruntime.so` (`15,9 MB`)** já estão **compiladas, alinhadas em 16 KB (`zipalign -P 16`) e carregadas em [SuperLooiApplication.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/SuperLooiApplication.java)**.

Símbolos C API verificados diretamente dentro da `libsherpa-onnx-c-api.so` já presente no APK:

- **`SherpaOnnxCreateKeywordSpotter`** — Palavra de ativação configurável (wake word local)
- **`SherpaOnnxCreateVoiceActivityDetector`** — **Silero VAD** nativo em ONNX
- **`SherpaOnnxCreateOfflineRecognizer`** — **Whisper ONNX**, SenseVoice, Paraformer e NeMo
- **`SherpaOnnxCreateOnlineRecognizer`** — Streaming **Zipformer / CTC**
- **`SherpaOnnxCreateOfflineTts`** — **Kokoro-82M Multi-Lang INT8**, **Piper VITS** e **Matcha TTS** (confirmados `offline-tts-kokoro-impl.h`, `kokoro-multi-lang-lexicon.cc`, `offline-tts-vits-impl.h`, `offline-tts-matcha-impl.h`, `offline-whisper-model.cc` e `silero-vad-model-config.cc`)

**Implicação arquitetural:** podemos executar **Silero VAD + Wake Word + Whisper ONNX + Piper VITS + Kokoro-82M** totalmente offline reaproveitando **um único runtime nativo já existente no APK**, sem adicionar TFLite (exigido pelo `openWakeWord`) nem duplicar engines pesados.

---

## 2. Investigação Comparativa — NIX Hearing (Audição Local PT-BR)

| Motor / Componente | Função | Runtime | Disco | Pico RAM | Qualidade PT-BR | Latência Típica | Veredito para o NIX (S23 Ultra) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Sherpa-ONNX Whisper INT8** (`small`/`base`) | STT sob demanda (push-to-talk / pós-VAD) | `libsherpa-onnx-c-api.so` (**já no APK**) | `~180 MB` | `~280 MB` | **Muito alta** (sotaques, pontuação e gírias PT-BR) | `~550–750 ms` | **Padrão recomendado** — unifica STT, VAD e KWS no mesmo `.so`. |
| **Whisper.cpp ARM64 NEON** (`small-q5_1` / `base-q8_0`) | STT sob demanda | `whisper.cpp` (GGML ARM64 `i8mm`/NEON) | `~82–190 MB` | `~220–340 MB` | **Muito alta** | `~450–600 ms` | **Alternativa excelente** caso queiramos máxima velocidade pura em CPU Kryo sem ONNX. |
| **Sherpa-ONNX Streaming Zipformer** | STT streaming contínuo | `libsherpa-onnx-c-api.so` (**já no APK**) | `~95 MB` | `~140 MB` | Média | `~180 ms` | **Modo ultra-econômico** quando `MemAvailable < 1,1 GiB`. |
| **Silero VAD v5** | Início e fim de fala (endpointing) | `libsherpa-onnx-c-api.so` (**já no APK**) | `~2 MB` | `~2–4 MB` | Independente de idioma | `< 5 ms / frame` | **Aprovado como detector padrão** de início/fim de fala (`vadSilenceEndMs = 750 ms`). |
| **Sherpa-ONNX KWS** | Palavra de ativação configurável (ex.: `"nix"`) | `libsherpa-onnx-c-api.so` (**já no APK**) | `~15–20 MB` | `~25–30 MB` | Configurável por fonemas/tokens | `< 20 ms` | **Escolhido em vez de `openWakeWord`** — evita empacotar TFLite e permite trocar a palavra sem retreinar rede neural. |
| **openWakeWord** | Wake word | TensorFlow Lite / ONNX externo | `~15–30 MB` + runtime | `~40–60 MB` | Requer treino específico por palavra em PT-BR | `< 25 ms` | **Não priorizado** — redundante frente ao Sherpa KWS já embarcado. |

---

## 3. Investigação Comparativa — NIX Voice (Voz Natural PT-BR)

Objetivo: dar ao NIX uma voz própria, natural, calorosa e expressiva em português brasileiro — fugindo de síntese robótica — com suporte a personalização de **velocidade (`0,70–1,40×`), entonação/tom (`0,75–1,30`), volume (`0–100%`) e identidade vocal**.

| Motor TTS Offline | Runtime | Disco | Pico RAM | Naturalidade PT-BR | TTFA (1ª frase) | Vozes PT-BR Destacadas | Papel na Arquitetura NIX |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Kokoro-82M Multi-Lang INT8** (StyleTTS2) | `libsherpa-onnx-c-api.so` (**já no APK**) | `~330 MB` | `~450–520 MB` | **9,2 / 10** (prosódia expressiva de estúdio) | `~380–450 ms` | `pf_dora` (feminina calorosa), `pm_alex` (masculina equilibrada), `pm_santa` (grave/calma) | **Voz principal expressiva** quando `MemAvailable >= 3,2 GiB` (níveis **Baixa** e **Média**). |
| **Piper VITS PT-BR** | `libsherpa-onnx-c-api.so` (**já no APK**) | `~64 MB` | **`~125 MB`** | **7,9 / 10** (limpa, natural e muito ágil) | **`~120–160 ms`** | `pt_BR-faber-medium`, `pt_BR-cadu-medium`, `pt_BR-edresson-low` | **Voz ultra-eficiente padrão com `Gemma 4 E4B` residente** — cabe na RAM sem causar swap nem descarregar o LLM! |
| **Matcha TTS** | `libsherpa-onnx-c-api.so` (**já no APK**) | `~85–120 MB` | `~180 MB` | Alta (en/zh; PT-BR ainda escasso) | `~220 ms` | Limitado em PT-BR atualmente | Monitorar futuros checkpoints PT-BR. |
| **Android Offline TTS** (filtrado `!isNetworkConnectionRequired`) | `android.speech.tts.TextToSpeech` | `0 MB` | `~45 MB` | `6,8 / 10` (varia conforme pacote local Samsung/Google) | `~110 ms` | Melhor voz `pt-BR` offline instalada | **Fallback imediato 100% offline** já funcional hoje sem baixar pacotes adicionais. |

---

## 4. Pipeline Completo de Conversação por Voz (Streaming + Barge-In + Anti-Eco)

```mermaid
flowchart LR
    MIC["Microfone (AudioRecord VOICE_COMMUNICATION)"] --> DSP["Snapdragon 8 Gen 2 DSP: Hardware AEC + NS + AGC"]
    DSP --> GUARD["NixAudioEchoGuard (5 camadas anti-eco)"]
    GUARD -->|"Barge-in >= 280ms"| ABORT["Interrompe TTS + Cancela stream LLM"]
    GUARD -->|"Fala humana (VAD)"| STT["STT Local (Sherpa Whisper INT8 / sob demanda)"]
    STT --> ECHO_TXT["Filtro Lexical Anti-Auto-Eco"]
    ECHO_TXT --> CORE["NIX Core (Memória Seletiva + Identidade + Histórico)"]
    CORE --> LLM["NixNora (llama-server HTP0 --no-host, stream: true SSE)"]
    LLM -->|"Tokens SSE em tempo real"| CHUNK["StreamingSentenceBuffer (cláusulas PT-BR)"]
    CHUNK -->|"Frase pronta"| TTS["NixAudioPipeline (Piper VITS / Kokoro-82M / Offline TTS)"]
    TTS -->|"RMS / Cadência (0..1)"| FACE["Olhos e Expressões do NIX (GPU Adreno 740)"]
```

### Proteção Anti-Eco e Anti-Autoacionamento em 5 Camadas

Para impedir que o NIX escute a própria voz sintetizada e a interprete como uma nova mensagem do usuário:

1. **AEC e Supressão de Ruído no DSP de Hardware ([NixAudioPipeline.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixAudioPipeline.java)):** `AudioRecord` configurado com `MediaRecorder.AudioSource.VOICE_COMMUNICATION` acoplado a `AcousticEchoCanceler`, `NoiseSuppressor` e `AutomaticGainControl` no mesmo `audioSessionId`.
2. **Janela Pós-Fala (`postSpeechGuardMs = 450 ms`):** após o término de cada frase do TTS, ignora reverberações residuais do ambiente.
3. **Escalonamento de Limiar para Barge-In ([nix-hearing-voice.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-hearing-voice.ts)):** enquanto o NIX está falando, o limiar VAD sobe (`>= 0,78`, RMS `>= 0,24`, ou ainda mais alto sem AEC de hardware) e exige fala humana sustentada por `>= 280 ms` antes de acionar interrupção natural (`stopSpeaking` + cancelamento imediato da conexão SSE em `NixNora.java`).
4. **Filtro Lexical de Auto-Eco (`evaluateTranscript`):** compara transcrições recentes contra as últimas falas emitidas pelo NIX (nos últimos `3,5 s`) usando sobreposição normalizada (Jaccard / contenção `>= 62%`), descartando deterministicamente qualquer eco que escape da camada acústica.
5. **Desligamento Físico do Microfone:** quando `micAllowed = false`, o `AudioRecord` é parado e liberado completamente do sistema Android.

---

## 5. Orquestração de Hardware e Memória RAM (Coexistência com `Gemma 4 E4B`)

No Galaxy S23 Ultra (`10,79 GiB` de RAM física utilizável + `16 GiB` zRAM `lzo-rle` / 12 GB RAM Plus, liberando `~7,5–8,0 GiB` limpos):

- **`Gemma 4 E4B` residente** ocupa `~5,4–6,2 GiB`, deixando `~1,7–2,2 GiB` livres antes de pressionar zRAM/UFS.
- Carregar **Gemma 4 + mmproj + Whisper + Kokoro-82M** ao mesmo tempo ultrapassaria `7,3 GiB`, elevando `PSI` e risco de `lmkd`.

O orquestrador **`planMultimodalMemoryBudget`** em [nix-hearing-voice.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-hearing-voice.ts) aplica automaticamente:

| Cenário Ativo | Modo de Execução | STT (Audição) | TTS (Voz) | Standby KWS + VAD | Aceleradores |
| --- | --- | --- | --- | --- | --- |
| **Alta (`Gemma 4 E4B` / `Qwen3-8B`)** ou `MemAvailable < 3,2 GiB` | **`sequential_strict`** | Sob demanda na CPU Kryo, **descarregado imediatamente** após o turno (`~280 MB` pico) | **Piper VITS PT-BR** (`~125 MB`) ou Android Offline (`~45 MB`); nunca carrega Kokoro simultaneamente com visão+STT | `~30 MB` em núcleos A510 (somente se `micAllowed && wakeWordEnabled`) | **NPU HTP0:** LLM · **CPU Kryo:** Visão/STT/TTS sequenciais · **GPU Adreno 740:** `0% IA` (100% animações) |
| **Baixa (`0.6B`) / Média (`4B`)** com `MemAvailable >= 3,2 GiB` | **`warm_audio_coexistent`** | Sherpa Whisper INT8 (`~280 MB`) | **Kokoro-82M INT8 PT-BR** (`~480 MB`, expressivo) liberado com folga | `~30 MB` em núcleos A510 (somente se autorizado) | **NPU HTP0:** LLM · **CPU Kryo:** Áudio · **GPU Adreno 740:** `0% IA` (100% animações) |

---

## 6. Controles de Privacidade e Indicadores Visuais

- **Padrão seguro (desligado):** `micAllowed = false` e `cameraAllowed = false` em [nix-hearing-voice.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-hearing-voice.ts) e [nix-local-ai-state.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-local-ai-state.ts).
- **Kill switches explícitos:** disponíveis no controle recolhível esquerdo **[NixAudioPrivacyBar.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixAudioPrivacyBar.tsx)**, no controle **[NixVisionBar.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixVisionBar.tsx)** e no Painel de Diagnóstico **[NixDiagnosticsView.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixDiagnosticsView.tsx)**.
- **Indicadores visuais discretos em tempo real:**
  - Ponto vermelho + `"Ouvindo (offline)"` sempre que o microfone estiver ativo.
  - Ponto âmbar + `"Observando (offline)"` / `"Câmera ativa…"` durante captura única de imagem.
  - Ponto verde-menta + `"Falando · Parar"` enquanto o NIX fala (um toque interrompe imediatamente via barge-in).
- **Zero nuvem:** nenhum áudio, transcrição ou foto sai do aparelho.

---

## 7. Arquivos Criados / Atualizados nesta Etapa (`1.18.12-s23npu`, build `37`)

- [apps/nsh/nix-hearing-voice.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-hearing-voice.ts) — Catálogo STT/TTS offline, perfis vocais personalizáveis, `StreamingSentenceBuffer`, `NixAudioEchoGuard` e `planMultimodalMemoryBudget`.
- [apps/nsh/native/android/com/superlooi/nsh/NixAudioPipeline.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixAudioPipeline.java) — Componente nativo `nix.AudioPipeline` com `AudioRecord(VOICE_COMMUNICATION)`, hardware `AcousticEchoCanceler` + `NoiseSuppressor` + `AGC`, RMS para animações, TTS offline PT-BR com fila streaming e descoberta de modelos `models/hearing/` e `models/voice/`.
- [apps/nsh/native/android/com/superlooi/nsh/NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) — Suporte opcional a streaming SSE (`stream: true`) emitindo eventos `"token"` em tempo real com filtragem de `<think>` / `<|thought|>`.
- [apps/nsh/ui/NixAudioPrivacyBar.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixAudioPrivacyBar.tsx) — Controle discreto recolhível de Voz, Audição e Kill Switches de Privacidade no lado esquerdo da interface principal.
- [apps/nsh/ui/NixVisionBar.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixVisionBar.tsx), [apps/nsh/ui/stage/MorphableStage.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/stage/MorphableStage.tsx), [apps/nsh/ui/NixDiagnosticsView.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixDiagnosticsView.tsx), [apps/nsh/nix-local-ai-state.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-local-ai-state.ts), [apps/nsh/App.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/App.tsx) — Integração completa sem alterar o rosto, animações, níveis de inteligência ou NIX Vision.
- [apps/nsh/tests/nix-hearing-voice.node.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/tests/nix-hearing-voice.node.ts) — Suíte automatizada de 5 casos cobrindo streaming PT-BR, anti-eco, barge-in, orçamento multimodal de RAM e privacidade.

---

## 8. Próximos Passos (Após Instalação e Validação do Novo Módulo de Alimentação no S23 Ultra)

1. Confirmar telemetria elétrica estável sob carga (tensão, temperatura NTC, ausência de cold-throttling ou quedas bruscas).
2. Baixar para `files/models/hearing/` e `files/models/voice/` os pacotes neurais selecionados:
   - `silero_vad.onnx` (`~2 MB`)
   - `sherpa-onnx-whisper-base` ou `small-int8` (`~180 MB`)
   - `vits-piper-pt_BR-faber-medium` (`~64 MB`, para uso com `Gemma 4 E4B`)
   - `kokoro-int8-multi-lang-v1_0` (`~330 MB`, com `pf_dora` / `pm_alex` para uso expressivo em `Baixa`/`Média`)
3. Adicionar o wrapper JNI fino sobre a `libsherpa-onnx-c-api.so` já embarcada para ligar `SherpaOnnxCreateOfflineRecognizer` e `SherpaOnnxCreateOfflineTts` diretamente ao `NixAudioPipeline.java`.
4. Medir no S23 Ultra real: latência fim-a-fim (fala → STT → 1ª frase SSE → 1º áudio TTS), WER em PT-BR natural, eficácia do AEC em sala aberta, impacto térmico e consumo de RAM/mA com `Gemma 4 E4B` e `Qwen3-4B`.


---

## 9. Atualização `1.18.13-s23npu` (build `38`) — Wrapper JNI Nativo, Pacotes Neurais Verificados, "Voz do NIX" e 5 Modos de Conversação

### 9.1 Wrapper JNI Nativo (`libnix_sherpa_jni.so` — ARM64, 16 KB aligned)

- **Fonte C:** [apps/nsh/native/android/jni/nix_sherpa_jni.c](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/jni/nix_sherpa_jni.c) compilado contra o header oficial exato da versão embarcada [sherpa-onnx-c-api.h](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/jni/sherpa-onnx-c-api.h) (`v1.12.26`).
- **Binding Java:** [apps/nsh/native/android/com/superlooi/nsh/NixSherpaJni.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixSherpaJni.java) acoplado diretamente a [NixAudioPipeline.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixAudioPipeline.java).
- **Script de build e verificação ABI:** [scripts/s23/build-sherpa-jni.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/build-sherpa-jni.sh) — compilado com Android NDK `28.2.13676358` (`-Wall -Wextra -Werror -Wl,--no-undefined -Wl,-z,max-page-size=16384`), todos os `3` segmentos `LOAD` alinhados em `0x4000` (16 KB), `34 / 34` símbolos `SherpaOnnx*` resolvidos em `libsherpa-onnx-c-api.so` e `20` entry points JNI exportados.
- **Conexão efetiva no pipeline:**
  - **Silero VAD:** `nativeCreateVad` / `nativeVadAcceptWaveform` / `nativeVadIsSpeechDetected` / `nativeVadPopSegment` (janela exata de 512 amostras @ 16 kHz = 32 ms).
  - **Sherpa KWS:** `nativeCreateKws` / `nativeKwsAcceptAndDetect` para detecção da palavra de ativação `"NIX"`.
  - **Whisper INT8 STT:** `nativeCreateWhisperStt(..., "pt", "transcribe", 4)` / `nativeTranscribeOffline` com descarregamento imediato após o turno sob pressão de RAM (`nativeDestroyStt`).
  - **Piper VITS PT-BR & Kokoro-82M INT8 TTS:** `nativeCreatePiperTts` / `nativeCreateKokoroTts` (IDs de falantes PT-BR verificados nos metadados ONNX de `model.int8.onnx`: `sid=42 pf_dora`, `sid=43 pm_alex`, `sid=44 pm_santa`) / `nativeTtsGeneratePcm16` reproduzido via Android `AudioTrack(USAGE_VOICE_COMMUNICATION)` com **medição real de RMS por chunk de 40 ms** sincronizando as animações dos olhos do NIX e abort imediato em barge-in.

### 9.2 Pacotes Neurais Locais Preparados e Verificados no Notebook

Preparados por [scripts/s23/prepare-audio-packs.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/prepare-audio-packs.sh) em `/home/nixdev/.cache/nix-s23-audio-packs/staged/` com manifesto SHA-256 em `/home/nixdev/.cache/nix-s23-audio-packs/PACKS_MANIFEST.json` (script de deploy [scripts/s23/deploy-audio-packs.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/deploy-audio-packs.sh) bloqueado por trava de segurança `NIX_POWER_MODULE_VALIDATED=1` até validação da alimentação):

| Pacote | Função | Tamanho ONNX/Pesos | Integridade Verificada (Host) | Licença Verificada |
| --- | --- | --- | --- | --- |
| **`silero_vad_v5.onnx`** | VAD início/fim de fala | `2,2 MB` | SHA-256 + arquivo válido | **MIT** |
| **`sherpa-onnx-kws-zipformer-zh-en-3M`** | Palavra de ativação (`"nix"`) | `5,2 MB` (INT8) | SHA-256 + `encoder/decoder/joiner/tokens/keywords.txt` | **Apache-2.0** |
| **`sherpa-onnx-whisper-base` (INT8)** | STT PT-BR local | `152,4 MB` | SHA-256 + `base-encoder.int8.onnx`, `base-decoder.int8.onnx`, `base-tokens.txt` | **MIT** (OpenAI Whisper) |
| **`vits-piper-pt_BR-faber-medium`** | TTS PT-BR natural/econômico | `60,3 MB` | SHA-256 + `.onnx`, `tokens.txt`, `espeak-ng-data`, `MODEL_CARD` (22.050 Hz, 1 falante) | **CC0** (OHF-Voice dataset) + **MIT** (Piper) |
| **`vits-piper-pt_BR-cadu-medium`** | TTS PT-BR conversacional | `60,0 MB` | SHA-256 + `.onnx`, `tokens.txt`, `espeak-ng-data`, `MODEL_CARD` (22.050 Hz, 1 falante) | **CC0** (OHF-Voice dataset) + **MIT** (Piper) |
| **`kokoro-int8-multi-lang-v1_0`** | TTS expressivo StyleTTS2 PT-BR (`pf_dora=42`, `pm_alex=43`, `pm_santa=44`) | `135,8 MB` | SHA-256 + `model.int8.onnx` (metadados 54 vozes verificados), `voices.bin`, `tokens.txt`, `espeak-ng-data`, `LICENSE` | **Apache-2.0** (Hexgrad Kokoro-82M) |

### 9.3 Seção "Voz do NIX" (Configurações) e Independência dos Níveis de Inteligência

- Nova seção dedicada **`Voz do NIX`** em [NixVoiceSettings.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixVoiceSettings.tsx), acessível diretamente na barra lateral, Acesso Rápido e busca de [SettingsSpaceView.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/SettingsSpaceView.tsx).
- Permite escolher motor (**Piper VITS PT-BR**, **Kokoro-82M INT8**, **Android Offline TTS**), experimentar vozes com **"Ouvir amostra"** em rascunho antes de confirmar, ajustar **velocidade (`0,70–1,40×`)**, **tom (`0,75–1,30`)**, **volume (`0–100%`)**, qualidade (**Econômica** vs **Natural**) e salvar permanentemente.
- **Independência garantida:** `planMultimodalMemoryBudget` (`voiceIdentityPreserved: true`) **nunca altera a identidade vocal escolhida** ao trocar entre **Baixa**, **Média** e **Alta**. Sob pressão de RAM, o gerenciamento ocorre descarregando modelos auxiliares (`unloadSttImmediately` / `unloadTtsWhenIdle` / `unloadAuxiliary`), mantendo NPU=LLM, CPU/DSP=Áudio e GPU Adreno 740=Animações (`0%` IA).

### 9.4 Cinco Modos de Conversação e Naturalidade

- **Modos implementados:** `Texto`, `Pressionar para falar`, `Ativação pela palavra "NIX"`, `Conversação contínua` (bloqueada até autorização explícita `continuousModeAuthorized`) e `Modo silencioso`.
- **Naturalidade (`cleanTextForSpeech` + `prepareSpeechSegment`):** remove blocos de código cercados, crases longas, Markdown, URLs, JSON de ferramentas (`{"tool":...}`, `{"action":...}`) e raciocínio interno (`<think>`, `<|thought|>`), preservando ritmo e pausas naturais (`pauseAfterMs` diferenciado para perguntas, exclamações, reticências e pontos finais).

### 9.5 Matriz Honesta de Status (Notebook vs. Hardware Real SM-S918B)

| Componente | Implementado em Código | Conectado ao JNI / Pacotes no Host | Validado em Hardware Real (SM-S918B) |
| --- | --- | --- | --- |
| Wrapper JNI `libnix_sherpa_jni.so` (16 KB) | **Sim** | **Sim** (NDK 28 + 34/34 símbolos verificados + empacotado no APK) | **Pendente** (aguardando novo módulo de alimentação) |
| Silero VAD / Sherpa KWS / Whisper INT8 / Piper / Kokoro | **Sim** | **Sim** (ligados via JNI + 5 pacotes baixados com SHA-256/licenças OK no host) | **Pendente** (medição real de WER, latência, qualidade vocal, AEC e RAM/mA no S23 Ultra) |
| Seção "Voz do NIX" + 5 Modos + Filtro anti-código/JSON + Barge-in | **Sim** | **Sim** (`26/26` testes unitários PASS + `tsc` limpo + APK `1.18.13` verificado) | **Pendente** (teste interativo após deploy seguro) |
| NIX Vision Offline (`1.18.11`) + 4 LLMs NPU (`1.18.10`) | **Sim (preservados)** | **Sim** (APKs `1.18.11` e `1.18.12` arquivados intactos) | **LLMs já validados; Vision & Áudio aguardando alimentação** |
