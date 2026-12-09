# Avisos de Terceiros e Licenças — NIX.AI

O **NIX.AI** é distribuído sob a licença **GNU General Public License v3.0** ([LICENSE](./LICENSE)) e utiliza componentes de código aberto cujas licenças originais foram verificadas individualmente antes desta preparação de distribuição pública.

> **Conformidade de redistribuição:** nenhum SDK proprietário restrito da Qualcomm (como pacotes licenciados do QNN/Hexagon SDK) e nenhum modelo proprietário de terceiros são redistribuídos dentro do repositório Git ou dos APKs. Os binários nativos de inferência utilizados provêm dos artefatos oficiais de código aberto do projeto `ggml-org/llama.cpp` (licença MIT).

---

## 1. Bibliotecas nativas empacotadas nos APKs

| Componente | Projeto / Origem | Licença | Edições | Observações |
| --- | --- | --- | --- | --- |
| **llama.cpp (`b13045`)** (`libnix_server.so`, `libllama.so`, `libmtmd.so`, `libggml*.so`) | [ggml-org/llama.cpp](https://github.com/ggml-org/llama.cpp) | **MIT** | NPU & Universal | Artefatos oficiais `b13045` (`android-arm64-snapdragon` na edição NPU; `android-arm64` multi-ISA sem Hexagon na edição Universal). Licença incluída no APK em `assets/licenses/nora/llama.cpp-LICENSE`. |
| **sherpa-onnx** (`libsherpa-onnx-c-api.so`) | [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | **Apache-2.0** | NPU & Universal | Motor offline de audição (STT/VAD/KWS) e síntese de voz (TTS). |
| **ONNX Runtime** (`libonnxruntime.so`) | [microsoft/onnxruntime](https://github.com/microsoft/onnxruntime) | **MIT** | NPU & Universal | Runtime neural para modelos ONNX (Whisper, Silero VAD, Piper, Kokoro). |
| **NSH / Super LOOI Base Runtime** | Projeto base open-source | **GPL-3.0** | NPU & Universal | Camada de host/UI Android (`libnsh.so`). Licença incluída em `assets/licenses/linux-shell/GPL-3.0.txt`. |
| **AndroidX Credentials & GoogleID (`1.3.0` / `1.1.1`)** | Google / AndroidX | **Apache-2.0** | NPU & Universal | Autenticação nativa Android Credential Manager (*Sign in with Google*). |
| **Apache Commons Compress (`1.25.0`)** | Apache Software Foundation | **Apache-2.0** | NPU & Universal | Extração nativa `.tar.bz2` dos pacotes offline de audição e voz diretamente no aparelho. |

---

## 2. Modelos de linguagem (baixados separadamente pelo usuário — NÃO empacotados nos APKs)

| Modelo | Origem | Licença | Condições de uso / distribuição |
| --- | --- | --- | --- |
| **Qwen3-0.6B-Q8_0** | Qwen Team (Alibaba Cloud) | **Apache-2.0** | Uso livre comercial e não comercial mantendo aviso de licença Apache-2.0. |
| **Qwen3-4B-Instruct-2507-Q4_0** | Qwen Team (Alibaba Cloud) | **Apache-2.0** | Uso livre comercial e não comercial mantendo aviso de licença Apache-2.0. |
| **Qwen3-8B-Q4_0** | Qwen Team (Alibaba Cloud) | **Apache-2.0** | Uso livre comercial e não comercial mantendo aviso de licença Apache-2.0. |
| **Gemma 4 E4B IT Q4_0** + **`mmproj-gemma-4-E4B-it-Q8_0`** | Google | **Gemma Terms of Use** | Sujeito aos [Gemma Terms of Use](https://ai.google.dev/gemma/terms) e Política de Uso Proibido. Não redistribuído no APK; baixado diretamente pelo usuário. |

---

## 3. Componentes opcionais de audição e voz (instalados separadamente — NÃO empacotados nos APKs)

| Componente | Origem | Licença | Observações |
| --- | --- | --- | --- |
| **Whisper Base INT8** | OpenAI Whisper / conversão ONNX `k2-fsa` | **MIT** | Reconhecimento de fala offline multilíngue / PT-BR. |
| **Silero VAD v5** | Silero Team | **MIT** | Detecção neural de atividade de voz (início/fim de fala). |
| **Sherpa ONNX KWS** | `k2-fsa/sherpa-onnx` | **Apache-2.0** | Detecção offline da palavra de ativação `"nix"`. |
| **Piper Voices (`pt_BR-faber-medium`, `pt_BR-cadu-medium`)** | Rhasspy / Piper Voices | **MIT / CC-BY (conforme cartão de voz)** | Síntese de voz offline em português brasileiro. |
| **Kokoro INT8 (`kokoro-int8-multi-lang-v1_0` — vozes Dora, Alex, Santa)** | Hexgrad Kokoro / `k2-fsa` | **Apache-2.0** | Síntese de voz neural multilíngue offline; `espeak-ng-data` sob **GPL-3.0**. |

---

## 4. APIs e serviços externos opcionais (desativados ou sob autorização)

- **Open-Meteo** (previsão do tempo): API pública gratuita para uso não comercial ([open-meteo.com](https://open-meteo.com)).
- **Provedores opcionais de busca web** (Tavily, Brave Search, SearXNG) e **provedores opcionais de IA online** (Gemini, OpenAI, etc.): utilizados somente se configurados e explicitamente autorizados pelo usuário.
