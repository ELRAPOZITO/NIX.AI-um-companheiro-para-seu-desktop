/**
 * NIX Inactivity Controller — Controlador centralizado de inatividade (Organic Sleeping Mode 1.0)
 *
 * - Mede a inatividade real do usuário usando relógio monotônico (sem temporizadores redundantes).
 * - Ignora completamente piscadas, animações faciais e atualizações automáticas da UI.
 * - Bloqueia entrada em sono durante qualquer atividade funcional real do NIX (escuta, gravação,
 *   transcrição, pensamento, autorização, consulta de dispositivo, pesquisa online, geração,
 *   fala, ferramentas, NIX Live, análise de imagem/documento ou recebimento de mensagem).
 * - Suspende a progressão de inatividade quando o app está em segundo plano ou a tela desligada.
 */

export type UserInteractionSource =
  | "face_touch"
  | "screen_tap"
  | "quick_menu"
  | "settings"
  | "typing"
  | "message_sent"
  | "mic"
  | "live"
  | "wake_word"
  | "tool"
  | "request";

export type SleepTargetPhase = "awake" | "drowsy" | "falling_asleep" | "sleeping";

export interface NixActivityFlags {
  readonly listening?: boolean;
  readonly recording?: boolean;
  readonly transcribing?: boolean;
  readonly thinking?: boolean;
  readonly processing?: boolean;
  readonly awaitingPermission?: boolean;
  readonly deviceQuery?: boolean;
  readonly internetResearch?: boolean;
  readonly generating?: boolean;
  readonly speaking?: boolean;
  readonly toolRunning?: boolean;
  readonly liveActive?: boolean;
  readonly analyzingMedia?: boolean;
  readonly receivingMessage?: boolean;
}

export interface SleepPhaseThresholdsMs {
  readonly drowsyAtMs: number;
  readonly fallingAsleepAtMs: number;
  readonly sleepingAtMs: number;
}

export interface InactivityEvaluation {
  readonly inactiveMs: number;
  readonly targetPhase: SleepTargetPhase;
  /** Progresso 0..1 dentro da fase atual (útil para fechamento progressivo em drowsy/falling_asleep). */
  readonly phaseProgress01: number;
  readonly blockedByActivity: boolean;
  readonly foreground: boolean;
}

/**
 * Calcula os tempos proporcionais das fases de sono a partir do tempo configurado para adormecer.
 * - Padrão oficial (5 minutos = 300.000 ms):
 *   - 0 .. 2 min (40%): awake
 *   - 2 .. 3 min (40%..60%): drowsy
 *   - 3 .. 5 min (60%..100%): falling_asleep
 *   - >= 5 min (100%): sleeping
 * - Para outros tempos (1, 3, 10, 15 min ou personalizado), escala proporcionalmente.
 */
export function computeSleepPhaseThresholds(
  sleepAfterMinutes: number,
  drowsyPhaseEnabled = true,
): SleepPhaseThresholdsMs {
  const safeMin = Number.isFinite(sleepAfterMinutes)
    ? Math.max(1, Math.min(60, sleepAfterMinutes))
    : 5;
  const sleepingAtMs = Math.round(safeMin * 60_000);
  const fallingAsleepAtMs = Math.round(sleepingAtMs * 0.6);
  const drowsyAtMs = drowsyPhaseEnabled ? Math.round(sleepingAtMs * 0.4) : fallingAsleepAtMs;
  return {
    drowsyAtMs,
    fallingAsleepAtMs,
    sleepingAtMs,
  };
}

function defaultMonotonicNowMs(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

export class NixInactivityController {
  private readonly nowFn: () => number;
  private lastActiveAtMs: number;
  private accumulatedInactiveMs = 0;
  private lastEvaluatedAtMs: number;
  private foreground = true;
  private screenOn = true;
  private lastInteractionSource: UserInteractionSource | null = null;
  private activityFlags: Record<keyof NixActivityFlags, boolean> = {
    listening: false,
    recording: false,
    transcribing: false,
    thinking: false,
    processing: false,
    awaitingPermission: false,
    deviceQuery: false,
    internetResearch: false,
    generating: false,
    speaking: false,
    toolRunning: false,
    liveActive: false,
    analyzingMedia: false,
    receivingMessage: false,
  };

  constructor(nowFn?: () => number) {
    this.nowFn = nowFn ?? defaultMonotonicNowMs;
    const now = this.nowFn();
    this.lastActiveAtMs = now;
    this.lastEvaluatedAtMs = now;
  }

  /** Registra interação real do usuário, zerando o contador de inatividade. */
  recordInteraction(source: UserInteractionSource): void {
    const now = this.nowFn();
    this.lastInteractionSource = source;
    this.lastActiveAtMs = now;
    this.lastEvaluatedAtMs = now;
    this.accumulatedInactiveMs = 0;
  }

  getLastInteractionSource(): UserInteractionSource | null {
    return this.lastInteractionSource;
  }

  /** Atualiza flags de atividades reais do NIX (prioridade sempre superior ao sono). */
  setActivityFlags(patch: Partial<NixActivityFlags>): void {
    const wasBlocking = this.isBlockedByActivity();
    const keys = Object.keys(patch) as (keyof NixActivityFlags)[];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (patch[k] !== undefined) {
        this.activityFlags[k] = Boolean(patch[k]);
      }
    }
    const nowBlocking = this.isBlockedByActivity();
    const now = this.nowFn();
    if (nowBlocking || (wasBlocking && !nowBlocking)) {
      // Enquanto ativo (ou no instante em que conclui uma atividade), reinicia a contagem de inatividade
      this.lastActiveAtMs = now;
      this.lastEvaluatedAtMs = now;
      this.accumulatedInactiveMs = 0;
    }
  }

  getActivityFlags(): Readonly<Required<NixActivityFlags>> {
    return this.activityFlags;
  }

  isBlockedByActivity(): boolean {
    const f = this.activityFlags;
    return (
      f.listening ||
      f.recording ||
      f.transcribing ||
      f.thinking ||
      f.processing ||
      f.awaitingPermission ||
      f.deviceQuery ||
      f.internetResearch ||
      f.generating ||
      f.speaking ||
      f.toolRunning ||
      f.liveActive ||
      f.analyzingMedia ||
      f.receivingMessage
    );
  }

  /** Atualiza visibilidade do app (segundo plano pausa o avanço do relógio de inatividade). */
  setForeground(isForeground: boolean): void {
    const next = Boolean(isForeground);
    if (this.foreground === next) return;
    this.advanceClock();
    this.foreground = next;
    this.lastEvaluatedAtMs = this.nowFn();
  }

  /** Atualiza estado da tela (tela desligada pausa o avanço do relógio de inatividade). */
  setScreenOn(isScreenOn: boolean): void {
    const next = Boolean(isScreenOn);
    if (this.screenOn === next) return;
    this.advanceClock();
    this.screenOn = next;
    this.lastEvaluatedAtMs = this.nowFn();
  }

  isForegroundAndScreenOn(): boolean {
    return this.foreground && this.screenOn;
  }

  getInactiveMs(): number {
    this.advanceClock();
    return this.accumulatedInactiveMs;
  }

  private advanceClock(): void {
    const now = this.nowFn();
    const delta = now - this.lastEvaluatedAtMs;
    this.lastEvaluatedAtMs = now;
    if (delta <= 0) return;

    if (this.isBlockedByActivity()) {
      this.accumulatedInactiveMs = 0;
      this.lastActiveAtMs = now;
      return;
    }

    if (!this.foreground || !this.screenOn) {
      // Suspende contagem em segundo plano ou com tela desligada
      return;
    }

    this.accumulatedInactiveMs += delta;
  }

  /**
   * Avalia o estado-alvo de sono conforme os tempos configurados.
   * Nunca retorna estado de sono quando há atividade funcional em andamento ou modo dormir desativado.
   */
  evaluate(options: {
    readonly sleepModeEnabled: boolean;
    readonly sleepAfterMinutes: number;
    readonly drowsyPhaseEnabled: boolean;
  }): InactivityEvaluation {
    this.advanceClock();
    const blocked = this.isBlockedByActivity();
    const visible = this.foreground && this.screenOn;

    if (!options.sleepModeEnabled || blocked) {
      return {
        inactiveMs: blocked ? 0 : this.accumulatedInactiveMs,
        targetPhase: "awake",
        phaseProgress01: 0,
        blockedByActivity: blocked,
        foreground: visible,
      };
    }

    const thresholds = computeSleepPhaseThresholds(
      options.sleepAfterMinutes,
      options.drowsyPhaseEnabled,
    );
    const ms = this.accumulatedInactiveMs;

    if (ms >= thresholds.sleepingAtMs) {
      return {
        inactiveMs: ms,
        targetPhase: "sleeping",
        phaseProgress01: 1,
        blockedByActivity: false,
        foreground: visible,
      };
    }

    if (ms >= thresholds.fallingAsleepAtMs) {
      const span = Math.max(1, thresholds.sleepingAtMs - thresholds.fallingAsleepAtMs);
      return {
        inactiveMs: ms,
        targetPhase: "falling_asleep",
        phaseProgress01: Math.max(0, Math.min(1, (ms - thresholds.fallingAsleepAtMs) / span)),
        blockedByActivity: false,
        foreground: visible,
      };
    }

    if (options.drowsyPhaseEnabled && ms >= thresholds.drowsyAtMs) {
      const span = Math.max(1, thresholds.fallingAsleepAtMs - thresholds.drowsyAtMs);
      return {
        inactiveMs: ms,
        targetPhase: "drowsy",
        phaseProgress01: Math.max(0, Math.min(1, (ms - thresholds.drowsyAtMs) / span)),
        blockedByActivity: false,
        foreground: visible,
      };
    }

    const awakeSpan = Math.max(1, thresholds.drowsyAtMs);
    return {
      inactiveMs: ms,
      targetPhase: "awake",
      phaseProgress01: Math.max(0, Math.min(1, ms / awakeSpan)),
      blockedByActivity: false,
      foreground: visible,
    };
  }
}
