import type { FaceExpression } from "./ui/face-recipes";

export interface NixEyePose {
  gaze: { x: number; y: number };
  openness: readonly [left: number, right: number];
  tilt: number;
  lift: number;
}

type EyeBeat = readonly [at: number, pose: NixEyePose];
type EyeAnimation = {
  expression: FaceExpression;
  ms: number;
  beats: readonly EyeBeat[];
};

function beat(at: number, x = 0, y = 0, left = 1, right = left, tilt = 0, lift = 0): EyeBeat {
  return [at, { gaze: { x, y }, openness: [left, right], tilt, lift }];
}

const start = beat(0);
const end = beat(1);

// Coreografias próprias dos dois olhos do NIX inspiradas na observação do LOOI:
// cada gesto combina pausa de reação, piscadas acopladas ao contexto e olhar assimétrico.
const eyeGestures = {
  // Toque (espelhado conforme o lado tocado)
  orient: [start, beat(.14, .67, .19, 1.09, .99, .06, 2), beat(.48, .60, .17, 1.01, .92, .05, 1),
    beat(.63, .44, .10, .10, .14, .03), beat(.73, .36, .08, .99, .96, .02), end],
  recoil: [start, beat(.07, -.50, -.18, 1.15, 1.10, -.13, 4), beat(.22, -.34, -.09, .82, .86, -.08),
    beat(.31, -.14, -.04, .11, .14, -.02), beat(.47, .56, .13, 1.03, .92, .08, 2),
    beat(.74, .50, .11, .97, .90, .06), end],
  winkSettle: [start, beat(.14, .26, .09, 1.05, .96, .05, 2), beat(.26, .34, .11, 1.06, .11, .09, 3),
    beat(.46, .33, .11, 1.04, .14, .09, 3), beat(.63, .26, .09, 1.00, 1.06, .04, 1), end],
  surprisedPop: [start, beat(.09, .58, .24, 1.16, 1.12, .08, 5), beat(.28, .54, .20, 1.10, 1.06, .06, 3),
    beat(.40, .42, .12, .11, .14, .03), beat(.54, .46, .14, 1.02, .98, .04, 1),
    beat(.78, .22, .06, .99, .98, .02), end],
  delayedPeek: [start, beat(.15, .04, .02, .98, .98, 0), beat(.25, .10, .04, .11, .14, .01),
    beat(.42, .64, .14, 1.06, .92, .09, 2), beat(.72, .56, .12, 1.01, .90, .07, 1),
    beat(.88, .18, .04, .99, .97, .02), end],
  acknowledge: [start, beat(.15, .28, .22, 1.04, 1.02, .03, 2), beat(.29, .26, -.15, .09, .15, .02, -3),
    beat(.41, .24, .14, .99, .97, .02, 2), beat(.64, .18, .08, .98, .98), end],
  doubleTake: [start, beat(.12, .56, .08, .93, .90, .05), beat(.25, -.35, -.12, .84, .95, -.10),
    beat(.39, .83, .14, 1.14, .94, .12, 4), beat(.66, .74, .15, 1.02, .84, .08, 2),
    beat(.76, .42, .08, .12, .16, .04), beat(.85, .26, .05, .98, .96), end],
  sideEye: [start, beat(.19, .62, .07, .91, .55, .13), beat(.66, .66, .05, .87, .51, .12), end],

  // Escuta ativa (olhar focado na pessoa, piscadas contidas e micro-acenos de confirmação)
  listenLock: [start, beat(.15, .12, .16, 1.07, 1.03, .05, 3), beat(.56, .10, .15, 1.06, 1.02, .04, 3),
    beat(.66, .09, .08, .13, .17, .02), beat(.76, .08, .13, 1.04, 1.02, .02, 2), end],
  listenNod: [start, beat(.16, .06, .12, 1.04, 1.04, .01, 2), beat(.34, .05, -.12, .14, .18, .01, -3),
    beat(.48, .06, .15, 1.05, 1.03, .02, 3), beat(.74, .05, .10, 1.02, 1.01, .01, 1), end],
  listenCuriousTilt: [start, beat(.17, .22, .15, 1.07, .78, .12, 2), beat(.54, .24, .14, 1.06, .76, .13, 2),
    beat(.64, .18, .08, .12, .15, .07), beat(.76, .12, .10, 1.02, .94, .04, 1), end],
  listenFollow: [start, beat(.15, .06, .11, 1.04, 1.03, .02, 2), beat(.34, .34, .28, .96, 1.03, .07, 2),
    beat(.54, .31, .26, .95, 1.02, .06, 2), beat(.63, .14, .10, .11, .14, .02),
    beat(.74, .04, .12, 1.05, 1.04, 0, 2), end],

  // Pensamento (ritmo mais lento, desvios contemplativos para cima/lado e pausas longas)
  thinkDrift: [start, beat(.20, .38, .42, .86, .94, .07, 2), beat(.52, .42, .46, .84, .92, .08, 2),
    beat(.64, .18, .20, .11, .14, .03), beat(.78, -.16, .26, .92, .88, -.04, 1), end],
  thinkConsider: [start, beat(.18, .44, -.16, .78, .96, .09), beat(.46, .42, -.14, .76, .94, .09),
    beat(.58, .12, .06, .12, .15, .02), beat(.72, -.28, .30, .94, .82, -.06, 2),
    beat(.86, -.12, .14, .96, .94, -.02, 1), end],

  // Fala expressiva (contato visual, desvios de formulação e piscadas nas pausas de frase)
  speakEngage: [start, beat(.14, .16, .18, 1.09, 1.05, .05, 3), beat(.38, .14, .15, 1.02, .99, .03, 2),
    beat(.46, .08, .06, .10, .13, .01), beat(.58, -.14, .16, 1.06, 1.09, -.05, 3),
    beat(.79, -.08, .10, 1.01, 1.03, -.02, 1), end],
  speakRecall: [start, beat(.16, .46, .44, .85, .93, .08, 2), beat(.44, .48, .46, .83, .92, .08, 2),
    beat(.53, .22, .18, .11, .14, .03), beat(.65, .06, .16, 1.12, 1.08, .02, 4),
    beat(.83, .04, .11, 1.03, 1.02, .01, 2), end],
  speakWarmth: [start, beat(.16, .12, .16, 1.06, 1.04, .04, 3), beat(.36, .14, .12, .64, .70, .06, 4),
    beat(.56, .11, .10, .68, .73, .05, 4), beat(.68, .08, .04, .12, .15, .02),
    beat(.80, .05, .10, 1.03, 1.02, .01, 2), end],
  speakEmphasize: [start, beat(.13, .26, .19, 1.10, 1.02, .07, 4), beat(.34, .22, .14, .96, .92, .04, 1),
    beat(.42, .04, .04, .09, .12), beat(.52, -.22, .18, 1.01, 1.09, -.07, 3),
    beat(.69, -.18, .12, .94, .98, -.05, 1), beat(.76, -.06, .04, .12, .09),
    beat(.86, -.02, .07, 1.02, 1.03, 0, 1), end],

  // Intenções conversacionais adicionais
  lookUp: [start, beat(.18, .46, .48, .88, .95, .07), beat(.53, .44, .46, .83, .94, .07),
    beat(.72, -.31, .33, .87, .95, -.05), end],
  weigh: [start, beat(.19, .48, -.28, .75, .97, .09), beat(.43, .48, -.28, .74, .95, .09),
    beat(.59, -.41, .22, .96, .74, -.08), beat(.79, -.41, .22, .92, .74, -.08), end],
  focus: [start, beat(.18, .02, -.04, .81, .86), beat(.52, .05, -.04, .79, .85),
    beat(.60, .04, -.04, .09, .12), beat(.69, .03, -.02, .97, .96),
    beat(.77, .02, -.02, .11, .09), beat(.87, .01, 0, 1.01, 1.01), end],
  realize: [start, beat(.25, .15, -.27, .78, .88, .02, -2), beat(.39, .31, .47, 1.17, 1.1, .06, 6),
    beat(.72, .25, .35, 1.08, 1.04, .03, 3), end],
  brighten: [start, beat(.15, .27, .26, 1.13, 1.06, .06, 3), beat(.44, .25, .23, .82, .75, .05, 2),
    beat(.57, .23, .20, 1.05), end],

  // Repouso (pausas calmas, piscada irregular, olhares curtos e pálpebras pesadas)
  pause: [start, beat(.36, .08, -.04, .90, .88), beat(.46, .08, -.05, .07, .10),
    beat(.55, .08, -.04, .93, .95), beat(.83, .06, -.02, .96, .94), end],
  glance: [start, beat(.10, .14, .04, .10, .13, .02), beat(.21, .58, .14, .98, .90, .06, 1),
    beat(.58, .55, .13, .95, .88, .06), beat(.70, .24, .05, .12, .15, .02),
    beat(.81, .08, .02, .98, .97), end],
  quietShift: [start, beat(.22, .34, .06, .97, .94, .03), beat(.54, .31, .05, .96, .93, .02),
    beat(.66, .16, .02, .11, .14, .01), beat(.80, .05, 0, .99, .99), end],
  softBlink: [start, beat(.24, .03, -.02, .96, .95), beat(.34, .03, -.02, .08, .11),
    beat(.45, .02, 0, .98, .98), beat(.62, .02, -.01, .11, .09),
    beat(.74, .01, 0, .99, .99), end],
  drowsy: [start, beat(.26, .09, -.11, .72, .68, .025, -1), beat(.57, .08, -.18, .44, .40, .025, -3),
    beat(.68, .06, -.15, .12, .15, .015, -3), beat(.80, .04, -.10, .74, .71, .01, -1), end],
  horizonDrift: [start, beat(.18, -.56, .16, .95, .89, -.07, 1), beat(.38, -.52, .14, .93, .87, -.06),
    beat(.47, -.04, .08, .09, .12), beat(.60, .54, .20, .89, .96, .07, 2),
    beat(.80, .50, .18, .90, .95, .06, 1), end],
} as const satisfies Record<string, readonly EyeBeat[]>;

export type NixEyeGesture = keyof typeof eyeGestures;
export type NixBlinkPattern = "none" | "single" | "double" | "wink" | "saccade" | "acknowledge" | "heavy";

const gestureTiming: Record<NixEyeGesture, { pauseMs: number; baseDuration: number; blinkPattern: NixBlinkPattern }> = {
  orient: { pauseMs: 110, baseDuration: 1680, blinkPattern: "single" },
  recoil: { pauseMs: 75, baseDuration: 1720, blinkPattern: "single" },
  winkSettle: { pauseMs: 125, baseDuration: 1640, blinkPattern: "wink" },
  surprisedPop: { pauseMs: 70, baseDuration: 1560, blinkPattern: "single" },
  delayedPeek: { pauseMs: 280, baseDuration: 2050, blinkPattern: "saccade" },
  acknowledge: { pauseMs: 145, baseDuration: 1760, blinkPattern: "acknowledge" },
  doubleTake: { pauseMs: 90, baseDuration: 1880, blinkPattern: "single" },
  sideEye: { pauseMs: 185, baseDuration: 1920, blinkPattern: "none" },
  listenLock: { pauseMs: 145, baseDuration: 2350, blinkPattern: "acknowledge" },
  listenNod: { pauseMs: 190, baseDuration: 2250, blinkPattern: "acknowledge" },
  listenCuriousTilt: { pauseMs: 225, baseDuration: 2650, blinkPattern: "single" },
  listenFollow: { pauseMs: 165, baseDuration: 2450, blinkPattern: "saccade" },
  thinkDrift: { pauseMs: 240, baseDuration: 2950, blinkPattern: "saccade" },
  thinkConsider: { pauseMs: 260, baseDuration: 3050, blinkPattern: "single" },
  speakEngage: { pauseMs: 105, baseDuration: 2020, blinkPattern: "single" },
  speakRecall: { pauseMs: 165, baseDuration: 2380, blinkPattern: "saccade" },
  speakWarmth: { pauseMs: 130, baseDuration: 2060, blinkPattern: "acknowledge" },
  speakEmphasize: { pauseMs: 95, baseDuration: 2180, blinkPattern: "double" },
  lookUp: { pauseMs: 205, baseDuration: 2700, blinkPattern: "none" },
  weigh: { pauseMs: 215, baseDuration: 2750, blinkPattern: "none" },
  focus: { pauseMs: 290, baseDuration: 2550, blinkPattern: "double" },
  realize: { pauseMs: 140, baseDuration: 1680, blinkPattern: "none" },
  brighten: { pauseMs: 110, baseDuration: 1620, blinkPattern: "none" },
  pause: { pauseMs: 320, baseDuration: 2500, blinkPattern: "single" },
  glance: { pauseMs: 260, baseDuration: 2250, blinkPattern: "saccade" },
  quietShift: { pauseMs: 290, baseDuration: 2100, blinkPattern: "single" },
  softBlink: { pauseMs: 340, baseDuration: 2350, blinkPattern: "double" },
  drowsy: { pauseMs: 390, baseDuration: 3700, blinkPattern: "heavy" },
  horizonDrift: { pauseMs: 350, baseDuration: 3350, blinkPattern: "saccade" },
};

const eyeVariations = {
  touch: ["orient", "recoil", "winkSettle", "surprisedPop", "delayedPeek", "acknowledge", "doubleTake", "sideEye"],
  idle: ["pause", "glance", "quietShift", "drowsy", "focus", "horizonDrift", "softBlink"],
  listening: ["listenLock", "listenNod", "listenCuriousTilt", "listenFollow"],
  speaking: ["speakEngage", "speakRecall", "speakWarmth", "speakEmphasize"],
  attention: ["orient", "listenLock", "acknowledge", "focus"],
  thinking: ["thinkDrift", "thinkConsider", "lookUp", "weigh", "focus"],
  discovery: ["realize", "brighten"],
  joy: ["brighten", "speakWarmth", "acknowledge"],
} as const satisfies Record<string, readonly NixEyeGesture[]>;

export const nixConversationEyeIntents = ["attention", "thinking", "discovery", "joy"] as const;
type NixConversationEyeIntent = (typeof nixConversationEyeIntents)[number];
export type NixEyeSituation = keyof typeof eyeVariations;
export type NixConversationPhase = "listening" | "thinking" | "speaking";
export type NixEyePerformance = {
  gesture: NixEyeGesture;
  situation: NixEyeSituation;
  pauseMs: number;
  duration: number;
  conversation: boolean;
  blinkPattern: NixBlinkPattern;
  beats: readonly EyeBeat[];
};

export function isNixConversationEyeIntent(value: unknown): value is NixConversationEyeIntent {
  return nixConversationEyeIntents.some((intent) => intent === value);
}

type PerformerGroup = "touch" | "idle" | "listening" | "thinking" | "speaking" | "conversation";

function groupForSituation(situation: NixEyeSituation): PerformerGroup {
  if (situation === "touch" || situation === "idle" || situation === "listening" || situation === "thinking" || situation === "speaking") {
    return situation;
  }
  return "conversation";
}

function clampUnitSample(random: () => number): number {
  const value = random();
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value >= 1 ? 1 - Number.EPSILON : value;
}

export function createNixEyePerformer(random = Math.random) {
  const lastByGroup = new Map<PerformerGroup, NixEyeGesture>();
  const seenBySituation = new Map<NixEyeSituation, Set<NixEyeGesture>>();
  const sampleUnit = () => clampUnitSample(random);
  return (situation: NixEyeSituation): NixEyePerformance => {
    const group = groupForSituation(situation);
    const pool = eyeVariations[situation];
    const last = lastByGroup.get(group);
    let seen = seenBySituation.get(situation);
    if (!seen) {
      seen = new Set<NixEyeGesture>();
      seenBySituation.set(situation, seen);
    }
    let candidates = pool.filter((gesture) => !seen.has(gesture) && gesture !== last);
    if (candidates.length === 0) {
      seen.clear();
      candidates = pool.filter((gesture) => gesture !== last);
    }
    if (candidates.length === 0) candidates = [...pool];
    const index = Math.min(candidates.length - 1, Math.floor(sampleUnit() * candidates.length));
    const gesture = candidates[index];
    seen.add(gesture);
    if (seen.size >= pool.length) seen.clear();
    lastByGroup.set(group, gesture);
    const timing = gestureTiming[gesture];
    const tempo = .88 + sampleUnit() * .24;
    const pauseMs = Math.round(timing.pauseMs * (.90 + sampleUnit() * .20));
    return {
      gesture,
      situation,
      pauseMs,
      duration: Math.max(pauseMs + 320, Math.round(timing.baseDuration * tempo)),
      conversation: group === "listening" || group === "thinking" || group === "speaking" || group === "conversation",
      blinkPattern: timing.blinkPattern,
      beats: eyeGestures[gesture],
    };
  };
}

export type NixIdleStepMode = "stillness" | "short_glance" | "expressive";

/**
 * Intercala pausas tranquilas (quieto), olhares curtos e cenas expressivas ocasionais
 * com intervalo irregular em vez de um temporizador fixo.
 */
export function planNixIdleStep(
  personalityIntervalMs: number,
  consecutiveStillness: number,
  random = Math.random,
): { mode: NixIdleStepMode; delayMs: number } {
  const u1 = clampUnitSample(random);
  const u2 = clampUnitSample(random);
  const base = Math.max(8_000, Math.min(80_000, personalityIntervalMs));
  // Garante momentos genuinamente quietos, sem ficar parado para sempre.
  const mode: NixIdleStepMode = consecutiveStillness >= 2
    ? (u1 < 0.72 ? "short_glance" : "expressive")
    : u1 < 0.38
      ? "stillness"
      : u1 < 0.80
        ? "short_glance"
        : "expressive";
  const delayMs = mode === "stillness"
    ? Math.round(Math.min(18_000, Math.max(5_200, base * (0.24 + u2 * 0.22))))
    : mode === "short_glance"
      ? Math.round(Math.min(26_000, Math.max(6_800, base * (0.34 + u2 * 0.34))))
      : Math.round(Math.min(64_000, Math.max(14_000, base * (0.68 + u2 * 0.56))));
  return { mode, delayMs };
}

/**
 * Gera intervalos de piscada irregulares por contexto de conversa ou repouso,
 * permitindo piscadas duplas ocasionais e momentos mais longos de olhar calmo.
 */
export function nextNixBlinkDelay(
  phase: "idle" | NixConversationPhase,
  afterDouble = false,
  random = Math.random,
): { delayMs: number; isDouble: boolean } {
  const u1 = clampUnitSample(random);
  const u2 = clampUnitSample(random);
  // Piscada dupla natural (rara e nunca duas seguidas)
  if (!afterDouble && phase !== "listening" && u1 < (phase === "speaking" ? 0.14 : 0.11)) {
    return { delayMs: Math.round(310 + u2 * 220), isDouble: true };
  }
  switch (phase) {
    case "listening":
      // Escuta: olhar mais firme e calmo, menos interrupções
      return { delayMs: Math.round(3_600 + u2 * 3_200), isDouble: false };
    case "thinking":
      // Pensamento: pausas mais longas e irregulares
      return { delayMs: Math.round(3_100 + u2 * 3_800), isDouble: false };
    case "speaking":
      // Fala: piscadas mais frequentes em pausas de frase
      return { delayMs: Math.round(1_950 + u2 * 2_050), isDouble: false };
    default:
      // Repouso: mistura pausas curtas e períodos bem quietos
      return {
        delayMs: u1 > 0.78 ? Math.round(5_800 + u2 * 3_400) : Math.round(2_300 + u2 * 3_100),
        isDouble: false,
      };
  }
}

/** Ritmo distinto de entrada e pausa entre micro-gestos para escuta, pensamento e fala. */
export function conversationPhasePacing(phase: NixConversationPhase): {
  initialDelayMs: number;
  restGapMinMs: number;
  restGapMaxMs: number;
} {
  switch (phase) {
    case "listening":
      return { initialDelayMs: 260, restGapMinMs: 2_100, restGapMaxMs: 3_900 };
    case "thinking":
      return { initialDelayMs: 360, restGapMinMs: 1_550, restGapMaxMs: 2_850 };
    case "speaking":
      return { initialDelayMs: 130, restGapMinMs: 850, restGapMaxMs: 1_750 };
  }
}

export interface NixBlendedEyeMotion {
  focus: { x: number; y: number };
  weight: number;
  blink: number;
  lift: number;
  openness: [number, number];
  tilt: number;
  eyesWeight: number;
}

export const neutralNixBlendedEyeMotion: NixBlendedEyeMotion = {
  focus: { x: 0, y: 0 },
  weight: 0,
  blink: 0,
  lift: 0,
  openness: [1, 1],
  tilt: 0,
  eyesWeight: 0,
};

/**
 * Suaviza transições de postura dos olhos entre fases (escuta/pensamento/fala/repouso),
 * toques seguidos e encerramento de sacudidas sem saltos bruscos de 1 frame.
 */
export function blendNixEyeMotion(
  current: NixBlendedEyeMotion,
  target: NixBlendedEyeMotion,
  dtMs: number,
  tauMs = 92,
): NixBlendedEyeMotion {
  const safeDt = Math.max(0, dtMs);
  if (safeDt === 0) return current;
  const alpha = 1 - Math.exp(-safeDt / Math.max(16, tauMs));
  // Piscadas rápidas precisam acompanhar mais depressa para não perder o fechamento.
  const blinkAlpha = 1 - Math.exp(-safeDt / 34);
  const step = (from: number, to: number, a = alpha) => Math.abs(to - from) <= 0.0015 ? to : from + (to - from) * a;
  const openAlpha = (from: number, to: number) => (to < 0.35 || from < 0.35) ? blinkAlpha : alpha;
  return {
    focus: {
      x: step(current.focus.x, target.focus.x),
      y: step(current.focus.y, target.focus.y),
    },
    weight: step(current.weight, target.weight),
    blink: step(current.blink, target.blink, blinkAlpha),
    lift: step(current.lift, target.lift),
    openness: [
      step(current.openness[0], target.openness[0], openAlpha(current.openness[0], target.openness[0])),
      step(current.openness[1], target.openness[1], openAlpha(current.openness[1], target.openness[1])),
    ],
    tilt: step(current.tilt, target.tilt),
    eyesWeight: step(current.eyesWeight, target.eyesWeight),
  };
}

// Reference pacing: a blink takes a fraction of a second, a quick look about
// three seconds, and a slow search or drowsy sequence noticeably longer.
export const nixEyeAnimations = {
  wink: {
    expression: "neutral", ms: 1050,
    beats: [start, beat(.12, .23, .05), beat(.24, .32, .1, 1.04, .12, .08, 2),
      beat(.39, .32, .1, 1.03, .16, .08, 2), beat(.58, .31, .12, .98, 1.07), end],
  },
  double_blink: {
    expression: "neutral", ms: 1350,
    beats: [start, beat(.12, 0, 0, .07, .12), beat(.26, 0, 0, 1.08),
      beat(.39, 0, 0, .13, .07), beat(.58, .08, .13, 1.08, 1.05, 0, 2), end],
  },
  peek: {
    expression: "neutral", ms: 3200,
    beats: [start, beat(.08, -.15, -.12, .83), beat(.18, .85, .27, 1.04, .72, .11, 3),
      beat(.52, .78, .26, 1, .82, .08), beat(.63, .41, .02, .15, .25),
      beat(.73, -.27, -.17, .92, .97), end],
  },
  double_take: {
    expression: "neutral", ms: 3750,
    beats: [start, beat(.15, .64, -.22, .88), beat(.31, .1, 0, .86),
      beat(.38, .91, -.13, 1.12, 1.07, .11, 5), beat(.60, .82, -.1, 1.05, .93),
      beat(.72, .14, .06, .75, .59), end],
  },
  chirpy: {
    expression: "neutral", ms: 3100,
    beats: [start, beat(.12, -.08, -.23, .75, .66, -.08, -2),
      beat(.23, .32, .29, 1.10, .99, .10, 7), beat(.36, .21, -.04, .61, .71, .04, -1),
      beat(.48, -.2, .22, .94, 1.06, -.08, 5), beat(.67, -.09, 0, .8, .86), end],
  },
  chuckle: {
    expression: "neutral", ms: 3200,
    beats: [start, beat(.16, .2, -.05, .5, .72, .14, 4), beat(.26, .18, -.14, .31, .44, .12, 0),
      beat(.36, .10, .04, .57, .65, .08, 5), beat(.45, .06, -.14, .32, .35, .06, -1),
      beat(.54, -.06, .11, .61, .66, -.06, 3), beat(.71, -.23, .06, .89, .69), end],
  },
  who_me: {
    expression: "neutral", ms: 4200,
    beats: [start, beat(.11, .12, .36, 1.08, .93, .1, 4),
      beat(.25, -.52, .12, .79, 1.04, -.12), beat(.39, .54, .09, 1.06, .84, .10),
      beat(.47, 0, -.11, .35, .43, 0, -2), beat(.71, 0, -.28, .79, .65), end],
  },
  scan_room: {
    expression: "neutral", ms: 7300,
    beats: [start, beat(.16, -.7, .27, .94, .86, -.09), beat(.31, -.72, .22, .91, .83, -.07),
      beat(.47, -.07, .39, 1.02, .94, 0, 3), beat(.59, .73, .14, .86, .96, .09),
      beat(.76, .72, .06, .85, .95, .09), beat(.87, .11, -.35, .77, .81), end],
  },
  daydream: {
    expression: "neutral", ms: 9500,
    beats: [start, beat(.16, -.26, .33, .91, .93, -.04), beat(.34, -.58, .58, .78, .86, -.1, 4),
      beat(.52, -.12, .7, .89, .92, -.05, 5), beat(.67, .46, .53, .92, .84, .08, 3),
      beat(.83, .29, .13, .62, .72), end],
  },
  heavy_lids: {
    expression: "neutral", ms: 11000,
    beats: [start, beat(.19, .18, -.26, .72, .66, .04), beat(.34, .21, -.42, .42, .33, .05, -3),
      beat(.43, .19, -.42, .16, .22, .05, -4), beat(.50, .1, -.36, .42, .5, 0, -2),
      beat(.63, -.22, -.4, .30, .38, -.05, -3), beat(.76, -.15, -.26, .57, .65, -.05), end],
  },
  sleepy_jolt: {
    expression: "neutral", ms: 8000,
    beats: [start, beat(.20, -.2, -.41, .53, .62, -.09, -3),
      beat(.40, -.28, -.58, .19, .13, -.12, -4), beat(.50, -.28, -.58, .10, .13, -.12, -4),
      beat(.54, .27, .29, 1.13, 1.14, .07, 7), beat(.65, .14, .17, .84, .96, .05),
      beat(.80, -.13, -.20, .71, .81, -.05), end],
  },
  curious_tilt: {
    expression: "neutral", ms: 5700,
    beats: [start, beat(.13, .48, .22, 1.04, .76, .12, 1),
      beat(.34, .63, .20, 1.06, .66, .20, 2), beat(.51, .58, .15, 1.04, .73, .18),
      beat(.60, .47, .07, .31, .52, .08), beat(.78, -.25, .24, .83, 1.06, -.10), end],
  },
  suspicious: {
    expression: "neutral", ms: 5400,
    beats: [start, beat(.14, .64, .03, .68, .92, -.12),
      beat(.33, .77, .08, .59, .86, -.15), beat(.49, .78, .05, .59, .84, -.14),
      beat(.57, -.72, .01, .85, .57, .14), beat(.79, -.66, -.11, .9, .65, .12), end],
  },
  thinking: {
    expression: "neutral", ms: 9700,
    beats: [start, beat(.14, 0, -.28, .79, .76), beat(.24, .58, .47, .89, .80, .12, 2),
      beat(.42, .61, .51, .90, .76, .13, 3), beat(.53, .11, .64, .78, .89, -.07, 4),
      beat(.73, -.38, .47, .86, .80, -.12, 2), beat(.85, -.03, -.17, .82, .88), end],
  },
  eureka: {
    expression: "neutral", ms: 4600,
    beats: [start, beat(.19, .27, -.32, .65, .73, .11),
      beat(.36, .21, -.17, .51, .63, .08, -3), beat(.43, .1, .57, 1.16, 1.12, .03, 7),
      beat(.54, .1, .45, .96, .94, .02, 4), beat(.66, .18, .19, .79, .95, .05, 2), end],
  },
  bashful: {
    expression: "neutral", ms: 5500,
    beats: [start, beat(.12, .06, .13, 1.07, .97, .06),
      beat(.29, -.47, -.38, .64, .75, -.13, -3), beat(.44, -.55, -.43, .56, .72, -.15, -4),
      beat(.62, -.31, -.21, .68, .46, -.08), beat(.80, .2, .09, .93, .76, .06), end],
  },
  slow_sigh: {
    expression: "neutral", ms: 6400,
    beats: [start, beat(.16, -.14, .28, 1.04, .98, -.05, 3),
      beat(.38, -.23, -.26, .45, .51, -.08, -4), beat(.53, -.2, -.34, .38, .45, -.07, -4),
      beat(.74, .04, -.21, .71, .63, 0, -2), end],
  },
  nervous_glances: {
    expression: "neutral", ms: 5100,
    beats: [start, beat(.13, -.71, .09, 1.07, .89, -.12, 1), beat(.25, -.59, .11, .99, .86, -.11),
      beat(.34, .67, -.13, .91, 1.1, .12, 1), beat(.49, .63, -.19, .85, .98, .09),
      beat(.54, -.45, .28, 1.07, .94, -.11, 4), beat(.67, -.15, -.12, .38, .44, -.06), end],
  },
  patient_stare: {
    expression: "neutral", ms: 5900,
    beats: [start, beat(.15, .16, .09, .91, 1.03, .04), beat(.33, .16, .09, .90, 1.01, .04),
      beat(.36, .16, .09, .14, .21, .04), beat(.41, .15, .07, .93, .99, .04),
      beat(.66, .11, .06, .89, .96, .025), beat(.82, -.19, -.13, .83, .91), end],
  },
  eye_roll: {
    expression: "neutral", ms: 5000,
    beats: [start, beat(.13, -.31, -.1, .70, .85, -.09), beat(.29, .04, .61, .69, .70, 0, 4),
      beat(.41, .54, .34, .79, .60, .13, 2), beat(.59, .51, -.06, .59, .68, .11),
      beat(.77, .18, -.29, .54, .58, .04, -2), end],
  },
} as const satisfies Record<string, EyeAnimation>;

export type NixEyeAnimation = keyof typeof nixEyeAnimations;

export const nixTapAnimations: readonly NixEyeAnimation[] = [
  "wink", "peek", "double_take", "double_blink", "who_me", "chirpy", "chuckle",
];
export const nixStandbyAnimations: readonly NixEyeAnimation[] = [
  "scan_room", "daydream", "heavy_lids", "sleepy_jolt", "curious_tilt", "suspicious",
  "thinking", "eureka", "bashful", "slow_sigh", "nervous_glances", "patient_stare", "eye_roll",
];

export const nixMotionEyes = {
  dizzy: [start, beat(.12, .54, .22, .74, .52, .24, 4), beat(.26, -.44, .30, .54, .78, -.20, 2),
    beat(.42, .30, -.20, .72, .62, .14, -1), beat(.58, -.16, -.10, .82, .76, -.08),
    beat(.70, .06, .02, .12, .15, .03), beat(.82, .05, .03, .96, .95, .02), end],
  grumpy: [start, beat(.15, -.36, -.04, .56, .92, -.16), beat(.36, -.40, -.12, .50, .82, -.15),
    beat(.56, .16, -.22, .54, .60, .06, -2), beat(.72, .08, -.10, .14, .18, .03, -1),
    beat(.84, .04, -.04, .92, .90, .01), end],
  surprised: [start, beat(.10, 0, .33, 1.13, 1.15, .07, 7), beat(.29, .22, .22, 1.09, 1.03, .06, 3),
    beat(.39, .22, .11, .28, .53, .04), beat(.52, -.18, .06, .95, 1.05, -.07), end],
  relieved: [start, beat(.18, .09, .15, .81, .91, .06, 3), beat(.40, -.08, -.28, .51, .61, -.05, -4),
    beat(.62, -.12, -.26, .58, .68, -.06, -2), end],
  waking: [start, beat(.14, .11, -.25, .20, .69, .12, -2), beat(.33, .34, .23, 1.05, .87, .08, 5),
    beat(.50, .40, .18, .64, .71, .08, 2), beat(.71, -.06, .11, .91, 1.09, -.03), end],
} as const satisfies Record<string, readonly EyeBeat[]>;

export function sampleNixEyes(beats: readonly EyeBeat[], progress: number, mirror = false): NixEyePose {
  const index = beats.findIndex(([at], index) => index > 0 && at >= progress);
  const [startAt, from] = beats[Math.max(0, index - 1)];
  const [endAt, to] = beats[index < 0 ? beats.length - 1 : index];
  const phase = Math.max(0, Math.min(1, (progress - startAt) / (endAt - startAt)));
  const eased = phase * phase * (3 - 2 * phase);
  const blend = (a: number, b: number) => a + (b - a) * eased;
  const direction = mirror ? -1 : 1;
  const left = mirror ? 1 : 0;
  const right = mirror ? 0 : 1;
  return {
    gaze: { x: direction * blend(from.gaze.x, to.gaze.x), y: blend(from.gaze.y, to.gaze.y) },
    openness: [blend(from.openness[left], to.openness[left]), blend(from.openness[right], to.openness[right])],
    tilt: direction * blend(from.tilt, to.tilt),
    lift: blend(from.lift, to.lift),
  };
}
