# NIX_STABILITY_AUDIT_REPORT.md — Auditoria de Estabilidade, Gargalos, Vazamentos e Wake Word PT-BR (`1.18.13-s23npu`)

> **Escopo:** Revisão estática completa do código nativo (`nix_sherpa_jni.c`, `NixSherpaJni.java`, `NixAudioPipeline.java`, `NixNora.java`, `SuperLooiApplication.java`), Manifesto Android (`patch_manifest.py` + `aapt2 dump permissions`), pacotes neurais locais e camada TypeScript (`nix-hearing-voice.ts`, `nix-local-ai-state.ts`, `App.tsx`, `NixVoiceSettings.tsx`, `NixAudioPrivacyBar.tsx`).  
> **Princípio de honestidade técnica:** Compilação bem-sucedida e testes unitários no notebook **não equivalem a validação funcional em hardware real**. Tudo o que depende de execução acústica/térmica/RAM no SM-S918B está marcado explicitamente como **pendente de teste em campo** após a instalação do novo módulo de alimentação.

---

## 1. Achados Críticos Identificados e Corrigidos na Revisão

| ID | Severidade | Componente | Problema Encontrado na Auditoria | Correção Aplicada |
| --- | --- | --- | --- | --- |
| **AUD-01** | **CRÍTICA** | `prepare-audio-packs.sh` / Sherpa KWS (`keywords.txt`) | `sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20` usa **fonemas ARPAbet + Pinyin** em `tokens.txt`, e **não BPE** (`▁N I X`). O arquivo `keywords.txt` anterior com `▁N I X @nix` teria falhado silenciosamente ao inicializar `SherpaOnnxCreateKeywordSpotter`! | Substituído por 6 pronúncias ARPAbet validadas para PT-BR (`N IY1 K S`, `N IH1 K S`, `N IY1 K IH0 S`, `N IH1 K IH0 S`, `N IY1 K SH`, `OY1 N IY1 K S`) + validador automático em Python que confere **100% dos tokens** contra `tokens.txt`. |
| **AUD-02** | **ALTA** | [NixAudioPipeline.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixAudioPipeline.java) | **Condição de corrida / Use-After-Free JNI:** `sttHandle`, `neuralTtsHandle`, `vadHandle` e `kwsHandle` eram obtidos dentro de `synchronized (nativeLock)` e usados fora do lock, podendo ser destruídos por `unloadAuxiliary` ou `dispose()` durante uma inferência JNI ativa (`SIGSEGV`). | Criados locks dedicados por motor (`vadKwsLock`, `sttLock`, `ttsLock`) cobrindo criação, inferência JNI e destruição; reprodução `AudioTrack` permanece fora do `ttsLock` para manter barge-in instantâneo; `dispose()` aguarda `awaitTermination(800 ms)` dos executors antes de liberar os handles nativos. |
| **AUD-03** | **ALTA** | [SuperLooiApplication.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/SuperLooiApplication.java) + [NixAudioPipeline.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixAudioPipeline.java) | **Ciclo de vida em background (Android 14–17):** `onActivityPaused` desligava câmera (`CameraMedia`/`DeviceCameraBridge`), mas não parava `NixAudioPipeline`, violando o desligamento imediato de sensores e arriscando silenciamento/kill do OS sem `ForegroundService(microphone)`. | Adicionado `NixAudioPipeline.foreground(boolean)` chamado em `onActivityPaused`/`onActivityResumed`, encerrando fisicamente `AudioRecord` e `AudioTrack` no instante em que o app sai do primeiro plano. |
| **AUD-04** | **MÉDIA-ALTA** | [NixNora.java](file:///home/nixdev/src/nix-s23-ai-engine/apps/nsh/native/android/com/superlooi/nsh/NixNora.java) | **Processos órfãos `libnix_server.so` e recuperação de crash:** se o processo Java fosse encerrado abruptamente pelo `lmkd`, um `libnix_server.so` órfão podia continuar ocupando `5,5 GiB` de RAM; se o servidor morresse no meio de uma conversa, o turno falhava sem tentativa automática de reinício. | Persistência de `last_server_pid` em `SharedPreferences` + verificação segura em `/proc/<pid>/cmdline` (mesmo UID, sem root) para limpar eventual `libnix_server.so` órfão no boot; recuperação automática única em `runInference` caso `serverProcess` morra inesperadamente. |

---

## 2. Análise Especial — Palavra de Ativação `"NIX"` para Falantes de Português Brasileiro

### Por que o modelo KWS exige atenção especial em PT-BR?
O pacote embarcado/em cache (`sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20`) foi treinado com fonemas **ARPAbet (inglês)** e **Pinyin (chinês)** — **não existe hoje modelo oficial `sherpa-onnx` KWS treinado especificamente em português brasileiro** no release `kws-models` (que contém apenas `gigaspeech` inglês, `wenetspeech` chinês e `zh-en`).

### Como adaptamos foneticamente `"NIX"` ao PT-BR (e seus limites honestos)
Conferimos `en.phone` (`NIX -> N IH1 K S`) e todos os tokens individuais de `tokens.txt`:
- No inglês, `"nix"` usa a vogal frouxa `[ɪ]` (`IH1`).
- No **português brasileiro**, não existe `[ɪ]`: falantes brasileiros pronunciam `"NIX"` predominantemente com vogal tensa **`[i]` (`IY1`)**, frequentemente com epêntese vocálica (**`"níquis"`** = `N IY1 K IH0 S`) ou palatalização do `-s` final (**`"níquix"`** = `N IY1 K SH`).
- Por isso, `keywords.txt` agora registra **6 variantes ARPAbet validadas contra `tokens.txt`**:
  ```text
  N IY1 K S :1.5 #0.25 @NIX
  N IH1 K S :1.5 #0.25 @NIX
  N IY1 K IH0 S :1.5 #0.28 @NIX
  N IH1 K IH0 S :1.5 #0.28 @NIX
  N IY1 K SH :1.5 #0.30 @NIX
  OY1 N IY1 K S :1.2 #0.25 @OI_NIX
  ```
- **Risco real que só o teste no S23 Ultra responderá:** `"NIX"` é uma palavra curta (1 sílaba), o que aumenta o risco de falsos positivos em palavras PT-BR como *"pix"*, *"mix"*, *"fique"* ou *"lixo"* se `#threshold` estiver baixo (`0.25`).
- **Mitigações prontas para ajuste em campo (Bloco 6 da Suíte):**
  1. Subir `#threshold` para `0.32–0.40` se houver falsos positivos em sala com TV/conversa.
  2. Priorizar a variante composta **`"Oi NIX"`** (`OY1 N IY1 K S`), que reduz drasticamente falsos positivos por ter 2 sílabas.
  3. Se o recall em PT-BR ficar `< 75%`, testar o modelo alternativo oficial `sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01-mobile` (14,9 MB) ou usar Silero VAD + verificação rápida em `Whisper INT8` para frases curtas.

---

## 3. Relatório de Gargalos, Vazamentos, Permissões, Ciclo de Vida e Recuperação

### 3.1 Possíveis Gargalos (CPU / RAM / Latência)
1. **Concorrência na CPU Kryo durante uso multimodal simultâneo:** Visão (`libmtmd.so -mmdev none`), STT (`Whisper INT8`, 4 threads) e TTS (`Piper`/`Kokoro`, 2–4 threads) usam todos a CPU Kryo. Como o pipeline é sequencial por turno (`foto -> STT -> LLM na NPU -> TTS`), o maior risco é **TTFA do Kokoro-82M** (modelo de 114 MB INT8 sintetizando a 1ª frase pode levar `~400–900 ms` no S23 Ultra — medir no Bloco 5 e Bloco 15).
2. **Carga de RAM no cenário extremo (`Gemma 4 E4B` + `mmproj` + `Kokoro-82M` + `Whisper INT8`):**
   - `Gemma 4 E4B` + `mmproj` ocupa `~5,8–6,2 GiB` dos `~7,5–8,0 GiB` limpos.
   - `Whisper INT8` (`~280 MB`) e `Kokoro-82M` (`~480 MB`) não podem ficar residentes juntos com `Gemma 4 E4B`! O `unloadSttImmediately=true` e `unloadTtsWhenIdle=true` evitam pico simultâneo; porém, recarregar `Kokoro-82M` do armazenamento externo FUSE a cada turno adicionaria `~400–800 ms` extras. **Recomendação em campo:** priorizar `filesDir/models/` (**F2FS interno**, `1,6 GiB/s`) para os pacotes de voz.
3. **Fila única `worker` em `NixNora.java`:** enquanto uma inferência longa ou troca de modelo executa, comandos `status`/`migrateToF2fs` aguardam a fila (comportamento seguro que evita condições de corrida no `llama-server`, mas exige manter `cancel` fora do `worker`, o que já é feito via `req.cancel()` desconectando `HttpURLConnection`).

### 3.2 Auditoria de Vazamentos de Memória e Handles
- **`nix_sherpa_jni.c`:** revisadas todas as 20 funções JNI:
  - Todos os `GetStringUTFChars` têm `ReleaseStringUTFChars` correspondente em todos os caminhos (sucesso e erro).
  - Todos os `GetFloatArrayElements` usam `JNI_ABORT` sem cópia de volta.
  - `SherpaOnnxDestroySpeechSegment`, `SherpaOnnxDestroyKeywordResult`, `SherpaOnnxDestroyOfflineRecognizerResult`, `SherpaOnnxDestroyOfflineStream` e `SherpaOnnxDestroyOfflineTtsGeneratedAudio` são sempre chamados.
  - `malloc(pcm)` em `nativeTtsGeneratePcm16` sempre chama `free(pcm)`.
- **`NixAudioPipeline.java`:**
  - `AudioRecord`, `AcousticEchoCanceler`, `NoiseSuppressor`, `AutomaticGainControl` são sempre liberados no bloco `finally` de `captureLoop()`.
  - `AudioTrack` é sempre liberado no bloco `finally` de `playPcm16WithRealRms()`.
  - `pttBuffer` tem teto rígido (`MAX_PTT_SAMPLES = 25 s = 1,6 MB`) evitando crescimento ilimitado se o usuário esquecer o PTT ativo.
  - **Ponto de atenção para soak test (Bloco 16):** monitorar `pttBuffer` (que atualmente mantém até 1,6 MB alocado até próximo PTT — desprezível) e contagem de `/proc/<pid>/fd` ao longo de 25 turnos.
- **`NixNora.java`:**
  - `handlePickedVisionImage` redimensiona para max `1024 px` JPEG 82% e recicla `Bitmap` intermediário; `attachedVisionImage` é limpo da memória JS imediatamente após despachar ao motor local.

### 3.3 Processos Órfãos
- Corrigido em **AUD-04**: `libnix_server.so` agora grava seu PID em `SharedPreferences` (`last_server_pid`), limpa ao encerrar normalmente e mata eventual processo órfão (somente se `/proc/<pid>/cmdline` confirmar `libnix_server.so` do mesmo UID) na próxima abertura do app.
- Na validação em hardware (Bloco 1 e Bloco 16), verificar continuamente com `pidof libnix_server.so` que existe **no máximo 1 PID**.

### 3.4 Permissões Android (Auditadas via `aapt2 dump permissions`)
Permissões presentes no APK `1.18.13-s23npu`:
- `android.permission.RECORD_AUDIO` — solicitada em runtime via `SuperLooiApplication.requestVoicePermission()` **somente** quando o usuário libera o microfone e inicia captura.
- `android.permission.CAMERA` — solicitada em runtime somente quando o usuário autoriza câmera e captura foto.
- `android.permission.MODIFY_AUDIO_SETTINGS` — usada para roteamento de áudio/comunicação.
- `android.permission.POST_NOTIFICATIONS`, `READ_CALENDAR`, `WRITE_CALENDAR`, `REQUEST_INSTALL_PACKAGES`, `INTERNET` (herdada da base do app; nenhuma funcionalidade local de LLM, visão, audição ou voz faz chamadas externas).
- **Observação Android 14–17:** não declaramos `FOREGROUND_SERVICE_MICROPHONE` nem escuta em segundo plano de propósito — por privacidade e segurança de bateria, o microfone funciona **estritamente em primeiro plano** e desliga automaticamente em `onActivityPaused`.

### 3.5 Recuperação Automática de Falhas
- **Queda inesperada do `libnix_server.so`:** recuperação automática única reiniciando o servidor e reexecutando o turno (`NixNora.java`), com fallback progressivo de offload `HTP0` (`-ngl 99 -> 28 -> 24 -> 18 -> CPU`).
- **Falha ao carregar JNI / pacote neural ausente ou corrompido:** `NixSherpaJni.ensureLoaded()` captura `Throwable` sem crashar o app; `NixAudioPipeline` cai de forma transparente para o **Android Offline TTS** local e reporta `ttsFallbackReason` no diagnóstico.
- **Falha no `AudioRecord` / permissão revogada:** bloco `try/finally` libera todos os efeitos AEC/NS/AGC, reseta `phase = "off"` e informa o erro na UI sem travar o modo texto.
- **Revogação do kill switch de microfone ou autorização contínua:** `setNixPrivacyControls` reverte automaticamente o modo de conversação para `"text"` e encerra o microfone imediatamente.
