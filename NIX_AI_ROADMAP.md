# NIX_AI_ROADMAP.md — Plano Mestre S23 Ultra (SM-S918B)

> **Branch experimental:** `experimental/s23-ultra-ai-engine`  
> **Checkout isolado (WSL2 ext4):** `/home/nixdev/src/nix-s23-ai-engine`  
> **Responsável:** Maicon · **Continuidade:** Antigravity ↔ Codex  
> **Data de início:** 2026-12-07

---

## 1. Inventário do Ambiente de Desenvolvimento (`ESTRELINHA`)

Verificado sem downloads duplicados:

| Recurso | Local / Versão | Status |
| --- | --- | --- |
| SO Host | Windows 11 `10.0.26200` + WSL2 Ubuntu (`6.18.58.1-microsoft-standard-WSL2`) | Validado |
| Armazenamento livre (`C:\`) | ~98 GB disponíveis (`378G / 476G`) | Monitorar antes de downloads |
| ADB Windows (pareado com NIX) | `C:\Users\foxne\Downloads\platform-tools-latest-windows\platform-tools\adb.exe` (`37.0.3-16887417`) | Validado |
| Chave ADB pareada | `C:\Users\foxne\.android\adb_known_hosts.pb` contém `adb-RQCW102F76D-8BCfZ7` (06:00) | Pareado; aguardando IP:PORTA ativo |
| ADB WSL | `/home/nixdev/Android/Sdk/platform-tools/adb` (`37.0.3-16887417`) | Validado |
| Android SDK | `/home/nixdev/Android/Sdk` (`platforms/android-35`, `build-tools/35.0.0`, `36.0.0`, `ndk/28.2.13676358`) | Validado |
| Java / Gradle | OpenJDK `21.0.13.1`, Gradle `8.11.1` (`/home/nixdev/.local/opt/gradle-8.11.1`) | Validado |
| Node / pnpm / Rust / Python / CMake | Node `v24.11.1`, `pnpm`, `rustc`/`cargo`, Python `3.12.3`, CMake `3.28.3`, Clang | Validado |
| `scrcpy` / `ninja` | Ainda não instalados | Avaliar sob demanda |
| Cache local prévio (`poc/nora-nix-preview`) | `/home/nixdev/.cache/nix-nora-preview/`: `llama.cpp b12992` Android ARM64 (CPU-only) + `Qwen3-0.6B-Q8_0.gguf` (639 MB) | Reaproveitável |

---

## 2. Linhagem do Repositório e Preservação de Trabalhos Anteriores

Todos os checkouts anteriores em `/home/nixdev/src/*` e `C:\Users\foxne\Documents\Codex\...` foram preservados intactos. A branch `experimental/s23-ultra-ai-engine` foi criada em `/home/nixdev/src/nix-s23-ai-engine` a partir de `a1bc052`, preservando integralmente:

1. `379b66f` — Base pública NIX.AI `1.18.5` (`origin/main` avança apenas 1 linha no `README.md` em `4eba0cb`).
2. `419d075` (`nix/1.18.6-antigravity`) — Trabalho do Antigravity: `NixBatteryMonitor.java`, `NixSystemCompanion.java`, `NixNotificationListener.java`, `NixReminderReceiver.java`, `nix-vision.ts`, `nix-battery-sound.ts`, `nix-weather.ts`, `nix-google-calendar.ts`, `nix-google-home.ts`, correção de rodapé.
3. `28947b4` (`nix/animacoes-google-cores`) — Trabalho do Codex: animações naturais (`NixMotion`, `planNixIdleStep`, `blendNixEyeMotion`), melhorias Google/Firebase e Google Home Matter, seletor HSV (`NixColorPickerDialog.tsx`).
4. `21b75f4` e `a1bc052` (`poc/nora-nix-preview`) — Trabalho do Codex: PoC inicial de inferência offline no Android com `NixNora.java` + `llama.cpp b12992` (CPU) + `Qwen3-0.6B-Q8_0.gguf`.

---

## 3. Fases de Execução e Status

| Etapa | Descrição | Status | Entregável |
| --- | --- | --- | --- |
| 1 | Inspeção do ambiente, linhagem Git e branch `experimental/s23-ultra-ai-engine` | Concluída | `NIX_AI_ROADMAP.md` |
| 2 | Conexão ADB 100% sem fio com SM-S918B (`192.168.18.98`, mDNS TLS) + scripts portáteis | Concluída (`scrcpy` opcional) | `scripts/s23/adb-wifi.ps1`, `scripts/s23/adb-wifi.sh` |
| 3 | Diagnóstico completo do S23 Ultra (Android 17/One UI 9, `S918BXXUAGZIF`, CPU/GPU/NPU, bateria `-20 °C`, cold-throttling) | Concluída | `NIX_HARDWARE_REPORT.md` |
| 4 | Pesquisa de root sem USB (SM-S918B), verificação do `Root My Galaxy` (`v0.6.0` incompatível com `GZI8`/`GZIF`), Shizuku | Concluída | `NIX_ROOT_RESEARCH.md` |
| 5 | Exploração real do Snapdragon 8 Gen 2 (CPU Kryo `i8mm`, GPU Adreno 740 OpenCL 3.0, **NPU Qualcomm Hexagon HTP v73** via `llama.cpp b13045`) | **Concluída** (`HTP0` provado até `2.687 tok/s` em 0.6B e `888 tok/s` prefill / `16,0 tok/s` decode em `Qwen3-4B Q4_0`!) | `scripts/s23/run-bench.sh`, `NIX_MODEL_BENCHMARKS.md` |
| 6 | Comparação de motores e testes reais PT-BR + JSON Tool-Calling no SM-S918B (`Qwen3-0.6B-Q8_0` e `Qwen3-4B-Instruct-2507-Q4_0`) | **Concluída** (próximo passo: `Gemma 4 E4B` / `Qwen3-8B` após reparo do NTC) | `NIX_MODEL_BENCHMARKS.md`, `NIX_TEST_RESULTS.md` |
| 7 | Arquitetura modular do cérebro do NIX (Core, Intelligence Engine, Hardware Manager, Memory, Actions, Initiative) | Módulos TypeScript + 7 testes validados (`--strict`) | `NIX_AI_ARCHITECTURE.md`, `apps/nsh/nix-ai-engine.ts` |
| 8 | NIX Power Manager (calibrado `4,20 V` + `R_int = 0,18 Ω` real) + NIX Thermal Manager + Painel de Diagnóstico na UI | Código Java + TS + TSX (`SettingsSpaceView` → Avançado) compilado e testado | `NIX_POWER_MANAGER.md`, `NixHardwareTelemetry.java`, `NixDiagnosticsView.tsx` |
| 9 | APK experimental ARM64 (`com.nixdesk.app.nora`, `NIX.AI S23 NPU.apk`, 665 MB) com `llama.cpp b13045` residente (`libnix_server.so` + `libggml-htp-v73.so` + `libmtmd.so`) e Painel de Diagnóstico | **Compilado, assinado e verificado** (`apksigner` + `zipalign 16KB`); pronto para deploy via `scripts/s23/deploy-s23-npu-apk.sh` | `scripts/s23/build-s23-npu-apk.sh`, `scripts/s23/deploy-s23-npu-apk.sh` |

> **Nota sobre espelhamento `scrcpy` Wi-Fi:** `winget` está disponível no Windows (`ESTRELINHA`); caso deseje espelhamento sem fio sob demanda, basta executar `winget install Genymobile.scrcpy` (não instalado automaticamente para economizar espaço).

---

## 4. Regras de Segurança Obrigatórias

- **Não** desbloquear bootloader, flashear firmware, alterar partições ou executar ferramentas de root sem autorização expressa do Maicon (placa SUB com defeito = risco severo de brick sem USB).
- **Não** alterar proteções elétricas/térmicas da bateria nem forçar descargas profundas.
- **Aguardar** confirmação física do circuito da bateria (célula 10.000 mAh, BMS, switch, TP4056, refrigeração) antes de benchmarks intensivos/sustentados.
- **Nunca** expor ADB à internet (scripts restringem estritamente a RFC 1918).
- **Não** alterar nem fazer merge na `main`.


---

## 5. Marco Concluído — Sistema de Níveis de Inteligência Intercambiáveis (v1.18.8-s23npu)

- **Seletor recolhível `Nível do NIX`** integrado ao lado esquerdo da interface principal (**Baixa / Média / Alta / Automática**), preservando 100% do rosto e animações.
- **`NIX Intelligence Router` + Memória Universal Seletiva + Atalhos diretos sem inferência** implementados e cobertos por `13 / 13` testes unitários.
- **Solução `--no-host` na NPU Hexagon HTP v73** descoberta, validada em hardware real (`gemma-4-E4B-it-Q4_0.gguf` a `978,08 t/s` prefill e `11,91 t/s` decode com `gpu_busy = 0%`) e integrada automaticamente ao [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) para modelos > `2,5 GB`.
- **Suíte padronizada dos 3 níveis executada no SM-S918B** (`Qwen3-0.6B-Q8_0`, `Qwen3-4B-Instruct-2507-Q4_0`, `gemma-4-E4B-it-Q4_0`) com avaliação objetiva de qualidade PT-BR, memória seletiva, matemática, planejamento, tool-calling e humor.
- **Painel de Diagnóstico ampliado** com comparação lado a lado sequencial dos modelos instalados, notas **0 a 10** persistentes, importação de novos `.gguf` e atribuição manual de modelos aos níveis **Baixa**, **Média** e **Alta**.
- **Próxima fase (somente após validação contínua de segurança elétrica da bateria adaptada):** investigar aplicabilidade de `--no-host` em modelos maiores (`Qwen3-8B Q4_0`) e visão multimodal (`mmproj-gemma-4-E4B-it-Q8_0.gguf` via `libmtmd.so`).


---

## 6. Diretrizes de Memória Virtual (12 + 12 GB) e Escala de Modelos (Atualizado após Testes 8B e 14B)

- **Papel validado dos 12 GB de RAM Plus (`16 GiB` zRAM `lzo-rle` + UFS `loop34`):** libera `~7,5 – 8,0 GiB` de RAM física LPDDR5X ao comprimir apps/sistema Android (`~4×`), mas **não equivale a 24 GB de RAM física** porque pesos quantizados `Q4_0` são incompressíveis (`huge_pages` cresceu `9×` em 14B `-lm none`) e streaming via UFS 4.0 (`1,6 GiB/s` F2FS) é ~40× mais lento que LPDDR5X.
- **Teto prático aprovado no S23 Ultra:** modelos até **`8B Q4_0` (`4,45 GiB`)** com **offload parcial na NPU Hexagon `HTP0` (`-ngl 24..28 --no-host 1`)**, Flash Attention (`-fa on`), KV Cache quantizado (`-ctv q8_0`) e carregamento dinâmico de 1 modelo por vez.
- **Modelos de 12B (limítrofe), 14B (reprovado em teste real: `3,07 t/s` pp, `< 0,27 t/s` tg, `PSI full 31,8%`), 20B, 30B MoE e Muse Glimmer 30B:** **não aprovados** para o S23 Ultra; reservados para o PC principal futuro (Ryzen 5 5500 + 32 GB RAM + RX 5700 XT).
- **Próximas otimizações de motor (sem root, preservando proteções):** integrar `-fa on`, `-ctv q8_0` e retry automático de offload parcial `-ngl 24 --no-host` no [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) quando `-ngl 99 --no-host` exceder o limite de `~3,3 GiB` de IOVA do Hexagon v73.


---

## 7. Marcos Concluídos — NIX Vision Offline (`1.18.11`) e Preparação NIX Hearing & Voice Offline (`1.18.12`)

- **NIX Vision Offline (`1.18.11-s23npu`, build `36` — preservado em `/home/nixdev/nix-build/s23-npu-exp/archive/NIX.AI-1.18.11-s23npu-build36.apk`):** captura sob demanda (frontal/traseira) e galeria 100% offline via `libmtmd.so` (`-mm` / `-mmdev none` CPU Kryo + `HTP0 --no-host` LLM), troca temporária para `Gemma 4 E4B` preservando a conversa e filtro endurecido anti-vazamento de memórias para Qwen.
- **NIX Hearing & Voice Offline — Preparação (`1.18.12-s23npu`, build `37`):**
  - Confirmado que `libsherpa-onnx-c-api.so` (`v1.12.26`) + `libonnxruntime.so` já estão no APK com **Silero VAD + Sherpa KWS + Whisper ONNX + Zipformer + Kokoro-82M + Piper VITS**.
  - Implementados [nix-hearing-voice.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-hearing-voice.ts), [NixAudioPipeline.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixAudioPipeline.java), SSE streaming (`stream: true`) em [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java), [NixAudioPrivacyBar.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixAudioPrivacyBar.tsx), kill switches padrão OFF (microfone e câmera) e card de diagnóstico multimodal em [NixDiagnosticsView.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixDiagnosticsView.tsx).
  - Validado no notebook (`24 / 24` testes unitários PASS, `tsc` limpo, `test_plugin.py` PASS, APK `1.18.12-s23npu` compilado e verificado).
  - **Próximo passo após validação do novo módulo de alimentação no S23 Ultra:** baixar pacotes neurais locais (`silero_vad`, `whisper-int8`, `piper-pt_BR`, `kokoro-int8`), acoplar o wrapper JNI fino sobre `libsherpa-onnx-c-api.so` e validar em campo com `Gemma 4 E4B` e `Qwen3-4B`.


- **NIX Hearing & Voice JNI + "Voz do NIX" (`1.18.13-s23npu`, build `38`):**
  - Wrapper JNI nativo ARM64 (`libnix_sherpa_jni.so`, 16 KB aligned, `34/34` símbolos `SherpaOnnx*` verificados) conectando **Silero VAD**, **Sherpa KWS**, **Whisper INT8 PT-BR**, **Piper VITS PT-BR** e **Kokoro-82M INT8** diretamente ao [NixAudioPipeline.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixAudioPipeline.java) com `AudioTrack` + RMS real para animações.
  - Pacotes neurais locais baixados, extraídos e validados por SHA-256 + licenças no notebook (`/home/nixdev/.cache/nix-s23-audio-packs/PACKS_MANIFEST.json`); deploy bloqueado até confirmação do novo módulo de alimentação (`NIX_POWER_MODULE_VALIDATED=1`).
  - Nova seção **`Voz do NIX`** em Configurações ([NixVoiceSettings.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixVoiceSettings.tsx)) com escolha de motor/voz, amostra ao vivo, velocidade, tom, volume, qualidade Econômica vs Natural, persistência permanente e **total independência dos níveis Baixa/Média/Alta**, além dos **5 modos de conversação** (`Texto`, `Pressionar para falar`, `Palavra "NIX"`, `Conversação contínua` autorizada, `Modo silencioso`).


- **NIX Soft Glow + Menu Unificado + NIX Live (Local & Online) + Pacotes Multimodais Completos (`1.18.14-s23npu`, build `39`):**
  - Sistema visual reutilizável **NIX Soft Glow** em [nix-soft-glow-theme.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-soft-glow-theme.ts) e [NixSoftGlow.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixSoftGlow.tsx) (paleta `#151321` / `#B89CFF` / `#9D6CFF` / `#F2EDFF` / `#A79DBB`, brilho assimétrico radial no canto inferior esquerdo acompanhando dinamicamente a cor do tema do usuário, vidro escuro translúcido, reflexo interno suave, borda fina em gradiente e transições `210 ms` `opacity`/`transform` com ~0% carga contínua de GPU).
  - Menu flutuante unificado [NixQuickMenu.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixQuickMenu.tsx) acionado por um único botão de ajustes deslizantes (sliders), recolhido por padrão, fechamento ao tocar fora, responsivo em retrato e paisagem, com 4 opções (`Nível`, `Visão`, `Voz` e `Live` local/online), preservando 100% dos olhos, expressões e animações faciais.
  - Pacote visual **`mmproj-gemma-4-E4B-it-Q8_0.gguf` (`533 MB`, `ggml-org` oficial)** preparado e validado por SHA-256 + cabeçalho `GGUF` junto aos 5 pacotes neurais de audição/voz via [prepare-multimodal-packs.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/prepare-multimodal-packs.sh) (deploy unificado protegido em [deploy-multimodal-packs.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/deploy-multimodal-packs.sh)).
