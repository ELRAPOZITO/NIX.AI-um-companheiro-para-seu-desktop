# Matriz de Compatibilidade — NIX.AI (Dual Edition)

Esta tabela diferencia rigorosamente **dispositivos testados em silício real** de dispositivos com **compatibilidade teórica**, **não testados** ou **incompatíveis**.

> **Importante:** Nem todo celular com processador Snapdragon é compatível com o backend **Qualcomm Hexagon HTP v73** utilizado atualmente na edição **NIX.AI NPU**. Processadores **Samsung Exynos**, **MediaTek Dimensity/Helio** e **Google Tensor** possuem aceleradores próprios que **não são compatíveis** com o backend Qualcomm Hexagon — nesses aparelhos, utilize sempre a edição **NIX.AI Universal**.

---

## Legenda de validação

- **Testado e funcional** — Validado diretamente em hardware físico real.
- **Compatibilidade parcial** — Funciona com restrições conhecidas (ex.: apenas CPU ou modelos leves).
- **Compatibilidade teórica** — Possui arquitetura/driver tecnicamente compatível na teoria, mas **ainda não validado em aparelho real**.
- **Não testado** — Atende aos requisitos básicos (Android 8+ ARM64), aguardando relatos da comunidade.
- **Incompatível** — Não suporta o backend NPU Hexagon HTP v73 (ou arquitetura não-ARM64).

---

## Tabela de dispositivos e chipsets

| Fabricante | Modelo do dispositivo | Chipset / SoC | NPU / Acelerador | Versão do backend | Compatibilidade NPU | Compatibilidade Universal | Estado de validação | Observações |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Samsung** | **Galaxy S23 Ultra (`SM-S918B`)** | Snapdragon 8 Gen 2 (`SM8550`) | Qualcomm Hexagon HTP v73 | `llama.cpp b13045` (`libggml-hexagon.so` + `libggml-htp-v73.so`) | **Testado e funcional** | **Testado e funcional** (coexistência lado a lado) | **Dispositivo de referência** | Validado em silício com `Qwen3-0.6B-Q8_0`, `Qwen3-4B-Q4_0`, `Gemma 4 E4B Q4_0` (+ `mmproj`), `Qwen3-8B-Q4_0` (híbrido NPU+CPU respeitando teto IOVA ~3,3 GiB), pacotes neurais de áudio/voz/visão, NIX Unified Face Identity, True Fullscreen, Compact Side Chat, Quick Menu e Sleeping Mode. |
| Samsung / Outros | Aparelhos com Snapdragon 8 Gen 2 (`SM8550`) | Snapdragon 8 Gen 2 | Qualcomm Hexagon HTP v73 | `llama.cpp b13045` HTP v73 | Compatibilidade teórica | Compatibilidade teórica | Não testado | Mesmo SoC do S23 Ultra, porém políticas SELinux/driver FastRPC variam por fabricante. |
| Qualcomm (geração mais recente) | Aparelhos com Snapdragon 8 Gen 3 (`SM8650`, HTP v75) / 8 Elite (`SM8750`, HTP v79) | Snapdragon 8 Gen 3 / 8 Elite | Hexagon HTP v75 / v79 | Runtime atual empacota apenas `libggml-htp-v73.so` | **Compatibilidade parcial / Não garantida** | Compatibilidade teórica | Não testado | **Não presuma compatibilidade NPU** apenas por ser um Snapdragon mais novo: o binário atual inclui apenas o skel `htp-v73`. Se HTP0 não inicializar, o app faz fallback para CPU ou recomenda a edição Universal. |
| Samsung | Linha Galaxy com Exynos (ex.: Exynos 2200/2400/1480) | Samsung Exynos | NPU Samsung | Não usa Qualcomm Hexagon | **Incompatível** | Compatibilidade teórica | Não testado | Utilize **NIX.AI Universal** (CPU ARM64 multi-ISA). |
| Google | Linha Pixel (Pixel 6 / 7 / 8 / 9) | Google Tensor G1–G4 | Google TPU | Não usa Qualcomm Hexagon | **Incompatível** | Compatibilidade teórica | Não testado | Utilize **NIX.AI Universal** (CPU ARM64 multi-ISA). |
| MediaTek (diversos) | Aparelhos Dimensity / Helio ARM64 | MediaTek Dimensity / Helio | MediaTek APU | Não usa Qualcomm Hexagon | **Incompatível** | Compatibilidade teórica | Não testado | Utilize **NIX.AI Universal** (CPU ARM64 multi-ISA). |
| Qualquer fabricante | Celulares Android 32 bits (`armeabi-v7a`) ou Android < 8.0 | 32 bits / legado | — | Requer `arm64-v8a` e API ≥ 26 | **Incompatível** | **Incompatível** | Incompatível | O NIX.AI exige Android 8.0+ e arquitetura ARM64 (`arm64-v8a`). |

---

## Requisitos técnicos reais do backend NPU (`NIX.AI NPU`)

- **ABI:** `arm64-v8a` · **Android:** 8.0+ (API 26+; recomendado Android 12+).
- **Bibliotecas nativas empacotadas:** `libnix_server.so`, `libllama.so`, `libmtmd.so`, `libggml-hexagon.so`, `libggml-htp-v73.so`, `libggml-opencl.so`, `libggml-cpu.so`.
- **Driver de sistema requerido:** `/vendor/lib64/libcdsprpc.so` e acesso FastRPC ao CDSP no contexto do app.
- **Formatos e quantizações validados em HTP v73:** GGUF `Q4_0` (`Qwen3-4B`, `Gemma 4 E4B`, `Qwen3-8B`), `Q8_0` (`Qwen3-0.6B`); cache KV `f16` em K no HTP0 para evitar erro `dspqueue_read 0x2e` em Qwen3.

## Requisitos técnicos reais do backend Universal (`NIX.AI Universal`)

- **ABI:** `arm64-v8a` · **Android:** 8.0+ (API 26+).
- **Dependências Qualcomm/Hexagon/OpenCL:** **nenhuma** (zero `libggml-hexagon.so`, zero `libggml-htp-*.so`, zero `libOpenCL.so`).
- **Dispatch dinâmico de CPU ARM64:** `libggml-cpu-android_armv8.0_1.so`, `armv8.2_1`, `armv8.2_2`, `armv8.6_1`, `armv9.0_1`, `armv9.2_1`, `armv9.2_2` (seleção automática das instruções suportadas pelo aparelho: NEON, dotprod, fp16, i8mm, SVE).
- **Audição, voz e visão:** `libsherpa-onnx-c-api.so`, `libonnxruntime.so`, `libnix_sherpa_jni.so` e `libmtmd.so` incluídas em ambas as edições sem exigir NPU.

---

## Como enviar um relatório de compatibilidade (sem expor dados pessoais)

Quer ajudar a expandir esta tabela? Abra uma *Issue* no repositório oficial informando apenas os dados técnicos exibidos em **Configurações → Sobre**:

```text
Edição testada: [NIX.AI NPU / NIX.AI Universal]
Versão e build: 1.19.0 (build 54)
Fabricante e modelo: [ex.: Motorola Edge 40]
Chipset / SoC: [ex.: MediaTek Dimensity 8020]
Android / ABI: [ex.: Android 14 / arm64-v8a]
RAM física (sem RAM Plus): [ex.: 8 GB]
Backend ativo exibido em Sobre: [ex.: CPU ARM64]
Modelo GGUF testado: [ex.: Qwen3-0.6B-Q8_0.gguf]
Resultado: [Iniciou / Conversou / Lentidão / Erro específico]
```

> **Privacidade:** nunca inclua número de série, IMEI, endereço IP, chaves de API, conversas pessoais ou capturas contendo notificações privadas.
