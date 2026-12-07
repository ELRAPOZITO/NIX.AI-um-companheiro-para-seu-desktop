# NIX_MODEL_BENCHMARKS.md — Motores, Modelos de Pesos Abertos e Protocolo de Benchmark

> **Dispositivo alvo:** Samsung Galaxy S23 Ultra (`SM-S918B`, `10,79 GiB` RAM utilizáveis, `269 GB` livres em `/data`).  
> **Status dos testes:** **Benchmarks reais executados diretamente no SM-S918B** em 2026-12-07 com `llama.cpp b13045` oficial Snapdragon (`CPU Kryo` vs `GPU Adreno 740 OpenCL` vs **`NPU Qualcomm Hexagon HTP v73`**), após liberação elétrica/térmica pelo Maicon (com cold-throttling `-20 °C` ainda ativo na CPU/GPU).

---

## 0. Resultados Reais Medidos no SM-S918B (`llama.cpp b13045` · `2026-12-07`)

### 0.1 Comparativo CPU Kryo vs GPU Adreno 740 (OpenCL) vs NPU Qualcomm Hexagon (`HTP0` v73)

| Modelo | Quantização / Tamanho | Backend | `ngl` / Threads | `pp128` (Prefill) | `tg64` (Decode) | Temp Pico (CPU / GPU / NPU) | GPU Busy | Observação Real |
| --- | --- | --- | --- | ---: | ---: | --- | --- | --- |
| `Qwen3-0.6B` | `Q8_0` (`604 MiB`) | **CPU Kryo** (`i8mm`) | `0` / `4` | `366,51 ± 0,93 t/s` | `60,07 ± 1,66 t/s` | `68,3 / 57,7 / 57,2 °C` | `0%` | 4 cores performance+prime superam 6 threads em +33% |
| `Qwen3-0.6B` | `Q8_0` (`604 MiB`) | **CPU Kryo** (`i8mm`) | `0` / `6` | `297,92 ± 12,66 t/s` | `45,16 ± 3,13 t/s` | `68,3 / 57,7 / 57,2 °C` | `0%` | Spilling para cores A510 reduz velocidade |
| `Qwen3-0.6B` | `Q8_0` (`604 MiB`) | **GPU Adreno 740 OpenCL** | `99` / `4` | `41,48 ± 0,01 t/s` | *timeout > 75 s* | `65,6 / 56,5 / 56,4 °C` | `>90%` | Penalizado por `Q8_0` + GPU capada em `348 MHz` (`-52%`) |
| `Qwen3-0.6B` | `Q8_0` (`604 MiB`) | **NPU Hexagon `HTP0` (v73)** | `99` / `4` | **`2.687,75 ± 3,96 t/s`** | `53,61 ± 0,90 t/s` | `67,9 / 57,3 / 59,6 °C` | **`0%`** | **7,3× mais rápido no prefill**, GPU 100% livre |
| `Qwen3-4B-Instruct-2507` | `Q4_0` (`2,21 GiB`) | **CPU Kryo** (`i8mm`) | `0` / `4` | `5,12 t/s` | `12,51 t/s` | `72,3 / 64,0 / 63,1 °C` | `0%` | Prefill lento em CPU sob cold-throttling |
| `Qwen3-4B-Instruct-2507` | `Q4_0` (`2,21 GiB`) | **GPU Adreno 740 OpenCL** | `99` / `4` | `15,30 t/s` | *timeout > 75 s* | `~57,3 °C` GPU | **`96%`** (`348 MHz`) | Satura GPU (disputa com animações do NIX) e sofre cold-throttling |
| **`Qwen3-4B-Instruct-2507`** | **`Q4_0` (`2,21 GiB`)** | **NPU Hexagon `HTP0` (v73)** | **`99` / `4`** | **`888,47 t/s`** | **`16,03 t/s`** | **`77,0 / 68,3 / 71,4 °C`** | **`0%`** | **VENCEDOR ABSOLUTO: 173× prefill vs CPU, 58× vs OpenCL, GPU livre!** |

### 0.2 Qualidade Real em PT-BR e Tool-Calling (NPU Hexagon `HTP0`, `Qwen3-4B-Instruct-2507-Q4_0`)

- **Conversa PT-BR natural (personalidade NIX):**
  - *Resposta real:* `"Olá, Maicon! 😊 Rodar localmente no S23 Ultra com o NPU Hexagon é melhor porque protege seus dados, evita latência e consome menos bateria do que enviar informações para a nuvem."`
  - **Load (`mmap`):** `184,3 ms` · **TTFT (128 tokens):** **`182,8 ms`** (`700,2 t/s`) · **Geração:** **`15,83 t/s`** · **GPU busy:** `0%`.
- **Tool-Calling JSON estruturado (`temp=0.0`):**
  - *Prompt:* `"NIX, cria um lembrete para eu verificar a temperatura da bateria em 20 minutos."`
  - *Saída real exata:* `{"tool": "set_reminder", "args": {"title": "Verificar temperatura da bateria", "minutes": 20}}`
  - **TTFT (126 tokens):** **`178,8 ms`** (`704,5 t/s`) · **Geração:** **`15,41 t/s`** · **Total:** **`2,07 s`** · Zero texto extra, JSON 100% válido!
- **Comparação com `Qwen3-0.6B-Q8_0`:** Embora muito rápido (`56,3 t/s` decode, `1,03 s` total), o `0.6B` alucinou um JSON de ferramenta inexistente (`{"tool": "rodar_offline"}`) numa saudação simples. O **`Qwen3-4B-Instruct-2507-Q4_0` na NPU Hexagon `HTP0`** eliminou completamente esse problema com tempo de resposta de apenas ~2–3,5 segundos!

### 0.3 Energia Real Medida sob Inferência
- Repouso: `4.047 mV` @ `-571 mA` (`~2,31 W`).
- Pico sob inferência (`CPU` / `NPU HTP0`): `3.692–3.760 mV` @ `-2.410 a -2.488 mA` (**`~9,06–9,18 W`** de pico instantâneo, queda de `~355 mV` revelando **$R_{\text{int}} \approx 0{,}185\;\Omega$** no conjunto célula + switch + fiação + BMS).

### 0.4 Comparativo Antes × Depois da Reinstalação da Bobina NFC / Indução (`2026-12-07 11:59–12:06`)

Mesmos modelos, mesmas quantizações, mesmo binário `llama.cpp b13045` e mesmos parâmetros (`-p 128 -n 64`), com o **NTC real restaurado (`BAT = 26,0–28,5 °C`)** e **cold-throttling eliminado** (GPU destravada até `719 MHz`, `lvl=0`; CPU até `2,84 GHz` no perfil *Leve* da One UI):

| Modelo & Backend | Métrica | Antes (`BAT -20 °C`) | Depois (`BAT 26–28,5 °C`) | Ganho Absoluto | Ganho % |
| --- | --- | ---: | ---: | ---: | ---: |
| **Clocks — CPU `Cortex-X3`** | `scaling_max` | `2.227 MHz` | **`2.842 MHz`** | `+615 MHz` | **+27,6%** |
| **Clocks — CPU `A715/A710`** | `scaling_max` | `1.786 MHz` | **`2.458 MHz`** | `+672 MHz` | **+37,6%** |
| **Clocks — GPU Adreno 740** | `max_clock` (`lvl`) | `348 MHz` (`lvl=6`) | **`615–719 MHz`** (`lvl=2→0`) | `+267 a +371 MHz` | **+76,7% a +106,6%** |
| `Qwen3-0.6B Q8_0` · CPU (`t=4`) | `pp128` / `tg64` | `366,51` / `60,07 t/s` | **`407,69` / `63,61 t/s`** | `+41,18` / `+3,54 t/s` | **+11,2% / +5,9%** |
| `Qwen3-0.6B Q8_0` · CPU (`t=6`) | `pp128` / `tg64` | `297,92` / `45,16 t/s` | **`329,29` / `53,43 t/s`** | `+31,37` / `+8,27 t/s` | **+10,5% / +18,3%** |
| `Qwen3-0.6B Q8_0` · GPU OpenCL | `pp128` / `tg64` | `41,48` / *timeout* | **`69,85` / `2,38 t/s`** (`615 MHz`, `98%`) | `+28,37 t/s` / *concluiu* | **+68,4%** |
| `Qwen3-0.6B Q8_0` · **NPU `HTP0`** | `pp128` / `tg64` | `2.687,75` / `53,61 t/s` | **`2.704,80` / `59,75 t/s`** | `+17,05` / `+6,14 t/s` | **+0,6% / +11,5%** |
| `Qwen3-4B Q4_0` · CPU (`t=4`) | `pp128` (frio / quente) | `5,12 t/s` | **`50,74` / `45,28 t/s`** | `+45,62` / `+40,16 t/s` | **+891% / +784%** |
| `Qwen3-4B Q4_0` · CPU (`t=4`) | `tg64` | `12,51 t/s` (frio) | `10,48 t/s` *(quente após HTP0)* | `-2,03 t/s` *(térmico normal)* | `-16,2%` *(run quente)* |
| `Qwen3-4B Q4_0` · GPU OpenCL | `pp128` | `15,30 t/s` (`348 MHz`) | **`20,93 t/s`** (`719→348 MHz`) | `+5,63 t/s` | **+36,8%** |
| **`Qwen3-4B Q4_0` · NPU `HTP0`** | **`pp128` / `tg64`** | `888,47` / `16,03 t/s` | **`908,05` / `16,14 t/s`** | `+19,58` / `+0,11 t/s` | **+2,2% / +0,7%** |
| **`Qwen3-4B Q4_0` · NPU `HTP0`** | **Chat PT-BR TTFT** | `182,82 ms` (`700,2 t/s`) | **`168,41 ms`** (`760,1 t/s`) | `-14,41 ms` (`+59,9 t/s`) | **-7,9% TTFT (+8,6%)** |
| **`Qwen3-4B Q4_0` · NPU `HTP0`** | **Tool JSON TTFT** | `178,84 ms` (`704,5 t/s`) | **`164,75 ms`** (`764,8 t/s`) | `-14,09 ms` (`+60,3 t/s`) | **-7,9% TTFT (+8,6%)** |

**Principais conclusões de engenharia pós-reinstalação da bobina:**
1. **Proteção térmica legítima validada:** a bateria permaneceu entre **`26,0 °C` e `28,5 °C`** durante todos os testes; após 45 s de carga contínua na GPU OpenCL, a proteção térmica nativa da Samsung reduziu gradualmente a GPU de `719 MHz` → `348 MHz` (`lvl=0→6`) sem travamentos.
2. **RAM e convivência com animações:** `MemAvailable` permaneceu entre `6,34 GB` e `7,60 GB` durante toda a bateria de testes, e a NPU **`HTP0`** manteve **`gpu_busy = 0%`** (`220/719 MHz`), garantindo 100% da GPU Adreno 740 livre para o rosto animado do NIX.
3. **Veredito definitivo do backend:** mesmo com a Adreno 740 destravada a `719 MHz`, a **NPU Qualcomm Hexagon `HTP0` (`908 t/s` prefill, `16,14 t/s` decode, `165–168 ms` TTFT, `0%` GPU)** é **43× mais rápida no prefill que a GPU OpenCL (`20,93 t/s`)** e **18× a 20× mais rápida que a CPU (`45–51 t/s`)** no `Qwen3-4B Q4_0`!

---

## 1. Comparação Técnica dos Motores de Inferência Local (Android ARM64 / SM8550)

| Motor | Licença | Backends no S23 Ultra | Prós | Limitações / Observações |
| --- | --- | --- | --- | --- |
| **llama.cpp** | MIT | CPU (`i8mm`/`dotprod`), **OpenCL Adreno 740** (`cl_qcom_dot_product8`), Vulkan 1.3, HTP experimental | Maior ecossistema GGUF, quantizações INT8/Q4_K_M/Q4_0/Q3_K/Q2_K, `mmap`, já integrado em `poc/nora-nix-preview` (`b12992`) | Runtime atual `b12992` em cache é CPU-only; compilar variante NDK com `-DGGML_OPENCL=ON` e `-DGGML_VULKAN=ON` para comparar GPU |
| **Qualcomm QNN / Genie (AI Engine Direct)** | Proprietário (runtime gratuito) | **Hexagon HTP v73 (NPU)** | Melhor eficiência energética (W/token) e prefill muito rápido; não compete com animações na GPU | Exige compilação/exportação específica para HTP v73 (Qualcomm AI Hub / QNN SDK) e empacotamento de `libQnnHtpV73Skel.so` |
| **Google LiteRT / MediaPipe LLM** | Apache 2.0 | CPU, GPU OpenCL/Vulkan, QNN NPU delegate | Integração de primeira classe para **Gemma 3 / Gemma 4 E2B / E4B** (inclusive multimodal) | Menos flexível que GGUF para modelos arbitrários da comunidade |
| **ExecuTorch** | BSD | CPU XNNPACK, Vulkan, **Qualcomm QNN HTP** | Forte suporte a Llama 3.2 e delegação QNN | Toolchain de exportação mais complexa |
| **ONNX Runtime** | MIT | CPU, NNAPI, QNN EP | **Já está empacotado no APK do NIX** (`libonnxruntime.so` + Sherpa-ONNX!) | Excelente para áudio (STT/TTS/wake) e modelos pequenos; para LLMs grandes, `onnxruntime-genai` consome mais trabalho de conversão que GGUF |
| **MLC LLM** | Apache 2.0 | GPU OpenCL / Vulkan Adreno | Alto throughput em GPU compilada (TVM) | Compilação por modelo/arquitetura mais pesada; compete com animações de tela |

---

## 2. Investigação Verificada de Modelos de Pesos Abertos (Fontes Oficiais — 2026)

> *Importante:* Pesos abertos fornecem o motor cognitivo (LLM/VLM), mas **não** substituem o código do agente (memória, identidade, ferramentas e iniciativa do NIX Core).

| Família / Modelo | Tamanhos Reais | Licença | Viabilidade no S23 Ultra (12 GB RAM, ~4,5–6,5 GB úteis) | Perfil para o NIX (PT-BR, Ferramentas, Multimodal) |
| --- | --- | --- | --- | --- |
| **Qwen3** (Alibaba) | `0.6B`, `1.7B`, `4B`, `8B`, `14B`, `30B-A3B` | **Apache 2.0** | `0.6B` (já em cache!), `1.7B`, `4B` e `8B` (Q4_K_M ~5 GB): **Excelente**. `14B` (Q4 ~8,5 GB): limite extremo/risco OOM. | Excelente PT-BR, ótimo tool calling, modo `/no_think` ou raciocínio estruturado. Principal candidato inicial. |
| **Gemma 4** (Google, 2026) | **`E2B` (~2.3B)**, **`E4B` (~4.5B)**, `12B`, `26B MoE` | **Apache 2.0** | **`E2B` e `E4B`**: projetados exatamente para smartphones! `12B` Q4 (~7,5 GB): apertado. | **Multimodal nativo (texto + imagem + áudio)**, ótimo PT-BR. Candidato fortíssimo para NIX Core + NIX Vision. |
| **Gemma 3** (Google) | `1B`, `4B` (VLM), `12B` | Gemma License | `1B` e `4B` Q4 (~2,8 GB): **Excelente**. | Boa fluência em PT-BR e visão no `4B`. |
| **Llama 3.2** (Meta) | `1B`, `3B` (+ `8B` Llama 3.1) | Llama Community | `1B` e `3B`: **Excelente** (suporte nativo Qualcomm AI Hub / QNN HTP v73!). | Bom candidato para testar **NPU Hexagon HTP** via Qualcomm AI Hub / ExecuTorch. |
| **Phi-4 / Phi-4-mini** (Microsoft) | `3.8B` / `5.6B` multimodal / `14B` | **MIT** | `3.8B`–`5.6B` Q4: **Muito bom**. `14B`: apertado em 12 GB RAM. | Forte raciocínio e instruções estruturadas; PT-BR razoável (inferior a Qwen3/Gemma 4 em naturalidade). |
| **DeepSeek-R1-Distill** | `1.5B`, `7B`, `8B`, `14B` | MIT / DeepSeek | `1.5B` e `7B`/`8B` Q4: **Viável**. | Forte raciocínio em cadeia, mas mais verboso; melhor para tarefas de planejamento que chat rápido. |
| **OpenAI `gpt-oss-20b`** | **20.9B total (MoE 3.6B ativos)**, MXFP4 | **Apache 2.0** | **Inviável confortável no S23 Ultra (12 GB RAM)** — exige ~13–16 GB de memória residente mesmo em MXFP4 (a memória de 512 GB UFS **não** substitui RAM para MoE sem sofrer latência severa e desgaste de flash). **Excelente para o PC principal futuro (32 GB RAM + RX 5700 XT).** | Tool calling, CoT ajustável, 128k contexto. Reservar para estação desktop / servidor local doméstico. |
| **Meta `Muse Glimmer`** | **30B denso multimodal** (distilado do Muse Spark) | **Apache 2.0** | **Inviável no S23 Ultra (12 GB RAM)** — mesmo em Q2_K/Q3_K exige ~12–16 GB+ sem contar KV cache e Android OS. Requer PC/Mac com 24–32 GB de memória. | Focado em agentes locais com tool calling; inviável em 12 GB mobile, avaliar no PC futuro de 32 GB. |
| **Meta `Muse Spark Open`** | **816B MoE (~42B ativos)** | Aberto (pesos) | **Inviável em hardware pessoal** (classe servidor/cluster). | Apenas referência arquitetural. |

---

## 3. Faixas de Memória Realistas no S23 Ultra (`10,79 GiB` utilizáveis)

> **Regra:** Os `269 GB` livres no armazenamento UFS 4.0 servem para **armazenar** vários modelos, mas **não substituem** os `12 GB` de RAM LPDDR5X. Usar `mmap` acima da RAM livre gera page thrashing (queda drástica para < 1 tok/s, aquecimento e desgaste da flash).

| Faixa de Modelo | Quantização Alvo | Peso em RAM (+ KV 4k) | Viabilidade Real no S23 Ultra |
| --- | --- | --- | --- |
| `0.6B – 3B` | `Q8_0` ou `Q4_K_M` | `0,9 – 2,6 GB` | **Ideal** para operação contínua 24/7, baixa latência e baixa temperatura |
| `4B – 4.5B` (`Qwen3-4B`, `Gemma 4 E4B`) | `Q4_K_M` / `INT4_HTP` | `3,0 – 3,8 GB` | **Ponto doce (sweet spot)** qualidade × velocidade × autonomia |
| `7B – 8B` (`Qwen3-8B`, `Llama 3.1 8B`) | `Q4_K_M` / `Q4_0` | `5,2 – 6,2 GB` | **Viável** em modo dedicado (fechando apps em segundo plano); monitorar LMKD |
| `12B – 14B` | `Q3_K_M` / `Q2_K` | `6,5 – 8,5 GB` | **Experimental extremo** — risco de `lmkd` encerrar o processo e perda de qualidade em Q2 |
| `20B – 30B` (`gpt-oss-20b`, `Muse Glimmer`) | `MXFP4` / `Q4` | `13 – 20 GB+` | **Inviável no S23 Ultra** — não baixar no smartphone sem justificativa técnica |

---

## 4. Plano de Benchmark Reproduzível (Aguardando Liberação Elétrica/Térmica)

Assim que o Maicon confirmar a validação física do circuito (célula 10.000 mAh, switch, TP4056, NTC/refrigeração), executaremos nesta ordem progressiva diretamente no SM-S918B:

1. **Baseline Ultraleve:** `Qwen3-0.6B-Q8_0.gguf` (já em cache em `/home/nixdev/.cache/nix-nora-preview/`) em `llama.cpp` CPU (`i8mm`), registrando `tok/s` prefill, `tok/s` decode, TTFT, RAM RSS, `cpuss`/`gpuss`/`nspss` °C e consumo em Watts.
2. **Comparação CPU vs Adreno 740 OpenCL vs Adreno 740 Vulkan:** Compilar `llama.cpp` ARM64 com NDK 28 habilitando `-DGGML_OPENCL=ON` e `-DGGML_VULKAN=ON` e medir no mesmo modelo (`Qwen3-1.7B` / `Qwen3-4B` `Q4_0` e `Q4_K_M`), validando execução real via `kgsl/gpu_busy_percentage` e `clock_mhz`.
3. **Validação NPU Hexagon HTP v73:** Testar execução real via Qualcomm QNN HTP (`libQnnHtpV73Skel.so` + `libcdsprpc.so`), validando execução real por logs QNN + variação de temperatura em `thermal_zone20..23` (`nspss-0..3`) e consumo em Watts.
4. **Avaliação de Qualidade PT-BR + Tool Calling + Convivência com Animações:** Comparar `Qwen3-4B`, `Gemma 4 E4B` e `Qwen3-8B` em prompts padronizados de personalidade do NIX, memória externa e chamadas estruturadas de ferramentas.
