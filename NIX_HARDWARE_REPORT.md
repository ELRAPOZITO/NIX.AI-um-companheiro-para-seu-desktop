# NIX_HARDWARE_REPORT.md — Diagnóstico Real do Galaxy S23 Ultra (`SM-S918B`)

> **Coletado via ADB Wi-Fi TLS (`mDNS`) em:** 2026-12-07 11:05–11:10 (-03:00)  
> **Transporte validado:** `adb-RQCW102F76D-8BCfZ7._adb-tls-connect._tcp` (`192.168.18.98:44417`, rede local `Fefa 5.G`)  
> **Método:** Diagnósticos somente leitura + sonda nativa ARM64 (`scripts/s23/hw_probe/nix_hw_probe.cpp`, execução < 1 s).

---

## 1. Identificação do Sistema e Firmware

| Propriedade | Valor Medido |
| --- | --- |
| Modelo / Dispositivo | `SM-S918B` (`dm3q` / `dm3qxxx`, Samsung Galaxy S23 Ultra) |
| SoC / Plataforma | Qualcomm `SM8550` (`kalama` — Snapdragon 8 Gen 2 for Galaxy) |
| Android | **Android 17** (`API 37`) |
| One UI | **One UI 9.0** (`ro.build.version.oneui=90000`) |
| Firmware / PDA / Bootloader | `S918BXXUAGZIF` (`CP2A.260605.016.S918BXXUAGZIF`) |
| CSC / Região | `ZTO` / Multi-CSC `OWO` (`S918BOWOAGZIF`, Brasil) |
| Patch de segurança | `2026-10-05` |
| Kernel | `5.15.197-android13-8-34343818-abS918BXXUAGZIF #1 SMP PREEMPT Sun Sep 27 23:09:40 UTC 2026 aarch64` |
| SELinux | `Enforcing` |
| Bootloader / Verified Boot | `ro.boot.flash.locked=1`, `verifiedbootstate=green`, `vbmeta.device_state=locked`, `warranty_bit=0` (Knox `0x0`) |
| Particionamento / Criptografia | Non-A/B (`ro.build.ab_update=false`), `ro.crypto.state=encrypted` |
| Pacotes relevantes já instalados | `com.nixdesk.app` (`1.0.0`), `com.nixdesk.app.teste` (`1.16.0`), `moe.shizuku.privileged.api` (Shizuku) |

---

## 2. CPU Qualcomm Kryo (ARM64 / ARMv9.0)

Validado via `/proc/cpuinfo`, `cpufreq` e `getauxval(AT_HWCAP / AT_HWCAP2)`:

| Cluster | Núcleos | Arquitetura (`CPU part`) | `cpuinfo_max_freq` | `scaling_max_freq` (atual!) | Redução atual |
| --- | --- | --- | --- | --- | --- |
| Efficiency | `cpu0..2` | Cortex-A510 (`0xd46`) | `2.016 GHz` | `1.555 GHz` | **-22,9%** |
| Performance | `cpu3..5`, `cpu6` | Cortex-A715 (`0xd4d`) / A710 (`0xd47`) | `2.803 GHz` | `1.786 GHz` | **-36,3%** |
| Prime | `cpu7` | Cortex-X3 (`0xd4e`, for Galaxy) | `3.360 GHz` | `2.227 GHz` | **-33,7%** |

- **Instruções de aceleração confirmadas em hardware:**
  - `FP16=1`, `ASIMDHP=1`, **`DOTPROD=1`**, **`I8MM=1`**, **`BF16=1`**, `SVE=0`.
  - `i8mm` + `dotprod` + `fp16` habilitam os kernels mais rápidos do `llama.cpp` ARM64 (`Q4_0`, `Q4_K_M`, `Q8_0`) na CPU.

---

## 3. Memória RAM e Armazenamento

| Recurso | Valor Medido | Observação para IA local |
| --- | --- | --- |
| `MemTotal` | `11.309.736 kB` (**10,79 GiB** utilizáveis de 12 GB LPDDR5X) | Orçamento prático seguro por modelo residente: **~4,0 a 6,5 GB** |
| `MemAvailable` (repouso) | `4.525.540 kB` (**4,32 GiB** livres) | Sem matar serviços em segundo plano; libera mais ao fechar apps |
| Armazenamento `/data` | `460 GB` total · `192 GB` usados · **`269 GB` livres** | Excelente para armazenar múltiplos modelos GGUF/QNN/LiteRT offline |

---

## 4. GPU Qualcomm Adreno 740 (`Adreno740v2`)

Validado via `/sys/class/kgsl/kgsl-3d0/`, `cmd gpu vkjson`, `dumpsys SurfaceFlinger` e execução real em `nix_hw_probe`:

- **Driver:** `OpenGL ES 3.2 V@0676.79.1 (Date: 07/27/26)` · `/dev/kgsl-3d0` (`crw-rw-rw-`).
- **Frequências disponíveis:** `719, 680, 615, 550, 475, 401, 348, 295, 220, 124.8 MHz`.
- **Estado atual de throttling:** `max_clock_mhz = 348 MHz`, `thermal_pwrlevel = 6` (**-51,6%** em relação ao pico de `719 MHz` — ver Seção 6!).
- **OpenCL 3.0 (VALIDADO COM KERNEL REAL SEM ROOT):**
  - `/vendor/lib64/libOpenCL.so` está listado em `/vendor/etc/public.libraries.txt` (acessível a APKs sem root!).
  - Dispositivo: `OpenCL 3.0 Adreno(TM) 740`, `6 Compute Units`, `GlobalMem = 5.522 MB`, `LocalMem = 32 KB`.
  - Extensões confirmadas: `cl_khr_fp16=1`, `cl_khr_subgroups=1`, **`cl_qcom_dot_product8=1`**, **`cl_arm_integer_dot_product=1`**.
  - Kernel de soma vetorial (`1024 floats`) executado e validado na GPU: **`OPENCL_KERNEL_EXEC: PASS (c[0]=3.75 c[1023]=3.75)`**.
- **Vulkan 1.3.128 (VALIDADO SEM ROOT):**
  - `Adreno (TM) 740`, API `1.3.128`, Driver `0x802a4001`.
  - `Heap[0] = 11.044 MB` (`DEVICE_LOCAL`, memória unificada LPDDR5X), `QueueFamily[0]: count=3 (compute=1)`.
  - `shaderFloat16=1`, `storageBuffer16BitAccess=1`, `subgroupSize=64`, `subgroupSizeControl=1`, `maxComputeWorkGroupInvocations=1024`.

---

## 5. NPU Qualcomm Hexagon (`HTP v73` / CDSP)

Validado via `/vendor/etc/public.libraries.txt`, `/dev/adsprpc-smd`, `/vendor/lib64/` e `nix_hw_probe`:

- **Acesso FastRPC sem root confirmado:**
  - `/dev/adsprpc-smd`: `open(..., O_RDONLY) = OK (0)` (`crw-rw-r-- system:system`, `u:object_r:vendor_qdsp_device:s0`).
  - `/vendor/lib64/libcdsprpc.so`: listado em `/vendor/etc/public.libraries.txt` e carregado via `dlopen: OK`.
  - **`rpcmem_alloc(4096)` = `OK`** (buffer DMA/ION compartilhado zero-copy entre CPU e CDSP alocado sem root!).
  - `remote_handle64_open(...libQnnHtpV73Skel.so...&_dom=cdsp&_unsignedpd=1)` retornou `0x80000406` (`AEE_ENOSUCH` — arquivo skel não empacotado no `ADSP_LIBRARY_PATH`, **não** erro de permissão!).
- **Bibliotecas QNN/SNPE presentes no sistema:** `/vendor/lib64/snap/libQnnHtp.so`, `libQnnHtpV73Stub.so`, `libQnnSystem.so`, `/vendor/lib64/libSNPE.so` (o subdiretório `/vendor/lib64/snap/` fica restrito pelo linker namespace do Android a processos vendor; apps Android padrão devem empacotar `libQnnHtp.so` + `libQnnHtpV73Stub.so` + `libQnnHtpV73Skel.so` no próprio APK e apontar `ADSP_LIBRARY_PATH` para `nativeLibraryDir`, comunicando-se via `libcdsprpc.so` público).
- **Monitoramento térmico dedicado da NPU disponível:** `/sys/class/thermal/thermal_zone20..23` (`nspss-0..3`, medidos entre `37,1 °C` e `38,6 °C` em repouso) permitem verificar aquecimento real da NPU durante inferência!

---

## 6. Achado Crítico de Hardware — Termistor da Bateria (`-20,0 °C`) e Cold-Throttling

Durante o diagnóstico somente leitura de `dumpsys battery` e `dumpsys thermalservice`, identificamos um achado **crítico de segurança e desempenho**:

1. **Leitura de temperatura da bateria e mapa completo `SDHMS/SIOP` (coletado às 11:42):**
   - Sensores da placa-mãe **funcionando normalmente:** `AP=40,1 °C`, `CHG=38,0 °C`, `DC=37,5 °C`, `PA=36,9 °C`, `WIFI=35,5 °C`, `UPSPK=34,0 °C`, `SKIN=23,2 °C`, `cpuss=39–44 °C`, `gpuss=38–39,6 °C`, `nspss` (NPU) `37–38,6 °C`.
   - Sensores em **circuito aberto (`-200` = `-20,0 °C`):** `BAT=-20,0 °C`, `MAINBATRAW=-20,0 °C`, `USB=-20,0 °C`, `DNSPK=-20,0 °C`, `CP=-20,0 °C`, `FCAM=-20,0 °C` (`SUBBAT=0,0 °C`).
2. **Causa técnica forense confirmada no SM-S918B:**
   - `USB`, `DNSPK` (alto-falante inferior) e `CP` reportam `-20,0 °C` por dependerem da **placa SUB / flex inferior com defeito**.
   - `BAT` (`MAINBATRAW = -20,0 °C`) ocorre especificamente porque, no Galaxy S23 Ultra (`SM-S918B`), o **termistor NTC da bateria/bobina fica integrado ao flex da bobina de carregamento sem fio / NFC** (que conecta à placa-mãe sobre a bateria). Quando esse flex está desconectado, ausente na carcaça customizada ou danificado, o PMIC mede circuito aberto (`∞ Ω`) e aplica o fallback fixo de `-20,0 °C`.
3. **Dois impactos diretos observados:**
   - **Segurança elétrica:** O Android está cego para a temperatura real da célula adaptada de 10.000 mAh (embora os sensores da placa-mãe `CHG=38 °C`, `DC=37,5 °C`, `AP=40,1 °C` estejam saudáveis).
   - **Cold-Throttling severo:** A flag `batteryCurrentEvent: 0x40040000` (proteção de bateria fria) está limitando os clocks máximos da CPU em **-34% a -36%** (`Cortex-X3` limitado a `2,22 GHz` em vez de `3,36 GHz`) e da GPU Adreno 740 em **-52%** (`348 MHz` em vez de `719 MHz`, `thermal_pwrlevel=6`).
4. **RESOLVIDO FISICAMENTE (2026-12-07 11:59) — Reinstalação da bobina NFC/indução original pelo Maicon:**
   - **`BAT` / `MAINBATRAW`:** `-20,0 °C` → **`+26,0 °C` em repouso** (`+26,5 °C` a `+28,5 °C` sob carga real de IA). Sensor NTC 100% restaurado!
   - **`SKIN`:** `21,1–23,2 °C` → **`30,1 °C`**.
   - **`USB`:** permanece em `-20,0 °C` apenas pela placa SUB defeituosa (não impede mais a leitura real da célula nem o destravamento da GPU/CPU).
   - **Cold-throttling anormal eliminado (comparativo real de clocks):**
     - `cpu0..2` (A510): `1.555 MHz` → **`1.901 MHz` (+22,2%)**
     - `cpu3..6` (A715/A710): `1.786 MHz` → **`2.458 MHz` (+37,6%)**
     - `cpu7` (Cortex-X3): `2.227 MHz` → **`2.842 MHz` (+27,6%)**
     - **GPU Adreno 740 (`max_clock_mhz`):** `348 MHz` (`thermal_pwrlevel=6`) → **`615–719 MHz` (`thermal_pwrlevel=0–2`, +76,7% a +106,6%!)**
   - **Observação sobre os ~15% finais na CPU:** `settings get global restricted_device_performance` retornou `1, 1` (**Perfil de desempenho: Leve** da One UI; `low_power=0`). Não se trata mais de falha de sensor nem cold-throttling; quando o Maicon desejar os `3,36 GHz` completos, basta alternar o perfil de desempenho da One UI para *Padrão* (nenhuma proteção original foi desativada).


---

## 7. Auditoria Real de Memória Virtual (12 GB RAM Física + 12 GB RAM Plus / 16 GiB zRAM)

Coletado diretamente no **SM-S918B** sem root (`/proc/meminfo`, `/sys/block/zram0/*`, `/proc/pressure/memory`, `getprop`, `settings`):

| Parâmetro Real Medido | Valor no SM-S918B | Implicação Técnica para IA Local |
| --- | --- | --- |
| **`MemTotal` (RAM física utilizável)** | `11.309.736 kB` (`10,79 GiB` LPDDR5X) | Única memória com largura de banda plena (~67 GB/s) para pesos ativos |
| **`SwapTotal` (`/dev/block/zram0`)** | `16.777.212 kB` (**`16,00 GiB`**, `ram_expand_size = 12288`) | 12 GB RAM Plus + 4 GB zRAM base; `14,21 GiB` livres em idle |
| **Algoritmo de compressão zRAM** | **`lzo-rle`** (`8` streams; disponíveis: `lzo`, `lzo-rle`, `lz4`, `zstd`) | Comprime apps Android em **`3,78× – 4,24×`**, liberando até **`~7,8 – 8,4 GiB`** de RAM física limpa |
| **Backing storage (UFS 4.0 writeback)** | `/dev/block/loop34` (`bd_stat` ativo) | Cota diária anti-desgaste Samsung: `persist.sys.zram.daily_quota = 13.107.200` (~50 GB/dia) |
| **Limiares SLMK (`lmkd`) & UMR** | `psi_medium = 70 ms`, **`psi_critical = 120 ms`**, `swap_free_low = 10%`, `DAMON = true` | Acima de ~120 ms de PSI `full`, o `lmkd` encerra processos pesados para proteger o sistema |
| **Leitura sequencial UFS 4.0 real (`1 GiB`)** | `/sdcard` (FUSE): **`1,3 GiB/s`** · `/data/local/tmp` (F2FS nativo): **`1,6 GiB/s`** (`+26%`) | Armazenar `.gguf` em F2FS interno (`filesDir`) evita overhead do FUSE; mesmo assim, `1,6 GiB/s` é ~40× mais lento que LPDDR5X |
| **Comportamento com pesos quantizados (`Q4_0`)** | `huge_pages` subiu **`9×` (`10.840 → 99.786`)** sob `Qwen3-14B` `-lm none` | Pesos quantizados têm entropia próxima do máximo e **não comprimem em `lzo-rle`**; nunca forçar modelos > RAM física via `-lm none` |
