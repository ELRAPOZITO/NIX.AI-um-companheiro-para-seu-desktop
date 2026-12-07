# NIX.AI — Estudo Oficial do Meta Muse Glimmer (30B) e Replicação Modular no Galaxy S23 Ultra

**Branch:** `experimental/s23-ultra-ai-engine`  
**Decisão de hardware mantida:** **não** insistir na execução do `Muse-Glimmer-30B` (`15,61 GiB` `Q4_K_M` / `9,32 GiB` `UD-IQ2_XXS`) no Galaxy S23 Ultra (`10,79 GiB` RAM física), pois modelos densos de 30B esbarram no teto físico de `≤ 0,10 tok/s` via UFS 4.0 (`1,6 GiB/s`) e em `lmkd`. Ele permanece reservado ao PC principal futuro (`32 GB` RAM).

O objetivo deste documento é extrair os **princípios arquiteturais e comportamentais oficiais do Muse Glimmer** e traduzir cada um deles em capacidades reais na arquitetura modular do **NIX.AI** usando nossos modelos validados (`Qwen3-0.6B`, `Qwen3-4B`, `Gemma 4 E4B` e `Qwen3-8B`).

---

## 1. Arquitetura Oficial do Meta Muse Glimmer (30B)

Com base na documentação oficial da Meta (`meta-models/Muse-Glimmer-30B`, Apache 2.0, destilado do *Muse Spark*):

| Pilar Oficial do Muse Glimmer | Especificação Técnica | Por Que Funciona Bem em Agentes Locais |
| --- | --- | --- |
| **Núcleo Denso & Atenção Híbrida** | ~`29,6B` parâmetros densos, `131K` contexto, atenção híbrida **3:1 Sliding Window (SWA) + Global**, **GQA 32:2** (~`52 KiB/token` em BF16), SwiGLU + pre/post RMSNorm. | Reduz drasticamente o tamanho do KV Cache em sessões longas de agente sem perder aderência ao histórico recente. |
| **Percepção Visual Integrada** | Codificador visual dedicado de **`1,8B`** com entrada intercalada imagem + texto (`mmproj` de `1,40 GB`), preparado para ler telas, UI, objetos e documentos. | Permite que o agente reaja ao ambiente visual em vez de operar "cego" apenas por texto. |
| **Agente que "Não Para" (Self-Managed Failure Recovery)** | Treinado em loops multi-etapas com recuperação de falhas: ao receber um erro de ferramenta/API/JSON, analisa o erro, ajusta o argumento e tenta um caminho alternativo sem entrar em loop infinito. | Diferencia um companheiro autônomo confiável de um chatbot frágil que desiste na primeira falha. |
| **Tool-Calling de Alta Disciplina** | Schema JSON estrito com baixa deriva em cadeias longas de ferramentas e compatibilidade nativa com harnesses locais (`llama.cpp`, `ExecuTorch`, `OpenClaw`). | Permite acionar ações do sistema de forma determinística e auditável. |
| **Esforço de Raciocínio Controlável** | Escala profundidade de raciocínio conforme o risco/complexidade da tarefa (rápido em chat casual, deliberativo em planejamento/código). | Equilibra latência percebida vs precisão lógica. |
| **Decodificação Especulativa (`DFlash`)** | Usa modelo rascunho leve (`dflash-Muse-Glimmer-30B`, `1,63 GB`) para acelerar geração no modelo grande. | Aumenta `tok/s` sem perder a qualidade do modelo principal. |

---

## 2. Como Reproduzir o "Efeito Muse" no NIX.AI com Modelos de 4B–8B

Em vez de tentar enfiar um único modelo de 30B em 12 GB de RAM, o **NIX.AI** reproduz as mesmas qualidades **por composição modular no NIX Core** (onde cada módulo faz o trabalho pesado de forma determinística e leve):

| Característica do Muse Glimmer | Equivalente Modular no NIX.AI (S23 Ultra) | Status & Próxima Evolução |
| --- | --- | --- |
| **1. Esforço de raciocínio controlável** | **Seletor `Nível do NIX` (Baixa / Média / Alta)** + **`NIX Intelligence Router`** + `enableThinking` opcional em `Qwen3-8B` / `Gemma 4 E4B`. | **Implementado (`1.18.10-s23npu`)** — permite alternar entre resposta instantânea (`0.6B`/`4B`) e raciocínio estruturado (`Gemma 4 E4B`/`Qwen3-8B`). |
| **2. Memória longa sem estourar KV Cache (`131K` SWA)** | **Memória Universal Seletiva (`selectContextualMemories`)** + **Reconstrução Textual Limpa** + **KV Cache quantizado (`q8_0`)** + contexto adaptativo (`1024/2048/3072`). | **Implementado** — entrega relevância contextual sem injetar preferências fora de hora e sem pagar o custo de memória de 131K tokens. Evolução: adicionar resumos periódicos de sessão (episodic summary) em SQLite/Storage. |
| **3. Tool-Calling confiável + Recuperação de Falhas** | **`NIX Actions`** + validador JSON determinístico em TS + **loop curto de autorreparo (até 2 tentativas)**: se o JSON vier malformado ou uma ferramenta retornar erro, o NIX Core injeta a mensagem de erro exata de volta no modelo (`Qwen3-4B` ou `Gemma 4 E4B`, ambos `10/10` em JSON nos testes!) para corrigir e reexecutar com barreira de confirmação. | **Próximo passo de baixo custo** (zero RAM extra — pura engenharia de orquestração em `App.tsx` / `nix-ai-engine.ts`). |
| **4. Personalidade natural e companheiro vivo** | **`NIX Core`** (identidade independente do modelo, traços de humor/tom, proibição explícita de saudações robóticas repetitivas) + **Rosto/Olhos/Voz em GPU Adreno 740 (`gpu_busy = 0%` na IA)**. | **Validado** — combinando a fluidez/humor do `Qwen3-4B` ou a empatia/precisão do `Gemma 4 E4B` com animações contínuas a 60–120 FPS. |
| **5. Percepção visual do ambiente** | **`Gemma 4 E4B` + `mmproj-gemma-4-E4B-it-Q8_0.gguf` (`0,56 GB`)** sobre `libmtmd.so` (já empacotado no APK!) + câmera existente do NIX (`NixCamera`). | **Arquitetura definida em `NIX_VISION_RESEARCH.md`** — pronta para validação prática após o novo módulo de alimentação. |
| **6. Aceleração especulativa (`DFlash`)** | Em `llama.cpp b13045`, é tecnicamente possível explorar **`Qwen3-0.6B-Q8_0` como modelo draft** para `Qwen3-8B-Q4_0` (mesmo vocabulário Qwen3!), porém **somente** se ambos couberem na RAM física (`4,45 + 0,61 = 5,06 GiB`, viável!) sem violar o IOVA de `3,3 GiB` do `HTP0`. | **Pesquisa futura opcional** (após validação elétrica da fonte/bateria). |

---

## 3. Conclusão Estratégica

A grande lição do **Meta Muse Glimmer** para o NIX.AI é que **a sensação de "agente vivo e confiável" vem tanto do harness (memória seletiva, validação/retry de ferramentas, percepção visual sob demanda e controle de esforço) quanto da contagem de parâmetros**. No S23 Ultra, **Gemma 4 E4B + Qwen3-4B/8B + NIX Core modular** entregam 85–90% dessa experiência a `7,5 – 16 tok/s` em tempo real, com zero thrashing e GPU livre para o rosto do NIX.
