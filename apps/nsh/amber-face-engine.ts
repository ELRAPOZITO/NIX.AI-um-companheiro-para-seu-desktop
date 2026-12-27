/**
 * Amber Face Engine — Geometrias 412 × 232 e física de molas da Amber + NIX.
 * Portado fielmente de apps/nix-code/Electron/ui/amber-expressions.mjs, estendido com:
 * - sincronização determinística de lip-sync (array 0.0..1.0 a cada 40 ms do VoicePackManager);
 * - preservação/restauração da expressão vinculada a cada clipe de voz;
 * - modo noturno `sleepy` forçado para proteção OLED no Modo Dock / Echo Show.
 *
 * Licença: GNU GPL-3.0-only (100% local, zero telemetria).
 */

import type { MicroReactionId } from "./nix-micro-ai";

export interface AmberEyePose {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
}

export interface AmberMouthPose {
  x: number;
  y: number;
  w: number;
  h: number;
  tip: number;
}

export interface AmberPose {
  l: AmberEyePose;
  r: AmberEyePose;
  mouth: AmberMouthPose;
  hand: number;
  stars: number;
}

export const AMBER_EXPRESSION_IDS = [
  "original",
  "neutral",
  "happy",
  "wink",
  "shy",
  "surprised",
  "thinking",
  "sleepy",
  "talking",
  "laughing",
] as const;

export type AmberExpressionId = (typeof AMBER_EXPRESSION_IDS)[number];

export type VoicePackFx = "sweat_drop" | "sparkles";

export function isVoicePackFx(value: unknown): value is VoicePackFx {
  return value === "sweat_drop" || value === "sparkles";
}

export interface AmberFrame extends AmberPose {
  readonly id: AmberExpressionId;
  readonly reaction: MicroReactionId | null;
  readonly tint: readonly string[] | null;
  readonly tintMix: number;
  readonly offsetX: number;
  readonly blink: number;
  readonly rise: number;
  readonly tilt: number;
  readonly wave: number;
  readonly shine: number;
  readonly talkingActive: boolean;
  readonly lipSyncLevel: number;
  readonly fx: VoicePackFx | null;
  readonly fxAlpha: number;
}

const eye = (x: number, y: number, w: number, h: number, angle = 0): AmberEyePose => ({
  x,
  y,
  w,
  h,
  angle,
});

const leftBase = eye(166, 87.5, 63, 101);
const rightBase = eye(266, 87.5, 63, 101);
const closedRight = eye(265, 97.5, 77, 19, -24);

function pose(
  l: AmberEyePose,
  r: AmberEyePose,
  mouth: Partial<AmberMouthPose> = {},
  hand = 0,
  stars = 0,
): AmberPose {
  return {
    l: { ...l },
    r: { ...r },
    mouth: { x: 217, y: 159, w: 35, h: 26, tip: 1, ...mouth },
    hand,
    stars,
  };
}

function clonePose(src: AmberPose): AmberPose {
  return {
    l: { ...src.l },
    r: { ...src.r },
    mouth: { ...src.mouth },
    hand: src.hand,
    stars: src.stars,
  };
}

// Geometrias oficiais 412 × 232 preservadas integralmente.
const EXPRESSIONS: Readonly<Record<AmberExpressionId, AmberPose>> = {
  original: pose(leftBase, closedRight, {}, 1),
  neutral: pose(leftBase, rightBase, { w: 27, h: 5, tip: 0 }),
  happy: pose(eye(166, 88, 66, 76, 5), eye(266, 88, 66, 76, -5), { w: 41, h: 25, tip: 0.8 }, 0, 1),
  wink: pose(leftBase, closedRight, {}, 1, 1),
  shy: pose(eye(166, 96, 58, 79, 8), eye(266, 96, 58, 79, -8), { w: 23, h: 9, tip: 0.4 }),
  surprised: pose(eye(166, 83, 59, 111), eye(266, 83, 59, 111), { w: 19, h: 24, tip: 0 }),
  thinking: pose(eye(166, 88, 61, 86, -4), eye(266, 92, 62, 48, 5), { x: 228, w: 23, h: 5, tip: 0 }),
  sleepy: pose(eye(166, 100, 66, 21, 3), eye(266, 100, 66, 21, -3), { w: 17, h: 7, tip: 0 }),
  talking: pose(leftBase, rightBase, { w: 30, h: 13, tip: 0.15 }),
  laughing: pose(eye(166, 98, 73, 19, 20), closedRight, { w: 43, h: 32, tip: 0.75 }, 0, 1),
};

interface ReactionSpec {
  readonly pose: AmberPose;
  readonly tint: readonly string[] | null;
  readonly duration: number;
}

const REACTIONS: Readonly<Record<MicroReactionId, ReactionSpec>> = {
  web_search: {
    pose: pose(eye(166, 85, 62, 95, -2), eye(266, 85, 62, 95, 2), { w: 24, h: 6, tip: 0.1 }),
    tint: ["#e0f6ff", "#c2ecff", "#97d3ff", "#38a8ff", "#82d4ff"],
    duration: 4.2,
  },
  scared_horror: {
    pose: pose(eye(171, 79, 53, 112, -10), eye(261, 79, 53, 112, 10), { y: 164, w: 16, h: 18, tip: 0 }),
    tint: ["#e8efff", "#c4d5ff", "#8ba6e8", "#506bc4", "#8daeff"],
    duration: 4.4,
  },
  scared_heavy: {
    pose: pose(eye(164, 92, 66, 115, 7), eye(268, 86, 60, 102, -9), { y: 166, w: 25, h: 31, tip: 0 }),
    tint: ["#fff0e0", "#ffd0a6", "#ff8e47", "#e05a1e", "#ffab66"],
    duration: 4.6,
  },
  coding_focus: {
    pose: pose(eye(166, 89, 64, 78, -2), eye(266, 89, 64, 78, 2), { w: 25, h: 5, tip: 0 }),
    tint: ["#e0ffe8", "#baf7cb", "#8de8a7", "#38b86d", "#7de89c"],
    duration: 3.8,
  },
  bug_dizzy: {
    pose: pose(eye(164, 83, 56, 104, -12), eye(268, 95, 66, 58, 12), { x: 223, y: 162, w: 22, h: 11, tip: 0 }),
    tint: ["#ffe8ee", "#ffc2d1", "#ff8aa8", "#d94c70", "#ff9eb8"],
    duration: 4.0,
  },
  idea_spark: {
    pose: pose(eye(166, 82, 64, 108, -3), eye(266, 82, 64, 108, 3), { w: 36, h: 22, tip: 0.7 }, 0, 1),
    tint: ["#fffbe8", "#fff1a8", "#ffd84d", "#e8961e", "#ffdd55"],
    duration: 3.8,
  },
  celebrate_win: {
    pose: pose(eye(166, 88, 68, 72, 6), eye(266, 88, 68, 72, -6), { w: 43, h: 28, tip: 0.85 }, 1, 1),
    tint: null,
    duration: 4.0,
  },
  affection_kawaii: {
    pose: pose(eye(166, 94, 64, 74, 9), eye(266, 94, 64, 74, -9), { w: 32, h: 16, tip: 0.65 }, 0, 1),
    tint: ["#fff2f7", "#ffd6e7", "#ffb3d1", "#e06c9f", "#ffc2dc"],
    duration: 4.0,
  },
  amused_laugh: {
    pose: pose(eye(166, 98, 73, 19, 20), closedRight, { w: 43, h: 32, tip: 0.75 }, 0, 1),
    tint: null,
    duration: 3.6,
  },
  curious_tilt: {
    pose: pose(eye(165, 84, 65, 106, -5), eye(267, 92, 61, 68, 4), { x: 224, w: 21, h: 7, tip: 0.1 }),
    tint: null,
    duration: 3.4,
  },
  empathy_soft: {
    pose: pose(eye(166, 95, 62, 82, 6), eye(266, 95, 62, 82, -6), { y: 162, w: 22, h: 6, tip: 0.15 }),
    tint: ["#eef0ff", "#d4dafc", "#b2bef5", "#6c7cc7", "#a7b6f2"],
    duration: 4.2,
  },
  vibing_music: {
    pose: pose(eye(166, 89, 67, 74, 5), eye(266, 89, 67, 74, -5), { w: 38, h: 21, tip: 0.7 }, 0, 1),
    tint: null,
    duration: 4.0,
  },
  night_sleepy: {
    pose: pose(eye(166, 100, 66, 21, 3), eye(266, 100, 66, 21, -3), { w: 17, h: 7, tip: 0 }),
    tint: ["#ececff", "#cfd2f5", "#a6ace8", "#6068b8", "#98a0e6"],
    duration: 4.5,
  },
  hardware_proud: {
    pose: pose(leftBase, closedRight, { w: 38, h: 24, tip: 0.85 }, 1, 1),
    tint: ["#fff9e6", "#ffe999", "#ffc93c", "#e68a00", "#ffd452"],
    duration: 3.8,
  },
};

export function isAmberExpressionId(value: unknown): value is AmberExpressionId {
  return typeof value === "string" && (AMBER_EXPRESSION_IDS as readonly string[]).includes(value);
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

function animatePose(target: AmberPose, id: AmberExpressionId, time: number, talkingAmp: number | null): void {
  switch (id) {
    case "wink":
      if (time > 1.15 && time < 1.65) {
        Object.assign(target.r, rightBase);
        target.hand = 0.8;
      }
      break;
    case "talking": {
      const articulation =
        talkingAmp !== null
          ? clamp(talkingAmp, 0, 1)
          : 0.5 + 0.5 * Math.sin(time * 12 + Math.sin(time * 3) * 0.9);
      Object.assign(target.mouth, {
        h: 5 + 21 * articulation,
        w: 24 + 12 * articulation,
        tip: 0.12 + 0.24 * articulation,
      });
      break;
    }
    case "laughing":
      target.mouth.h += 4 * Math.sin(time * 14);
      target.l.y += 1.6 * Math.sin(time * 13);
      target.r.y += 1.6 * Math.sin(time * 13);
      break;
    case "thinking":
      target.l.x += 2 * Math.sin(time * 1.4);
      target.r.x += 2 * Math.sin(time * 1.4);
      break;
    case "sleepy":
      target.l.h += 2 * Math.sin(time * 1.7);
      target.r.h += 2 * Math.sin(time * 1.7);
      break;
  }
}

function animateReaction(target: AmberPose, reactionId: MicroReactionId, time: number, intensity: number): void {
  const amp = clamp(intensity, 0.4, 1);
  switch (reactionId) {
    case "web_search": {
      const scan = Math.sin(time * 2.7) * 13 * amp;
      target.l.x += scan;
      target.r.x += scan;
      target.l.y += Math.sin(time * 5.4) * 1.8 * amp;
      target.r.y += Math.sin(time * 5.4) * 1.8 * amp;
      break;
    }
    case "scared_horror": {
      const shiver = Math.sin(time * 34) * 3.1 * amp;
      target.l.x += shiver;
      target.r.x += shiver;
      target.l.h += Math.sin(time * 19) * 3.5 * amp;
      target.r.h += Math.sin(time * 19) * 3.5 * amp;
      target.mouth.w += Math.sin(time * 28) * 2.8 * amp;
      break;
    }
    case "scared_heavy": {
      const strain = Math.sin(time * 5.2) * 3.4 * amp;
      target.l.y += 3.5 * amp + strain;
      target.r.y += 2.2 * amp + strain * 0.8;
      target.mouth.h += Math.sin(time * 6.5) * 4.5 * amp;
      break;
    }
    case "coding_focus": {
      const lineScan = ((time * 1.6) % 1) * 12 - 6;
      target.l.x += lineScan * amp;
      target.r.x += lineScan * amp;
      break;
    }
    case "bug_dizzy": {
      target.l.x += Math.cos(time * 6.5) * 4.2 * amp;
      target.l.y += Math.sin(time * 6.5) * 3.6 * amp;
      target.r.x -= Math.cos(time * 6.5) * 4.2 * amp;
      target.r.y -= Math.sin(time * 6.5) * 3.6 * amp;
      break;
    }
    case "idea_spark": {
      const pop = Math.exp(-time * 3.2) * 10 * amp;
      target.l.y -= pop;
      target.r.y -= pop;
      break;
    }
    case "celebrate_win": {
      const bounce = Math.abs(Math.sin(time * 7.5)) * 4.5 * amp;
      target.l.y -= bounce;
      target.r.y -= bounce;
      target.mouth.h += bounce * 0.9;
      break;
    }
    case "amused_laugh":
      target.mouth.h += 4 * Math.sin(time * 14) * amp;
      target.l.y += 1.8 * Math.sin(time * 13) * amp;
      target.r.y += 1.8 * Math.sin(time * 13) * amp;
      break;
    case "vibing_music": {
      const beat = Math.abs(Math.sin(time * 5.2)) * 3.6 * amp;
      target.l.y -= beat;
      target.r.y -= beat;
      break;
    }
    case "night_sleepy":
      target.l.h += 2.2 * Math.sin(time * 1.5);
      target.r.h += 2.2 * Math.sin(time * 1.5);
      break;
  }
}

type VelocityMap = Record<string, number | Record<string, number>>;

function stepSpringPose(current: AmberPose, target: AmberPose, velocity: VelocityMap, dt: number): void {
  const stepScalar = (
    curObj: Record<string, number>,
    tgtObj: Record<string, number>,
    velObj: Record<string, number>,
    key: string,
  ) => {
    const speed = velObj[key] ?? 0;
    const nextSpeed = speed + ((tgtObj[key] - curObj[key]) * 105 - speed * 19) * dt;
    velObj[key] = nextSpeed;
    curObj[key] += nextSpeed * dt;
  };

  for (const group of ["l", "r", "mouth"] as const) {
    const velGroup = (velocity[group] as Record<string, number> | undefined) ?? (velocity[group] = {});
    const curGroup = current[group] as unknown as Record<string, number>;
    const tgtGroup = target[group] as unknown as Record<string, number>;
    for (const k of Object.keys(tgtGroup)) {
      stepScalar(curGroup, tgtGroup, velGroup, k);
    }
  }
  const curScalar = current as unknown as Record<string, number>;
  const tgtScalar = target as unknown as Record<string, number>;
  const velScalar = (velocity.__scalars as Record<string, number> | undefined) ?? (velocity.__scalars = {});
  stepScalar(curScalar, tgtScalar, velScalar, "hand");
  stepScalar(curScalar, tgtScalar, velScalar, "stars");
}

export interface AmberExpressionPlayer {
  setExpression(expression: AmberExpressionId, options?: { readonly preview?: boolean }): boolean;
  setReaction(reaction: MicroReactionId, options?: { readonly duration?: number; readonly intensity?: number }): boolean;
  clearReaction(): void;
  /**
   * Aciona ou atualiza o lip-sync em tempo real (VoicePack 40 ms ou RMS).
   * Se `clipExpression` for informada (ex.: `happy`, `wink`, `laughing`, `thinking`),
   * mantém os olhos/mão daquela expressão enquanto articula a boca pelo `amplitude01`
   * e restaura ou mantém a expressão ao concluir o clipe.
   */
  setTalkingLipSync(
    active: boolean,
    amplitude01: number,
    options?: {
      readonly clipExpression?: AmberExpressionId | null;
      readonly restoreOnEnd?: boolean;
      readonly fx?: VoicePackFx | null;
    },
  ): void;
  setVisualFx(fx: VoicePackFx | null, durationSec?: number): void;
  setForcedSleepy(sleepy: boolean): void;
  getExpression(): AmberExpressionId;
  advance(dt: number, reduced?: boolean): AmberFrame;
}

export function createAmberExpressionPlayer(): AmberExpressionPlayer {
  let id: AmberExpressionId = "neutral";
  let savedBeforeTalking: AmberExpressionId = "neutral";
  let restoreExpressionOnTalkEnd = false;
  let talkingActive = false;
  let talkingAmp = 0;
  let talkingOverlayExpression: AmberExpressionId | null = null;
  let forcedSleepy = false;
  let activeFx: VoicePackFx | null = null;
  let fxUntil = Number.NEGATIVE_INFINITY;
  let fxAlpha = 0;

  let reactionId: MicroReactionId | null = null;
  let reactionIntensity = 0.85;
  let activeTint: readonly string[] | null = null;
  let tintMix = 0;
  let clock = 0;
  let started = 0;
  let returnAt = Number.POSITIVE_INFINITY;
  let reactionStarted = 0;
  let reactionReturnAt = Number.POSITIVE_INFINITY;
  let nextBlink = 4.3;
  let blinkStart = Number.NEGATIVE_INFINITY;
  let current = clonePose(EXPRESSIONS.neutral);
  let velocity: VelocityMap = {};

  function setExpression(expression: AmberExpressionId, options: { readonly preview?: boolean } = {}): boolean {
    if (!isAmberExpressionId(expression)) return false;
    id = expression;
    reactionId = null;
    reactionReturnAt = Number.POSITIVE_INFINITY;
    started = clock;
    returnAt = options.preview ? clock + 2.8 : Number.POSITIVE_INFINITY;
    nextBlink = clock + 4.1;
    blinkStart = Number.NEGATIVE_INFINITY;
    return true;
  }

  function setReaction(
    nextReaction: MicroReactionId,
    options: { readonly duration?: number; readonly intensity?: number } = {},
  ): boolean {
    const spec = REACTIONS[nextReaction];
    if (!spec) return false;
    reactionId = nextReaction;
    reactionIntensity = clamp(Number(options.intensity) || 0.85, 0.35, 1);
    if (spec.tint) activeTint = spec.tint;
    reactionStarted = clock;
    const hold =
      typeof options.duration === "number" && Number.isFinite(options.duration)
        ? clamp(options.duration, 1.2, 12)
        : spec.duration;
    reactionReturnAt = clock + hold;
    nextBlink = clock + 4.4;
    blinkStart = Number.NEGATIVE_INFINITY;
    return true;
  }

  function clearReaction(): void {
    reactionId = null;
    reactionReturnAt = Number.POSITIVE_INFINITY;
  }

  function setVisualFx(fx: VoicePackFx | null, durationSec = 2.6): void {
    if (!fx || !isVoicePackFx(fx)) {
      activeFx = null;
      fxUntil = Number.NEGATIVE_INFINITY;
      return;
    }
    activeFx = fx;
    fxUntil = clock + clamp(durationSec, 0.4, 12);
  }

  function setTalkingLipSync(
    active: boolean,
    amplitude01: number,
    options?: {
      readonly clipExpression?: AmberExpressionId | null;
      readonly restoreOnEnd?: boolean;
      readonly fx?: VoicePackFx | null;
    },
  ): void {
    const nextActive = Boolean(active);
    if (nextActive) {
      if (!talkingActive) {
        savedBeforeTalking = id;
        restoreExpressionOnTalkEnd = options?.restoreOnEnd !== false;
      }
      talkingActive = true;
      talkingAmp = clamp(Number.isFinite(amplitude01) ? amplitude01 : 0, 0, 1);
      if (options?.clipExpression && isAmberExpressionId(options.clipExpression)) {
        talkingOverlayExpression = options.clipExpression;
        if (options.clipExpression !== "talking") {
          id = options.clipExpression;
        }
      }
      if (options?.fx !== undefined) {
        setVisualFx(options.fx ?? null, 3.2);
      }
    } else {
      const wasTalking = talkingActive;
      talkingActive = false;
      talkingAmp = 0;
      const clipExpr = talkingOverlayExpression;
      talkingOverlayExpression = null;
      if (activeFx) {
        fxUntil = Math.min(fxUntil, clock + 0.55);
      }
      if (wasTalking) {
        if (restoreExpressionOnTalkEnd) {
          id = savedBeforeTalking;
        } else if (clipExpr && clipExpr !== "talking") {
          id = clipExpr;
        } else if (id === "talking") {
          id = "neutral";
        }
      }
    }
  }

  function setForcedSleepy(sleepy: boolean): void {
    forcedSleepy = Boolean(sleepy);
  }

  function advance(dt: number, reduced = false): AmberFrame {
    const delta = clamp(dt, 0, 0.1);
    clock += delta;
    if (clock >= returnAt) setExpression("neutral");
    if (reactionId && clock >= reactionReturnAt) clearReaction();

    const effectiveId: AmberExpressionId = forcedSleepy && !talkingActive
      ? "sleepy"
      : talkingActive && (!talkingOverlayExpression || talkingOverlayExpression === "talking")
        ? "talking"
        : id;

    const activeSpec = !talkingActive && reactionId ? REACTIONS[reactionId] : null;
    const elapsed = activeSpec ? clock - reactionStarted : clock - started;
    const target = clonePose(activeSpec ? activeSpec.pose : EXPRESSIONS[effectiveId]);
    const wantTint = activeSpec?.tint ? 1 : 0;

    if (reduced) {
      if (talkingActive) {
        const amp = clamp(talkingAmp, 0, 1);
        target.mouth.h = 5 + 21 * amp;
        target.mouth.w = 24 + 12 * amp;
        target.mouth.tip = 0.12 + 0.24 * amp;
      }
      current = target;
      velocity = {};
      tintMix = wantTint;
      if (!wantTint) activeTint = null;
    } else {
      if (activeSpec && reactionId) {
        animateReaction(target, reactionId, elapsed, reactionIntensity);
      } else {
        animatePose(target, effectiveId, elapsed, talkingActive ? talkingAmp : null);
        // Quando fala mantendo uma expressão vinculada (ex.: happy, wink, shy, surprised, thinking),
        // articula a boca diretamente pelo envelope `lipSync` sem perder os olhos/pose do clipe.
        if (talkingActive && effectiveId !== "talking") {
          const amp = clamp(talkingAmp, 0, 1);
          target.mouth.h = Math.max(5, 5 + 22 * amp);
          target.mouth.w = Math.max(20, target.mouth.w * (0.78 + 0.34 * amp));
          target.mouth.tip = clamp(target.mouth.tip * (0.4 + 0.6 * amp), 0, 1);
        }
      }

      const steps = Math.max(1, Math.ceil(delta / 0.012));
      for (let i = 0; i < steps; i++) {
        stepSpringPose(current, target, velocity, delta / steps);
      }
      tintMix += (wantTint - tintMix) * Math.min(1, delta * 6.5);
      if (wantTint === 0 && tintMix < 0.01) {
        tintMix = 0;
        activeTint = null;
      }

      const noBlink =
        effectiveId === "sleepy" ||
        reactionId === "night_sleepy" ||
        reactionId === "scared_horror";
      if (!noBlink && clock >= nextBlink) {
        blinkStart = clock;
        nextBlink = clock + 4.2 + 1.4 * (0.5 + 0.5 * Math.sin(clock * 1.71));
      }
    }

    const blink = reduced
      ? 1
      : 1 - 0.92 * Math.sin(Math.PI * clamp((clock - blinkStart) / 0.19, 0, 1));
    let rise = reduced
      ? 0
      : Math.sin(clock * (effectiveId === "sleepy" || reactionId === "night_sleepy" ? 1 : 1.8)) * 1.05 +
        (effectiveId === "laughing" || reactionId === "amused_laugh" ? Math.sin(elapsed * 13) * 0.8 : 0);
    let tilt = !reduced && effectiveId === "shy" ? Math.sin(elapsed * 1.8) * 1.3 : 0;
    let offsetX = 0;

    if (!reduced && activeSpec && reactionId) {
      switch (reactionId) {
        case "scared_horror":
          offsetX = Math.sin(elapsed * 38) * 2.4 * reactionIntensity;
          tilt = Math.sin(elapsed * 22) * 1.4 * reactionIntensity;
          rise -= 3.2 * reactionIntensity;
          break;
        case "scared_heavy":
          rise += (6.5 + Math.sin(elapsed * 5.2) * 2.2) * reactionIntensity;
          tilt = Math.sin(elapsed * 3.4) * 2.6 * reactionIntensity;
          break;
        case "curious_tilt":
          tilt = 5.4 * reactionIntensity;
          break;
        case "affection_kawaii":
          tilt = Math.sin(elapsed * 2.6) * 3.2 * reactionIntensity;
          break;
        case "vibing_music":
          tilt = Math.sin(elapsed * 4.8) * 3.8 * reactionIntensity;
          rise -= Math.abs(Math.sin(elapsed * 4.8)) * 2.6 * reactionIntensity;
          break;
        case "bug_dizzy":
          tilt = Math.sin(elapsed * 6.0) * 4.5 * reactionIntensity;
          break;
        case "empathy_soft":
          tilt = 1.6;
          rise *= 0.55;
          break;
      }
    }

    const wantFx = activeFx !== null && (talkingActive || clock < fxUntil) ? 1 : 0;
    if (reduced) {
      fxAlpha = wantFx;
      if (!wantFx) activeFx = null;
    } else {
      fxAlpha += (wantFx - fxAlpha) * Math.min(1, delta * 9.5);
      if (wantFx === 0 && fxAlpha < 0.015) {
        fxAlpha = 0;
        activeFx = null;
      }
    }

    return {
      l: { ...current.l },
      r: { ...current.r },
      mouth: { ...current.mouth },
      stars: current.stars,
      id: effectiveId,
      reaction: activeSpec ? reactionId : null,
      tint: activeTint,
      tintMix: clamp(tintMix, 0, 1),
      offsetX,
      blink,
      hand: clamp(current.hand, 0, 1),
      rise,
      tilt,
      wave: reduced ? 0 : Math.sin(elapsed * 3) * 3.5,
      shine: reduced ? 1 : 0.8 + 0.2 * Math.sin(elapsed * 4),
      talkingActive,
      lipSyncLevel: talkingActive ? talkingAmp : 0,
      fx: fxAlpha > 0.01 ? activeFx : null,
      fxAlpha: clamp(fxAlpha, 0, 1),
    };
  }

  return {
    setExpression,
    setReaction,
    clearReaction,
    setTalkingLipSync,
    setVisualFx,
    setForcedSleepy,
    getExpression: () => id,
    advance,
  };
}
