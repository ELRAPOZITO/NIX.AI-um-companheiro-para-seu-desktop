import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canActivateConversationMode,
  clampVoiceProfile,
  cleanTextForSpeech,
  CONVERSATION_MODE_CATALOG,
  DEFAULT_PRIVACY_CONTROLS,
  DEFAULT_VOICE_PROFILE,
  NixAudioEchoGuard,
  OFFLINE_STT_CATALOG,
  OFFLINE_TTS_CATALOG,
  planMultimodalMemoryBudget,
  prepareSpeechSegment,
  sanitizeWakeWordPhrase,
  shouldSpeakResponseInMode,
  StreamingSentenceBuffer,
} from "../nix-hearing-voice";

describe("NIX Hearing & Voice (Offline + JNI Sherpa)", () => {
  it("mantém microfone, câmera e conversação contínua bloqueados por padrão", () => {
    assert.equal(DEFAULT_PRIVACY_CONTROLS.micAllowed, false);
    assert.equal(DEFAULT_PRIVACY_CONTROLS.cameraAllowed, false);
    assert.equal(DEFAULT_PRIVACY_CONTROLS.continuousModeAuthorized, false);
    assert.equal(DEFAULT_PRIVACY_CONTROLS.offlineOnlyLocked, true);
    assert.equal(CONVERSATION_MODE_CATALOG.length, 5);
    assert.ok(OFFLINE_STT_CATALOG.some((e) => e.id === "sherpa-whisper-int8" && e.bundledInApk));
    assert.ok(OFFLINE_TTS_CATALOG.some((e) => e.id === "kokoro-82m-ptbr" && e.bundledInApk));
    assert.ok(OFFLINE_TTS_CATALOG.some((e) => e.id === "piper-vits-ptbr" && e.bundledInApk));
  });

  it("aplica regras de autorização para os 5 modos de conversação", () => {
    const locked = { ...DEFAULT_PRIVACY_CONTROLS };
    assert.equal(canActivateConversationMode("text", locked).allowed, true);
    assert.equal(canActivateConversationMode("silent", locked).allowed, true);
    assert.equal(canActivateConversationMode("push_to_talk", locked).allowed, false);
    assert.equal(canActivateConversationMode("wake_word", locked).allowed, false);
    assert.equal(canActivateConversationMode("continuous", locked).allowed, false);

    const micOnly = { ...locked, micAllowed: true };
    assert.equal(canActivateConversationMode("push_to_talk", micOnly).allowed, true);
    assert.equal(canActivateConversationMode("wake_word", micOnly).allowed, true);
    assert.equal(canActivateConversationMode("continuous", micOnly).allowed, false);

    const micAndCont = { ...micOnly, continuousModeAuthorized: true };
    assert.equal(canActivateConversationMode("continuous", micAndCont).allowed, true);

    assert.equal(shouldSpeakResponseInMode("silent", { ...DEFAULT_VOICE_PROFILE, speakResponsesAutomatically: true }), false);
    assert.equal(shouldSpeakResponseInMode("push_to_talk", DEFAULT_VOICE_PROFILE), true);
    assert.equal(shouldSpeakResponseInMode("text", DEFAULT_VOICE_PROFILE), false);
    assert.equal(shouldSpeakResponseInMode("text", { ...DEFAULT_VOICE_PROFILE, speakResponsesAutomatically: true }), true);
  });

  it("não lê código, Markdown, JSON de ferramentas ou raciocínio interno e adiciona pausas naturais", () => {
    const raw =
      '<think>planejamento secreto</think>Oi Maicon! **Tudo certo?** Veja o resultado: {"tool": "calendar", "action": "list"} ```js\nconsole.log(1)\n``` Confira [aqui](https://example.com) em `apps/nsh/App.tsx`.';
    const cleaned = cleanTextForSpeech(raw);
    assert.ok(!cleaned.includes("planejamento secreto"));
    assert.ok(!cleaned.includes("console.log"));
    assert.ok(!cleaned.includes("calendar"));
    assert.ok(!cleaned.includes("https://"));
    assert.ok(!cleaned.includes("**"));
    assert.match(cleaned, /Oi Maicon! Tudo certo\?/);

    const q = prepareSpeechSegment("Como posso te ajudar hoje?");
    const ex = prepareSpeechSegment("Que ótima notícia!");
    const dot = prepareSpeechSegment("Pronto.");
    assert.equal(q?.prosody, "question");
    assert.equal(ex?.prosody, "expressive");
    assert.equal(dot?.prosody, "neutral");
    assert.ok((q?.pauseAfterMs ?? 0) >= 180);
  });

  it("segmenta respostas em streaming em frases PT-BR respeitando abreviações e decimais", () => {
    const buf = new StreamingSentenceBuffer({ minClauseChars: 18, maxClauseChars: 120 });
    const out1 = buf.push("Olá Maicon! A versão 1.18 está pronta. ");
    assert.deepEqual(out1, ["Olá Maicon!", "A versão 1.18 está pronta."]);

    const out2 = buf.push("O Dr. Carlos recomendou testar amanhã ");
    assert.deepEqual(out2, []);

    const out3 = buf.push("com calma. <think>raciocínio interno</think>Tudo certo?");
    assert.equal(out3.length, 1);
    assert.match(out3[0], /Dr\. Carlos recomendou testar amanhã com calma\./);

    const flushed = buf.flush();
    assert.deepEqual(flushed, ["Tudo certo?"]);
  });

  it("protege contra auto-eco durante e logo após a fala e aceita interrupção humana (barge-in)", () => {
    const guard = new NixAudioEchoGuard({
      postSpeechGuardMs: 450,
      bargeInVadThreshold: 0.78,
      bargeInMinRms: 0.24,
      bargeInMinDurationMs: 280,
    });

    guard.onTtsStarted("Oi Maicon, estou rodando totalmente offline no Galaxy S23 Ultra.", 1000);

    const echoFrame = guard.evaluateAudioFrame({
      nowMs: 1200,
      vadProbability: 0.65,
      micRms: 0.16,
      hardwareAecActive: true,
    });
    assert.equal(echoFrame.action, "ignore_echo");

    const bargeStart = guard.evaluateAudioFrame({
      nowMs: 1500,
      vadProbability: 0.86,
      micRms: 0.34,
      hardwareAecActive: true,
    });
    assert.equal(bargeStart.action, "ignore_echo");
    const bargeConfirm = guard.evaluateAudioFrame({
      nowMs: 1810,
      vadProbability: 0.88,
      micRms: 0.36,
      hardwareAecActive: true,
    });
    assert.equal(bargeConfirm.action, "trigger_barge_in");

    guard.onTtsEnded(3000);
    const tailEcho = guard.evaluateAudioFrame({
      nowMs: 3250,
      vadProbability: 0.80,
      micRms: 0.30,
      hardwareAecActive: true,
    });
    assert.equal(tailEcho.action, "ignore_echo");

    const userSpeech = guard.evaluateAudioFrame({
      nowMs: 3600,
      vadProbability: 0.70,
      micRms: 0.20,
      hardwareAecActive: true,
    });
    assert.equal(userSpeech.action, "accept_speech");

    const selfEchoTx = guard.evaluateTranscript("rodando totalmente offline no galaxy s23 ultra", 3700);
    assert.equal(selfEchoTx.accepted, false);

    const userTx = guard.evaluateTranscript("que horas são agora em são paulo", 3800);
    assert.equal(userTx.accepted, true);
  });

  it("preserva a identidade vocal escolhida independentemente do nível (Baixa/Média/Alta) e descarrega auxiliares sob pressão", () => {
    const heavyPlan = planMultimodalMemoryBudget({
      activeTier: "alta",
      activeModel: "gemma-4-E4B-it-Q4_0.gguf",
      ramAvailMb: 1850,
      visionActive: true,
      preferredTts: "kokoro-82m-ptbr",
      preferredStt: "sherpa-whisper-int8",
      micAllowed: true,
      wakeWordEnabled: true,
      cameraAllowed: false,
    });
    assert.equal(heavyPlan.executionMode, "sequential_strict");
    // A identidade vocal (Kokoro-82M) NÃO é trocada automaticamente ao mudar para o nível Alta!
    assert.equal(heavyPlan.selectedTtsEngine, "kokoro-82m-ptbr");
    assert.equal(heavyPlan.voiceIdentityPreserved, true);
    assert.equal(heavyPlan.unloadSttImmediately, true);
    assert.equal(heavyPlan.unloadTtsWhenIdle, true);
    assert.equal(heavyPlan.hardwareSplit.animationsUi, "GPU Adreno 740 (0% carga de IA)");

    const lowPlan = planMultimodalMemoryBudget({
      activeTier: "baixa",
      activeModel: "Qwen3-0.6B-Q8_0.gguf",
      ramAvailMb: 5900,
      visionActive: false,
      preferredTts: "piper-vits-ptbr",
      preferredStt: "sherpa-whisper-int8",
      micAllowed: false,
      wakeWordEnabled: true,
      cameraAllowed: false,
    });
    assert.equal(lowPlan.selectedTtsEngine, "piper-vits-ptbr");
    assert.equal(lowPlan.voiceIdentityPreserved, true);
    assert.equal(lowPlan.allowStandbyKws, false);
    assert.equal(lowPlan.hardwareSplit.hearingStt, "desligado");
  });

  it("limita parâmetros vocais, valida voz por motor e higieniza palavra de ativação", () => {
    const clamped = clampVoiceProfile({
      engine: "kokoro-82m-ptbr",
      voiceId: "voz-inexistente",
      speed: 2.5,
      pitch: 0.2,
      volume: 1.8,
      quality: "economica",
    });
    assert.equal(clamped.engine, "kokoro-82m-ptbr");
    assert.equal(clamped.voiceId, "pf_dora");
    assert.equal(clamped.speed, 1.4);
    assert.equal(clamped.pitch, 0.75);
    assert.equal(clamped.volume, 1.0);
    assert.equal(clamped.quality, "economica");
    assert.equal(sanitizeWakeWordPhrase("  Olá NÍX!! "), "ola nix");
    assert.equal(sanitizeWakeWordPhrase("?"), "nix");
  });
});
