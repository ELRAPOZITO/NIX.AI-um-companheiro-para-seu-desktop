import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nixLookFrom } from "../nix-look";
import {
  checkOfflineTtsAvailability,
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
    assert.match(missing.notice, /Whisper INT8/i);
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
});
