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
  /** Quando true, indica que o pacote Whisper Base INT8 já foi verificado no notebook mas aguarda validação elétrica. */
  readonly awaitingPowerValidation?: boolean;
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
      notice: "Transcrevendo sua fala localmente em PT-BR…",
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
      notice: "Nenhum modelo de conversa configurado no momento. Selecione um modelo local sem recorrer ao Live.",
    };
  }
  if (!ctx.whisperInstalled) {
    const suffix = ctx.awaitingPowerValidation !== false
      ? " Pacote validado no notebook e aguardando liberação elétrica (NIX_POWER_MODULE_VALIDATED=1). Nenhum serviço online é necessário nem foi acionado."
      : " Instale o pacote offline em models/hearing/whisper-int8/. Nenhum serviço online é necessário nem foi acionado.";
    return {
      action: "missing_pack_notice",
      notice: `Pacote necessário ausente: Whisper Base INT8 (PT-BR).${suffix}`,
    };
  }
  return {
    action: "start_capture",
    shouldEnableLocalMic: !ctx.micAllowed,
    notice: "Ouvindo em PT-BR (offline)… toque novamente no microfone para enviar ao NIX.",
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

export interface TopBarCornerInsets {
  readonly left: number;
  readonly right: number;
}

/**
 * Calcula as margens horizontais simétricas dos botões circulares dos cantos superiores.
 *
 * Causa-raiz corrigida no S23 Ultra (Android 15 em paisagem):
 * Em paisagem, o furo da câmera frontal fica centralizado verticalmente na lateral (y ≈ altura/2),
 * porém o Android reporta `safeArea().left ≈ 34 dp` por toda a altura enquanto `safeArea().right = 0`,
 * deslocando apenas o botão do canto superior esquerdo (~94 px) em relação ao canto superior direito.
 * Usar `Math.min(safeLeft, safeRight) + baseMargin` nos cantos superiores em paisagem garante
 * simetria exata esquerda/direita preservando integralmente as áreas seguras em retrato.
 */
export function computeTopBarCornerInsets(input: {
  readonly width: number;
  readonly height: number;
  readonly safeLeft: number;
  readonly safeRight: number;
  readonly baseMargin?: number;
}): TopBarCornerInsets {
  const margin = input.baseMargin ?? 16;
  const sl = Math.max(0, input.safeLeft);
  const sr = Math.max(0, input.safeRight);
  const isLandscape = input.width > input.height;
  if (isLandscape && Math.abs(sl - sr) > 8) {
    const symmetricBase = Math.min(sl, sr);
    return { left: symmetricBase + margin, right: symmetricBase + margin };
  }
  return { left: sl + margin, right: sr + margin };
}
