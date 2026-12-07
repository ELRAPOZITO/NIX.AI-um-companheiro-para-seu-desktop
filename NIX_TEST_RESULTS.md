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

---

## 2. Validações de Compilação e Testes Automatizados (Host `ESTRELINHA` WSL2)

- **Testes unitários Node (`apps/nsh/tests/nix-s23-power-thermal-ai.node.ts`):** **6 / 6 PASS** (`115 ms`) — cobrindo telemetria real do SM-S918B (`33% / 4057 mV / -20 °C`), curva OCV 4,20 V, detecção de `cold_sensor_fault` e `critical`, troca de modelo/backend sem perda de identidade/memória no `NixBrainOrchestrator`, barreira de confirmação de ações e horários de silêncio da iniciativa.
- **Compilação Java Android SDK 35 (`javac`):** **PASS** — `NixHardwareTelemetry.java`, `NixBatteryMonitor.java` e `NixNora.java` compilados sem erros contra `/home/nixdev/Android/Sdk/platforms/android-35/android.jar`.

---

## 3. Itens Pendentes (Aguardando Ação / Liberação)

- [ ] Confirmação física do Maicon sobre célula 10.000 mAh (tensão máxima 4,20 V vs HV), capacidade de corrente do switch/fiação, termistor NTC (`-20 °C`) e refrigeração antes de iniciar benchmarks sustentados de inferência.
- [ ] Teste real de inferência leve (`Qwen3-0.6B-Q8_0.gguf`) + comparação CPU vs Adreno OpenCL vs Adreno Vulkan vs Hexagon QNN HTP v73.
- [ ] Instalação de `scrcpy` portátil no Windows para espelhamento Wi-Fi (opcional, sob demanda).
- [ ] Empacotamento e instalação de APK experimental isolado (ex.: `com.nixdesk.app.teste`) com `NixHardwareTelemetry` + Painel de Diagnóstico integrado à UI.
