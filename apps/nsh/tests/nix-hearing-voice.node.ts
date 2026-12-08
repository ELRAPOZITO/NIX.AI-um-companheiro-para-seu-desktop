import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clampVoiceProfile,
  cleanTextForSpeech,
  DEFAULT_PRIVACY_CONTROLS,
  NixAudioEchoGuard,
  OFFLINE_STT_CATALOG,
  OFFLINE_TTS_CATALOG,
  planMultimodalMemoryBudget,
  sanitizeWakeWordPhrase,
  StreamingSentenceBuffer,
} from "../nix-hearing-voice";

describe("NIX Hearing & Voice (Offline)", () => {
  it("mantém microfone e câmera desligados por padrão e modo estritamente offline", () => {
    assert.equal(DEFAULT_PRIVACY_CONTROLS.micAllowed, false);
    assert.equal(DEFAULT_PRIVACY_CONTROLS.cameraAllowed, false);
    assert.equal(DEFAULT_PRIVACY_CONTROLS.offlineOnlyLocked, true);
    assert.ok(OFFLINE_STT_CATALOG.some((e) => e.id === "sherpa-whisper-int8" && e.bundledInApk));
    assert.ok(OFFLINE_TTS_CATALOG.some((e) => e.id === "kokoro-82m-ptbr" && e.bundledInApk));
    assert.ok(OFFLINE_TTS_CATALOG.some((e) => e.id === "piper-vits-ptbr" && e.bundledInApk));
  });

  it("segmenta respostas em streaming em frases PT-BR respeitando abreviações e decimais", () => {
    const buf = new StreamingSentenceBuffer({ minClauseChars: 18, maxClauseChars: 120 });
    const out1 = buf.push("Olá Maicon! A versão 1.18 está pronta. ");
    assert.deepEqual(out1, ["Olá Maicon!", "A versão 1.18 está pronta."]);

    const out2 = buf.push("O Dr. Carlos recomendou testar amanhã ");
    assert.deepEqual(out2, []); // Não corta em "Dr."

    const out3 = buf.push("com calma. <think>raciocínio interno</think>Tudo certo?");
    assert.equal(out3.length, 1);
    assert.match(out3[0], /Dr\. Carlos recomendou testar amanhã com calma\./);

    const flushed = buf.flush();
    assert.deepEqual(flushed, ["Tudo certo?"]);
    assert.equal(cleanTextForSpeech("**NIX** usa `HTP0` sem nuvem."), "NIX usa HTP0 sem nuvem.");
  });

  it("protege contra auto-eco durante e logo após a fala e aceita interrupção humana (barge-in)", () => {
    const guard = new NixAudioEchoGuard({
      postSpeechGuardMs: 450,
      bargeInVadThreshold: 0.78,
      bargeInMinRms: 0.24,
      bargeInMinDurationMs: 280,
    });

    guard.onTtsStarted("Oi Maicon, estou rodando totalmente offline no Galaxy S23 Ultra.", 1000);

    // Eco moderado do próprio alto-falante enquanto NIX fala -> ignorado
    const echoFrame = guard.evaluateAudioFrame({
      nowMs: 1200,
      vadProbability: 0.65,
      micRms: 0.16,
      hardwareAecActive: true,
    });
    assert.equal(echoFrame.action, "ignore_echo");

    // Fala humana forte e sustentada >= 280 ms -> confirma barge-in
    const bargeStart = guard.evaluateAudioFrame({
      nowMs: 1500,
      vadProbability: 0.86,
      micRms: 0.34,
      hardwareAecActive: true,
    });
    assert.equal(bargeStart.action, "ignore_echo"); // ainda confirmando duração mínima
    const bargeConfirm = guard.evaluateAudioFrame({
      nowMs: 1810,
      vadProbability: 0.88,
      micRms: 0.36,
      hardwareAecActive: true,
    });
    assert.equal(bargeConfirm.action, "trigger_barge_in");

    // Após o término normal da fala, ignora reverberação na janela pós-fala (< 450 ms)
    guard.onTtsEnded(3000);
    const tailEcho = guard.evaluateAudioFrame({
      nowMs: 3250,
      vadProbability: 0.80,
      micRms: 0.30,
      hardwareAecActive: true,
    });
    assert.equal(tailEcho.action, "ignore_echo");

    // Após janela pós-fala, aceita voz humana normalmente
    const userSpeech = guard.evaluateAudioFrame({
      nowMs: 3600,
      vadProbability: 0.70,
      micRms: 0.20,
      hardwareAecActive: true,
    });
    assert.equal(userSpeech.action, "accept_speech");

    // Filtro lexical descarta transcrição que repete trecho falado pelo próprio NIX
    const selfEchoTx = guard.evaluateTranscript("rodando totalmente offline no galaxy s23 ultra", 3700);
    assert.equal(selfEchoTx.accepted, false);

    // Transcrição legítima do usuário passa normalmente
    const userTx = guard.evaluateTranscript("que horas são agora em são paulo", 3800);
    assert.equal(userTx.accepted, true);
  });

  it("orquestra RAM com segurança quando Gemma 4 E4B está residente e protege a GPU Adreno 740", () => {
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
    assert.equal(heavyPlan.selectedTtsEngine, "piper-vits-ptbr");
    assert.equal(heavyPlan.unloadSttImmediately, true);
    assert.equal(heavyPlan.hardwareSplit.animationsUi, "GPU Adreno 740 (0% carga de IA)");
    assert.ok(heavyPlan.estimatedAudioOverheadMb <= 350);

    const midPlan = planMultimodalMemoryBudget({
      activeTier: "media",
      activeModel: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
      ramAvailMb: 4800,
      visionActive: false,
      preferredTts: "kokoro-82m-ptbr",
      preferredStt: "sherpa-whisper-int8",
      micAllowed: false,
      wakeWordEnabled: true,
      cameraAllowed: false,
    });
    assert.equal(midPlan.selectedTtsEngine, "kokoro-82m-ptbr");
    assert.equal(midPlan.allowStandbyKws, false); // micAllowed=false bloqueia standby KWS
    assert.equal(midPlan.hardwareSplit.hearingStt, "desligado");
  });

  it("limita parâmetros de personalização vocal e higieniza palavra de ativação", () => {
    const clamped = clampVoiceProfile({ speed: 2.5, pitch: 0.2, volume: 1.8 });
    assert.equal(clamped.speed, 1.4);
    assert.equal(clamped.pitch, 0.75);
    assert.equal(clamped.volume, 1.0);
    assert.equal(sanitizeWakeWordPhrase("  Olá NÍX!! "), "ola nix");
    assert.equal(sanitizeWakeWordPhrase("?"), "nix");
  });
});
