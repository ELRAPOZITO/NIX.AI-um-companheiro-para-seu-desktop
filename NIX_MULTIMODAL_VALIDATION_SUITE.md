# NIX_MULTIMODAL_VALIDATION_SUITE.md — Suíte Integrada de Validação Multimodal (`1.18.13-s23npu`)

> **Candidata à 1ª Versão Multimodal Completa:** `1.18.13-s23npu` (`com.nixdesk.app.nora`)  
> **Dispositivo-alvo:** Samsung Galaxy S23 Ultra (`SM-S918B`, Snapdragon 8 Gen 2, 12 GB RAM + 12 GB RAM Plus)  
> **Status:** **PRÉ-VALIDADA EM NOTEBOOK (`ESTRELINHA`) · AGUARDANDO VALIDAÇÃO EM HARDWARE REAL**  
> **Regra de segurança:** **NÃO executar** esta suíte no SM-S918B antes da confirmação do Maicon sobre instalação e validação do novo módulo de alimentação. Compilação bem-sucedida ≠ validação funcional em hardware real.

---

## 0. Pré-Condições de Segurança Elétrica e Ambiente (Gate Obrigatório)

Antes de iniciar qualquer teste no SM-S918B:

1. Confirmar com Maicon a instalação física e validação do novo módulo de alimentação.
2. Verificar via ADB Wi-Fi (coletor automatizado em [scripts/s23/run-multimodal-validation.sh](file:///home/nixdev/src/nix-s23-ai-engine/scripts/s23/run-multimodal-validation.sh)):
   - Sensor NTC da bateria (`battery/temp`) em faixa normal (`20 °C – 40 °C`, sem `-20 °C`).
   - Tensão estável (`>= 3.700 mV` em repouso; sem queda abrupta `> 300 mV` sob carga).
   - Ausência de cold-throttling ou thermal throttling anormal (`thermalStatus == 0`).
3. Implantar pacotes neurais locais validados (`NIX_POWER_MODULE_VALIDATED=1 bash scripts/s23/deploy-audio-packs.sh`) e garantir `mmproj-gemma-4-E4B-it-Q8_0.gguf` em `/sdcard/Android/data/com.nixdesk.app.nora/files/models/` (ou F2FS interno via migração).
4. **Aborto imediato** se: temperatura da bateria `>= 43 °C`, SoC `>= 82 °C`, tensão `< 3.450 mV`, `PSI memory full > 20%` sustentado ou erro elétrico.

---

## 1. Matriz dos 18 Blocos de Validação Integrada

### Bloco 1 — Conversação Offline nos Três Níveis de Inteligência
- **Objetivo:** Validar **Baixa (`Qwen3-0.6B`)**, **Média (`Qwen3-4B`)**, **Alta (`Gemma 4 E4B`)** e alternativa **`Qwen3-8B`** em `HTP0 --no-host`, com naturalidade PT-BR e personalidade preservada.
- **Procedimento:** Executar 3 turnos por nível (saudação natural, raciocínio prático, planejamento) observando `logcat -s NixLocalEngine`.
- **Critério de aprovação:**
  - `HTP0` ativo em todos os níveis; `GPU Adreno 740 = 0%` IA.
  - 1 único PID `libnix_server.so` residente por vez (`pidof libnix_server.so` retorna no máximo 1 PID).
  - Respostas coerentes em PT-BR sem blocos `<think>` / `<|thought|>` vazando na UI ou na fala.

### Bloco 2 — Alternância de Modelos Durante Conversas por Voz
- **Objetivo:** Trocar de **Média → Alta → Baixa** no meio de uma conversa falada **sem perder contexto e sem alterar a identidade vocal escolhida**.
- **Procedimento:**
  1. Em **Configurações → Voz do NIX**, fixar uma voz específica (ex.: `Kokoro Dora` ou `Piper Faber`).
  2. Iniciar conversa por voz no nível **Média** informando um contexto (ex.: *"Estou montando um projeto de robótica em casa."*).
  3. Trocar para **Alta** (`Gemma 4 E4B`) e perguntar por voz: *"Qual componente você sugeriu para o meu projeto?"*.
  4. Trocar para **Baixa** e fazer um pedido rápido.
- **Critério de aprovação:**
  - Modelo anterior descarregado antes de carregar o novo (queda limpa de RAM observada).
  - **Identidade vocal idêntica** antes e depois da troca (`ttsEngineActive` e `ttsVoiceName` não mudam).
  - Contexto da conversa mantido intacto.

### Bloco 3 — Memória Seletiva e Persistente
- **Objetivo:** Confirmar que memórias salvas persistem após reiniciar o app e só entram no prompt quando relevantes (sem vazamento de hobbies/comidas/frutas em perguntas neutras).
- **Procedimento:**
  1. Salvar nota mista (ex.: *"Maicon gosta de pizza e futebol; trabalha com eletrônica"*).
  2. Perguntar *"Que horas são?"* e *"Me explique como funciona um resistor"* nos três níveis.
  3. Fechar e reabrir o app; perguntar *"O que você lembra sobre o que eu gosto de comer?"*.
- **Critério de aprovação:**
  - Zero menção a pizza/futebol nas perguntas neutras (inclusive no `Qwen3-4B`/`Qwen3-0.6B`).
  - Memória recuperada com precisão quando perguntada diretamente, mesmo após reinício.

### Bloco 4 — Reconhecimento de Fala em Português Brasileiro (`Whisper INT8`)
- **Objetivo:** Medir precisão (WER subjetivo/objetivo) e latência do `sherpa-onnx-whisper-base` INT8 em PT-BR real.
- **Conjunto padronizado de 10 frases PT-BR:**
  1. *"Oi NIX, tudo bem por aí?"* (saudação natural)
  2. *"Anota um lembrete para amanhã às dezenove horas e trinta minutos."* (números e horário)
  3. *"Qual é a diferença entre memória RAM e armazenamento interno?"* (termos técnicos)
  4. *"Cara, hoje o dia foi corrido demais, tô precisando descansar."* (gíria / coloquial PT-BR)
  5. *"Me explica em três passos como calibrar uma bateria de lítio."* (frase estruturada)
  6. *"Tira uma foto e me diz o que tem em cima da minha mesa."* (comando multimodal)
  7. *"Muda para o modo silencioso, por favor."* (comando de modo)
  8. *"Lembra que meu nome é Maicon e moro em São Paulo."* (nomes próprios / acentos)
  9. *"Quanto dá trezentos e quarenta e cinco vezes doze?"* (aritmética)
  10. *"Para, pode cancelar isso agora."* (comando curto de interrupção)
- **Critério de aprovação:**
  - `>= 85%` de compreensão útil em ambiente doméstico silencioso (`~40–45 dBA`).
  - Latência de transcrição `<= 1.200 ms` para frases de 3–5 s; `sttHandle` liberado logo após o turno (`unloadSttImmediately=true`).

### Bloco 5 — Comparação Auditiva das Cinco Vozes Neurais
- **Objetivo:** Avaliar naturalidade, pronúncia PT-BR, prosódia, latência de 1º áudio (TTFA) e consumo de RAM das 5 vozes neurais (mais o fallback Android Offline):

| # | Motor | Voz / `sid` | Naturalidade (0–10) | Pronúncia PT-BR (0–10) | TTFA (ms) | RAM Delta (MB) | Notas |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Piper VITS | `pt_BR-faber-medium` (`sid=0`) | _a medir_ | _a medir_ | _a medir_ | _a medir_ | |
| 2 | Piper VITS | `pt_BR-cadu-medium` (`sid=0`) | _a medir_ | _a medir_ | _a medir_ | _a medir_ | |
| 3 | Kokoro-82M INT8 | `pf_dora` (`sid=42`) | _a medir_ | _a medir_ | _a medir_ | _a medir_ | |
| 4 | Kokoro-82M INT8 | `pm_alex` (`sid=43`) | _a medir_ | _a medir_ | _a medir_ | _a medir_ | |
| 5 | Kokoro-82M INT8 | `pm_santa` (`sid=44`) | _a medir_ | _a medir_ | _a medir_ | _a medir_ | |

- **Frase de teste auditivo padrão:** *"Oi Maicon! Olha só: eu estou rodando totalmente offline no seu Galaxy S23 Ultra. Como posso te ajudar hoje? Se quiser, pode me interromper a qualquer momento!"*
- **Testar também:** ajuste de velocidade (`0,85x`, `1,00x`, `1,20x`), tom (`0,90`, `1,00`, `1,12`), volume, qualidade **Econômica vs Natural**, botão **"Ouvir amostra"** sem salvar e **"Salvar identidade vocal"** com reinício do app.

### Bloco 6 — Palavra de Ativação `"NIX"` (Validação Especial PT-BR)
- **Contexto crítico (descoberto na auditoria):** o modelo `sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20` usa **fonemas ARPAbet (inglês) + Pinyin (chinês)**, não PT-BR nativo. Por isso, configuramos 6 variantes fonéticas ARPAbet adaptadas à fonologia brasileira em `keywords.txt`:
  - `N IY1 K S` (`[niks]` tenso brasileiro), `N IH1 K S` (`[nɪks]`), `N IY1 K IH0 S` (`[nikis]` epentético), `N IH1 K IH0 S`, `N IY1 K SH` (`[nikʃ]` palatalizado) e `OY1 N IY1 K S` (*"Oi NIX"*).
- **Protocolo de teste PT-BR:**
  - **Taxa de disparo (Recall):** 20 repetições naturais de *"NIX"* e 10 de *"Oi NIX"* por falante brasileiro (1 m e 2 m de distância, tom normal e baixo). Meta: **`>= 80%` de disparo**.
  - **Falsos positivos (FAR):** 10 minutos de fala livre em PT-BR (conversa/TV/YouTube em português com palavras parecidas como *"mix"*, *"pix"*, *"lixo"*, *"fique"*, *"dica"*, *"início"*). Meta: **`<= 1` falso disparo em 10 min**.
  - **Plano B se Recall `< 75%` ou FAR `> 2` em 10 min:** (a) ajustar `:score` (`1.2–2.0`) e `#threshold` (`0.20–0.40`) por variante; (b) padronizar frase composta `"Oi NIX"` (`OY1 N IY1 K S`, menor falso positivo); (c) testar `sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01-mobile` (BPE inglês puro, 14,9 MB).

### Bloco 7 — Conversação Contínua (Autorizada)
- **Objetivo:** Validar ciclo mãos-livres de 5 turnos consecutivos (falar → VAD encerra → Whisper transcreve → LLM responde em streaming → TTS fala → volta a escutar).
- **Critério de aprovação:**
  - Bloqueado antes de marcar *"Autorizar conversação contínua"*.
  - 5/5 turnos completados sem travar estado (`phase`) nem exigir toque na tela.

### Bloco 8 — Interrupção Natural da Fala (Barge-In)
- **Objetivo:** Pedir uma explicação longa (4–5 frases) e interromper no meio: (a) falando naturalmente (`"Espera, resume em uma frase"`); (b) tocando na pílula `"Falando · Parar"`.
- **Critério de aprovação:**
  - `AudioTrack` para em `< 150 ms`; conexão SSE de `NixNora` é cancelada.
  - Histórico anterior permanece intacto e a nova pergunta retoma o contexto perfeitamente.

### Bloco 9 — Cancelamento de Eco (5 Camadas)
- **Objetivo:** Colocar volume do alto-falante em 70% e 90% em sala fechada com modo contínuo ativo enquanto o NIX fala 3 respostas médias.
- **Critério de aprovação:**
  - `aecAvailable=true` e `aecActive=true` confirmados no painel de diagnóstico.
  - **Zero auto-disparos** (o NIX nunca responde à própria voz nem entra em loop infinito).
  - Log confirma rejeição na janela pós-fala (`450 ms`) e/ou filtro lexical caso haja reverberação forte.

### Bloco 10 — Sincronização das Animações com o Áudio
- **Objetivo:** Observar rosto/olhos durante fala neural (`Piper` / `Kokoro`) e durante escuta.
- **Critério de aprovação:**
  - Olhos reagem ao RMS real dos chunks PCM (variam com sílabas e pausas, zeram ao parar de falar).
  - FPS fluido e `gpu_busy_percentage` da Adreno 740 atribuído exclusivamente à interface/animações (`0%` carga de IA).

### Bloco 11 — Interpretação Visual pela Câmera (Frontal e Traseira)
- **Objetivo:** Confirmar câmera bloqueada por padrão, autorizar, capturar 1 foto traseira (objeto na mesa) e 1 frontal, e perguntar sobre cada uma.
- **Critério de aprovação:**
  - Indicador `"Câmera ativa…"` aparece somente no instante da captura; `dumpsys media.camera` volta a 0 clientes logo após a captura.
  - `libmtmd.so` executa codificação visual na CPU Kryo (`-mmdev none`) + `Gemma 4 E4B` na NPU `HTP0`.

### Bloco 12 — Interpretação de Imagens da Galeria
- **Objetivo:** Importar 2 imagens locais da galeria (um texto/documento e um objeto/cena) com Modo Avião ligado.
- **Critério de aprovação:**
  - Leitura fiel sem alucinações, sem salvar cópias extras, com imagem descartada da memória JS após envio ao motor local.

### Bloco 13 — Conversação Simultânea com Contexto Visual
- **Objetivo:** Anexar foto (câmera ou galeria) + fazer a pergunta **por voz** (*"O que está escrito nessa folha?"*) + ouvir a resposta falada em streaming + fazer uma 2ª pergunta de acompanhamento por voz sem reenviar a imagem.
- **Critério de aprovação:**
  - Fluxo completo Visão (`CPU`) + STT (`CPU`) + LLM (`NPU HTP0`) + TTS (`CPU`) + Animações (`GPU`) concluído sem crash, sem `lmkd` e sem perder o contexto visual no turno seguinte.

### Bloco 14 — Gerenciamento de RAM (Linguagem + Visão + Áudio)
- **Objetivo:** Monitorar `MemAvailable`, `SwapFree`, `PSI memory`, RSS do app (`com.nixdesk.app.nora`) e RSS de `libnix_server.so` em 3 combinações:
  1. `Qwen3-4B` + `Kokoro-82M` + `Whisper INT8`
  2. `Gemma 4 E4B` + `mmproj` + `Piper VITS` + `Whisper INT8`
  3. `Gemma 4 E4B` + `mmproj` + `Kokoro-82M` + `Whisper INT8` (cenário de estresse máximo!)
- **Critério de aprovação:**
  - `MemAvailable >= 700 MB` em todos os cenários; `PSI full < 15%`; zero eventos `lowmemorykiller` contra `com.nixdesk.app.nora` ou `libnix_server.so`.
  - Botão *"Liberar modelos auxiliares da RAM"* reduz efetivamente RSS sem descarregar o LLM da NPU.

### Bloco 15 — Latência Fim-a-Fim (Fim da Fala → Início da Resposta Falada)
- **Objetivo:** Medir cada parcela via timestamps de `logcat` (`NixAudioPipeline` + `NixLocalEngine`):
  - `T1`: Fim da fala → VAD `speech_end` (meta `~750 ms`)
  - `T2`: VAD `speech_end` → Transcrição Whisper INT8 (`<= 1.000 ms`)
  - `T3`: Envio ao LLM → 1º token / 1ª frase SSE (`<= 800 ms` em 4B / `<= 1.500 ms` em Gemma 4)
  - `T4`: 1ª frase SSE → 1º áudio no `AudioTrack` (`<= 250 ms` Piper / `<= 600 ms` Kokoro)
  - **Meta total (Voice-to-Voice):** **`<= 2,8 s` em Média (`Qwen3-4B` + `Piper`)** e **`<= 3,8 s` em Alta (`Gemma 4 E4B` + `Piper`)**.

### Bloco 16 — Estabilidade Prolongada (Soak Test)
- **Objetivo:** 25 turnos contínuos (15 voz, 6 texto, 2 visão câmera/galeria, 2 trocas de nível) durante ~25–30 min.
- **Critério de aprovação:**
  - Zero crashes (`FATAL EXCEPTION`, `SIGSEGV`, `ANR`).
  - Zero crescimento monotônico de descritores de arquivo (`/proc/<pid>/fd`) ou threads.
  - Zero processos `libnix_server.so` órfãos.
  - Temperatura de bateria e SoC estáveis dentro da faixa segura.

### Bloco 17 — Funcionamento Completamente Offline (Modo Avião)
- **Objetivo:** Ativar **Modo Avião** (Wi-Fi e dados móveis desligados) e executar 1 turno de texto, 1 de voz (STT+TTS), 1 de visão (galeria) e 1 troca de nível.
- **Critério de aprovação:**
  - 100% funcional; zero erros de rede bloqueantes; zero tentativas de envio externo.

### Bloco 18 — Privacidade e Desligamento Imediato dos Sensores
- **Objetivo:** Verificar garantias de hardware ao desligar kill switches e ao minimizar o app (`Home` / bloquear tela).
- **Critério de aprovação:**
  - Ao abrir o app pela primeira vez: `micAllowed=false`, `cameraAllowed=false`, `continuousModeAuthorized=false`.
  - Ao desativar kill switch do microfone ou enviar o app para background (`onActivityPaused`): `dumpsys media.audio_flinger` mostra **0 gravações ativas** para `com.nixdesk.app.nora` em `< 500 ms`.
  - Ao finalizar captura de foto ou desativar câmera: `dumpsys media.camera` mostra **0 clientes ativos** para `com.nixdesk.app.nora`.
