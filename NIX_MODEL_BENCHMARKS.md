# NIX_MODEL_BENCHMARKS.md — Motores, Modelos de Pesos Abertos e Protocolo de Benchmark

> **Dispositivo alvo:** Samsung Galaxy S23 Ultra (`SM-S918B`, `10,79 GiB` RAM utilizáveis, `269 GB` livres em `/data`).  
> **Nota de segurança:** Benchmarks sustentados de inferência **estão propositalmente pausados** aguardando confirmação do Maicon sobre o circuito elétrico/térmico da célula adaptada de 10.000 mAh e do termistor NTC (`-20,0 °C` detectado).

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
