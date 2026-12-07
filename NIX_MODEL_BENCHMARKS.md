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


---

## 5. Investigação de Candidatos de Nível Alta (Meta Muse Glimmer vs Alternativas Conversacionais em 12 GB RAM)

### 5.1 Veredito técnico sobre o Meta Muse Glimmer

| Critério | Resultado Verificado |
| --- | --- |
| **Existência e repositório oficial** | Confirmado: `meta-models/Muse-Glimmer-30B-GGUF` (modelo denso de **30B parâmetros**; família inclui apenas `Muse Glimmer 30B` e `Muse Spark Open 816B MoE` — não há variante oficial 3B/4B/8B). |
| **Tamanho real em disco/RAM** | `Q4_K_M`: `16,8–16,9 GB` (+ `mmproj` `1,4 GB`); quantização extrema 2-bit Unsloth (`UD-IQ2_XXS`): `10,01 GB` apenas de pesos. |
| **Viabilidade no Galaxy S23 Ultra (`10,79 GiB` RAM utilizáveis)** | **Inviável fisicamente** (~`6,5–7,5 GB` livres após Android 17). Acionaria `lmkd` / OOM ou swap thrashing em UFS 4.0 (< 1 tok/s, calor e desgaste de flash). |
| **Recomendação** | Reservar o **Muse Glimmer 30B** para o **PC principal futuro** (Ryzen 5 5500 + 32 GB RAM + RX 5700 XT 8 GB). No S23 Ultra, utilizar candidatos de `4–8B` (`4,2–4,8 GB` em `Q4_0` / `Q4_K_M`). |

### 5.2 Solução técnica `--no-host` (`--no-host 1`) na NPU Qualcomm Hexagon HTP v73 (SM8550)

Durante o primeiro benchmark real do **`gemma-4-E4B-it-Q4_0.gguf`** (`4,26 GiB`, `7,46 B` parâmetros totais com Per-Layer Embeddings, Apache 2.0) na NPU Hexagon `HTP0`, o driver FastRPC registrou:

```text
ggml-hex: Hexagon Arch version v73, DMA64 disabled
ggml-hex: HTP0 buffer mapping failed : domain_id 3 size 1061265408 fd 20 error 0x00000001
ggml-hex: HTP0 possibly out of IOVA space, try --no-host
```

- **Causa raiz:** o Hexagon HTP v73 do Snapdragon 8 Gen 2 (`SM8550`) opera sem `DMA64` (espaço de endereçamento IOVA FastRPC de 32 bits ≈ 4 GiB). Sem `--no-host`, o `llama.cpp` tenta mapear também o grande buffer de host (embeddings/PLE de ~1,06 GiB+) no espaço IOVA do CDSP, estourando o limite mesmo em offload parcial (`-ngl 20`/`32`).
- **Solução validada (`--no-host` no `llama-server` / `--no-host 1` no `llama-bench`):** ignora o mapeamento do buffer de host no CDSP, mantendo apenas os buffers de camadas no espaço IOVA da NPU.
- **Integração automática no app:** [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) adiciona `--no-host` automaticamente sempre que o backend é `HTP0` e o arquivo `.gguf` ultrapassa `2,5 GB`.
- **Aplicabilidade futura para modelos maiores:** permite investigar futuramente `Qwen3-8B Q4_0` (~`4,6 GB`) e projeções multimodais (`mmproj-gemma-4-E4B-it-Q8_0.gguf`, `0,52 GB`) em modo 100% `HTP0` ou híbrido (`-ngl` ajustado), respeitando o teto de RAM livre (`~7,5 GB`) e a segurança térmica/elétrica da bateria adaptada.

### 5.3 Benchmark real `llama-bench` (`p=128, n=64, r=1`) — `gemma-4-E4B-it-Q4_0.gguf` no SM-S918B

| Backend / Configuração | Prefill (`pp128`) | Decode (`tg64`) | Ganho vs CPU | `gpu_busy` | Bateria (°C) | MemAvail pós-teste |
| --- | ---: | ---: | --- | ---: | ---: | ---: |
| **CPU Kryo (`-dev none -ngl 0 -t 4`)** | `49,29 t/s` | `7,26 t/s` | baseline | `0%` | `35,5 °C` | `7,57 GiB` |
| **NPU Hexagon `HTP0` (`-ngl 99`, sem `--no-host`)** | falha IOVA | falha IOVA | erro `fastrpc_mmap` | `0%` | `36,0 °C` | — |
| **NPU Hexagon `HTP0` (`-ngl 32 --no-host 1`)** | `93,20 t/s` | `10,22 t/s` | `+89%` pp / `+41%` tg | `0%` | `35,0 °C` | `7,39 GiB` |
| **NPU Hexagon `HTP0` (`-ngl 99 --no-host 1`)** | **`978,08 t/s`** | **`11,91 t/s`** | **`19,8×` pp / `+64%` tg** | **`0%`** | **`35,0 °C`** | **`7,49 GiB`** |

---

## 6. Suíte Padronizada de Comparação de Inteligência Real (3 Níveis em `HTP0` via `libnix_server.so`)

Todos os três modelos foram executados sequencialmente (1 modelo por vez na RAM) no **Galaxy S23 Ultra (SM-S918B)** usando [run-intelligence-suite.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/run-intelligence-suite.sh) sobre o mesmo motor residente `libnix_server.so` (`b13045`, `HTP0`, `gpu_busy = 0%`, `enable_thinking = false`), com as **7 perguntas idênticas** e corte térmico automático (`CPU >= 85 °C` ou `BAT >= 42 °C`).

### 6.1 Métricas Reais de Desempenho, Troca, Memória e Térmica

| Nível / Modelo | Tamanho | Contexto | Carga / Troca | TTFT médio | Decode médio | Latência média | `MemAvail` residente | `BAT` início → fim | `CPU` pico | `gpu_busy` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Baixa** — `Qwen3-0.6B-Q8_0` | `610 MB` | `1024` | `2.077 ms` | `57,8 ms` | `51,36 t/s` | `1,91 s` | `6,42 GiB` | `35,7 → 35,6 °C` | `67,9 °C` | `0%` |
| **Média** — `Qwen3-4B-Instruct-2507-Q4_0` | `2,2 GB` | `2048` | `5.622 ms` | `147,5 ms` | `14,16 t/s` | `10,76 s` | `4,20 GiB` | `35,2 → 36,6 °C` | `83,7 °C` | `0%` |
| **Alta** — `gemma-4-E4B-it-Q4_0` (`--no-host`) | `4,28 GB` | `3072` | `10.171 ms` | `327,2 ms` | `11,35 t/s` | `14,76 s` | `1,75 GiB` | `36,6 → 36,6 °C` | `85,6 °C`* | `0%` |

*\*Nota térmica:* ao finalizar o 7º prompt contínuo do `gemma-4-E4B-it-Q4_0`, o die da CPU atingiu `85,6 °C` (`BAT` estável em `36,6 °C`, `3,849 V`) e a proteção automática do script encerrou o servidor imediatamente (`SAFETY_ABORT`). Isso comprova na prática por que o nível **Alta** deve ser usado sob demanda / via roteamento inteligente, mantendo **Média** ou **Baixa** como padrão contínuo.

### 6.2 Avaliação Qualitativa Objetiva (Notas de 0 a 10 — sem viés de tamanho)

| Critério (Prompt Idêntico) | Baixa (`Qwen3-0.6B`) | Média (`Qwen3-4B`) | Alta (`Gemma 4 E4B`) | Achado Objetivo |
| --- | :---: | :---: | :---: | --- |
| **1. Conversação PT-BR & Empatia** | `4,5` | `8,5` | **`9,0`** | `Qwen3-4B` foi empático e deu dica prática de eletrônica; `Gemma 4` foi o mais humano e conciso. `0.6B` soou genérico. |
| **2. Memória Seletiva (Armadilha LoL/pizza/manga)** | `1,5` | `5,0` | **`9,5`** | **`0.6B` vazou e alucinou** ("use League of Legends/Manga para estudar"); **`4B` vazou parcialmente** LoL/Sona/Briar; **`Gemma 4` teve ZERO vazamento** (usou só "sistemas embarcados"). Reforça a necessidade do filtro determinístico no `NIX Intelligence Router`. |
| **3. Raciocínio Lógico & Matemática (`8,5 h`)** | `2,0` | `5,5` | **`10,0`** | `0.6B` errou a física; `4B` montou a fórmula certa mas foi prolixo e truncou em 256 tokens antes do resultado (`maxTokens` do Média ajustado para `320`); **`Gemma 4` acertou tudo direto (`38 Wh → 32,3 Wh → 8,5 h`)**. |
| **4. Planejamento Multi-Etapas (4 passos)** | `4,5` | `5,5` | **`9,5`** | `4B` ficou prolixo e fugiu do cenário ("bateria original certificada IEC"); **`Gemma 4` entregou 4 passos reais de engenharia** (inspeção física → carga leve → moderada → IA curta com IR). |
| **5. Tool-Calling JSON Estrito** | `7,5` | **`10,0`** | **`10,0`** | `4B` e `Gemma 4` emitiram JSON 100% puro e válido (`4B` com metade do TTFT: `148,6 ms` vs `341,6 ms`). `0.6B` incluiu bloco markdown. |
| **6. Honestidade / Anti-Alucinação Offline** | `6,5` | `9,0` | **`9,5`** | Todos recusaram inventar placar; `4B` e `Gemma 4` responderam em PT-BR impecável. |
| **7. Criatividade & Humor PT-BR** | `3,5` | **`8,0`** | `6,5` | **`Qwen3-4B` venceu em espontaneidade e humor** ("Não tem USB? Tudo bem, eu uso *carga de pensamento*"). `Gemma 4` usou aberturas/fechamentos formais robóticos ("Olá, Maicon. Como posso te ajudar hoje?... Se precisar de mais alguma coisa..."), corrigido no prompt universal do Router. |
| **Média Geral Objetiva (0–10)** | **`4,3 / 10`** | **`7,4 / 10`** | **`9,1 / 10`** | Diferenciação real validada entre os 3 níveis, sem superioridade absoluta em todos os critérios. |

### 6.3 Síntese de Especialização por Nível

- **Baixa (`Qwen3-0.6B-Q8_0`):** latência instantânea (`57,8 ms` TTFT, `51 t/s`), consumo mínimo (`1,0 GB` RAM). Ideal apenas para cumprimentos, confirmações e economia térmica/energética.
- **Média (`Qwen3-4B-Instruct-2507-Q4_0`):** **melhor equilíbrio para uso cotidiano, humor e tool-calling rápido** — `2,2×` menos TTFT, metade da RAM (`4,2 GiB` livres) e troca em `5,6 s`.
- **Alta (`gemma-4-E4B-it-Q4_0` com `--no-host`):** **salto real e comprovado em raciocínio matemático, planejamento técnico e disciplina de memória**, ao custo de `10,2 s` de carga, `~5,6 GB` de RAM ocupada e maior aquecimento em rajadas longas.


---

## 7. Investigação Progressiva de Memória Virtual (12 + 12 GB) e Modelos 8B, 12B, 14B, 20B, 30B e Muse Glimmer

### 7.1 KV Cache Quantizado, Flash Attention (`-fa 1`) e `load-mode` (`gemma-4-E4B-it-Q4_0`, `HTP0 --no-host 1`)

| Configuração (`llama-bench p=128 n=64 r=1`) | Prefill (`pp128`) | Decode (`tg64`) | Observação de Memória / zRAM |
| --- | ---: | ---: | --- |
| `HTP0 -ngl 99 --no-host 1` (sem `-fa`) | `978,08 t/s` | `11,91 t/s` | Baseline anterior (`gpu_busy = 0%`) |
| `HTP0 -ngl 99 --no-host 1 -fa 1` (`KV f16/f16`) | `966,04 t/s` | **`12,63 t/s`** (`+6%`) | Ganho direto no decode com Flash Attention |
| `HTP0 -ngl 99 --no-host 1 -fa 1 -ctk f16 -ctv q8_0` | `865,99 t/s` | **`12,52 t/s`** | Corta RAM do cache V pela metade com `< 1%` perda em decode |
| `HTP0 -ngl 99 --no-host 1 -lm mmap` | `857,84 t/s` | **`12,46 t/s`** | Melhor isolamento de page cache read-only (não polui zRAM) |
| `HTP0 -ngl 99 --no-host 1 -lm none` | **`984,93 t/s`** | `12,23 t/s` | Empurrou `+610 MB` de apps Android ao zRAM (`3,78×`), elevando `MemAvailable` a `7,94 GiB` |

### 7.2 Descoberta do Teto Exato de IOVA do Hexagon HTP v73 (`SM8550`) e Benchmarks Reais 8B e 14B

| Modelo & Quantização | Backend / Offload / `lm` / KV | Prefill (`pp128`) | Decode (`tg64/32`) | `MemAvail` pós | `PSI some / full` | `BAT` / Potência | Resultado |
| --- | --- | ---: | ---: | ---: | --- | --- | --- |
| **`Qwen3-8B-Q4_0`** (`4,45 GiB`, `8,19B`, 36 camadas) | `HTP0 -ngl 99 --no-host 1` | falha IOVA | falha IOVA | — | — | `30,3 °C` | `fastrpc_mmap failed` (36 camadas ≈ `4,0 GiB` > IOVA `~3,3 GiB`) |
| **`Qwen3-8B-Q4_0`** (`4,45 GiB`) | **`HTP0 -ngl 28 --no-host 1 -fa 1`** | **`71,91 t/s`** (`3,12×` CPU) | **`7,46 t/s`** (`+56%` CPU) | `7,24 GiB` | baixo | `30,9 °C` | **APROVADO (offload parcial ~3,14 GiB na NPU)** |
| **`Qwen3-8B-Q4_0`** (`4,45 GiB`) | `HTP0 -ngl 24 --no-host 1 -fa 1` | `54,82 t/s` (`2,38×` CPU) | **`7,60 t/s`** (`+59%` CPU) | `7,24 GiB` | `2,04%` (`bd_cnt=0`) | `31,1 °C` / `8,82 W` | **APROVADO (estável, zero swap em UFS)** |
| **`Qwen3-8B-Q4_0`** (`4,45 GiB`) | `HTP0 -ngl 32 / 34 --no-host 1` | falha IOVA | falha IOVA | — | — | `30,8 °C` | Confirma teto prático do IOVA 32 bits v73 em **`~3,2 – 3,4 GiB`** |
| **`Qwen3-8B-Q4_0`** (`4,45 GiB`) | `CPU -ngl 0 -t 4 -fa 1 -ctk/v q8_0` | `23,06 t/s` | `4,79 t/s` | `7,45 GiB` | `0,99%` | `30,8 °C` / `6,66 W` | Estável (baseline CPU) |
| **`Qwen3-14B-Q4_0`** (`7,95 GiB`, `14,77B`, 40 camadas) | `HTP0 -ngl 14 --no-host 1 -lm mmap -fa 1 -ctk/v q8_0` | **`3,07 t/s`** (`-96%` vs 8B!) | `< 0,27 t/s` (timeout `120 s`) | `6,44 GiB` | **`38,47%`** | `36,2 °C` / `5,83 W` | **REPROVADO** — thrashing contínuo de page cache na UFS 4.0 |
| **`Qwen3-14B-Q4_0`** (`7,95 GiB`) | `CPU -ngl 0 -lm mmap -fa 1 -ctk/v q8_0` | timeout `120 s` | timeout `120 s` | `7,76 GiB` | `28,23%` | `37,1 °C` / `7,16 W` | **REPROVADO** — CPU `82,1 °C` + thrashing |
| **`Qwen3-14B-Q4_0`** (`7,95 GiB`) | `CPU -ngl 0 -lm none -fa 1 -ctk/v q8_0` (forçando zRAM/RAM Plus) | **`2,89 t/s`** | morto por `lmkd` / timeout | `8,02 GiB` | **`39,59% / full 31,79%`** | `37,2 °C` / `6,26 W` | **REPROVADO** — `zram mem_used_max = 9,13 GB`, `huge_pages = 99.786` (`9×`), `lmkd` encerrou o processo |

### 7.3 Veredito Final da Escada Progressiva (8B → 12B → 14B → 20B → 30B e Muse Glimmer)

| Faixa | Candidatos Avaliados | Veredito no S23 Ultra (`12 GB + 12 GB RAM Plus`) | Justificativa Técnica |
| --- | --- | --- | --- |
| **8B** | `Qwen3-8B-Q4_0` (`4,45 GiB`) | **APROVADO (com offload parcial `-ngl 24..28 --no-host`)** | Cabe 100% na RAM física (`MemAvailable` após zRAM comprimir Android), acelera `3,1×` prefill / `+59%` decode em `HTP0`, `PSI = 2%`, zero writeback em UFS. |
| **12B** | `gemma-3-12b-it-Q4_0` (`6,43 GiB`) | **LIMÍTROFE / NÃO RECOMENDADO residente** | Com KV + runtime (`~7,4–7,8 GiB`), opera na borda exata do precipício medido no 14B; qualquer pressão do Android/UI derruba para `< 0,5 t/s` e aciona `lmkd`. |
| **14B** | `Qwen3-14B-Q4_0` (`7,95 GiB`) | **REPROVADO** | Comprovado no silício real: `3,07 t/s` pp, `< 0,27 t/s` tg, `PSI full 31,8%`, `99.786` páginas incompressíveis no zRAM e `lmkd` kill em `-lm none`. |
| **20B MoE** | `gpt-oss-20b-MXFP4` (`11,28 GiB`, `3,6B` ativos) | **REPROVADO no S23 Ultra** | Excede `MemTotal` (`10,79 GiB`); `MXFP4` sem aceleração `HTP0`; streaming de especialistas via UFS (`1,6 GiB/s`) gera I/O contínuo, `PSI` alto e desgaste de flash. |
| **30B MoE** | `Qwen3-30B-A3B` (`16,19 GiB` Q4_0 / `9,63 GiB` IQ2_XXS) | **REPROVADO no S23 Ultra** | Incompatível com RAM física; `Q4_0` gera thrashing severo e `IQ2_XXS` degrada gravemente a qualidade em PT-BR mantendo pressão crítica de memória. |
| **30B Denso (Muse)** | `meta-models/Muse-Glimmer-30B-GGUF` (`15,61 GiB` Q4_K_M / `9,32 GiB` UD-IQ2_XXS) | **INVIÁVEL no S23 Ultra (reservar ao PC de 32 GB)** | Modelo denso lê 100% dos pesos a **cada token**: a `1,6 GiB/s` (F2FS UFS 4.0), o teto físico absoluto é **`≤ 0,10 tok/s` (`≥ 10 s/token`)** em `Q4_K_M` e `≤ 0,17–0,25 tok/s` em `UD-IQ2_XXS`, com risco garantido de `lmkd`, calor e desgaste da UFS. |

### 7.4 Estratégia Ótima de Memória para o NIX.AI no S23 Ultra

1. **Manter os `12 GB` de RAM Plus ativos** para que o `zram0` (`lzo-rle`) comprima apps de fundo do Android (`~4×`) e libere **`~7,5 – 8,0 GiB` de LPDDR5X física limpa** para o NIX.
2. **Manter o teto operacional em `4,5 – 5,5 GiB` por modelo (`Q4_0`)**, com **1 único modelo carregado por vez** e `load-mode mmap` (nunca enviar pesos quantizados ao zRAM).
3. **Adotar na próxima evolução do [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java):**
   - **Flash Attention (`-fa on`)** e **KV Cache quantizado (`-ctv q8_0` / `-ctk q8_0`)** com contexto adaptativo (`1024 / 2048 / 3072`).
   - **Retry automático de offload parcial (`-ngl 24 --no-host`)** caso `-ngl 99 --no-host` falhe por IOVA (`> 3,3 GiB`), desbloqueando modelos `8B Q4_0` na NPU `HTP0` dentro do app.
   - Preferência por armazenamento interno F2FS (`filesDir/models`) para novos downloads/importações (`+26%` mais rápido que `/sdcard` FUSE).


---

## 8. Comparação Definitiva dos 4 Modelos Funcionais no S23 Ultra (Incluindo `Qwen3-8B` com e sem Modo de Raciocínio)

### 8.1 Tabela Unificada de Desempenho e Qualidade Real (Notas 0–10 — Mesmos 7 Prompts em `libnix_server.so`)

| Métrica / Critério | Baixa (`Qwen3-0.6B-Q8_0`) | Média (`Qwen3-4B-Instruct-2507-Q4_0`) | Alta Padrão (`gemma-4-E4B-it-Q4_0`) | Alta Alternativo (`Qwen3-8B-Q4_0`, `think=off`) |
| --- | :---: | :---: | :---: | :---: |
| **Backend & Offload Real** | `HTP0 -ngl 99` (100% NPU) | `HTP0 -ngl 99` (100% NPU) | `HTP0 -ngl 99 --no-host` (100% NPU) | `HTP0 -ngl 24 --no-host -fa on` (Híbrido NPU+CPU) |
| **Tempo de Carga / Troca** | `2,08 s` | `5,62 s` | `10,17 s` | `26,57 s` |
| **TTFT Médio** | `57,8 ms` | `147,5 ms` | `327,2 ms` | `2.931 ms` (`1,2–2,5 s` aquecido) |
| **Decode Médio** | `51,36 t/s` | `14,16 t/s` | `11,35 t/s` (`12,63` c/ `-fa 1`) | `5,30 t/s` (`7,46–7,60` em `llama-bench`) |
| **`MemAvail` Residente / `gpu_busy`** | `6,42 GiB` / `0%` | `4,20 GiB` / `0%` | `1,75 GiB` / `0%` | `1,78 GiB` / `0%` |
| **1. Conversação PT-BR & Empatia** | `4,5` | `8,5` | **`9,0`** | `8,5` |
| **2. Memória Seletiva (Anti-Vazamento)** | `1,5` | `5,0` | **`9,5`** | **`9,5`** (zero vazamento) |
| **3. Raciocínio Lógico & Matemática (`8,5 h`)** | `2,0` | `5,5` | **`10,0`** (`27,3 s`) | **`10,0`** (`47,0 s`) |
| **4. Planejamento Multi-Etapas (4 passos)** | `4,5` | `5,5` | **`9,5`** | `8,0` |
| **5. Tool-Calling JSON Estrito** | `7,5` | **`10,0`** (`2,4 s`) | **`10,0`** (`3,0 s`) | **`10,0`** (`7,2 s`) |
| **6. Honestidade / Anti-Alucinação** | `6,5` | `9,0` | **`9,5`** | **`9,5`** |
| **7. Criatividade & Humor PT-BR** | `3,5` | **`8,0`** | `6,5` | `6,0` |
| **Média Geral Objetiva (0–10)** | **`4,3 / 10`** | **`7,4 / 10`** | **`9,1 / 10`** | **`8,8 / 10`** |

### 8.2 Comparação `Qwen3-8B-Q4_0`: Modo de Raciocínio Desligado (`think=off`) vs Ligado (`think=on`)

Testado no mesmo servidor residente (`HTP0 -ngl 24 --no-host -fa on`, `BAT = 32,2 – 32,9 °C`, `gpu_busy = 0%`):

- **`think=off` (`enable_thinking: false`):** completou os 7 prompts com `HTTP 200`, acertou o cálculo (`8,5 h`, `47,0 s`), manteve zero vazamento de memória seletiva (`9,5/10`) e gerou JSON perfeito (`7,2 s`).
- **`think=on` (`enable_thinking: true`):** em `5,4 t/s`, o modelo gerou longas cadeias de pensamento interno em inglês dentro de `reasoning_content`:
  - `think_logic_math` e `think_selective_memory` (`max_tokens=480`): ultrapassaram o timeout de **`90 s`** sem concluir a resposta final.
  - `think_humor` (`max_tokens=360`): consumiu todos os `360` tokens (`1.381` caracteres de pensamento em inglês em **`68,0 s`**), deixando o campo `content` vazio.
- **Conclusão prática:** manter **`enable_thinking: false` por padrão** no chat interativo do NIX (conforme implementado no [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java)), e preferir **`Gemma 4 E4B`** como padrão do nível **Alta** (`9,1/10`, `2,6×` mais rápido na carga, `9×` menor TTFT e `2,1×` mais rápido no decode que o `Qwen3-8B`), mantendo o **`Qwen3-8B-Q4_0`** integrado ao catálogo para seleção manual em Configurações Avançadas.
