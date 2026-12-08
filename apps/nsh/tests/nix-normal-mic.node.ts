import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nixLookFrom } from "../nix-look";
import {
  evaluateNeuralComponents,
  NIX_NEURAL_COMPONENTS,
  summarizeNeuralDiagnostics,
} from "../nix-neural-diagnostics";
import {
  checkOfflineTtsAvailability,
  computeTopBarCornerInsets,
  decideNormalMicTap,
  deriveNormalMicPhase,
} from "../nix-normal-mic";

describe("NIX Redesign Minimalista — Barra Opcional e Microfone Normal (separado do Live)", () => {
  it("desativa Exibir barra de conversa por padrão e preserva a preferência salva", () => {
    assert.equal(nixLookFrom().showConversationBar, false);
    assert.equal(nixLookFrom({}).showConversationBar, false);
    assert.equal(nixLookFrom({ showConversationBar: true }).showConversationBar, true);
    assert.equal(nixLookFrom({ showConversationBar: false }).showConversationBar, false);
  });

  it("deriva corretamente os estados discretos do microfone (idle, listening, processing, speaking)", () => {
    assert.equal(
      deriveNormalMicPhase({
        pttHolding: false,
        audioPhase: "off",
        audioListening: false,
        audioSpeaking: false,
        normalVoiceTurnBusy: false,
      }),
      "idle",
    );
    assert.equal(
      deriveNormalMicPhase({
        pttHolding: true,
        audioPhase: "listening",
        audioListening: true,
        audioSpeaking: false,
        normalVoiceTurnBusy: false,
      }),
      "listening",
    );
    assert.equal(
      deriveNormalMicPhase({
        pttHolding: false,
        audioPhase: "transcribing",
        audioListening: false,
        audioSpeaking: false,
        normalVoiceTurnBusy: true,
      }),
      "processing",
    );
    assert.equal(
      deriveNormalMicPhase({
        pttHolding: false,
        audioPhase: "speaking",
        audioListening: false,
        audioSpeaking: true,
        normalVoiceTurnBusy: true,
      }),
      "speaking",
    );
  });

  it("NUNCA aciona Live/nuvem e exibe aviso amigável quando falta o pacote Whisper offline", () => {
    const missing = decideNormalMicTap({
      phase: "idle",
      whisperInstalled: false,
      micAllowed: true,
      localEngineEnabled: true,
      hasActiveChatModel: false,
    });
    assert.equal(missing.action, "missing_pack_notice");
    assert.match(missing.notice, /Whisper Base INT8/i);
    assert.match(missing.notice, /nenhum serviço online/i);

    const start = decideNormalMicTap({
      phase: "idle",
      whisperInstalled: true,
      micAllowed: false,
      localEngineEnabled: true,
      hasActiveChatModel: false,
    });
    assert.equal(start.action, "start_capture");
    assert.equal(start.shouldEnableLocalMic, true);

    const finish = decideNormalMicTap({
      phase: "listening",
      whisperInstalled: true,
      micAllowed: true,
      localEngineEnabled: true,
      hasActiveChatModel: false,
    });
    assert.equal(finish.action, "finish_capture");

    const interrupt = decideNormalMicTap({
      phase: "speaking",
      whisperInstalled: true,
      micAllowed: true,
      localEngineEnabled: true,
      hasActiveChatModel: false,
    });
    assert.equal(interrupt.action, "interrupt_speech");
  });

  it("valida disponibilidade de TTS offline sem fallback à nuvem", () => {
    const absent = checkOfflineTtsAvailability({
      preferredEngine: "piper",
      piperInstalled: false,
      kokoroInstalled: false,
    });
    assert.equal(absent.available, false);
    assert.ok(absent.missingNotice && /Piper\/Kokoro/i.test(absent.missingNotice));

    const ready = checkOfflineTtsAvailability({
      preferredEngine: "piper",
      piperInstalled: true,
      kokoroInstalled: false,
    });
    assert.equal(ready.available, true);
    assert.equal(ready.missingNotice, null);
  });

  it("alinha simetricamente os cantos superiores em paisagem (S23 Ultra) e preserva áreas seguras em retrato", () => {
    // S23 Ultra em paisagem: Android 15 reporta safeLeft≈33.4 dp da câmera lateral e safeRight=0
    const landLeftCutout = computeTopBarCornerInsets({
      width: 824,
      height: 384,
      safeLeft: 33.4,
      safeRight: 0,
    });
    assert.equal(landLeftCutout.left, 16);
    assert.equal(landLeftCutout.right, 16);

    // S23 Ultra em paisagem invertida (câmera à direita)
    const landRightCutout = computeTopBarCornerInsets({
      width: 824,
      height: 384,
      safeLeft: 0,
      safeRight: 33.4,
    });
    assert.equal(landRightCutout.left, 16);
    assert.equal(landRightCutout.right, 16);

    // Retrato preserva integralmente safeLeft / safeRight
    const portrait = computeTopBarCornerInsets({
      width: 384,
      height: 824,
      safeLeft: 0,
      safeRight: 0,
    });
    assert.equal(portrait.left, 16);
    assert.equal(portrait.right, 16);
  });

  it("diagnostica os 10 componentes neurais por critérios técnicos reais (sem variáveis personalizadas de protótipo)", () => {
    assert.equal(NIX_NEURAL_COMPONENTS.length, 10);

    // Sem arquivos no dispositivo -> Disponível para instalação (sem mencionar trava elétrica)
    const avail = evaluateNeuralComponents({
      installedHearingModels: [],
      installedVoiceModels: [],
      mmprojFile: null,
      visionSupported: false,
      sherpaJniAvailable: true,
      llamaBundled: true,
      availableRamMb: 4096,
    });
    const availSummary = summarizeNeuralDiagnostics(avail);
    assert.equal(availSummary.installed, 0);
    assert.equal(availSummary.availableForInstall, 10);
    assert.ok(avail.every((c) => !/NIX_POWER_MODULE_VALIDATED|elétric/i.test(c.detail)));

    // Quando instalados no dispositivo -> Instalado
    const installed = evaluateNeuralComponents({
      installedHearingModels: ["whisper-int8", "silero_vad.onnx", "kws-zipformer"],
      installedVoiceModels: ["vits-piper-pt_BR-faber-medium", "vits-piper-pt_BR-cadu-medium", "kokoro-int8-multi-lang-v1_0"],
      mmprojFile: "mmproj-gemma-4-E4B-it-Q8_0.gguf",
      visionSupported: true,
      sherpaJniAvailable: true,
      llamaBundled: true,
      availableRamMb: 4096,
    });
    assert.equal(summarizeNeuralDiagnostics(installed).installed, 10);

    // Biblioteca nativa ausente -> Incompatível
    const incompat = evaluateNeuralComponents({
      installedHearingModels: [],
      installedVoiceModels: [],
      sherpaJniAvailable: false,
      llamaBundled: true,
    });
    assert.equal(summarizeNeuralDiagnostics(incompat).incompatible, 9);
  });
});
