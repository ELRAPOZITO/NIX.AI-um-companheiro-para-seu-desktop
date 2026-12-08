/**
 * Controlador puro do botão circular de microfone superior (conversa normal com o NIX).
 *
 * Separação estrita:
 * - Este controlador NUNCA aciona NIX Live, Gemini Live API ou OpenAI Realtime API.
 * - Fluxo: capturar fala -> transcrever via audição do NIX -> enviar ao motor de conversa normal ->
 *   receber resposta -> reproduzir com a voz configurada do NIX.
 * - Caso algum pacote neural necessário esteja ausente, retorna aviso amigável sem fallback à nuvem.
 */

export type NormalMicPhase = "idle" | "listening" | "processing" | "speaking";

export interface NormalMicPhaseInput {
  readonly pttHolding: boolean;
  readonly audioPhase: string;
  readonly audioListening: boolean;
  readonly audioSpeaking: boolean;
  readonly normalVoiceTurnBusy: boolean;
}

export function deriveNormalMicPhase(input: NormalMicPhaseInput): NormalMicPhase {
  if (input.audioSpeaking || input.audioPhase === "speaking") {
    return "speaking";
  }
  if (input.pttHolding || input.audioListening || input.audioPhase === "listening") {
    return "listening";
  }
  if (input.audioPhase === "transcribing" || input.normalVoiceTurnBusy) {
    return "processing";
  }
  return "idle";
}

export type NormalMicTapDecision =
  | { readonly action: "interrupt_speech"; readonly notice: string }
  | { readonly action: "finish_capture"; readonly notice: string }
  | { readonly action: "cancel_processing"; readonly notice: string }
  | { readonly action: "start_capture"; readonly shouldEnableLocalMic: boolean; readonly notice: string }
  | { readonly action: "missing_pack_notice"; readonly notice: string };

export interface NormalMicTapContext {
  readonly phase: NormalMicPhase;
  readonly whisperInstalled: boolean;
  readonly micAllowed: boolean;
  readonly localEngineEnabled: boolean;
  readonly hasActiveChatModel: boolean;
}

export function decideNormalMicTap(ctx: NormalMicTapContext): NormalMicTapDecision {
  if (ctx.phase === "speaking") {
    return {
      action: "interrupt_speech",
      notice: "Fala do NIX interrompida.",
    };
  }
  if (ctx.phase === "listening") {
    return {
      action: "finish_capture",
      notice: "Transcrevendo sua fala localmente…",
    };
  }
  if (ctx.phase === "processing") {
    return {
      action: "cancel_processing",
      notice: "Processamento da mensagem por voz interrompido.",
    };
  }
  if (!ctx.localEngineEnabled && !ctx.hasActiveChatModel) {
    return {
      action: "missing_pack_notice",
      notice: "Nenhum modelo de conversa configurado no momento. Selecione um modelo local ou de chat sem recorrer ao Live.",
    };
  }
  if (!ctx.whisperInstalled) {
    return {
      action: "missing_pack_notice",
      notice: "Pacote de audição offline (Whisper INT8) ausente. A IA local permanece ativa e nenhum serviço online foi acionado.",
    };
  }
  return {
    action: "start_capture",
    shouldEnableLocalMic: !ctx.micAllowed,
    notice: "Ouvindo… toque novamente no microfone para enviar ao NIX.",
  };
}

export function hasInstalledWhisperPack(installedHearingModels: readonly string[]): boolean {
  return installedHearingModels.some((item) => /whisper|stt|moonshine/i.test(item));
}

export function detectInstalledVoicePacks(installedVoiceModels: readonly string[]): {
  readonly piperInstalled: boolean;
  readonly kokoroInstalled: boolean;
} {
  return {
    piperInstalled: installedVoiceModels.some((item) => /piper|vits/i.test(item)),
    kokoroInstalled: installedVoiceModels.some((item) => /kokoro/i.test(item)),
  };
}

export function checkOfflineTtsAvailability(input: {
  readonly preferredEngine: string;
  readonly piperInstalled: boolean;
  readonly kokoroInstalled: boolean;
  readonly ttsReady?: boolean;
}): { readonly available: boolean; readonly missingNotice: string | null } {
  if (input.preferredEngine === "android_fallback" && input.ttsReady !== false) {
    return { available: true, missingNotice: null };
  }
  if (input.piperInstalled || input.kokoroInstalled) {
    return { available: true, missingNotice: null };
  }
  return {
    available: false,
    missingNotice: "Resposta pronta! Pacote de voz neural offline (Piper/Kokoro) ausente — nenhum serviço online foi acionado.",
  };
}
