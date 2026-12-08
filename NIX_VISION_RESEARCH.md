# NIX.AI — Arquitetura de Percepção Visual Offline no Galaxy S23 Ultra

**Branch:** `experimental/s23-ultra-ai-engine`  
**Pré-requisito de segurança:** testes práticos de câmera + visão multimodal aguardam a instalação e validação do novo módulo de alimentação adaptada.

---

## 1. Realidade Técnica: NÃO Presumir NPU para o Codificador Visual

Um erro comum em IA embarcada é assumir que, porque o **LLM textual** roda na NPU **Qualcomm Hexagon HTP v73 (`HTP0`)**, o **codificador visual (`mmproj` / ViT / SigLIP)** também será acelerado automaticamente na NPU.

**Evidências técnicas verificadas no `llama.cpp b13045` já empacotado no APK (`libmtmd.so` + `libnix_server.so`):**

1. **Operações diferentes do LLM:** codificadores visuais (ViT / SigLIP / MobileNet-ViT) usam fortemente `conv2d`, `im2col`, `layer_norm` 2D, `gelu` e atenção bidirecional densa em `F16/Q8_0` — várias dessas operações ainda caem em fallback de CPU ou geram erros de fila DSP (`dspqueue_read`) no backend experimental `ggml-hexagon` v73.
2. **Pressão adicional no IOVA 32 bits do Hexagon v73 (`~3,3 GiB`):** o **`gemma-4-E4B-it-Q4_0.gguf`** já consome `~3,1 GiB` de camadas no espaço IOVA do CDSP (`--no-host`). Mapear mais `0,56 GB` do `mmproj` dentro do mesmo domínio CDSP correria alto risco de estourar o IOVA (`fastrpc_mmap failed`).
3. **Solução nativa já presente no `libnix_server.so b13045` (verificada via `--help` no SM-S918B):**
   - `-mm, --mmproj FILE`: carrega o projetor multimodal correspondente.
   - **`-mmdev, --mmproj-device DEVICE`**: permite fixar **um dispositivo separado** exclusivamente para o codificador visual!
   - **Configuração segura inicial recomendada:**
     - **LLM principal (`gemma-4-E4B-it-Q4_0.gguf`):** `-dev HTP0 -ngl 99 --no-host -fa on -ctv q8_0` (`966 t/s` prefill / `12,52 t/s` decode, `gpu_busy = 0%`).
     - **Codificador visual (`mmproj-gemma-4-E4B-it-Q8_0.gguf`, `0,56 GB`):** **`-mmdev none`** (executa sob demanda na **CPU Kryo `i8mm`**, preservando 100% do IOVA da NPU e mantendo a GPU Adreno 740 livre para o rosto/animações do NIX!).
     - **Alternativa futura a testar (com medição real):** `-mmdev GPUOpenCL` apenas durante o pulso curto de codificação da foto (1–2 s), comparando latência e impacto de FPS nas animações.

---

## 2. Comparativo de Candidatos Multimodais Offline no S23 Ultra

Arquivos e tamanhos exatos verificados via API oficial do Hugging Face:

| Modelo Multimodal (VLM) | LLM GGUF | Projetor Visual (`mmproj`) | Total em Disco | RAM Total Estimada (+ KV 3k) | Pontos Fortes / Ressalvas no SM-S918B |
| --- | ---: | ---: | ---: | ---: | --- |
| **`ggml-org/gemma-4-E4B-it-GGUF`** *(Candidato Principal)* | `gemma-4-E4B-it-Q4_0.gguf` (`4,59 GB` / `4,26 GiB`, **já instalado!**) | `mmproj-gemma-4-E4B-it-Q8_0.gguf` (`0,56 GB`) | `5,15 GB` | **`~6,0 – 6,3 GiB`** (cabe na RAM física livre de `~7,5 GiB`!) | **Zero troca de modelo** se o usuário já estiver no nível **Alta**! Excelente PT-BR (`9,1/10`), já validado em `HTP0 --no-host` (`12,6 t/s`). **Atenção:** usar obrigatoriamente o `mmproj` do mesmo repo `ggml-org` (misturar repos gera tokens corrompidos `<unused49>`). |
| **`Qwen/Qwen3-VL-4B-Instruct-GGUF`** *(Candidato Alternativo Ágil)* | `Qwen3VL-4B-Instruct-Q4_K_M.gguf` (`2,50 GB`) | `mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf` (`0,45 GB`) | `2,95 GB` | **`~3,7 – 4,1 GiB`** | Excelente folga de RAM (`> 3,5 GiB` livres!), bom OCR e compreensão de cenas. Necessita validar suporte de `Q4_K_M` vs `Q4_0` no `HTP0`. |
| **`ggml-org/Qwen2.5-VL-3B-Instruct-GGUF`** | `Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf` (`1,93 GB`) | `mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf` (`0,84 GB`) | `2,77 GB` | `~3,5 GiB` | Leve e maduro no `llama.cpp mtmd`, porém inferior ao Gemma 4 E4B e Qwen3-VL-4B em naturalidade PT-BR. |
| **`ggml-org/SmolVLM2-2.2B-Instruct-GGUF`** | `SmolVLM2-2.2B-Instruct-Q4_K_M.gguf` (`1,11 GB`) | `mmproj-SmolVLM2-2.2B-Instruct-Q8_0.gguf` (`0,59 GB`) | `1,70 GB` | `~2,3 GiB` | Ultrarrápido para detecção simples/contínua de cena, mas limitado para conversas ricas em PT-BR. |

**Recomendação de arquitetura:**
- **Visão sob demanda de alta qualidade:** **`Gemma 4 E4B` + `mmproj-gemma-4-E4B-it-Q8_0.gguf` (`0,56 GB`)** — aproveita o modelo **Alta** já instalado no S23 Ultra e o `libmtmd.so` já empacotado no APK!
- **Visão econômica / menor RAM (opcional):** **`Qwen3-VL-4B-Instruct`** (`2,95 GB` total) caso queira manter >`3,5 GiB` de folga constante de RAM.

---

## 3. Fluxo de Integração com a Câmera Existente do NIX (100% Offline)

O NIX já possui captura de câmera e ações (`lookWithNixCamera` / `takeNixPhoto` em [App.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/App.tsx)). O pipeline offline proposto conecta essa captura diretamente ao servidor residente `libnix_server.so`:

1. **Captura sob demanda (privacidade e bateria):** nunca manter streaming contínuo de vídeo 30 FPS na câmera. Capturar um único frame sob comando do usuário (*"NIX, o que você está vendo?"*, botão *"Olhar cena"*) ou em intervalo espaçado quando explicitamente autorizado.
2. **Pré-processamento leve em Android (`Bitmap`):** redimensionar o frame para resolução ótima do codificador (ex.: lado maior `512–768 px`, JPEG qualidade `80%`, `~60–120 KB`) para manter o tempo de codificação visual na CPU Kryo em poucos segundos e economizar tokens de contexto (ex.: `~256` tokens visuais).
3. **Carregamento sob demanda do `mmproj`:**
   - Quando `mmproj-gemma-4-E4B-it-Q8_0.gguf` existir na mesma pasta do `gemma-4-E4B-it-Q4_0.gguf`, `NixNora.java` adiciona `-mm <caminho-mmproj> -mmdev none` ao subir o perfil Gemma 4 (ou ativa sob demanda ao receber um pedido com imagem).
4. **Payload OpenAI multimodal local (`127.0.0.1:<porta>/v1/chat/completions`):**
   - Enviar `content` como array com a **imagem primeiro** (`{"type": "image_url", "image_url": {"url": "data:image/jpeg;base64,..."}}`) seguida da pergunta textual do Maicon (regra obrigatória do template Gemma 4!), preservando o mesmo `systemPrompt` universal e a memória seletiva do NIX.
5. **Segurança térmica, elétrica e de memória:**
   - Antes de acionar visão, verificar `NixThermalManager` (`BAT < 40 °C`, `CPU < 80 °C`) e `MemAvailable >= 1,8 GiB` (se `gemma-4-E4B` já estiver carregado) ou `>= 5,8 GiB` (se precisar trocar de modelo).
   - Se a memória ou temperatura estiverem restritas, informar o usuário claramente sem travar o aparelho.

---

## 4. Plano de Validação Prática (Após Instalação do Novo Módulo de Alimentação)

1. Baixar `mmproj-gemma-4-E4B-it-Q8_0.gguf` (`0,56 GB`, Apache 2.0) diretamente para o F2FS do S23 Ultra (removendo cópia do notebook).
2. Medir no SM-S918B com `libnix_server.so`:
   - Tempo exato de codificação de 1 imagem (`512px` vs `768px`) em `-mmdev none` (CPU Kryo) vs `-mmdev GPUOpenCL` vs `-mmdev HTP0` (confirmando empiricamente onde o codificador realmente acelera ou falha).
   - Delta real de RAM (`MemAvailable`), temperatura (`BAT`/`CPU`/`NPU`), potência (W) e `gpu_busy`.
   - Qualidade real das respostas em PT-BR descrevendo objetos da bancada eletrônica, textos curtos e ambiente real do Maicon.
3. Somente após os números reais aprovados, ativar a flag `enableVision` no [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) e conectar ao botão *Olhar cena* do NIX.


---

## 5. Implementação Concluída no Código — Versão `1.18.11-s23npu` (build `36`)

### 5.1 Compatibilidade Efetivamente Verificada nos Binários (`b13045`)

- **`libmtmd.so` (já empacotado no APK):** confirmada a presença nativa de `tools/mtmd/models/gemma4v.cpp` (`mtmd_graph_gemma4v`, `mtmd_graph_gemma4uv`, `LLM_ARCH_GEMMA4`), além de `qwen3vl.cpp`, `qwen2vl.cpp` e `siglip.cpp`.
- **`libllama-server-impl.so` (`libnix_server.so`):** confirmada a presença nativa de `tokenize_oai_content_array`, `process_mtmd_chat_prompt`, `-mm / --mmproj` e **`-mmdev / --mmproj-device none`**.

### 5.2 Módulos Implementados (Prontos para Validação Prática Após o Novo Módulo de Alimentação)

| Componente | Arquivo | Funcionalidade Implementada |
| --- | --- | --- |
| **Motor Multimodal + Galeria + F2FS** | [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) | Autodescoberta de `mmproj*.gguf` pareado (excluindo `mmproj` da lista de LLMs), inicialização com `-mm <mmproj> -mmdev none` (CPU Kryo para visão + Hexagon `HTP0 --no-host` para LLM + Adreno livre), payload multimodal OpenAI com imagem antes do texto, seletor offline da Galeria (`pickVisionImage`, redimensionado para ≤ `768 px` em RAM, sem gravar em disco nem enviar à nuvem), importação inteligente de `mmproj*.gguf` para F2FS interno e ação opcional `migrateToF2fs` (sem root). |
| **Câmera Sob Demanda Offline** | [store.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/store.ts) | `captureSingleNixCameraFrame("front" | "back")` reutiliza `DeviceCameraBridge.java` para capturar um único frame JPEG `768 px` sob demanda, fecha imediatamente a câmera no `finally` (desativada por padrão, zero vídeo contínuo, zero envio ao Gemini/nuvem). |
| **Domínio & Suíte de Visão** | [nix-local-vision.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-local-vision.ts) | `planVisionExecution` (detecta modelo textual sem visão e oferece troca temporária para `Gemma 4 E4B` preservando histórico, personalidade e memória), `buildVisionSystemAddendum` (honestidade visual anti-alucinação) e `STANDARD_VISION_BENCHMARK_SUITE` (7 categorias). |
| **UI Discreta & Privacidade** | [NixVisionBar.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixVisionBar.tsx) + [MorphableStage.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/stage/MorphableStage.tsx) + [App.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/App.tsx) | Pílula recolhível **`Visão`** abaixo de `Nível do NIX` à esquerda: alternância **Traseira / Frontal**, **Capturar foto**, **Galeria**, indicador discreto **"Câmera ativa…"** durante o pulso de captura, botão **"O que você vê?"**, oferta de troca temporária para `Gemma 4 E4B` com botão para voltar ao nível anterior e limpeza da imagem da RAM logo após o envio. |
| **Suíte On-Device & Diagnóstico** | [run-vision-suite.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/run-vision-suite.sh) + [NixDiagnosticsView.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixDiagnosticsView.tsx) | Script reproduzível para as 7 categorias visuais (com corte térmico/elétrico e medição de latência, RAM, `gpu_busy` e potência) + status de visão e botão **"Migrar p/ F2FS"** em Configurações → Avançado. |
