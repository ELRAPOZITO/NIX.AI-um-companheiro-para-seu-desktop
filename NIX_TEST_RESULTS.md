# NIX_TEST_RESULTS.md — Registro Real de Testes e Validações

> **Branch:** `experimental/s23-ultra-ai-engine`  
> **Política:** Apenas resultados realmente executados e observados. Nenhum valor simulado.

---

## 1. Validações Executadas no Dispositivo Físico (`SM-S918B`)

### 1.1 Conexão ADB 100% Sem Fio (`2026-12-07 11:05`)
- **Comando:** `./scripts/s23/adb-wifi.sh status` e `./scripts/s23/adb-wifi.sh verify`
- **Transporte:** `adb-RQCW102F76D-8BCfZ7._adb-tls-connect._tcp` via mDNS TLS em `192.168.18.98:44417` (ADB `37.0.3-16887417`).
- **Resultados reais:**
  - `adb devices -l`: **PASS** (`model:SM_S918B device:dm3q product:dm3qxxx`).
  - Shell Android (`getprop`): **PASS** (`SM-S918B`, Android 17 / API 37, One UI 9.0, `S918BXXUAGZIF`).
  - Transferência bidirecional (`push` + `pull` em `/data/local/tmp/nix-adb-roundtrip.txt`): **PASS** (`30 bytes`, payload íntegro, removido após o teste).
  - Consulta de pacotes (`pm list packages --user 0`): **PASS** (`com.nixdesk.app`, `com.nixdesk.app.teste`, `moe.shizuku.privileged.api`). *(Obs.: `pm list packages` sem `--user 0` emite `SecurityException` para o perfil Knox user 150, mas retorna os pacotes do usuário 0 normalmente).*

### 1.2 Sonda Nativa ARM64 CPU / OpenCL / Vulkan / Hexagon NPU (`2026-12-07 11:10`)
- **Artefato:** `scripts/s23/hw_probe/nix_hw_probe.cpp` compilado com `NDK 28.2.13676358` (`aarch64-linux-android35-clang++ -O2 -std=c++17`), binário `50 KB` enviado via ADB Wi-Fi e removido após a execução.
- **Resultados reais no SM-S918B:**
  - **CPU ARM64 ISA:** **PASS** — `8 cores`, `FP16=1`, `ASIMDHP=1`, `DOTPROD=1`, `I8MM=1`, `BF16=1`, `SVE=0`.
  - **GPU Adreno 740 OpenCL 3.0:** **PASS** — `/vendor/lib64/libOpenCL.so` carregado sem root, `6 CUs`, `GlobalMem=5522 MB`, `cl_khr_fp16=1`, `cl_khr_subgroups=1`, `cl_qcom_dot_product8=1`, `cl_arm_integer_dot_product=1`, kernel vetorial 1024 floats executado e validado (`c[0]=3.75 c[1023]=3.75`).
  - **GPU Adreno 740 Vulkan 1.3.128:** **PASS** — `Adreno (TM) 740`, `Heap[0]=11044 MB`, `QueueFamily[0]: count=3 (compute=1)`.
  - **NPU Qualcomm Hexagon (CDSP / FastRPC):** **PASS (acesso FastRPC confirmado)** — `open(/dev/adsprpc-smd, O_RDONLY)=OK`, `dlopen(libcdsprpc.so)=OK`, `rpcmem_alloc(4096)=OK (DMA/ION)`, `remote_handle64_open(...libQnnHtpV73Skel.so...&_unsignedpd=1)` retornou `0x80000406` (`AEE_ENOSUCH` — aguarda empacotamento do skel QNN em `ADSP_LIBRARY_PATH`).

### 1.3 Diagnóstico Elétrico e Térmico (`2026-12-07 11:06–11:07`)
- **Resultados reais:**
  - Bateria: `level=33%`, `voltage=3990–4057 mV` (`4123 mV` às 09:50), `current_now=-953 mA`, `current_avg=-707 mA`, `charge_counter=1576350 µAh`.
  - **Alerta crítico detectado:** `temperature=-200` (`-20,0 °C` em `BAT`, `MAINBATRAW`, `USB`) + `batteryCurrentEvent=0x40040000` causando **cold-throttling** (`cpu7` limitado a `2,227 GHz / 3,360 GHz` = `-34%`; `GPU Adreno 740` limitada a `348 MHz / 719 MHz` = `-52%`, `thermal_pwrlevel=6`).
  - Sensores SoC legíveis sem root: `cpuss` `39,2–44,4 °C`, `gpuss` `38,1–39,6 °C`, `nspss` (NPU) `37,1–38,6 °C`, `ddr` `40,2 °C`, `SKIN` `21,1 °C`.

### 1.4 Benchmarks Reais de Inferência Local no SM-S918B (`2026-12-07 11:21–11:33`)
- **Runtime:** `llama.cpp b13045` oficial Android ARM64 Snapdragon (`/data/local/tmp/nix-ai/b13045`), modelos armazenados no S23 Ultra (`/data/local/tmp/nix-ai/models/`, cópia temporária do 4B removida do notebook).
- **`llama-bench --list-devices`:** Detectou **`GPUOpenCL` (`QUALCOMM Adreno(TM) 740`, `5522 MiB`)** e **`HTP0` (`Hexagon Arch v73`, `domain=cdsp:3`)** sem root!
- **`Qwen3-0.6B-Q8_0.gguf` (604 MiB):**
  - CPU (`t=4`): `pp128 = 366,51 t/s`, `tg64 = 60,07 t/s`.
  - CPU (`t=6`): `pp128 = 297,92 t/s`, `tg64 = 45,16 t/s`.
  - GPU Adreno OpenCL (`GPUOpenCL`): `pp128 = 41,48 t/s` (`tg64` timeout > 75 s sob GPU capada em `348 MHz`).
  - **NPU Hexagon `HTP0`:** **`pp128 = 2.687,75 t/s`** (`7,3×` vs CPU), `tg64 = 53,61 t/s`, `nspss` subiu de `44,9 °C` → `59,6 °C`, `gpu_busy = 0%`.
- **`Qwen3-4B-Instruct-2507-Q4_0.gguf` (2,21 GiB, 4,02B):**
  - CPU (`t=4`): `pp128 = 5,12 t/s`, `tg64 = 12,51 t/s` (`cpu` pico `72,3 °C`).
  - GPU Adreno OpenCL (`GPUOpenCL`): `pp128 = 15,30 t/s` (`gpu_clk = 348 MHz`, `gpu_busy = 96%`, `tg64` timeout > 75 s).
  - **NPU Hexagon `HTP0`:** **`pp128 = 888,47 t/s`** (**`173×` vs CPU, `58×` vs OpenCL**), **`tg64 = 16,03 t/s`**, `npu` (`nspss`) `52,4 °C` → `71,4 °C`, `gpu_busy = 0%`!
  - **Chat PT-BR no `HTP0`:** TTFT `182,8 ms` (`700,2 t/s`), decode `15,83 t/s`, resposta natural em PT-BR sem alucinação.
  - **Tool-Calling JSON no `HTP0`:** TTFT `178,8 ms` (`704,5 t/s`), decode `15,41 t/s`, saída exata `{"tool": "set_reminder", "args": {"title": "Verificar temperatura da bateria", "minutes": 20}}` em `2,07 s`!
- **Descoberta elétrica medida sob carga real:** queda de `4.047 mV @ -571 mA` para `3.692 mV @ -2.488 mA` confirmou $R_{\text{int}} \approx 0{,}185\;\Omega$ (já calibrado em `nix-power-manager.ts`).

### 1.5 Revalidação Pós-Reinstalação da Bobina NFC / Indução (`2026-12-07 11:59–12:06`)
- **NTC & Segurança Elétrica:** `BAT` / `MAINBATRAW` restaurado de `-20,0 °C` → **`+26,0 °C`** em repouso (`+26,5 °C` a `+28,5 °C` sob carga real de IA). `SKIN`: `30,1 °C`. `USB` permanece em `-20,0 °C` (apenas placa SUB).
- **Clocks destravados:** `cpu7` `2.227 → 2.842 MHz` (**+27,6%**), `cpu3..6` `1.786 → 2.458 MHz` (**+37,6%**), GPU Adreno 740 `348 MHz (lvl=6)` → **`615–719 MHz (lvl=2→0)` (+76,7% a +106,6%)**. Observado `restricted_device_performance=1, 1` (*Perfil de desempenho Leve* da One UI; `low_power=0`).
- **Benchmarks comparativos pós-NTC (mesmos modelos/parâmetros `p=128, n=64`):**
  - `Qwen3-0.6B Q8_0`: CPU `t=4` `407,69 / 63,61 t/s` (**+11,2% / +5,9%**); CPU `t=6` `329,29 / 53,43 t/s` (**+10,5% / +18,3%**); GPU OpenCL `69,85 / 2,38 t/s` (**+68,4%** prefill, concluiu decode em `615 MHz` / `98%` busy); **NPU `HTP0`** `2.704,80 / 59,75 t/s` (**+0,6% / +11,5%**, `gpu_busy=0%`).
  - `Qwen3-4B-Instruct-2507 Q4_0`: CPU `t=4` `pp128` `50,74 t/s` frio / `45,28 t/s` quente (**+891% / +784%** vs `5,12 t/s`), `tg64` `10,48 t/s` (run quente); GPU OpenCL `pp128` `20,93 t/s` (**+36,8%** vs `15,30 t/s`, timeout em `tg64` com proteção térmica Samsung atuando normalmente `719→348 MHz`); **NPU `HTP0`** **`908,05 / 16,14 t/s`** (**+2,2% / +0,7%**), Chat PT-BR TTFT **`168,41 ms`** (`760,1 t/s`, **-7,9% TTFT**), Tool JSON TTFT **`164,75 ms`** (`764,8 t/s`, **-7,9% TTFT**), `gpu_busy=0%`, `MemAvailable = 7,54–7,60 GB`.

### 1.6 Compilação e Validação do APK Experimental (`NIX.AI S23 NPU.apk` · `com.nixdesk.app.nora`)
- **Artefato:** `/home/nixdev/nix-build/s23-npu-exp/NIX.AI S23 NPU.apk` (`665 MB`, `versionName=1.18.7-s23npu`, `versionCode=32`, `arm64-v8a`).
- **Verificações de integridade:** `apksigner verify --print-certs` **PASS** (SHA-256 `a23e4537727504f0ef1475fdd06da0e8b9e965da16747c5727e131f10532e991`), `zipalign -c -P 16 4` **PASS**, binários residentes confirmados dentro do APK (`libnix_server.so`, `libggml-hexagon.so`, `libggml-htp-v73.so`, `libmtmd.so`).
- **Deploy e abertura real no SM-S918B via ADB Wi-Fi (`2026-12-07 12:09`):**
  - `adb install -r "NIX.AI S23 NPU.apk"` → **`Success`** (coexistindo com `com.nixdesk.app` e `com.nixdesk.app.teste`).
  - Modelos pré-posicionados no UFS 4.0 do app (`/sdcard/Android/data/com.nixdesk.app.nora/files/models/`): `Qwen3-4B-Instruct-2507-Q4_0.gguf` (`2,2 GB`) e `Qwen3-0.6B-Q8_0.gguf` (`610 MB`).
  - Abertura inicial validada no aparelho (`PID=27258`, sem crash na inicialização).

---

## 2. Validações de Compilação e Testes Automatizados (Host `ESTRELINHA` WSL2)

- **Testes unitários Node (`apps/nsh/tests/nix-s23-power-thermal-ai.node.ts`):** **7 / 7 PASS** (`152 ms`) — incluindo validação de compensação OCV com $R_{\text{int}} = 0{,}18\;\Omega$ medido sob carga real de `2,49 A`.
- **Verificação estrita TypeScript (`tsc --noEmit --strict`):** **PASS** em `nix-power-manager.ts`, `nix-thermal-manager.ts`, `nix-ai-engine.ts` e testes.
- **Verificação sintática TSX (`esbuild`):** **PASS** em `NixDiagnosticsView.tsx` e `SettingsSpaceView.tsx`.
- **Compilação Java Android SDK 35 (`javac`) e `test_plugin.py`:** **PASS** (`NixHardwareTelemetry.java`, `NixBatteryMonitor.java`, `NixNora.java`, overlay `native-plugins.mjs`).

---

## 3. Próximos Passos (Prontos para Execução / Continuidade do Codex)

- [ ] **Reparo físico recomendado:** acoplar o termistor NTC (10 kΩ) da BMS na célula de 10.000 mAh para eliminar o alerta `-20,0 °C` e destravar os clocks completos da CPU (`3,36 GHz`) e GPU (`719 MHz`).
- [ ] **Integrar `llama.cpp b13045` (`libggml-hexagon.so` + `libggml-htp-v73.so`) ao `NixNora.java` / `NixLocalEngine`** em modo residente (`llama-server` loopback ou JNI) eliminando cold-start por turno e habilitando streaming de tokens na conversa do NIX.
- [ ] **Testar `Gemma 4 E4B` (multimodal) e `Qwen3-8B Q4_0`** na NPU Hexagon `HTP0` e empacotar/instalar APK experimental (`com.nixdesk.app.teste`) com o Painel de Diagnóstico (`Configurações → Avançado`) no SM-S918B.


---

## 4. Resultados da Suíte de Níveis de Inteligência e APK v1.18.8-s23npu (build 33)

### 4.1 Validações Automatizadas no Host (`ESTRELINHA` WSL2)

- **Compilação Java SDK 35 (`javac`):** **PASS** (`NixNora.java` com `--no-host` automático em `HTP0` para modelos > `2,5 GB`, `lastSwapMs`, `-c` dinâmico por nível, `enable_thinking: false` e limpeza de `<think>`/`<|thought|>` + `NixHardwareTelemetry.java`).
- **Verificação sintática TSX/TS (`esbuild`):** **PASS** (`App.tsx`, `nix-local-ai-state.ts`, `NixLevelSelector.tsx`, `MorphableStage.tsx`, `NixDiagnosticsView.tsx`).
- **Verificação estrita TypeScript (`tsc --noEmit --strict`):** **PASS** (`nix-power-manager.ts`, `nix-thermal-manager.ts`, `nix-ai-engine.ts`, `nix-intelligence-router.ts`).
- **Testes unitários Node (`node --test`):** **`13 / 13 PASS`** (`114 ms`) — cobrindo classificação de níveis, atalhos diretos sem inferência, roteamento automático com histerese anti-oscilação, fallbacks térmicos/RAM, memória universal seletiva (anti-vazamento de jogos/comidas/frutas), reconstrução textual de contexto, OCV com $R_{\text{int}} = 0{,}18\;\Omega$ e barreiras de ação/iniciativa.
- **Teste de overlay nativo Android (`test_plugin.py`):** **PASS**.

### 4.2 Validação Real no Galaxy S23 Ultra (`SM-S918B`, ADB Wi-Fi)

- **Descoberta e validação do `--no-host` na NPU Hexagon HTP v73:** `gemma-4-E4B-it-Q4_0.gguf` (`4,26 GiB`, `7,46 B` parâmetros) saltou de falha IOVA (`fastrpc_mmap`) / `49,29 / 7,26 t/s` em CPU para **`978,08 t/s` prefill (`19,8×`) e `11,91 t/s` decode (`+64%`)** em `HTP0` (`-ngl 99 --no-host 1`), com `gpu_busy = 0%` e bateria em `35,0 °C`.
- **Suíte padronizada dos 3 modelos (7 prompts idênticos via `libnix_server.so` em `HTP0`):**
  - **Baixa (`Qwen3-0.6B-Q8_0`):** carga `2,08 s`, TTFT `57,8 ms`, `51,36 t/s`, `MemAvail 6,42 GiB`, `BAT 35,6 °C`, nota objetiva média **`4,3 / 10`**.
  - **Média (`Qwen3-4B-Instruct-2507-Q4_0`):** carga `5,62 s`, TTFT `147,5 ms`, `14,16 t/s`, `MemAvail 4,20 GiB`, `BAT 36,6 °C`, nota objetiva média **`7,4 / 10`** (venceu em humor/espontaneidade `8,0/10` e empatou em JSON tool-calling `10/10` com metade do TTFT).
  - **Alta (`gemma-4-E4B-it-Q4_0`, `--no-host`):** carga `10,17 s`, TTFT `327,2 ms`, `11,35 t/s`, `MemAvail 1,75 GiB`, `BAT 36,6 °C` (corte térmico preventivo acionado ao final do 7º prompt contínuo em `CPU = 85,6 °C`), nota objetiva média **`9,1 / 10`** (destaque em matemática `10/10`, planejamento `9,5/10` e memória seletiva sem vazamento `9,5/10`).
- **Compilação, verificação e deploy do APK experimental atualizado:**
  - `NIX.AI S23 NPU.apk` (`com.nixdesk.app.nora`, `1.18.8-s23npu`, `versionCode 33`, `665 MB`, `apksigner` + `zipalign -c -P 16 4` OK).
  - Instalado via `adb install -r` (`Success`) preservando os 3 arquivos `.gguf` em `/sdcard/Android/data/com.nixdesk.app.nora/files/models/`.
  - Abertura validada no SM-S918B (`PID=12369`, zero crash).


---

## 5. Validação ao Vivo no SM-S918B — APK `1.18.9-s23npu` (build `34`)

### 5.1 Causas Raiz Corrigidas em relação à `1.18.8-s23npu`

1. **Visibilidade do seletor na interface principal ([MorphableStage.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/stage/MorphableStage.tsx) + [NixLevelSelector.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixLevelSelector.tsx)):** corrigida referência inexistente `!openingActive()` → `!props.opening` e removido o spread JSX `{...props.levelSelector!}`; `NixLevelSelector` passou a ler os sinais reativos diretamente, exibindo os 3 níveis (**Baixa**, **Média**, **Alta**), indicador discreto de carregamento (`switching`), modelo/backend reais e botão de restauração (`rollbackPrevious`) em caso de falha.
2. **Aceleração real na NPU Hexagon `HTP0` dentro do sandbox do app ([NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java)):** removida checagem prévia `File("/dev/adsprpc-smd").exists()` bloqueada por SELinux `untrusted_app` (mantendo fallback automático seguro para CPU se `HTP0` falhar). Com isso, `libnix_server.so` passou a executar **efetivamente em `-dev HTP0 -ngl 99`** dentro de `com.nixdesk.app.nora`, ativando `--no-host` automaticamente para o `gemma-4-E4B-it-Q4_0.gguf`.
3. **Troca real, descarga prévia de RAM, persistência e diagnóstico real ([NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) + [App.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/App.tsx) + [NixDiagnosticsView.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixDiagnosticsView.tsx)):** `emitStatus()` reporta apenas o modelo realmente em execução (`resident`, `activeModel`, `serverPid`, `contextLimit`, `noHostActive`, `lastSwapMs`, `switching`, `lastError`, `previousModel`); ao reiniciar o app, `effect()` restaura e carrega automaticamente o modelo do nível salvo.

### 5.2 Evidências Medidas ao Vivo no Galaxy S23 Ultra (`192.168.18.98:46669`, ADB Wi-Fi)

| Etapa (Operada pela UI do App) | Processos `libnix_server.so` | PID Ativo | Modelo & Flags Reais em Execução | `MemAvailable` | Bateria |
| --- | :---: | ---: | --- | ---: | ---: |
| **App encerrado (`force-stop`)** | **`0`** | — | nenhum (sem vazamento / sem órfãos) | `7,21 GiB` | `31,3 °C` |
| **1. Nível Média (NPU ativada)** | **`1`** | `10308` | `Qwen3-4B-Instruct-2507-Q4_0.gguf` (`-dev HTP0 -ngl 99 -c 2048`, troca `2.787 ms`) | `3,87 GiB` | `30,4 °C` |
| **2. Troca UI → Baixa** | **`1`** | `11794` | `Qwen3-0.6B-Q8_0.gguf` (`-dev HTP0 -ngl 99 -c 1024`) — PID `10308` encerrado | **`5,93 GiB`** (`+2,06 GiB` livres) | `30,4 °C` |
| **3. Troca UI → Média (meio da conversa)** | **`1`** | `13421` | `Qwen3-4B-Instruct-2507-Q4_0.gguf` (`-dev HTP0 -ngl 99 -c 2048`) — PID `11794` encerrado | `3,78 GiB` | `31,2 °C` |
| **4. Troca UI → Alta (meio da conversa)** | **`1`** | `16375` | `gemma-4-E4B-it-Q4_0.gguf` (`-dev HTP0 -ngl 99 -c 3072 --no-host`) — PID `13421` encerrado | `1,60 GiB` | `31,1 °C` |
| **5. Troca UI → Média (retorno)** | **`1`** | `18443` | `Qwen3-4B-Instruct-2507-Q4_0.gguf` (`-dev HTP0 -ngl 99 -c 2048`) — PID `16375` encerrado | **`3,98 GiB`** (`+2,38 GiB` livres) | `31,1 °C` |
| **6. Persistência após reinício completo** | **`1`** | `30666` | `gemma-4-E4B-it-Q4_0.gguf` (`-c 3072`) restaurado automaticamente no relançamento | `3,23 GiB` | `31,1 °C` |

- **Continuidade de conversa comprovada:** Turno 1 enviado no nível **Baixa (`Qwen3-0.6B`)** informando `"código azul 42"`; após alternar no meio da conversa para **Média** e **Alta (`gemma-4-E4B`, `HTP0 --no-host`)**, o Gemma 4 recuperou `"código azul"` do histórico reconstruído e respondeu corretamente `"12 vezes 3 é 36"`.
- **Verificações estáticas e unitárias:** `tsc --noEmit` (**zero erros** em todos os arquivos editados), `javac`, `esbuild`, `node --test` (**`13 / 13 PASS`**) e `test_plugin.py` (**PASS**).


---

## 6. Consolidação do Motor — APK `1.18.10-s23npu` (build `35`)

- **Catálogo unificado dos 4 modelos funcionais:** `Qwen3-0.6B-Q8_0.gguf`, `Qwen3-4B-Instruct-2507-Q4_0.gguf`, `gemma-4-E4B-it-Q4_0.gguf` e `Qwen3-8B-Q4_0.gguf` (todos selecionáveis e atribuíveis manualmente aos níveis Baixa / Média / Alta em Configurações Avançadas).
- **Otimizações integradas ao [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) e [nix-ai-engine.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-ai-engine.ts):**
  - Perfis específicos por modelo respeitando o limite empírico de `~3,3 GiB` de IOVA do Hexagon HTP v73 (`SM8550`).
  - **Fallback progressivo de offload na NPU (`99 → 28 → 24 → 18` / `16`)** antes de recorrer à CPU Kryo.
  - **Flash Attention (`-fa on`)**, **KV Cache quantizado seguro por backend** (`f16/q8_0` no Gemma 4 `HTP0`, `f16/f16` em Qwen3 `HTP0` evitando `dspqueue_read 0x2e`, e `q8_0/q8_0` na CPU Kryo), **`-lm mmap`** e prioridade de descoberta para **armazenamento interno F2FS (`internalModelsDir`)** antes de FUSE externo.
  - Telemetria ampliada no painel de diagnóstico (`ngl`, `FA`, `KV`, `Load`, `F2FS/FUSE`).
- **Validações automatizadas:** **`14 / 14 PASS`** (`node --test`), `tsc --noEmit` (**zero erros** em todos os arquivos editados), `tsc --strict`, `javac`, `esbuild` e `test_plugin.py` (**PASS**).
- **APK verificado:** `NIX.AI S23 NPU.apk` (`com.nixdesk.app.nora`, `1.18.10-s23npu`, `versionCode 35`, `665 MB`, `apksigner` + `zipalign -c -P 16 4` OK).
- **Documentação estratégica criada:** [NIX_MUSE_ANALYSIS.md](file:///home/nixdev/src/nix-s23-ai-engine/NIX_MUSE_ANALYSIS.md) e [NIX_VISION_RESEARCH.md](file:///home/nixdev/src/nix-s23-ai-engine/NIX_VISION_RESEARCH.md).


---

## 7. Validações da Versão `1.18.11-s23npu` (build `36`) — NIX Vision Offline, Memória Seletiva Endurecida e Diagnóstico F2FS

- **Verificação de armazenamento F2FS vs FUSE no SM-S918B:** confirmado a partir do `ps` real da `1.18.10-s23npu` que os 4 modelos pré-posicionados via `adb push` permanecem em **FUSE externo** (`/storage/emulated/0/Android/data/com.nixdesk.app.nora/files/models/`, `1,3 GiB/s`), pois `adb` sem root não escreve em `/data/user/0/...`. Implementada em [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) e [NixDiagnosticsView.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixDiagnosticsView.tsx) a contagem transparente (`F2FS=X, FUSE=Y`) e a ação opcional **`migrateToF2fs`** (cópia atômica com verificação de bytes dentro do sandbox do app, sem root).
- **Recuperação seletiva endurecida para modelos Qwen ([nix-intelligence-router.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-intelligence-router.ts)):** segmentação por cláusulas (`\n`, `;`, `.`), expansão de stopwords PT-BR e bloqueio estrito de domínio para jogos/comidas/frutas/lazer quando a pergunta atual não menciona esse tema (impedindo que `Qwen3-0.6B` e `Qwen3-4B` recebam preferências fora de contexto no prompt).
- **Testes automatizados no host (sem carga intensa no S23 Ultra):**
  - `node --test` (`nix-intelligence-router.node.ts`, `nix-s23-power-thermal-ai.node.ts`, `nix-vision.node.ts`): **`19 / 19 PASS`** (`120 ms`).
  - `javac` (SDK 35), `esbuild`, `tsc --noEmit` (**zero erros** em todos os arquivos editados), `tsc --strict` e `test_plugin.py`: **PASS**.
- **Testes intensivos no SM-S918B (incluindo download do `mmproj-gemma-4-E4B-it-Q8_0.gguf` e execução de [run-vision-suite.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/run-vision-suite.sh)):** **aguardando confirmação do Maicon** após instalação e validação do novo módulo de alimentação.


---

## 9. Verificação Automatizada — NIX Hearing & Voice Offline (`1.18.12-s23npu`, build `37`)

> **Segurança elétrica mantida:** Todos os testes e compilações abaixo foram executados **exclusivamente no notebook (`ESTRELINHA`)**, sem estressar o SM-S918B antes da validação do novo módulo de alimentação. O APK anterior **`1.18.11-s23npu` (build `36`, NIX Vision Offline)** foi preservado intacto em `/home/nixdev/nix-build/s23-npu-exp/archive/NIX.AI-1.18.11-s23npu-build36.apk`.

| Verificação | Resultado | Detalhes |
| --- | --- | --- |
| Testes unitários (`node --import tsx --test`) | **24 / 24 PASS** (`0` falhas) | 5 novos casos em [nix-hearing-voice.node.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/tests/nix-hearing-voice.node.ts) + 4 de visão + 7 de roteador/memória + 8 de energia/térmica/catálogo |
| TypeScript (`tsc --noEmit -p apps/nsh/tsconfig.json`) | **PASS (0 erros)** | Todos os arquivos criados/alterados (`nix-hearing-voice.ts`, `nix-local-ai-state.ts`, `NixAudioPrivacyBar.tsx`, `NixVisionBar.tsx`, `MorphableStage.tsx`, `NixDiagnosticsView.tsx`, `App.tsx`) limpos |
| Testes nativos Android (`test_plugin.py`, SDK 35) | **PASS** (`1 / 1 OK`) | Valida compilação `javac` + `d8` + merge do plugin Android |
| Build APK ARM64 (`scripts/s23/build-s23-npu-apk.sh`) | **PASS (`665 MB`)** | `com.nixdesk.app.nora`, `versionCode=37`, `versionName=1.18.12-s23npu`, `apksigner` + `zipalign -P 16` OK; `libsherpa-onnx-c-api.so`, `libonnxruntime.so`, `libmtmd.so`, `libnix_server.so` e `libggml-htp-v73.so` verificados no pacote |
| Testes em hardware SM-S918B | **Pendente (em pausa segura)** | Aguardando confirmação da instalação e validação do novo módulo de alimentação |


---

## 10. Verificação Automatizada — Integração JNI Sherpa, Pacotes Locais e "Voz do NIX" (`1.18.13-s23npu`, build `38`)

> **Segurança elétrica mantida:** Todas as compilações, downloads de pacotes neurais e verificações abaixo foram executados **exclusivamente no notebook (`ESTRELINHA`)**. Os APKs anteriores foram arquivados intactos em `/home/nixdev/nix-build/s23-npu-exp/archive/`:
> - `NIX.AI-1.18.11-s23npu-build36.apk` (NIX Vision Offline)
> - `NIX.AI-1.18.12-s23npu-build37.apk` (Audição & Voz Preparação)

| Verificação | Resultado | Detalhes |
| --- | --- | --- |
| Build JNI ARM64 (`scripts/s23/build-sherpa-jni.sh`) | **PASS (`22 KB`)** | NDK 28 `-Wall -Wextra -Werror --no-undefined`, 3 segmentos `LOAD` alinhados em `0x4000` (16 KB), `34/34` símbolos `SherpaOnnx*` resolvidos em `libsherpa-onnx-c-api.so`, `20` símbolos JNI exportados |
| Preparação e integridade dos pacotes neurais (`scripts/s23/prepare-audio-packs.sh`) | **PASS (`6` pacotes / `416 MB`)** | `silero_vad_v5` (MIT), `sherpa_kws` (Apache-2.0), `whisper_base_int8` (MIT), `piper faber/cadu` (CC0/MIT), `kokoro-int8-multi-lang-v1_0` (Apache-2.0; IDs PT-BR `42/43/44` verificados nos metadados ONNX) — manifesto em `/home/nixdev/.cache/nix-s23-audio-packs/PACKS_MANIFEST.json` |
| Testes unitários (`node --import tsx --test`) | **26 / 26 PASS (`0` falhas)** | Inclui 7 testes de Hearing/Voice (independência da identidade vocal, 5 modos, anti-código/JSON/Markdown, streaming PT-BR, anti-eco/barge-in) + 4 visão + 7 roteador + 8 energia/térmica |
| TypeScript (`tsc --noEmit -p apps/nsh/tsconfig.json`) | **PASS (0 erros nos arquivos alterados)** | `nix-hearing-voice.ts`, `nix-local-ai-state.ts`, `NixVoiceSettings.tsx`, `NixAudioPrivacyBar.tsx`, `SettingsSpaceView.tsx`, `NixDiagnosticsView.tsx`, `App.tsx` limpos |
| Testes nativos Android (`test_plugin.py`, SDK 35) | **PASS (`1 / 1 OK`)** | Valida compilação `javac` (incluindo `NixSherpaJni.java` e `NixAudioPipeline.java`) + `d8` + merge |
| Build APK ARM64 (`1.18.13-s23npu`, build `38`) | **PASS (`665 MB`)** | `versionCode=38`, `versionName=1.18.13-s23npu`, `apksigner` + `zipalign -P 16` OK; inclui `libnix_sherpa_jni.so` (`21,9 KB`), `libsherpa-onnx-c-api.so`, `libonnxruntime.so`, `libmtmd.so`, `libnix_server.so` e `libggml-htp-v73.so` |
| Validação em hardware SM-S918B | **Pendente (pausa segura)** | Aguardando confirmação do Maicon após instalação e validação do novo módulo de alimentação |


---

## 11. Auditoria de Estabilidade e Suíte Integrada de 18 Blocos (`1.18.13-s23npu` Hardened)

- **Relatório completo:** [NIX_STABILITY_AUDIT_REPORT.md](file:///home/nixdev/src/nix-s23-ai-engine/NIX_STABILITY_AUDIT_REPORT.md)
- **Suíte de validação (18 blocos):** [NIX_MULTIMODAL_VALIDATION_SUITE.md](file:///home/nixdev/src/nix-s23-ai-engine/NIX_MULTIMODAL_VALIDATION_SUITE.md) + harness protegido por trava elétrica [scripts/s23/run-multimodal-validation.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/run-multimodal-validation.sh) (`GATE_BLOCKED_OK` verificado).
- **Correções cirúrgicas de estabilidade aplicadas sobre `299bc7e` (sem novas funcionalidades):**
  - `AUD-01`: correção crítica dos fonemas PT-BR da palavra de ativação `"NIX"` em `keywords.txt` (`N IY1 K S`, `N IH1 K S`, `N IY1 K IH0 S`, `N IH1 K IH0 S`, `N IY1 K SH`, `OY1 N IY1 K S`) validados 100% contra `tokens.txt` do modelo KWS.
  - `AUD-02`: locks JNI dedicados por motor (`vadKwsLock`, `sttLock`, `ttsLock`) + `awaitTermination` em `dispose()` eliminando risco de Use-After-Free nativo em [NixAudioPipeline.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixAudioPipeline.java).
  - `AUD-03`: desligamento imediato de microfone e áudio ao ir para background via `NixAudioPipeline.foreground(false)` em [SuperLooiApplication.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/SuperLooiApplication.java).
  - `AUD-04`: limpeza de processo órfão `libnix_server.so` na inicialização + recuperação automática única após crash inesperado em [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java).
- **Preservação:** commit `299bc7e` intacto no histórico Git; APKs arquivados em `/home/nixdev/nix-build/s23-npu-exp/archive/` (`1.18.11-build36`, `1.18.12-build37` e `1.18.13-build38-rc1`).
- **Hardware SM-S918B:** continua em pausa segura até confirmação do Maicon sobre instalação e validação do novo módulo de alimentação.


---

## 12. Atualização `1.18.14-s23npu` (build `39`) — NIX Soft Glow, Menu Unificado, NIX Live e Pacote Multimodal Completo

- **Testes automatizados no notebook:** `28 / 28` unitários **PASS** (incluindo [nix-soft-glow.node.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/tests/nix-soft-glow.node.ts)), `tsc --noEmit` limpo em todos os arquivos tocados e `test_plugin.py` (SDK 35) **PASS**.
- **Pacotes multimodais verificados no notebook (`PACKS_MANIFEST.json`, `7` pacotes totais):** `silero_vad_v5`, `sherpa_kws` (ARPAbet PT-BR), `whisper_base_int8`, `piper faber/cadu`, `kokoro-int8-multi-lang-v1_0` e **`mmproj-gemma-4-E4B-it-Q8_0.gguf` (`533 MB`, cabeçalho `GGUF` + SHA-256 validados)**.
- **Preservação de APKs:** `1.18.13-s23npu` endurecido (commit `619c925`) arquivado em `/home/nixdev/nix-build/s23-npu-exp/archive/NIX.AI-1.18.13-s23npu-build38-hardened.apk` junto às versões `1.18.11`, `1.18.12` e `1.18.13-rc1`.
- **Segurança elétrica:** `1.18.14-s23npu` compilado no notebook; envio dos pacotes multimodais ao S23 Ultra permanece protegido por `NIX_POWER_MODULE_VALIDATED=1` até confirmação do novo módulo de alimentação.


---

## 13. Atualização `1.18.14-s23npu` (build `39`) — NIX Live Completo (Local + Online), Guardas de Privacidade e Prévias Visuais

- **Testes automatizados (`32 / 32 PASS`):** adicionados 4 novos cenários em [nix-live-config.node.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/tests/nix-live-config.node.ts) provando bloqueio de fallback automático à nuvem, exigência de autorização + chave no Vault para Online, preservação de identidade/contexto sem vazamento de memórias pessoais à nuvem e recolhimento automático do menu ao iniciar Live.
- **Documentação:** criado [NIX_LIVE_ARCHITECTURE.md](file:///home/nixdev/src/nix-s23-ai-engine/NIX_LIVE_ARCHITECTURE.md) com validação oficial de Gemini Live API & OpenAI Realtime API (protocolos, modelos, custos).
- **Instalação ADB Wi-Fi preparada:** [scripts/s23/install-1.18.14-wifi.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/install-1.18.14-wifi.sh) (usa `adb install -r`, sem apagar dados, mantendo `NIX_POWER_MODULE_VALIDATED=1` para transferência dos pacotes neurais e suíte no S23 Ultra).
- **APKs arquivados intactos em `/home/nixdev/nix-build/s23-npu-exp/archive/`:** `1.18.11-build36`, `1.18.12-build37`, `1.18.13-build38-rc1`, `1.18.13-build38-hardened`, `1.18.14-build39-rc1`, `1.18.14-build39-75112b4`, `1.18.14-build40-dee2b84`, `1.18.14-build41-02e5dc0`, `1.18.14-build42-f9aaf88`, `1.18.15-build43-33c67f4`, `1.18.16-build44-ddb54e9`, `1.18.16-build45-2cdf2ef` e `1.18.17-build46-cfb42f9`.

## 2026-12-07 — Correção Visual NIX Soft Glow (`1.18.14-s23npu`, build `40`, pós-teste real no S23 Ultra)
- **Causas-raiz reais identificadas na fotografia do SM-S918B:**
  1. **Recorte quadrado/retangular no botão Sliders e no menu:** o aplicativo `nsh` renderiza `<Canvas>` nativamente via Skia no Android (não via WebView HTML/CSS). Em `build 39`, `drawSoftGlowSurface` preenchia `cx.fillRect(0, 0, width, height)` com gradiente radial grande (`maxDim * 0.68`) dentro de um `inset` curto (`5–6 px`), fazendo o brilho ainda ter opacidade `~0,30` ao bater na borda retangular do `<Canvas>`.
  2. **Lavagem excessiva da iluminação interna e divisórias marcadas:** o bloom interno chegava a `0,28` de alpha e as divisórias usavam `0,075`.
  3. **Corte da barra inferior (`nix-conversation-bar`) e interferência de layout:** `<NixQuickMenu />` estava montado dentro do bloco superior `shrink-0` da `Layer 40` (`flex-col justify-between`), empurrando a barra de mensagens para baixo da área visível ao abrir; além disso, o `paddingBottom` não tinha piso mínimo seguro quando o Android oculta a barra de navegação.
- **Correções aplicadas:**
  - `apps/nsh/nix-soft-glow-theme.ts`: adicionada função pura testada `computeSoftGlowOuterRings(inset, intensity, 12)` que garante matematicamente `outerEdgeDistance < inset - 1.0` para todos os anéis difusos; divisória suavizada (`0.075` -> `0.042`); destaque ativo refinado (`0.125` / `0.36`).
  - `apps/nsh/ui/NixSoftGlow.tsx`: separação estrita entre (1) sombra e brilho externo difuso em 12 anéis concêntricos arredondados que zeram antes da borda do `<Canvas>`, (2) corpo de vidro fosco escuro `#151321` + iluminação interna contida (`0.145 / 0.072 / 0.018 / 0`) 100% recortada por `traceRoundedRect` + `cx.clip()`, e (3) contorno assimétrico fino (`1.15 px`). Removida `margin` negativa de `NixSoftGlowSurface` para evitar recorte por `ViewGroup` pai no Android.
  - `apps/nsh/ui/NixQuickMenu.tsx` e `apps/nsh/ui/stage/MorphableStage.tsx`: `<NixQuickMenu />` promovido para overlay absoluto independente (`zIndex: 55`) desacoplado do fluxo de `Layer 40` e dos olhos (`Layers 0–20`); botão Sliders (`inset=14`) e painel (`inset=16`) posicionados como irmãos absolutos diretos sem `margin` negativa; `paddingBottom` mínimo seguro (`Math.max(effectiveInsets().bottom, keyboardFrame().height, 14) + 12`); `maxPanelHeight` calibrado para retrato e paisagem sem sobrepor a barra inferior.
- **Validação automatizada e empacotamento:**
  - `tsc --noEmit` nos arquivos tocados: `TSC_TOUCHED_FILES_CLEAN`.
  - Testes Node: `33/33 PASS` (incluindo regressão matemática anti-recorte em `apps/nsh/tests/nix-soft-glow.node.ts` para `inset = 10, 12, 14, 16`, paleta lilás `#B89CFF`/`#9D6CFF` e tema customizado `#22D3EE`).
  - Teste de plugin Android: `1/1 PASS`.
  - APK compilado e verificado: `/home/nixdev/nix-build/s23-npu-exp/NIX.AI S23 NPU.apk` (`versionCode=40`, `versionName=1.18.14-s23npu`, `apksigner` OK, `zipalign -c -P 16 4` OK, `7/7` bibliotecas `.so` presentes).
  - **Restrição mantida:** trava `NIX_POWER_MODULE_VALIDATED=1` preservada; nenhum pacote neural transferido nem benchmark intensivo executado; validação visual final aguarda instalação no SM-S918B via `adb install -r`.

## 2026-12-07 — Eliminação do Vazamento Horizontal na Base do NIX Soft Glow (`1.18.14-s23npu`, build `41`, validado em tela real do SM-S918B)
- **Diagnóstico:**
  - Confirmado via ADB que o SM-S918B ainda estava na `build 39`, e identificado que múltiplos anéis externos retangulares arredondados com gradiente radial longo (`maxDim * 0.86`) também criariam uma faixa paralela à base reta sob o canto inferior esquerdo.
- **Solução definitiva aplicada:**
  - Removidos integralmente todos os anéis externos retangulares/expandidos em `apps/nsh/ui/NixSoftGlow.tsx`.
  - Substituído por um **único halo circular puro (`cx.arc`)** calculado por `computeSoftGlowCornerBloom(width, height, inset, radius)` em `apps/nsh/nix-soft-glow-theme.ts`, ancorado estritamente na curva do canto inferior esquerdo com `inset=16` (botão Sliders) e `inset=18` (menu flutuante) e folga matemática `>= 4 px` antes das bordas esquerda e inferior do `<Canvas>` no ponto onde o alpha chega a `0,000`.
  - Mantidos o vidro fosco escuro `#151321` com iluminação interna 100% recortada (`cx.clip()`), o contorno assimétrico fino (`1.2 px`) e a sombra discreta (4 anéis escuros contidos).
- **Validação real no Galaxy S23 Ultra (SM-S918B, `2316×1080`, `adb install -r` preservando dados):**
  - Testes automatizados: `tsc --noEmit` limpo, `33/33 PASS` no Node, `1/1 PASS` no plugin Android.
  - APK instalado e verificado: `versionCode=41`, `versionName=1.18.14-s23npu`, `apksigner` OK, `zipalign -c -P 16 4` OK, `7/7` bibliotecas `.so`.
  - **Inspeção visual e por pixel em captura real do aparelho (`screencap`):**
    - Botão Sliders e menu aberto exibem halo orgânico curvo restrito ao canto inferior esquerdo, sem base reta brilhando e sem recorte quadrado.
    - Medição direta nos pixels reais do menu aberto (`bounds [88,270][808,872]`, borda do cartão em `y=821`, borda do canvas em `y=872`): já em `y=825` (4 px abaixo da borda) o delta sob a base reta (`x=220..380`) caiu para `2–3` níveis RGB (idêntico ao fundo), e na transição da borda do canvas (`y=870 -> 872 -> 875`) a variação é `0` (`[1, 0, 1, 1, 2, 4]`).
    - Barra inferior `nix-conversation-bar` (`[446,844][1964,1007]`) e olhos centrais (`[371,315][1945,765]`) 100% preservados sem corte nem deslocamento.
  - **Segurança da alimentação mantida:** trava `NIX_POWER_MODULE_VALIDATED=1` preservada; nenhum pacote neural transferido nem benchmark executado.

## 2026-12-08 — Novos Ícones Minimalistas Nível e Visão (`1.18.14-s23npu`, build `42`)
- **Alterações aplicadas no componente real (`apps/nsh/ui/NixSoftGlow.tsx` e `apps/nsh/ui/NixQuickMenu.tsx`):**
  - **Nível (`level`):** redesenhado para 3 cápsulas verticais arredondadas (`rx = w/2`) em alturas crescentes (`5.6 -> 10.0 -> 14.4`), traço fino (`1.55`) e preenchimento interno macio (`12%` normal / `24%` ativo).
  - **Visão (`vision`):** redesenhado para olhinho minimalista com pálpebras suaves em curvas cúbicas, íris redondinha preenchida suavemente (`15%` / `28%`), pupila redondinha central e estrelinha (*sparkle*) de 4 pontas integrada ao canto superior direito.
  - **Living Light ativo:** adicionada micro-aura circular contida (`alpha 0.28 -> 0`, raio `10.5` dentro de `24×24`, zero vazamento) quando o ícone está ativo/selecionado no menu, no botão Sliders aberto e na captura rápida de visão no Live.
  - **Preservação integral:** demais ícones (`sliders`, `voice`, `live`, `chevron`, `back`), halo circular NIX Soft Glow, animação suave de `210 ms`, olhos, animações faciais, funcionalidades e trava `NIX_POWER_MODULE_VALIDATED=1` mantidos intactos.

## 2026-12-08 — Redesign Minimalista da Interface Principal (`1.18.15-s23npu`, build `43`)
- **Limpeza da tela principal (`apps/nsh/ui/stage/MorphableStage.tsx`):**
  - Removidos da tela principal: identificação `NIX.AI`, relógio, texto "Toque para reagir" (preservando integralmente o toque interativo nos olhos) e exibição padrão da barra de conversa.
  - Removido o antigo botão de microfone Live da barra de conversa inferior (mesmo quando ela estiver visível).
- **Menu rápido minimalista normal (`apps/nsh/ui/NixSoftGlow.tsx`, `apps/nsh/ui/NixQuickMenu.tsx`, `apps/nsh/ui/NixStageChrome.tsx`):**
  - Abandonado o efeito NIX Soft Glow — Living Light do menu rápido e do botão de abertura, substituído por fundo escuro discreto (`rgba(21, 19, 33, 0.88–0.94)`) com contorno sutil e zero brilho externo ou vazamento.
  - Botão do menu reposicionado no canto superior esquerdo, circular (`44×44`), alinhado horizontalmente com Microfone e Configurações, utilizando o ícone de **4 quadradinhos arredondados** (`grid`).
  - Preservados os ícones aprovados (`Nível` 3 cápsulas arredondadas crescentes, `Visão` olhinho com estrelinha, `Voz` microfone minimalista, `Live` ondas sonoras arredondadas) e todos os submenus.
- **Barra de conversa opcional (`apps/nsh/nix-look.ts`, `apps/nsh/ui/NixLookSettings.tsx`):**
  - Adicionada em **Configurações → Aparência** a opção persistente **Exibir barra de conversa** (`showConversationBar`), desativada por padrão (`false`) e salva permanentemente via `store.setNixLook()` sem desativar a IA nem apagar histórico.
- **Novo botão circular de microfone superior (`apps/nsh/nix-normal-mic.ts`, `apps/nsh/App.tsx`, `MorphableStage.tsx`):**
  - Posicionado imediatamente à esquerda das Configurações com o mesmo tamanho (`44×44`), alinhamento e acabamento discreto.
  - Estritamente separado do NIX Live (NUNCA inicia NIX Live, Gemini Live API ou OpenAI Realtime API): usa exclusivamente o pipeline normal (`startPushToTalk` → Whisper INT8 → motor normal de conversação → resposta falada via voz configurada do NIX), com indicadores discretos de escuta, processamento e fala, interrupção por toque e aviso amigável sem fallback à nuvem caso falte pacote neural.
- **Validação automatizada:** `tsc --noEmit` limpo (`TSC_REDESIGN_CLEAN`), `37/37 PASS` no Node (incluindo `tests/nix-normal-mic.node.ts`), `1/1 PASS` em `test_plugin.py`, trava `NIX_POWER_MODULE_VALIDATED=1` preservada.

## 2026-12-08 — NIX Organic Face Physics, Thinking Mode 3.0 e Thinking & Discovery (`1.18.16-s23npu`, build `44`)
- **Remoção das animações aleatórias antigas (`apps/nsh/store.ts`):**
  - Desativados os ciclos automáticos antigos de animações avulsas/aleatórias (`LEGACY_RANDOM_FACE_ANIMATIONS_ENABLED = false`), preservando `RobotFace.tsx`, `nix-interactions.ts`, `nix-catalog-animations.ts` e `nix-eye-animation.ts` intactos como backup de referência.
- **NIX Organic Face Physics (`apps/nsh/nix-organic-face-physics.ts`, `apps/nsh/ui/NixOrganicFace.tsx`):**
  - Olhos retangulares verticais arredondados (`58×90`, raio `19`, distância entre centros `102`, sem pupilas) + iluminação suave configurável + boquinha neutra centralizada com física própria + linguinha arredondada e 3 pontinhos compartilhando exatamente o mesmo gradiente unificado (`#FFF8DB -> #FFF0B1` padrão, acompanhando automaticamente a cor escolhida pelo usuário).
  - Spring Physics independente da taxa de quadros (`<= 1/120 s` sub-stepping, zero alocação por frame) com presets diferenciados (Olho esq `190/15`, Olho dir `170/14`, Boca `145/13`, Língua `170/14`), alongamento horizontal limitado a `<= 9%` e inclinação extra a `<= 5°`, preservando posição e velocidade em interrupções.
  - Loop único centralizado (`60 FPS` alvo) com suspensão automática em segundo plano (`lifecycle() !== "active"`).
- **NIX Thinking Mode 3.0 & Thinking & Discovery (`apps/nsh/App.tsx`, `nix-organic-face-physics.ts`):**
  - Ativado exclusivamente após envio real da solicitação (nunca ao digitar); streaming SSE (`stream: true`) sempre habilitado no motor local para resposta progressiva estilo ChatGPT; Descoberta ("Tive uma ideia!", `~740 ms`, boca em O, olhos subindo/alongando, linguinha recolhendo e 3 pontinhos sumindo) disparada uma única vez no primeiro trecho válido após filtro de `<think>`/`<|thought|>`; cancelamentos e erros retornam suavemente ao repouso sem simular descoberta.
  - Boca sincronizada com o RMS real da reprodução de áudio (com arquitetura pronta para visemas/fonemas futuros e língua sempre recolhida durante a fala).
- **Correções do Menu Rápido e Configurações (`MorphableStage.tsx`, `NixQuickMenu.tsx`, `NixLookSettings.tsx`, `nix-look.ts`):**
  - Botão circular superior esquerdo alinhado simetricamente ao botão de configurações (`safeArea().left + 16` vs `safeArea().right + 16`), eliminando o deslocamento causado por `cutoutInsets.left` em paisagem.
  - Rolagem vertical corrigida em todos os 4 submenus (`Nível`, `Visão`, `Voz`, `Live`) com cabeçalho e botão Voltar fixos + `<Scroll class="flex-1 min-h-0" scrollbar={true}>` isolado contra vazamento de gestos para o rosto.
  - Nova aba **Rosto e Física** em **Configurações → Aparência** com os 15 controles persistidos permanentemente via `store.setNixLook()`.
- **Validação automatizada e APK:**
  - `tsc --noEmit`: limpo (`TSC_ORGANIC_FACE_CLEAN`).
  - Testes Node: `45/45 PASS` (incluindo `tests/nix-organic-face-physics.node.ts`).
  - Plugin Android: `1/1 PASS`.
  - APK `1.18.16-s23npu` (`build 44`) compilado, assinado e verificado; instalação no S23 Ultra aguardando aprovação das prévias animadas interativas pelo usuário (trava `NIX_POWER_MODULE_VALIDATED=1` preservada).

## 2026-12-08 — Botão Chat ON/OFF e Alinhamento Simétrico do Menu Rápido (`1.18.16-s23npu`, build `45`)
- **Novo botão circular Chat ON/OFF (`MorphableStage.tsx`, `NixSoftGlow.tsx`, `App.tsx`):**
  - Posicionado imediatamente à esquerda do Microfone, formando a ordem exata **Chat ON/OFF → Microfone → Configurações** com tamanho (`44×44 dp`), alinhamento e acabamento idênticos.
  - Ícone minimalista arredondado de balão de conversa (`chat`), indicador visual discreto de ativo/inativo, transição suave (`200 ms`, opacidade + `translateY`) ao mostrar/ocultar `nix-conversation-bar` sem deslocar olhos ou boca, e persistência permanente sincronizada com `showConversationBar` em Configurações → Aparência.
- **Correção real do posicionamento do botão superior esquerdo (`nix-normal-mic.ts`, `MorphableStage.tsx`):**
  - Causa-raiz confirmada no S23 Ultra (Android 15): em paisagem, `safeArea().left` reportava `~33,4 dp` (`~94 px`) por causa da câmera frontal centralizada na lateral esquerda enquanto `safeArea().right = 0`.
  - Adicionado `computeTopBarCornerInsets` aplicando `Math.min(safeLeft, safeRight) + 16` nos cantos superiores em paisagem (distância simétrica exata de `16 dp` em ambos os cantos) e preservando integralmente as áreas seguras em retrato.
- **Preservação integral:** olhos retangulares, boca, NIX Organic Face Physics, Thinking Mode 3.0, Thinking & Discovery, rolagem dos submenus, microfone normal, NIX Live, modelos, memórias e trava `NIX_POWER_MODULE_VALIDATED=1` mantidos intactos.

## 2026-12-08 — NIX Compact Side Chat & Correção Raiz do Bug `"null"` (`1.18.17-s23npu`, build `46`)
- **Correção raiz do bug `"null"` no streaming (`NixNora.java`, `nix-compact-chat.ts`, `App.tsx`):**
  - Causa-raiz: `JSONObject.optString("content", "")` no Android converte `JSONObject.NULL` (enviado pelo `llama-server` no primeiro chunk SSE `{"delta":{"role":"assistant","content":null}}`) na string literal `"null"`.
  - Corrigido com `optNonNullString()` (verificando `isNull()` + `instanceof String`) nos fluxos streaming e não-streaming do `NixNora.java`, combinado ao acumulador TypeScript blindado (`sanitizeStreamDelta` / `appendStreamChunk`) protegendo histórico, streaming progressivo e síntese de voz (TTS).
- **NIX Compact Side Chat (`nix-compact-chat.ts`, `NixCompactSideChat.tsx`, `MorphableStage.tsx`):**
  - Em paisagem: painel lateral esquerdo compacto (`~27,2%` da largura, contido em `25%–30%`), abaixo do botão circular do menu rápido, com fundo escuro discreto sem Soft Glow, cabeçalho limpo (`Conversa` + botão fechar), balões direita/esquerda, auto-scroll inteligente que pausa ao consultar mensagens anteriores e barra compacta expansível com placeholder `"Mensagem..."` (sem botão de NIX Live).
  - Em retrato: layout inferior adaptativo com espaços independentes para o rosto acima e a conversa abaixo, compatível com teclado virtual.
- **Posicionamento adaptativo elástico do conjunto facial (`nix-organic-face-physics.ts`, `NixOrganicFace.tsx`):**
  - Adicionados canais de mola (`stageX`, `stageY`, `stageScaleCh`) no motor físico para deslocar suavemente olhos, boca, língua, iluminação e 3 pontinhos juntos para o centro do espaço livre à direita ao abrir o chat e retornar ao centro ao fechar — preservando tamanho original dos olhos e sem reiniciar piscadas, Thinking Mode 3.0, Descoberta ou fala.
- **Validação automatizada e APK:** `tsc --noEmit` limpo, `50/50 PASS` no Node (incluindo `tests/nix-compact-chat.node.ts`), `1/1 PASS` em `test_plugin.py`; APK `1.18.17-s23npu` (`build 46`) compilado, assinado e verificado; prévia animada interativa 60 FPS gerada em `nix_compact_side_chat_preview.html` aguardando aprovação para instalação via `adb install -r` (trava `NIX_POWER_MODULE_VALIDATED=1` preservada).

## 2026-12-08 — Refinamento Visual do NIX Compact Side Chat (`1.18.17-s23npu`, build `47`)
- **Três refinamentos aplicados exclusivamente ao Compact Side Chat:**
  1. **Largura aumentada para `~35%`** (`nix-compact-chat.ts`, faixa `33%–37%`) com recálculo do deslocamento adaptativo do conjunto facial para o centro do espaço restante mantendo o tamanho original dos olhos no S23 Ultra sem sobreposições.
  2. **Alinhamento vertical corrigido do campo `"Mensagem..."`** (`NixCompactSideChat.tsx`): `<Input>` envolto em contêiner `minHeight: 36` com `justify-center`, texto à esquerda (`textAlign: "left"`), altura inicial de 1 linha (`22 dp`, expansível até `82 dp` para múltiplas linhas) e alinhamento centralizado com o botão circular de envio.
  3. **Novo ícone vetorial de envio estilo Lucide Send** (`NixSoftGlow.tsx`, `NixCompactSideChat.tsx`): aviãozinho de papel minimalista no Canvas/Skia nativo, opticamente centralizado no botão circular, com cor adaptável ao tema, estado visual desativado discreto quando o campo está vazio e feedback sutil ao pressionar.
- **Preservação e validação:** `tsc --noEmit` limpo, `50/50 PASS` no Node, `1/1 PASS` no plugin Android; `build 46` arquivada intacta; trava `NIX_POWER_MODULE_VALIDATED=1` preservada.

## NIX Agent Evolution 1.0 (2026-12-08 — `1.18.18-s23npu`, build 48)
- **Escopo (10 commits separados em `experimental/s23-ultra-ai-engine`, `main` intacta):**
  1. **Remoção definitiva do antigo balão de resposta (`ResponsePreview` / `"Toque para ver a resposta completa"`):** removido da renderização da tela principal (`MorphableStage.tsx`); `showConversationBar` como fonte única de verdade (`resolveConversationVisibility` em `nix-compact-chat.ts`) com 9 cenários de regressão + guarda estática.
  2. **Diagnóstico e preparação de Audição/Voz/Visão:** verificação SHA-256 dos 11 arquivos principais + 9 auxiliares em `~/.cache/nix-s23-audio-packs/` (`scripts/s23/verify-multimodal-packs.sh`), confirmação das 7 bibliotecas nativas ARM64 no APK, painel de diagnóstico de 10 componentes neurais (`nix-neural-diagnostics.ts` + `NixDiagnosticsView.tsx`) e trava elétrica `NIX_POWER_MODULE_VALIDATED=1` preservada intacta (nenhum pacote transferido).
  3. **NIX Tool Registry (`nix-tool-registry.ts`):** registro modular com validação de parâmetros, limites por tarefa, timeout, cancelamento (`AbortSignal`), bloqueio de execução arbitrária e redação de credenciais.
  4. **NIX Permission Manager (`nix-permission-manager.ts`, `NixPermissionsSettings.tsx`, `NixPermissionPrompt.tsx`):** categorias independentes (Internet, Dispositivo + 13 subcategorias, Arquivos, Compartilhamento externo), padrão `Perguntar sempre`, diálogo funcional com chat aberto ou fechado sem reabrir o chat, confirmação obrigatória para operações sensíveis mesmo em `Acesso a tudo` e bloqueio de elevação por IA/web/documentos.
  5. **NIX Device Agent (`nix-device-agent.ts` + `NixHardwareTelemetry.java`):** consultas somente leitura sem root (modelo, Android, One UI, hardware, uptime, bateria diferenciando sensor Android vs medição externa, térmica, CPU/GPU/RAM física sem RAM Plus/NPU, armazenamento, modelos, rede e arquivos/documentos autorizados via SAF).
  6. **NIX Internet Engine (`nix-internet-engine.ts`):** provedores reais verificados (`Wikipedia + DuckDuckGo` gratuito sem API key, `Tavily` Researcher gratuito $0/1.000 créditos, `Brave` $5 créditos mensais, `SearXNG` auto-hospedado), proteção contra SSRF (inclusive via redirecionamento 302), limites de página/redirecionamentos e isolamento contra prompt injection.
  7. **Integração dos modelos locais (`nix-agent-orchestrator.ts`):** fluxo Local Conectado (modelo local + pesquisa + fontes), parser `<nix_tool_call>` para modelos menores sem Function Calling nativo e proibição de fallback automático para nuvem.
  8. **NIX Online Awareness (`nix-organic-face-physics.ts`, `NixOrganicFace.tsx`, `NixLookSettings.tsx`):** máquina de 12 estados reais, interpolação suave `700–1200 ms` entre cor do usuário (`#FFF8DB → #FFF0B1`) e azul-bebê (`#E0F6FF → #97D3FF`) simultaneamente em olhos, boca, língua, iluminação e 3 pontinhos, controles em `Aparência → Rosto e Física` e restauração garantida em erros/cancelamentos.
  9. **Atividades do NIX (`nix-activity-log.ts`, `nix-agent-runtime.ts`, `NixAgentSettingsView.tsx`):** seção `Configurações → Inteligência Artificial` (Permissões, Pesquisa e Atividades higienizadas) e indicadores discretos exclusivamente dentro do `Compact Side Chat`.
  10. **Testes e compilação:** TypeScript limpo nos arquivos do escopo, **`71/71 PASS`** nas 15 suítes Node, **`1/1 PASS`** no plugin Android (`test_plugin.py`), `verify-multimodal-packs.sh` `PASS`, demonstração HTML interativa 60 FPS (simulada) e `build 47` arquivada intacta antes da compilação da `build 48`.

## NIX Smart Automatic Routing (2026-12-08 — `1.18.19-s23npu`, build 49)
- **Causa-raiz corrigida:**
  1. `buildUniversalNixSystemPrompt` (`nix-intelligence-router.ts:542`) e o fallback de `NixNora.java:1048` ainda diziam `"rodando 100% offline"`, fazendo o modelo responder que não podia acessar a internet. Substituídos por identidade dinâmica baseada nas capacidades e permissões reais.
  2. `App.tsx` só acionava o orquestrador quando um regex estreito batia (`if (plannedTools.length > 0)`), desviando perguntas indiretas/climáticas/contextuais direto para `askNora()`. Agora 100% das mensagens (texto e voz) passam pelo orquestrador com histórico recente.
  3. `<HardwareTelemetry>` só montava dentro da tela de diagnóstico; agora monta de forma leve na raiz de `App.tsx` para abastecer o `NIX Device Agent` desde a tela inicial.
- **Novidades:**
  - **Roteamento Híbrido em 5 Categorias (`nix-agent-orchestrator.ts`):** Local (A), Informações Atualizadas (B), Dispositivo (C), Arquivos (D), Híbridas local+internet (E), continuações contextuais (`"E amanhã?"`) e chamadas estruturadas `<nix_tool_call>` pelo modelo local.
  - **Ferramentas Especializadas:** Previsão do Tempo via **Open-Meteo** (gratuito não-comercial, sem chave, cidade explícita ou `defaultWeatherCity`, sem GPS sem autorização), Notícias PT-BR via **Google News RSS** (gratuito, sem chave) e **Data/Hora local** (`device.datetime`).
  - **Transparência de Provedores:** diferencia busca básica gratuita (`Wikipedia + DuckDuckGo`) de busca web completa (`Tavily`, `Brave Search`, `SearXNG`) + teste real de conexão (`testConnection()`).
  - **Menu Rápido → Internet:** ícone de globo minimalista em `NixSoftGlow.tsx` e submenu completo em `NixQuickMenu.tsx` (Não acessar / Perguntar sempre / Acesso a tudo, provedor ativo, cidade padrão, testar conexão e atalho para configurações avançadas), compartilhando a **mesma fonte de verdade** com `Configurações → Inteligência Artificial`.
- **Validação automatizada:** TypeScript limpo (`OUR_FILES_TSC_CLEAN=1`), **`74/74 PASS`** nas 16 suítes Node (incluindo os 12 cenários oficiais + 11 cenários de borda em `tests/nix-smart-routing-integration.node.ts`), **`1/1 PASS`** no plugin Android; `build 48` arquivada intacta; trava `NIX_POWER_MODULE_VALIDATED` mantida intacta.
