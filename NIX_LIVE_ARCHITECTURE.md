# NIX_LIVE_ARCHITECTURE.md — NIX Live (IA Local Offline + IA Online Realtime)

> **Versão:** `1.18.14-s23npu` (build `39`, `com.nixdesk.app.nora`)  
> **Branch:** `experimental/s23-ultra-ai-engine` (`main` intacta)  
> **Experiência:** Conversação contínua mãos-livres (semelhante ao ChatGPT Voice e Gemini Live), integrada ao menu **NIX Soft Glow**, recolhendo automaticamente o menu ao iniciar para manter o rosto do NIX como protagonista.

---

## 1. Validação Oficial de Documentação, Compatibilidade e Custos das APIs Online

Antes da integração, foram validadas a arquitetura, os protocolos de áudio, os modelos oficiais e os custos de referência das duas APIs suportadas (ambas já integradas ao transporte nativo do projeto em `apps/nsh/runtime/voice/`):

| Provedor Online | Protocolo & Áudio | Modelos Configuráveis | Custos Oficiais de Referência (por 1M tokens) | Compatibilidade no NIX |
| --- | --- | --- | --- | --- |
| **Gemini Live API** (`google`) | WebSocket bidirecional `BidiGenerateContent` (`WSS`), PCM 16 kHz entrada / 24 kHz saída + frames JPEG sob demanda | `gemini-3.8-live` (padrão equilibrado), `gemini-4-live`, `gemini-3.8-live-extended-thinking` (+ modelo customizável) | Áudio entrada `~US$ 3,00` (`~US$ 0,005/min`), áudio saída `~US$ 12,00` (`~US$ 0,018/min`), texto entrada `US$ 0,50–0,75`; tier gratuito limitado no Google AI Studio. **Atenção:** o contexto acumula por turno na sessão ativa. | **Compatível** via [gemini-protocol.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/runtime/voice/gemini-protocol.ts) + `selectProvider(providerId, false, modelId)` em [runtime.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/runtime/voice/runtime.ts). |
| **OpenAI Realtime API** (`openai`) | WebSocket speech-to-speech (`@openai/agents-realtime`) com prompt caching | `gpt-realtime-2.1-mini` (econômico), `gpt-realtime-2.1` (flagship) (+ modelo customizável) | **Mini:** entrada `US$ 10,00` (`US$ 0,30` cache) · saída `US$ 20,00`. **Flagship 2.1:** entrada `US$ 32,00` (`US$ 0,40` cache) · saída `US$ 64,00`. | **Compatível** via [protocol.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/runtime/voice/protocol.ts) + `VoiceCredentialStore` (Vault nativo criptografado). |

---

## 2. Comparação de Modos — IA Local (Offline) vs. IA Online (Realtime)

| Recurso | **NIX Live · IA Local (Padrão)** | **NIX Live · IA Online (Opt-in Explícito)** |
| --- | --- | --- |
| **Custo por minuto** | **US$ 0,00 (100% offline)** | Conforme tabela acima (cobrado pelo provedor do usuário) |
| **Pilha técnica** | `Silero VAD` + **`Whisper INT8`** (JNI CPU) → **`Qwen3` / `Gemma 4 E4B`** (**NPU Hexagon `HTP0 --no-host`**) → **`Piper PT-BR` / `Kokoro-82M INT8`** (JNI `AudioTrack`) | `Gemini Live API` (`WSS`) ou `OpenAI Realtime API` (`WSS`) com modelo configurável |
| **Armazenamento de chaves** | Não exige credenciais | Exclusivamente no **Vault criptografado nativo do Android** (`VoiceCredentialStore` + `redactSecrets`) |
| **Fallback automático à nuvem** | **PROIBIDO** (`allowAutoCloudFallback: false`) — jamais envia áudio à nuvem se o motor local falhar | Só ativa quando `onlineAuthorized == true` e há chave salva no Vault |
| **Identidade, personalidade e contexto** | Preservados integralmente via `buildUniversalNixSystemPrompt` + `reconstructConversationContext` | Preservados via `buildCloudLiveContextNote` em [nix-live-config.ts](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/nix-live-config.ts) |
| **Privacidade de memórias pessoais** | 100% local com seleção contextual anti-vazamento | **`sendPersonalMemoriesToCloud: false` por padrão** (memórias pessoais não saem do aparelho; mesmo se autorizado, aplica seleção estritamente contextual) |
| **Cancelamento de eco & Barge-in** | 5 camadas (DSP `VOICE_COMMUNICATION` + hardware `AEC`/`NS`/`AGC` + janela `450 ms` + escalonamento barge-in + filtro lexical) | AEC/DSP do aparelho + interrupção nativa `store.interruptVoice()` |
| **Visão sob demanda durante o Live** | Botão de visão na pílula discreta Live (respeita kill switch de câmera) | Botão de visão sob demanda (respeita kill switch de câmera) |

---

## 3. Fluxo de Interface e Comportamento no Menu **NIX Soft Glow**

1. **Início limpo:** o menu rápido em [NixQuickMenu.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixQuickMenu.tsx) começa recolhido no botão compacto de ajustes deslizantes (sliders), deixando os olhos e animações do NIX intactos.
2. **Submenu `Live`:** escolhe **IA Local (Offline)** ou **IA Online** e inicia com um toque.
3. **Auto-recolhimento:** ao iniciar qualquer sessão Live (`autoCollapseMenuOnStart: true`), o menu fecha automaticamente, exibindo apenas uma **pílula discreta NIX Soft Glow** ao lado do botão sliders com:
   - Indicador colorido de atividade (`Live Local · Ouvindo` / `Transcrevendo…` / `Falando · Parar` / `Live Online`),
   - Toque único para interromper a fala (**barge-in**),
   - Ícone de **Visão sob demanda** (quando a câmera estiver autorizada),
   - Botão **`Sair`** para encerrar imediatamente o Live e desligar o microfone.
4. **Configurações completas:** em **Configurações → Voz do NIX** ([NixVoiceSettings.tsx](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/ui/NixVoiceSettings.tsx)), o usuário configura pilha local (Whisper INT8, Qwen3/Gemma 4, HTP0, Piper/Kokoro), provedor e modelo online, chave segura no Vault e políticas de privacidade na nuvem.

---

## 4. Instalação Preparada via ADB Wi-Fi (Sem Apagar Dados)

- **Script pronto para instalar `1.18.14-s23npu` (build `39`) via `adb install -r`:** [scripts/s23/install-1.18.14-wifi.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/install-1.18.14-wifi.sh) — verifica assinatura, alinhamento 16 KB, instala com `adb install -r` preservando modelos GGUF, memórias e histórico, e mantém a trava **`NIX_POWER_MODULE_VALIDATED=1`** intacta para [deploy-multimodal-packs.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/deploy-multimodal-packs.sh) e [run-multimodal-validation.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/run-multimodal-validation.sh).
