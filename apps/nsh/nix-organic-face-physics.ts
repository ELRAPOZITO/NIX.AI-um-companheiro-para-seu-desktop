/**
 * NIX Organic Face Physics + NIX Thinking Mode 3.0 + NIX Thinking & Discovery
 *
 * Motor facial centralizado, independente da taxa de quadros e livre de alocações por frame:
 * - Spring Physics (inércia, elasticidade, amortecimento, overshoot, squash & stretch, follow-through)
 * - Máquina de estados contextual (Repouso -> Pensando 3.0 -> Descoberta "Tive uma ideia!" -> Resposta progressiva -> Repouso)
 * - Sincronização com áudio real (RMS) preparada para futura camada de fonemas/visemas
 * - Paleta facial unificada (#FFF8DB -> #FFF0B1 padrão, acompanhando automaticamente a cor escolhida pelo usuário)
 */

import {
  NixInactivityController,
  type NixActivityFlags,
  type UserInteractionSource,
} from "./nix-inactivity-controller";
import {
  CONTEXTUAL_EXPRESSION_CATALOG,
  type ContextualExpressionType,
  type ValidatedExpressionCommand,
} from "./nix-contextual-expressions";

import { createKawaiiGestureFrame, DEFAULT_KAWAII, KAWAII_POSE_MS, sampleKawaiiGesture,
  sanitizeKawaii, type KawaiiGesture, type KawaiiGestureFrame, type KawaiiPreferences } from "./nix-kawaii-gesture";

export type { NixActivityFlags, UserInteractionSource } from "./nix-inactivity-controller";

export type IdleGlanceFrequency = "off" | "rarely" | "occasionally";

export type OrganicFacePhase = "rest" | "thinking" | "discovery" | "responding";

/** Cinco estados oficiais do NIX Organic Sleeping Mode 1.0. */
export type OrganicSleepPhase =
  | "awake"
  | "drowsy"
  | "falling_asleep"
  | "sleeping"
  | "waking_up";

/** Máquina de estados completa integrada a eventos reais do NIX Device Agent e Internet Engine. */
export type OrganicFaceAgentState =
  | "idle"
  | "listening"
  | "local_thinking"
  | "awaiting_permission"
  | "device_query"
  | "internet_research"
  | "cloud_processing"
  | "discovery"
  | "responding"
  | "speaking"
  | "cancelled"
  | "error";

/** Preparado para futura sincronização por fonemas/visemas sem tornar obrigatório nesta versão. */
export type NixVisemeHint = "neutral" | "aa" | "ee" | "oh" | "oo" | "fv" | "mbp";

/** Efeitos visuais leves opcionais disparados pelo Voice Pack (`voice_manifest.json`). */
export type OrganicFaceVisualFx = "sweat_drop" | "sparkles";

export interface NixFaceConfig {
  // Aparência facial
  readonly eyeScale: number;             // 0.75 .. 1.30 (padrão 1.0)
  readonly eyeSpacingScale: number;      // 0.80 .. 1.30 (padrão 1.0)
  readonly glowIntensity: number;
  readonly glowSpread: number;
  readonly glowContextual: boolean;
  readonly glowAccessories: boolean;
  readonly kawaii: KawaiiPreferences;
  readonly showMouth: boolean;           // padrão true
  // Comportamento em repouso
  readonly naturalBlinks: boolean;       // padrão true
  readonly idleGlanceFrequency: IdleGlanceFrequency; // padrão "rarely"
  readonly idleMotionIntensity: number;  // 0.30 .. 1.40 (padrão 1.0)
  // Física orgânica
  readonly physicsEnabled: boolean;      // padrão true
  readonly elasticityIntensity: number;  // 0.30 .. 1.40 (padrão 1.0)
  readonly jiggleIntensity: number;      // 0.00 .. 1.40 (padrão 1.0)
  // Expressões contextuais
  readonly thinkingModeEnabled: boolean; // padrão true
  readonly showThinkingTongue: boolean;  // padrão true
  readonly showThinkingDots: boolean;    // padrão true
  readonly discoveryEnabled: boolean;    // padrão true
  readonly voiceMouthSyncEnabled: boolean; // padrão true
  // NIX Online Awareness (indicação visual suave de atividade real na internet)
  readonly onlineAwarenessEnabled: boolean; // padrão true
  readonly onlineColorStart: string;     // padrão #E0F6FF (azul-bebê início)
  readonly onlineColorEnd: string;       // padrão #97D3FF (azul-bebê fim)
  readonly onlineTransitionMs: number;   // 700 .. 1200 ms (padrão 900 ms)
  // NIX Organic Sleeping Mode 1.0
  readonly sleepModeEnabled: boolean;    // padrão true
  readonly sleepAfterMinutes: number;    // 1 .. 60 min (padrão 5)
  readonly sleepShowZzz: boolean;        // padrão true
  readonly sleepBreathingEnabled: boolean; // padrão true
  readonly sleepDrowsyEnabled: boolean;  // padrão true
  readonly sleepWakeUpEnabled: boolean;  // padrão true
  readonly sleepBreathIntensity: number; // 0.30 .. 1.50 (padrão 1.0)
  readonly sleepBreathSpeed: number;     // 0.60 .. 1.50 (padrão 1.0 -> ~4.0s/ciclo)
  readonly sleepZzzIntensity: number;    // 0.30 .. 1.50 (padrão 1.0)
}

/** Gradiente azul-bebê oficial do NIX Online Awareness. */
export const DEFAULT_ONLINE_GRADIENT_START = "#E0F6FF";
export const DEFAULT_ONLINE_GRADIENT_END = "#97D3FF";
export const DEFAULT_ONLINE_TRANSITION_MS = 900;

export const DEFAULT_NIX_FACE_CONFIG: NixFaceConfig = {
  eyeScale: 1.0,
  eyeSpacingScale: 1.0,
  glowIntensity: 0.70,
  glowSpread: 0.55,
  glowContextual: true,
  glowAccessories: true,
  kawaii: DEFAULT_KAWAII,
  showMouth: true,
  naturalBlinks: true,
  idleGlanceFrequency: "rarely",
  idleMotionIntensity: 1.0,
  physicsEnabled: true,
  elasticityIntensity: 1.0,
  jiggleIntensity: 1.0,
  thinkingModeEnabled: true,
  showThinkingTongue: true,
  showThinkingDots: true,
  discoveryEnabled: true,
  voiceMouthSyncEnabled: true,
  onlineAwarenessEnabled: true,
  onlineColorStart: DEFAULT_ONLINE_GRADIENT_START,
  onlineColorEnd: DEFAULT_ONLINE_GRADIENT_END,
  onlineTransitionMs: DEFAULT_ONLINE_TRANSITION_MS,
  sleepModeEnabled: true,
  sleepAfterMinutes: 5,
  sleepShowZzz: true,
  sleepBreathingEnabled: true,
  sleepDrowsyEnabled: true,
  sleepWakeUpEnabled: true,
  sleepBreathIntensity: 1.0,
  sleepBreathSpeed: 1.0,
  sleepZzzIntensity: 1.0,
};

/** Proporções de referência oficiais do NIX Organic Face Physics (seção 2.1). */
export const ORGANIC_EYE_REF = {
  width: 58,
  height: 90,
  radius: 19,
  centerDistance: 102,
} as const;

/** Paleta facial unificada padrão (olhos, boca, língua e 3 pontinhos). */
export const DEFAULT_FACE_GRADIENT_START = "#FFF8DB";
export const DEFAULT_FACE_GRADIENT_END = "#FFF0B1";

/** Referências iniciais de mola (massa normalizada m = 1, seção 2.4). */
export const SPRING_PRESETS = {
  leftEye: { stiffness: 190, damping: 15 },
  rightEye: { stiffness: 170, damping: 14 },
  mouth: { stiffness: 145, damping: 13 },
  tongue: { stiffness: 170, damping: 14 },
} as const;

export const MAX_HORIZONTAL_STRETCH_DELTA = 0.09; // ~9%
export const MAX_EXTRA_TILT_DEG = 5.0;            // ~5 graus
export const DISCOVERY_DURATION_MS = 740;         // referência 600–900 ms
export const WAKE_UP_DURATION_MS = 920;           // referência 700–1200 ms
export const DEFAULT_SLEEP_BREATH_CYCLE_SEC = 4.0; // referência 3,5–4,5 s

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function parseHex(hex?: string | null): [number, number, number] | null {
  if (!hex || typeof hex !== "string") return null;
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length !== 6) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
  return [r, g, b];
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

function mixRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export interface OrganicFacePalette {
  readonly gradStart: string;
  readonly gradEnd: string;
  readonly haloCore: string;
  readonly haloMid: string;
  readonly haloZero: string;
  readonly tongueCrease: string;
}

const PRESET_EYE_HEX: Record<string, string> = {
  blue: "#80C8FF",
  red: "#FF8B8B",
  green: "#7AE8B8",
};

/**
 * Resolve a paleta facial unificada: olhos, boca, língua e os 3 pontinhos usam
 * EXATAMENTE a mesma cor e o mesmo gradiente.
 */
export function resolveOrganicFacePalette(
  eyeColor?: string | null,
  customHex?: string | null,
): OrganicFacePalette {
  const rawHex = parseHex(customHex)
    ? customHex!
    : (eyeColor && eyeColor !== "original" ? PRESET_EYE_HEX[eyeColor] : null);
  const base = parseHex(rawHex);
  if (!base) {
    return {
      gradStart: DEFAULT_FACE_GRADIENT_START,
      gradEnd: DEFAULT_FACE_GRADIENT_END,
      haloCore: "rgba(255, 211, 116, 0.43)",
      haloMid: "rgba(247, 160, 73, 0.16)",
      haloZero: "rgba(247, 160, 73, 0)",
      tongueCrease: "rgba(38, 28, 16, 0.20)",
    };
  }
  const top = mixRgb(base, [255, 255, 255], 0.34);
  const bottom = mixRgb(base, [255, 255, 255], 0.06);
  const r = Math.round(base[0]);
  const g = Math.round(base[1]);
  const b = Math.round(base[2]);
  return {
    gradStart: rgbToHex(top[0], top[1], top[2]),
    gradEnd: rgbToHex(bottom[0], bottom[1], bottom[2]),
    haloCore: `rgba(${r}, ${g}, ${b}, 0.26)`,
    haloMid: `rgba(${r}, ${g}, ${b}, 0.085)`,
    haloZero: `rgba(${r}, ${g}, ${b}, 0)`,
    tongueCrease: "rgba(20, 18, 30, 0.22)",
  };
}

/**
 * Resolve a paleta azul-bebê (ou personalizada pelo usuário) do NIX Online Awareness.
 */
export function resolveOnlineAwarenessPalette(
  startHex?: string | null,
  endHex?: string | null,
): OrganicFacePalette {
  const s = parseHex(startHex) ?? parseHex(DEFAULT_ONLINE_GRADIENT_START)!;
  const e = parseHex(endHex) ?? parseHex(DEFAULT_ONLINE_GRADIENT_END)!;
  const mid = mixRgb(s, e, 0.55);
  const r = Math.round(mid[0]);
  const g = Math.round(mid[1]);
  const b = Math.round(mid[2]);
  return {
    gradStart: rgbToHex(s[0], s[1], s[2]),
    gradEnd: rgbToHex(e[0], e[1], e[2]),
    haloCore: `rgba(${r}, ${g}, ${b}, 0.28)`,
    haloMid: `rgba(${r}, ${g}, ${b}, 0.095)`,
    haloZero: `rgba(${r}, ${g}, ${b}, 0)`,
    tongueCrease: "rgba(18, 32, 48, 0.20)",
  };
}

function parseRgba(input: string): [number, number, number, number] | null {
  const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(input);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
}

function mixRgbaString(a: string, b: string, t: number): string {
  const pa = parseRgba(a);
  const pb = parseRgba(b);
  if (!pa || !pb) return t < 0.5 ? a : b;
  const r = Math.round(pa[0] + (pb[0] - pa[0]) * t);
  const g = Math.round(pa[1] + (pb[1] - pa[1]) * t);
  const bl = Math.round(pa[2] + (pb[2] - pa[2]) * t);
  const al = Number((pa[3] + (pb[3] - pa[3]) * t).toFixed(4));
  return `rgba(${r}, ${g}, ${bl}, ${al})`;
}

/**
 * Interpola suavemente a paleta facial unificada (olhos, boca, língua, iluminação e 3 pontinhos)
 * entre a cor escolhida pelo usuário (offline) e a paleta Online Awareness (azul-bebê).
 */
export function blendOrganicFacePalettes(
  offline: OrganicFacePalette,
  online: OrganicFacePalette,
  blend01: number,
): OrganicFacePalette {
  const t = clamp(blend01, 0, 1);
  if (t <= 0.001) return offline;
  if (t >= 0.999) return online;
  const sA = parseHex(offline.gradStart) ?? [255, 248, 219];
  const sB = parseHex(online.gradStart) ?? [224, 246, 255];
  const eA = parseHex(offline.gradEnd) ?? [255, 240, 177];
  const eB = parseHex(online.gradEnd) ?? [151, 211, 255];
  const sMix = mixRgb(sA, sB, t);
  const eMix = mixRgb(eA, eB, t);
  return {
    gradStart: rgbToHex(sMix[0], sMix[1], sMix[2]),
    gradEnd: rgbToHex(eMix[0], eMix[1], eMix[2]),
    haloCore: mixRgbaString(offline.haloCore, online.haloCore, t),
    haloMid: mixRgbaString(offline.haloMid, online.haloMid, t),
    haloZero: mixRgbaString(offline.haloZero, online.haloZero, t),
    tongueCrease: mixRgbaString(offline.tongueCrease, online.tongueCrease, t),
  };
}

export function sanitizeNixFaceConfig(raw?: Partial<NixFaceConfig> | null): NixFaceConfig {
  const s = raw && typeof raw === "object" ? raw : {};
  const freq: IdleGlanceFrequency =
    s.idleGlanceFrequency === "off" ||
    s.idleGlanceFrequency === "rarely" ||
    s.idleGlanceFrequency === "occasionally"
      ? s.idleGlanceFrequency
      : DEFAULT_NIX_FACE_CONFIG.idleGlanceFrequency;
  return {
    eyeScale: typeof s.eyeScale === "number" && Number.isFinite(s.eyeScale)
      ? clamp(s.eyeScale, 0.75, 1.30)
      : DEFAULT_NIX_FACE_CONFIG.eyeScale,
    eyeSpacingScale: typeof s.eyeSpacingScale === "number" && Number.isFinite(s.eyeSpacingScale)
      ? clamp(s.eyeSpacingScale, 0.80, 1.30)
      : DEFAULT_NIX_FACE_CONFIG.eyeSpacingScale,
    glowIntensity: typeof s.glowIntensity === "number" && Number.isFinite(s.glowIntensity)
      ? clamp(s.glowIntensity, 0, 1.50)
      : DEFAULT_NIX_FACE_CONFIG.glowIntensity,
    glowSpread: typeof s.glowSpread === "number" && Number.isFinite(s.glowSpread)
      ? clamp(s.glowSpread, 0, 1) : DEFAULT_NIX_FACE_CONFIG.glowSpread,
    glowContextual: s.glowContextual !== false,
    glowAccessories: s.glowAccessories !== false,
    kawaii: sanitizeKawaii(s.kawaii),
    showMouth: typeof s.showMouth === "boolean" ? s.showMouth : DEFAULT_NIX_FACE_CONFIG.showMouth,
    naturalBlinks: typeof s.naturalBlinks === "boolean" ? s.naturalBlinks : DEFAULT_NIX_FACE_CONFIG.naturalBlinks,
    idleGlanceFrequency: freq,
    idleMotionIntensity: typeof s.idleMotionIntensity === "number" && Number.isFinite(s.idleMotionIntensity)
      ? clamp(s.idleMotionIntensity, 0.30, 1.40)
      : DEFAULT_NIX_FACE_CONFIG.idleMotionIntensity,
    physicsEnabled: typeof s.physicsEnabled === "boolean" ? s.physicsEnabled : DEFAULT_NIX_FACE_CONFIG.physicsEnabled,
    elasticityIntensity: typeof s.elasticityIntensity === "number" && Number.isFinite(s.elasticityIntensity)
      ? clamp(s.elasticityIntensity, 0.30, 1.40)
      : DEFAULT_NIX_FACE_CONFIG.elasticityIntensity,
    jiggleIntensity: typeof s.jiggleIntensity === "number" && Number.isFinite(s.jiggleIntensity)
      ? clamp(s.jiggleIntensity, 0.00, 1.40)
      : DEFAULT_NIX_FACE_CONFIG.jiggleIntensity,
    thinkingModeEnabled: typeof s.thinkingModeEnabled === "boolean"
      ? s.thinkingModeEnabled
      : DEFAULT_NIX_FACE_CONFIG.thinkingModeEnabled,
    showThinkingTongue: typeof s.showThinkingTongue === "boolean"
      ? s.showThinkingTongue
      : DEFAULT_NIX_FACE_CONFIG.showThinkingTongue,
    showThinkingDots: typeof s.showThinkingDots === "boolean"
      ? s.showThinkingDots
      : DEFAULT_NIX_FACE_CONFIG.showThinkingDots,
    discoveryEnabled: typeof s.discoveryEnabled === "boolean"
      ? s.discoveryEnabled
      : DEFAULT_NIX_FACE_CONFIG.discoveryEnabled,
    voiceMouthSyncEnabled: typeof s.voiceMouthSyncEnabled === "boolean"
      ? s.voiceMouthSyncEnabled
      : DEFAULT_NIX_FACE_CONFIG.voiceMouthSyncEnabled,
    onlineAwarenessEnabled: typeof s.onlineAwarenessEnabled === "boolean"
      ? s.onlineAwarenessEnabled
      : DEFAULT_NIX_FACE_CONFIG.onlineAwarenessEnabled,
    onlineColorStart: parseHex(s.onlineColorStart)
      ? s.onlineColorStart!.trim()
      : DEFAULT_NIX_FACE_CONFIG.onlineColorStart,
    onlineColorEnd: parseHex(s.onlineColorEnd)
      ? s.onlineColorEnd!.trim()
      : DEFAULT_NIX_FACE_CONFIG.onlineColorEnd,
    onlineTransitionMs: typeof s.onlineTransitionMs === "number" && Number.isFinite(s.onlineTransitionMs)
      ? Math.round(clamp(s.onlineTransitionMs, 700, 1200))
      : DEFAULT_NIX_FACE_CONFIG.onlineTransitionMs,
    sleepModeEnabled: typeof s.sleepModeEnabled === "boolean"
      ? s.sleepModeEnabled
      : DEFAULT_NIX_FACE_CONFIG.sleepModeEnabled,
    sleepAfterMinutes: typeof s.sleepAfterMinutes === "number" && Number.isFinite(s.sleepAfterMinutes)
      ? Math.round(clamp(s.sleepAfterMinutes, 1, 60))
      : DEFAULT_NIX_FACE_CONFIG.sleepAfterMinutes,
    sleepShowZzz: typeof s.sleepShowZzz === "boolean"
      ? s.sleepShowZzz
      : DEFAULT_NIX_FACE_CONFIG.sleepShowZzz,
    sleepBreathingEnabled: typeof s.sleepBreathingEnabled === "boolean"
      ? s.sleepBreathingEnabled
      : DEFAULT_NIX_FACE_CONFIG.sleepBreathingEnabled,
    sleepDrowsyEnabled: typeof s.sleepDrowsyEnabled === "boolean"
      ? s.sleepDrowsyEnabled
      : DEFAULT_NIX_FACE_CONFIG.sleepDrowsyEnabled,
    sleepWakeUpEnabled: typeof s.sleepWakeUpEnabled === "boolean"
      ? s.sleepWakeUpEnabled
      : DEFAULT_NIX_FACE_CONFIG.sleepWakeUpEnabled,
    sleepBreathIntensity: typeof s.sleepBreathIntensity === "number" && Number.isFinite(s.sleepBreathIntensity)
      ? clamp(s.sleepBreathIntensity, 0.30, 1.50)
      : DEFAULT_NIX_FACE_CONFIG.sleepBreathIntensity,
    sleepBreathSpeed: typeof s.sleepBreathSpeed === "number" && Number.isFinite(s.sleepBreathSpeed)
      ? clamp(s.sleepBreathSpeed, 0.60, 1.50)
      : DEFAULT_NIX_FACE_CONFIG.sleepBreathSpeed,
    sleepZzzIntensity: typeof s.sleepZzzIntensity === "number" && Number.isFinite(s.sleepZzzIntensity)
      ? clamp(s.sleepZzzIntensity, 0.30, 1.50)
      : DEFAULT_NIX_FACE_CONFIG.sleepZzzIntensity,
  };
}

/**
 * Filtra metadados, espaços em branco e blocos internos de raciocínio (`<think>`, `<|thought|>`)
 * para garantir que a expressão de Descoberta ("Tive uma ideia!") só dispare no primeiro trecho
 * realmente apresentável ao usuário.
 */
export function extractPresentableTextChunk(raw: string): string {
  if (!raw || typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<\|thought\|>[\s\S]*?(?:<\|end_of_thought\|>|$)/gi, "")
    .replace(/<\/?think>/gi, "")
    .replace(/<\|(?:thought|end_of_thought|im_start|im_end)\|>/gi, "")
    .trim();
  return cleaned;
}

export interface SpringChannel {
  value: number;
  velocity: number;
  target: number;
}

function createSpring(initial = 0): SpringChannel {
  return { value: initial, velocity: 0, target: initial };
}

/**
 * Integração de mola independente da taxa de quadros (sub-passos fixos <= 1/120 s).
 * Preserva posição e velocidade atuais quando o alvo muda no meio de uma transição.
 */
export function stepSpringChannel(
  ch: SpringChannel,
  stiffness: number,
  damping: number,
  dtSec: number,
  physicsEnabled: boolean,
): void {
  if (!physicsEnabled) {
    const alpha = 1 - Math.exp(-Math.max(0, dtSec) * 18);
    ch.value += (ch.target - ch.value) * alpha;
    ch.velocity = 0;
    return;
  }
  const clampedDt = clamp(dtSec, 0, 0.05);
  if (clampedDt <= 0) return;
  const maxStep = 1 / 120;
  let remaining = clampedDt;
  while (remaining > 1e-6) {
    const h = remaining > maxStep ? maxStep : remaining;
    const force = (ch.target - ch.value) * stiffness - ch.velocity * damping;
    ch.velocity += force * h;
    ch.value += ch.velocity * h;
    remaining -= h;
  }
  // Evita micro-tremor infinito quando estabilizado
  if (Math.abs(ch.target - ch.value) < 1e-4 && Math.abs(ch.velocity) < 1e-4) {
    ch.value = ch.target;
    ch.velocity = 0;
  }
}

export interface EyeRenderState {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  tiltDeg: number;
}

export interface MouthRenderState {
  x: number;
  y: number;
  width: number;     // multiplicador (1.0 = neutro)
  openness: number;  // 0 = linha fechada neutra, 1 = formato O / fala aberta
  curve: number;     // -1 .. +1 (discreto em repouso ~0.08)
  asymmetry: number; // -1 .. +1 (leve assimetria no Thinking Mode 3.0)
  tiltDeg: number;
  scaleX: number;
  scaleY: number;
}

export interface TongueRenderState {
  out: number;       // 0 = recolhida, 1 = estendida delicadamente no canto da boca
  swayX: number;     // oscilação elástica horizontal
  swayY: number;     // oscilação elástica vertical
  tiltDeg: number;   // leve inclinação
}

export interface ThinkingDotState {
  opacity: number;
  scale: number;
  offsetY: number;
}

export interface SleepZzzParticle {
  opacity: number;
  xOffset: number;
  yOffset: number;
  scale: number;
  rotationDeg: number;
  letter: "z" | "Z";
}

export interface OrganicFaceFrame {
  phase: OrganicFacePhase;
  agentState: OrganicFaceAgentState;
  sleepPhase: OrganicSleepPhase;
  /** Fator suave 0..1 da respiração da boquinha original em formato de pílula durante o sono. */
  sleepBreath: number;
  /** Movimento vertical sutil do conjunto facial sincronizado com a respiração. */
  sleepFaceBreathY: number;
  /** Expansão/relaxamento orgânico sutil (~±1.2%) do conjunto facial durante o sono. */
  sleepFaceBreathScale: number;
  /** Fator suave 0..1 entre cor facial do usuário (0) e cor Online Awareness azul-bebê (1). */
  onlineBlend: number;
  gesture: KawaiiGestureFrame;
  stageOffsetX: number;
  stageOffsetY: number;
  stageScale: number;
  leftEye: EyeRenderState;
  rightEye: EyeRenderState;
  mouth: MouthRenderState;
  tongue: TongueRenderState;
  dotsOpacity: number;
  dots: readonly [ThinkingDotState, ThinkingDotState, ThinkingDotState];
  zzzOpacity: number;
  zzz: readonly [SleepZzzParticle, SleepZzzParticle, SleepZzzParticle];
  activeFx: OrganicFaceVisualFx | null;
  fxAlpha: number;
}

export interface OrganicFaceSnapshot {
  readonly phase: OrganicFacePhase;
  readonly agentState: OrganicFaceAgentState;
  readonly sleepPhase: OrganicSleepPhase;
  readonly sleepBreath: number;
  readonly inactiveMs: number;
  readonly sleepPreviewActive: boolean;
  readonly onlineBlend: number;
  readonly onlineActive: boolean;
  readonly activeTurnId: number | null;
  readonly discoveryTriggeredForTurn: boolean;
  readonly speaking: boolean;
  readonly tongueOut: number;
  readonly dotsOpacity: number;
  readonly zzzOpacity: number;
  readonly contextualExpression: ContextualExpressionType;
  readonly contextualExpressionWeight: number;
}

/**
 * Geometria exata da boquinha original em formato de pílula horizontal durante a respiração do sono:
 * - Em repouso (`sleepBreath = 0`): largura = `mw + strokeThick` (~31.2 * unit), altura = `strokeThick` (~5.2 * unit),
 *   cantos totalmente arredondados (`radius = height * 0.5`) — idêntica pixel a pixel à pílula em repouso.
 * - Na inspiração (`sleepBreath -> 1`): altura aumenta suavemente e largura retrai discretamente (~11%),
 *   preservando sempre proporção horizontal de pílula (`width >= height * 1.9`, NUNCA círculo/elipse).
 */
export interface OriginalPillMouthGeometry {
  readonly restWidth: number;
  readonly restHeight: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  readonly aspectRatio: number;
}

export function computeOriginalPillMouthBreathGeometry(
  unit: number,
  mouthWidthFactor: number,
  mouthScaleX: number,
  sleepBreath01: number,
  breathIntensity = 1.0,
): OriginalPillMouthGeometry {
  const mw = 26 * unit * mouthWidthFactor * mouthScaleX;
  const strokeThick = Math.max(3.2, 5.2 * unit);
  const restWidth = mw + strokeThick;
  const restHeight = strokeThick;
  const b = clamp(sleepBreath01, 0, 1);
  const intensity = clamp(breathIntensity, 0.30, 1.50);
  const amt = Math.min(b * intensity, 1.35);

  const rawWidth = restWidth * (1 - 0.11 * amt);
  const rawHeight = restHeight + 5.4 * unit * amt;
  // Garante invariante obrigatório: permanece sempre pílula horizontal arredondada (nunca círculo)
  const height = Math.min(rawHeight, rawWidth * 0.52);
  const width = Math.max(rawWidth, height * 1.92);
  const radius = Math.min(width * 0.5, height * 0.5);

  return {
    restWidth,
    restHeight,
    width,
    height,
    radius,
    aspectRatio: width / Math.max(1e-4, height),
  };
}

export interface SafeZzzBoundsInput {
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  readonly faceCx: number;
  readonly faceCy: number;
  readonly eyeW: number;
  readonly eyeH: number;
  readonly halfEyeDist: number;
  readonly unit: number;
  /** Largura ocupada à esquerda (ex.: Compact Side Chat aberto em paisagem). */
  readonly leftObstacleWidth?: number;
  /** Margem superior reservada para botões superiores (Menu rápido, Chat, Mic, Config). */
  readonly topChromeInset?: number;
  readonly rightSafeInset?: number;
}

export interface SafeZzzAnchor {
  readonly anchorX: number;
  readonly anchorY: number;
  /** Direção horizontal (+1 para superior-direito, -1 apenas se não houver espaço à direita). */
  readonly dirX: 1 | -1;
  /** Fator de compactação da trajetória (0.45..1.0) para nunca cortar nem invadir botões/chat. */
  readonly travelScaleX: number;
  readonly travelScaleY: number;
  /** Retângulo final garantido onde todas as 3 letras Zzz permanecem contidas. */
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/**
 * Calcula posição segura e adaptativa para os Zzz flutuantes:
 * - Preferencialmente no lado superior direito do rosto (fora do olho direito e acima da boca).
 * - Recalcula automaticamente quando o Compact Side Chat desloca o rosto para a direita,
 *   garantindo que os Zzz NUNCA cubram olhos, boca, botões superiores, menu rápido ou chat
 *   e nunca sejam cortados fora da tela em paisagem ou retrato.
 */
export function computeSafeZzzAnchor(input: SafeZzzBoundsInput): SafeZzzAnchor {
  const topChrome = Math.max(66, input.topChromeInset ?? 68);
  const rightSafe = Math.max(16, input.rightSafeInset ?? 18);
  const leftObstacle = Math.max(16, input.leftObstacleWidth ?? 16);

  const rightEyeOuterX = input.faceCx + input.halfEyeDist + input.eyeW * 0.5;
  const leftEyeOuterX = input.faceCx - input.halfEyeDist - input.eyeW * 0.5;
  const maxGlyphRadius = 15 * input.unit;

  const usableRightMaxX = Math.max(leftObstacle + 24, input.canvasWidth - rightSafe - maxGlyphRadius);
  const spaceRight = usableRightMaxX - (rightEyeOuterX + 10 * input.unit);
  const spaceLeft = (leftEyeOuterX - 10 * input.unit) - (leftObstacle + maxGlyphRadius);

  // Preferência sempre superior-direito; só muda para esquerda se estiver extremamente apertado à direita e houver folga à esquerda
  const useRight = spaceRight >= 26 * input.unit || spaceRight >= spaceLeft;
  const dirX: 1 | -1 = useRight ? 1 : -1;

  const preferredY = input.faceCy - input.eyeH * 0.32;
  const safeMinY = topChrome + maxGlyphRadius;
  const maxVerticalTravel = Math.max(24 * input.unit, preferredY - safeMinY);
  const travelScaleY = clamp(maxVerticalTravel / Math.max(1, 68 * input.unit), 0.42, 1.0);
  const anchorY = Math.max(safeMinY + 24 * input.unit, preferredY);

  if (useRight) {
    const anchorX = clamp(
      rightEyeOuterX + 12 * input.unit,
      rightEyeOuterX + 8 * input.unit,
      Math.max(rightEyeOuterX + 8 * input.unit, usableRightMaxX - 18 * input.unit),
    );
    const availTravelX = Math.max(12 * input.unit, usableRightMaxX - anchorX);
    const travelScaleX = clamp(availTravelX / Math.max(1, 48 * input.unit), 0.38, 1.0);
    return {
      anchorX,
      anchorY,
      dirX: 1,
      travelScaleX,
      travelScaleY,
      minX: anchorX - 6 * input.unit,
      maxX: usableRightMaxX,
      minY: safeMinY,
      maxY: anchorY + 6 * input.unit,
    };
  }

  const anchorX = Math.max(leftObstacle + maxGlyphRadius + 18 * input.unit, leftEyeOuterX - 12 * input.unit);
  const availTravelX = Math.max(12 * input.unit, anchorX - (leftObstacle + maxGlyphRadius));
  const travelScaleX = clamp(availTravelX / Math.max(1, 48 * input.unit), 0.38, 1.0);
  return {
    anchorX,
    anchorY,
    dirX: -1,
    travelScaleX,
    travelScaleY,
    minX: leftObstacle + maxGlyphRadius,
    maxX: anchorX + 6 * input.unit,
    minY: safeMinY,
    maxY: anchorY + 6 * input.unit,
  };
}

/**
 * Curva orgânica de respiração durante o sono (ciclo 0..1 -> intensidade 0..1):
 * - 0.00..0.42: inspiração suave e progressiva (smoothstep assimétrico)
 * - 0.42..0.52: pausa suave no topo da inspiração
 * - 0.52..0.88: expiração relaxada retornando à pílula horizontal original
 * - 0.88..1.00: pausa calma em repouso (0.0)
 */
export function evaluateOrganicBreathWave(cycle01: number): number {
  const c = ((cycle01 % 1) + 1) % 1;
  if (c < 0.42) {
    const t = c / 0.42;
    const s = t * t * (3 - 2 * t);
    return Math.pow(s, 1.12);
  }
  if (c < 0.52) {
    const t = (c - 0.42) / 0.10;
    return 1.0 - 0.03 * Math.sin(t * Math.PI);
  }
  if (c < 0.88) {
    const t = (c - 0.52) / 0.36;
    const s = t * t * (3 - 2 * t);
    return Math.max(0, 1.0 - s);
  }
  return 0;
}

/**
 * Motor centralizado NIX Organic Face Physics + Thinking Mode 3.0 + Thinking & Discovery + Sleeping Mode 1.0.
 * Uma única instância controla todo o rosto sem temporizadores dispersos nem disputas de estado.
 */
export class NixOrganicFaceEngine {
  private config: NixFaceConfig;
  private phase: OrganicFacePhase = "rest";
  private agentState: OrganicFaceAgentState = "idle";
  private onlineActive = false;
  private onlineProgress = 0; // progresso linear 0..1 suavizado via smoothstep para frame.onlineBlend
  private activeTurnId: number | null = null;
  private discoveryTriggeredForTurn = false;
  private phaseElapsedMs = 0;
  private clockSec = 0;

  // Canal de Expressões Contextuais (NIX Contextual Expression Engine 1.0)
  private activeContextualExpr: ValidatedExpressionCommand | null = null;
  private contextualExprElapsedMs = 0;
  private contextualExprWeight = 0;

  // Fala (lip-sync RMS + gancho para fonemas)
  private speaking = false;
  private speakingRms = 0;
  private smoothedRms = 0;
  private visemeHint: NixVisemeHint = "neutral";

  // Piscadas naturais (intervalo variável + piscada dupla ocasional)
  private blinkPhase: "idle" | "closing" | "closed" | "opening" = "idle";
  private blinkTimerSec = 0;
  private nextBlinkInSec = 3.2;
  private pendingDoubleBlink = false;
  private rngState = 0x5f3759df;

  // Olhar ocasional em repouso (opcional: off / rarely / occasionally)
  private glanceActive = false;
  private glanceX = 0;
  private glanceY = 0;
  private glanceRemainingSec = 0;
  private nextGlanceInSec = 14.0;

  // Toque direto do usuário no rosto (interação explícita, nunca aleatória)
  private touchImpulseRemainingSec = 0;
  private touchSide = 0;

  // NIX Organic Sleeping Mode 1.0 (máquina de estados integrada sem segundo renderizador)
  private readonly inactivity: NixInactivityController;
  private sleepPhase: OrganicSleepPhase = "awake";
  private sleepPhaseElapsedSec = 0;
  private sleepBreathClockSec = 0;
  private sleepBreathLevel = 0; // 0..1 suavizado para respiração da pílula original
  private sleepZzzClockSec = 0;
  private sleepZzzMasterAlpha = 0;
  private sleepWakeBlinkDone = false;
  private sleepPreviewPhase: OrganicSleepPhase | null = null;
  private sleepPreviewProgress01 = 0;
  private forcedNightSleep = false;

  // Efeitos visuais leves opcionais vindos do Voice Pack (`sweat_drop` / `sparkles`)
  private activeFx: OrganicFaceVisualFx | null = null;
  private fxRemainingSec = 0;
  private fxAlpha = 0;

  // Canais de mola independentes e coordenados (pré-alocados: zero GC por frame)
  private readonly leftX = createSpring(0);
  private readonly leftY = createSpring(0);
  private readonly leftScaleX = createSpring(1);
  private readonly leftScaleY = createSpring(1);
  private readonly leftTilt = createSpring(0);

  private readonly rightX = createSpring(0);
  private readonly rightY = createSpring(0);
  private readonly rightScaleX = createSpring(1);
  private readonly rightScaleY = createSpring(1);
  private readonly rightTilt = createSpring(0);

  private readonly mouthX = createSpring(0);
  private readonly mouthY = createSpring(0);
  private readonly mouthWidth = createSpring(1);
  private readonly mouthOpen = createSpring(0);
  private readonly mouthCurve = createSpring(0.08);
  private readonly mouthAsym = createSpring(0);
  private readonly mouthTilt = createSpring(0);

  private readonly tongueOut = createSpring(0);
  private readonly tongueSwayX = createSpring(0);
  private readonly tongueSwayY = createSpring(0);
  private readonly tongueTilt = createSpring(0);

  private readonly dotsAlpha = createSpring(0);

  // Posicionamento adaptativo do conjunto facial (ex.: Compact Side Chat aberto/fechado)
  // Usa Spring Physics própria para deslizar suavemente olhos, boca, língua, brilho e 3 pontinhos juntos.
  private readonly stageX = createSpring(0);
  private readonly stageY = createSpring(0);
  private readonly stageScaleCh = createSpring(1);

  private kawaiiGesture: KawaiiGesture | null = null;
  private kawaiiTimeMs = 0;
  private kawaiiVisible = 1;
  private kawaiiPaused = false;
  private kawaiiReduced = false;
  private lastKawaiiAt = -100;
  private kawaiiPreview = false;

  // Buffer de frame reutilizável (zero alocações no loop 60 FPS)
  private readonly frame: OrganicFaceFrame = {
    phase: "rest",
    agentState: "idle",
    sleepPhase: "awake",
    sleepBreath: 0,
    sleepFaceBreathY: 0,
    sleepFaceBreathScale: 1,
    onlineBlend: 0,
    gesture: createKawaiiGestureFrame(),
    stageOffsetX: 0,
    stageOffsetY: 0,
    stageScale: 1,
    leftEye: { x: 0, y: 0, scaleX: 1, scaleY: 1, tiltDeg: 0 },
    rightEye: { x: 0, y: 0, scaleX: 1, scaleY: 1, tiltDeg: 0 },
    mouth: { x: 0, y: 0, width: 1, openness: 0, curve: 0.08, asymmetry: 0, tiltDeg: 0, scaleX: 1, scaleY: 1 },
    tongue: { out: 0, swayX: 0, swayY: 0, tiltDeg: 0 },
    dotsOpacity: 0,
    dots: [
      { opacity: 0, scale: 1, offsetY: 0 },
      { opacity: 0, scale: 1, offsetY: 0 },
      { opacity: 0, scale: 1, offsetY: 0 },
    ],
    zzzOpacity: 0,
    zzz: [
      { opacity: 0, xOffset: 0, yOffset: 0, scale: 0.65, rotationDeg: 0, letter: "z" },
      { opacity: 0, xOffset: 0, yOffset: 0, scale: 0.88, rotationDeg: 0, letter: "Z" },
      { opacity: 0, xOffset: 0, yOffset: 0, scale: 1.12, rotationDeg: 0, letter: "Z" },
    ],
    activeFx: null,
    fxAlpha: 0,
  };

  constructor(config?: Partial<NixFaceConfig>, seed = 1337, nowFn?: () => number) {
    this.config = sanitizeNixFaceConfig(config);
    this.inactivity = new NixInactivityController(nowFn);
    this.rngState = seed || 1337;
    this.nextBlinkInSec = this.sampleNextBlinkInterval();
    this.nextGlanceInSec = this.sampleNextGlanceInterval();
  }

  private nextRand(): number {
    // xorshift32 determinístico e sem alocações
    let x = this.rngState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x;
    return ((x >>> 0) % 10000) / 10000;
  }

  private sampleNextBlinkInterval(): number {
    return 2.8 + this.nextRand() * 3.4; // 2.8s .. 6.2s natural
  }

  private sampleNextGlanceInterval(): number {
    if (this.config.idleGlanceFrequency === "occasionally") {
      return 6.0 + this.nextRand() * 6.0; // 6s .. 12s
    }
    return 13.0 + this.nextRand() * 11.0; // 13s .. 24s (raramente)
  }

  setConfig(next: Partial<NixFaceConfig>): void {
    const prevFreq = this.config.idleGlanceFrequency;
    this.config = sanitizeNixFaceConfig({ ...this.config, ...next });
    if (this.config.idleGlanceFrequency === "off") {
      this.glanceActive = false;
      this.glanceX = 0;
      this.glanceY = 0;
    } else if (prevFreq !== this.config.idleGlanceFrequency) {
      this.nextGlanceInSec = this.sampleNextGlanceInterval();
    }
    if (!this.config.thinkingModeEnabled && this.phase === "thinking") {
      this.phase = "rest";
      this.phaseElapsedMs = 0;
    }
    if (!this.config.sleepModeEnabled && this.sleepPreviewPhase === null && this.sleepPhase !== "awake") {
      this.beginWakeUp(false);
    }
  }

  getConfig(): NixFaceConfig {
    return this.config;
  }

  /**
   * Inicia o despertar orgânico suave preservando posições e velocidades atuais das molas.
   * Nunca bloqueia o processamento imediato da solicitação do usuário.
   */
  private beginWakeUp(allowWakeAnimation: boolean): void {
    const wasAsleepOrDrowsy =
      this.sleepPhase === "drowsy" ||
      this.sleepPhase === "falling_asleep" ||
      this.sleepPhase === "sleeping";
    if (!wasAsleepOrDrowsy) {
      if (this.sleepPhase === "waking_up" && !allowWakeAnimation) {
        this.sleepPhase = "awake";
        this.sleepPhaseElapsedSec = 0;
      }
      return;
    }
    if (allowWakeAnimation && this.config.sleepWakeUpEnabled) {
      const fromDeep = this.sleepPhase === "sleeping" || this.sleepPhase === "falling_asleep";
      this.sleepPhase = "waking_up";
      this.sleepPhaseElapsedSec = 0;
      this.sleepWakeBlinkDone = false;
      // Pequena movimentação elástica sutil de despertar sem reiniciar molas
      if (this.config.physicsEnabled && fromDeep) {
        const lift = 18 * this.config.elasticityIntensity;
        this.leftY.velocity -= lift;
        this.rightY.velocity -= lift * 0.94;
      }
    } else {
      this.sleepPhase = "awake";
      this.sleepPhaseElapsedSec = 0;
    }
  }

  /** Registra interação real do usuário, zerando inatividade e despertando suavemente se necessário. */
  recordUserInteraction(source: UserInteractionSource): void {
    this.sleepPreviewPhase = null;
    this.inactivity.recordInteraction(source);
    if (
      this.sleepPhase === "drowsy" ||
      this.sleepPhase === "falling_asleep" ||
      this.sleepPhase === "sleeping"
    ) {
      this.beginWakeUp(true);
    }
  }

  /** Atualiza flags funcionais que impedem o NIX de dormir (prioridade superior ao sono). */
  setActivityFlags(patch: Partial<NixActivityFlags>): void {
    this.inactivity.setActivityFlags(patch);
    if (this.inactivity.isBlockedByActivity()) {
      this.sleepPreviewPhase = null;
      if (this.sleepPhase !== "awake") {
        this.beginWakeUp(this.phase === "rest");
      }
    }
  }

  /** Atualiza estado de visibilidade do aplicativo (segundo plano suspende inatividade). */
  setAppForeground(foreground: boolean): void {
    this.inactivity.setForeground(foreground);
  }

  /** Atualiza estado da tela (tela desligada suspende inatividade). */
  setScreenOn(screenOn: boolean): void {
    this.inactivity.setScreenOn(screenOn);
  }

  /**
   * Pré-visualização visual isolada do Sleeping Mode (Configurações → Aparência → Rosto e Física).
   * Nunca interrompe atividades reais de IA, áudio ou ferramentas.
   */
  setSleepPreviewPhase(phase: OrganicSleepPhase | null): boolean {
    if (phase !== null && (this.phase !== "rest" || this.speaking || this.inactivity.isBlockedByActivity())) {
      return false;
    }
    this.sleepPreviewPhase = phase;
    this.sleepPreviewProgress01 = 0;
    if (phase === null) {
      this.inactivity.recordInteraction("settings");
      if (this.sleepPhase !== "awake") {
        this.beginWakeUp(true);
      }
      return true;
    }
    if (phase === "waking_up") {
      // Garante ponto de partida dormindo para demonstrar o despertar completo
      if (this.sleepPhase === "awake") {
        this.sleepPhase = "sleeping";
        this.leftScaleY.value = 0.11;
        this.rightScaleY.value = 0.11;
        this.sleepZzzMasterAlpha = 0.85;
        this.sleepBreathLevel = 0.45;
      }
      this.sleepPreviewPhase = null;
      this.inactivity.recordInteraction("settings");
      this.beginWakeUp(true);
      return true;
    }
    this.sleepPhase = phase;
    this.sleepPhaseElapsedSec = 0;
    if (phase === "awake") {
      this.sleepPreviewPhase = null;
      this.inactivity.recordInteraction("settings");
    }
    return true;
  }

  /**
   * Intervalo recomendado do loop de renderização:
   * - 60 FPS (16 ms) durante uso ativo e transições
   * - ~30 FPS (34 ms) quando profundamente dormindo para reduzir consumo energético mantendo suavidade
   * - 48 ms quando reduceMotion está ativado
   */
  getRecommendedFrameIntervalMs(reduceMotionEnabled: boolean): number {
    if (reduceMotionEnabled) return 48;
    if (
      this.sleepPhase === "sleeping" &&
      this.phase === "rest" &&
      !this.speaking &&
      this.sleepPhaseElapsedSec > 1.2 &&
      Math.abs(this.stageX.velocity) < 0.5 &&
      Math.abs(this.onlineProgress - (this.onlineActive ? 1 : 0)) < 0.001
    ) {
      return 34;
    }
    return 16;
  }

  getSnapshot(): OrganicFaceSnapshot {
    return {
      phase: this.phase,
      agentState: this.agentState,
      sleepPhase: this.sleepPhase,
      sleepBreath: this.sleepBreathLevel,
      inactiveMs: this.inactivity.getInactiveMs(),
      sleepPreviewActive: this.sleepPreviewPhase !== null,
      onlineBlend: this.frame.onlineBlend,
      onlineActive: this.onlineActive,
      activeTurnId: this.activeTurnId,
      discoveryTriggeredForTurn: this.discoveryTriggeredForTurn,
      speaking: this.speaking,
      tongueOut: this.tongueOut.value,
      dotsOpacity: this.dotsAlpha.value,
      zzzOpacity: this.frame.zzzOpacity,
      contextualExpression: this.activeContextualExpr?.type ?? "neutral",
      contextualExpressionWeight: Number(this.contextualExprWeight.toFixed(3)),
    };
  }

  /**
   * Aplica uma expressão contextual validada (receptiva, expressiva ou prévia)
   * sem reiniciar molas, sem alterar cor facial e sem disputar boca durante fala real.
   */
  applyContextualExpression(cmd: ValidatedExpressionCommand | null): void {
    if (!cmd || cmd.type === "neutral") {
      this.activeContextualExpr = null;
      this.contextualExprElapsedMs = 0;
      return;
    }
    if (this.sleepPhase !== "awake" && cmd.role !== "preview") {
      // Não dispara expressões sociais aleatórias enquanto dorme
      return;
    }
    if (cmd.role === "preview" && this.sleepPhase !== "awake") {
      this.sleepPreviewPhase = null;
      this.sleepPhase = "awake";
      this.sleepPhaseElapsedSec = 0;
    }
    this.activeContextualExpr = cmd;
    this.contextualExprElapsedMs = 0;
    const gesture = ({
      playful: "peace", amused: "cool", enthusiastic: "celebrate",
      surprised: "surprise", playful_embarrassed: "shy",
    } as const as Partial<Record<ContextualExpressionType, KawaiiGesture>>)[cmd.type];
    if (gesture && cmd.intensity >= 0.55 && cmd.role !== "preview") this.playKawaii(gesture);
    const spec = CONTEXTUAL_EXPRESSION_CATALOG[cmd.type];
    if (this.config.physicsEnabled && spec.impulseY !== 0 && this.phase !== "thinking") {
      const impulse = spec.impulseY * clamp(cmd.intensity, 0.2, 1.0) * this.config.elasticityIntensity;
      this.leftY.velocity += impulse;
      this.rightY.velocity += impulse * 0.94;
    }
  }

  playKawaii(kind: KawaiiGesture, preview = false): void {
    if (!this.config.kawaii.enabled) return;
    if (!preview && (this.kawaiiGesture || this.sleepPhase !== "awake" ||
      this.phase === "thinking" || this.speaking ||
      this.clockSec - this.lastKawaiiAt < 23 - 17 * this.config.kawaii.frequency ||
      this.nextRand() >= this.config.kawaii.frequency)) return;
    this.kawaiiGesture = kind;
    this.kawaiiTimeMs = 0;
    this.kawaiiVisible = 1;
    this.kawaiiPaused = false;
    this.kawaiiPreview = preview;
    this.lastKawaiiAt = this.clockSec;
  }

  pauseKawaii(): void {
    if (this.kawaiiGesture && this.kawaiiPreview) this.kawaiiPaused = !this.kawaiiPaused;
  }

  poseKawaii(kind: KawaiiGesture): void {
    this.playKawaii(kind, true);
    this.kawaiiTimeMs = KAWAII_POSE_MS;
    this.kawaiiPaused = true;
  }

  setKawaiiReducedMotion(value: boolean): void {
    this.kawaiiReduced = value;
  }

  /** Interrompe suavemente qualquer expressão contextual em andamento sem resetar molas. */
  clearContextualExpression(): void {
    this.activeContextualExpr = null;
    this.contextualExprElapsedMs = 0;
  }

  /**
   * Controla diretamente o indicador Online Awareness com base em atividade REAL de internet
   * (pesquisa web ou processamento em provedor online autorizado). Nunca reage apenas ao Wi-Fi.
   */
  setOnlineActivity(active: boolean): void {
    this.onlineActive = Boolean(active);
  }

  /**
   * Integra todos os 12 estados reais do NIX Device Agent / Internet Engine à física facial
   * SEM reiniciar molas, posição ou velocidade.
   */
  setAgentState(
    nextState: OrganicFaceAgentState,
    options?: { readonly turnId?: number; readonly internetActive?: boolean },
  ): void {
    this.agentState = nextState;
    if (options?.turnId !== undefined) {
      if (this.activeTurnId !== options.turnId) {
        this.activeTurnId = options.turnId;
        this.discoveryTriggeredForTurn = false;
      }
    }

    switch (nextState) {
      case "idle":
        this.onlineActive = false;
        this.phase = "rest";
        this.phaseElapsedMs = 0;
        this.inactivity.setActivityFlags({
          listening: false,
          thinking: false,
          processing: false,
          awaitingPermission: false,
          deviceQuery: false,
          internetResearch: false,
          generating: false,
          speaking: false,
          receivingMessage: false,
        });
        break;
      case "listening":
        this.sleepPreviewPhase = null;
        this.inactivity.recordInteraction("mic");
        this.inactivity.setActivityFlags({ listening: true });
        this.beginWakeUp(true);
        this.onlineActive = Boolean(options?.internetActive);
        this.phase = "rest";
        this.phaseElapsedMs = 0;
        break;
      case "awaiting_permission":
        this.sleepPreviewPhase = null;
        this.inactivity.setActivityFlags({ awaitingPermission: true });
        this.beginWakeUp(true);
        // Regra estrita: aguardando autorização NÃO fica azul nem simula pesquisa/Thinking Mode
        this.onlineActive = false;
        this.phase = "rest";
        this.phaseElapsedMs = 0;
        break;
      case "local_thinking":
      case "device_query":
        this.sleepPreviewPhase = null;
        this.inactivity.recordInteraction("request");
        this.inactivity.setActivityFlags({
          thinking: true,
          deviceQuery: nextState === "device_query",
          awaitingPermission: false,
        });
        this.beginWakeUp(false);
        this.onlineActive = Boolean(options?.internetActive);
        if (this.config.thinkingModeEnabled) {
          this.phase = "thinking";
          this.phaseElapsedMs = 0;
        }
        break;
      case "internet_research":
      case "cloud_processing":
        this.sleepPreviewPhase = null;
        this.inactivity.recordInteraction("request");
        this.inactivity.setActivityFlags({
          thinking: true,
          internetResearch: true,
          awaitingPermission: false,
        });
        this.beginWakeUp(false);
        this.onlineActive = true;
        if (this.config.thinkingModeEnabled) {
          this.phase = "thinking";
          this.phaseElapsedMs = 0;
        }
        break;
      case "discovery":
        this.sleepPreviewPhase = null;
        this.inactivity.setActivityFlags({ generating: true, thinking: false });
        this.beginWakeUp(false);
        this.onlineActive = Boolean(options?.internetActive);
        if (this.config.discoveryEnabled && !this.discoveryTriggeredForTurn) {
          this.discoveryTriggeredForTurn = true;
          this.phase = "discovery";
          this.phaseElapsedMs = 0;
          if (this.config.physicsEnabled) {
            const boost = 28 * this.config.elasticityIntensity;
            this.leftY.velocity -= boost;
            this.rightY.velocity -= boost * 0.92;
            this.mouthOpen.velocity += 6.5 * this.config.elasticityIntensity;
          }
        } else {
          this.phase = "responding";
          this.phaseElapsedMs = 0;
        }
        break;
      case "responding":
        this.sleepPreviewPhase = null;
        this.inactivity.setActivityFlags({ generating: true, thinking: false });
        this.beginWakeUp(false);
        this.onlineActive = Boolean(options?.internetActive);
        this.phase = "responding";
        this.phaseElapsedMs = 0;
        break;
      case "speaking":
        this.sleepPreviewPhase = null;
        this.inactivity.setActivityFlags({ speaking: true });
        this.beginWakeUp(false);
        this.onlineActive = Boolean(options?.internetActive);
        this.phase = "rest";
        this.phaseElapsedMs = 0;
        break;
      case "cancelled":
      case "error":
        // Erros e cancelamentos SEMPRE encerram o azul e restauram a expressão normal
        this.onlineActive = false;
        this.activeTurnId = null;
        this.discoveryTriggeredForTurn = false;
        this.phase = "rest";
        this.phaseElapsedMs = 0;
        this.inactivity.setActivityFlags({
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
          receivingMessage: false,
        });
        break;
    }
  }

  /**
   * Estado B (usuário digitando): propositalmente NÃO altera o estado para Thinking,
   * mas conta como interação válida do usuário (acorda o NIX se estiver dormindo).
   */
  onUserTyping(): void {
    // Regra obrigatória: digitar ou abrir teclado mantém o NIX em repouso (acordado).
    this.recordUserInteraction("typing");
  }

  /** Estado C -> D: ativado exclusivamente após envio real da solicitação. */
  onRequestSent(turnId: number): void {
    this.sleepPreviewPhase = null;
    this.inactivity.recordInteraction("message_sent");
    this.inactivity.setActivityFlags({ thinking: true, processing: true });
    // Se estava dormindo, acorda suavemente e já entra em Thinking Mode 3.0 sem bloquear a mensagem
    if (this.sleepPhase !== "awake") {
      this.beginWakeUp(false);
    }
    this.activeTurnId = turnId;
    this.discoveryTriggeredForTurn = false;
    this.glanceActive = false;
    this.glanceX = 0;
    this.glanceY = 0;
    if (this.config.thinkingModeEnabled) {
      this.phase = "thinking";
      this.phaseElapsedMs = 0;
    } else {
      this.phase = "rest";
      this.phaseElapsedMs = 0;
    }
  }

  /**
   * Estado E ("Tive uma ideia!"): dispara UMA única vez por resposta quando chega o
   * primeiro trecho válido e apresentável (ignorando <think>, metadados e vazios).
   */
  onFirstPresentableChunk(turnId: number, rawChunk: string): boolean {
    if (this.activeTurnId !== turnId) return false;
    if (this.discoveryTriggeredForTurn) return false;
    const clean = extractPresentableTextChunk(rawChunk);
    if (!clean) return false;

    this.discoveryTriggeredForTurn = true;
    if (this.config.discoveryEnabled && this.phase === "thinking") {
      this.phase = "discovery";
      this.phaseElapsedMs = 0;
      // Pequeno impulso elástico positivo na descoberta (preservando posição atual)
      if (this.config.physicsEnabled) {
        const boost = 28 * this.config.elasticityIntensity;
        this.leftY.velocity -= boost;
        this.rightY.velocity -= boost * 0.92;
        this.mouthOpen.velocity += 6.5 * this.config.elasticityIntensity;
      }
      return true;
    }
    this.phase = "responding";
    this.phaseElapsedMs = 0;
    return false;
  }

  /** Estado G: resposta concluída — retorna suavemente ao repouso sem expressões aleatórias. */
  onResponseComplete(turnId: number): void {
    if (this.activeTurnId !== null && this.activeTurnId !== turnId) return;
    this.onlineActive = false;
    this.agentState = "idle";
    this.inactivity.setActivityFlags({
      thinking: false,
      processing: false,
      deviceQuery: false,
      internetResearch: false,
      generating: false,
      receivingMessage: false,
    });
    if (this.phase === "discovery" && this.phaseElapsedMs < DISCOVERY_DURATION_MS) {
      // Deixa a reação curta de descoberta finalizar naturalmente sem atrasar o texto
      return;
    }
    this.phase = "rest";
    this.phaseElapsedMs = 0;
    this.activeTurnId = null;
  }

  /** Cancelamento: interrompe pensamento e retorna suavemente ao repouso sem simular descoberta. */
  onRequestCancelled(turnId?: number): void {
    if (turnId !== undefined && this.activeTurnId !== null && this.activeTurnId !== turnId) return;
    this.onlineActive = false;
    this.agentState = "cancelled";
    this.activeTurnId = null;
    this.discoveryTriggeredForTurn = false;
    this.activeContextualExpr = null;
    this.contextualExprElapsedMs = 0;
    this.phase = "rest";
    this.phaseElapsedMs = 0;
    this.inactivity.setActivityFlags({
      listening: false,
      recording: false,
      transcribing: false,
      thinking: false,
      processing: false,
      awaitingPermission: false,
      deviceQuery: false,
      internetResearch: false,
      generating: false,
      toolRunning: false,
      receivingMessage: false,
    });
  }

  /** Erro: encerra indicador de pensamento imediatamente sem simular descoberta. */
  onRequestError(turnId?: number): void {
    if (turnId !== undefined && this.activeTurnId !== null && this.activeTurnId !== turnId) return;
    this.onlineActive = false;
    this.agentState = "error";
    this.activeTurnId = null;
    this.discoveryTriggeredForTurn = false;
    this.activeContextualExpr = null;
    this.contextualExprElapsedMs = 0;
    this.phase = "rest";
    this.phaseElapsedMs = 0;
    this.inactivity.setActivityFlags({
      listening: false,
      recording: false,
      transcribing: false,
      thinking: false,
      processing: false,
      awaitingPermission: false,
      deviceQuery: false,
      internetResearch: false,
      generating: false,
      toolRunning: false,
      receivingMessage: false,
    });
  }

  /** Sincronização real da boca com a reprodução de voz (RMS 0..1 + gancho de visema). */
  setSpeakingAudio(speaking: boolean, rmsLevel: number, viseme: NixVisemeHint = "neutral"): void {
    this.speaking = Boolean(speaking);
    this.speakingRms = this.speaking ? clamp(rmsLevel, 0, 1) : 0;
    this.visemeHint = this.speaking ? viseme : "neutral";
    this.inactivity.setActivityFlags({ speaking: this.speaking });
    if (this.speaking && this.sleepPhase !== "awake") {
      this.sleepPreviewPhase = null;
      this.beginWakeUp(false);
    }
  }

  /**
   * Aciona um efeito visual discreto (`sweat_drop` para erros/constrangimento ou `sparkles` para comemorações/ideias).
   */
  setVisualFx(fx: OrganicFaceVisualFx | null, durationSec = 2.6): void {
    if (fx !== "sweat_drop" && fx !== "sparkles") {
      this.activeFx = null;
      this.fxRemainingSec = 0;
      return;
    }
    this.activeFx = fx;
    this.fxRemainingSec = clamp(durationSec, 0.4, 12);
  }

  /**
   * Força expressão sonolenta/sono durante o Modo Noturno OLED no Smart Display (Modo Dock),
   * cedendo automaticamente quando o usuário interage ou o NIX começa a falar.
   */
  setForcedNightSleep(sleep: boolean): void {
    const next = Boolean(sleep);
    if (this.forcedNightSleep === next) return;
    this.forcedNightSleep = next;
    if (!next && this.sleepPhase === "sleeping" && !this.sleepPreviewPhase) {
      this.beginWakeUp(true);
    }
  }

  /**
   * Sincronização direta com o VoicePackManager (envelope lipSync a cada 40 ms + expressão/fx do clipe).
   */
  setExternalLipSync(
    active: boolean,
    amplitude01: number,
    expressionHint?: string | null,
    fx?: OrganicFaceVisualFx | null,
  ): void {
    this.setSpeakingAudio(active, active ? clamp(amplitude01, 0, 1) : 0, "neutral");
    if (active) {
      if (fx === "sweat_drop" || fx === "sparkles") {
        this.setVisualFx(fx, 3.0);
      }
      if (expressionHint === "thinking" && this.config.thinkingModeEnabled) {
        this.phase = "thinking";
        this.phaseElapsedMs = 0;
      } else if (expressionHint === "surprised") {
        this.applyContextualExpression({
          type: "surprised",
          intensity: 0.72,
          durationMs: 1400,
          role: "expressive",
          mirrorFlip: false,
          tiltJitterDeg: 0,
          source: "clause_analyzer",
        });
      } else if (expressionHint === "happy" || expressionHint === "laughing") {
        this.applyContextualExpression({
          type: expressionHint === "laughing" ? "amused" : "enthusiastic",
          intensity: 0.68,
          durationMs: 1500,
          role: "expressive",
          mirrorFlip: false,
          tiltJitterDeg: 0,
          source: "clause_analyzer",
        });
      } else if (expressionHint === "shy") {
        this.applyContextualExpression({
          type: "playful_embarrassed",
          intensity: 0.65,
          durationMs: 1500,
          role: "expressive",
          mirrorFlip: false,
          tiltJitterDeg: 0,
          source: "clause_analyzer",
        });
      } else if (expressionHint === "wink") {
        this.playKawaii("cool", false);
      }
    } else if (this.fxRemainingSec > 0.55) {
      this.fxRemainingSec = 0.55;
    }
  }

  /**
   * Define o deslocamento e a escala adaptativos do conjunto facial inteiro (ex.: Compact Side Chat).
   * Preserva todas as animações em andamento (piscadas, Thinking Mode 3.0, descoberta, fala)
   * e aplica inércia/follow-through suave sem reinicializar o estado facial.
   */
  setStageTarget(offsetX: number, offsetY: number, scale = 1.0): void {
    const nextX = Number.isFinite(offsetX) ? clamp(offsetX, -320, 320) : 0;
    const nextY = Number.isFinite(offsetY) ? clamp(offsetY, -320, 320) : 0;
    const nextScale = Number.isFinite(scale) ? clamp(scale, 0.65, 1.15) : 1.0;
    const deltaX = nextX - this.stageX.target;
    this.stageX.target = nextX;
    this.stageY.target = nextY;
    this.stageScaleCh.target = nextScale;
    // Follow-through orgânico muito discreto nos olhos ao iniciar o deslocamento lateral
    if (this.config.physicsEnabled && Math.abs(deltaX) > 12) {
      const nudge = clamp(deltaX * 0.22 * this.config.jiggleIntensity, -26, 26);
      this.leftX.velocity += nudge;
      this.rightX.velocity += nudge * 0.88;
      this.mouthX.velocity += nudge * 0.45;
    }
  }

  /** Reação elástica curta ao toque direto do usuário (nunca disparada automaticamente). */
  triggerTouchReaction(side: -1 | 0 | 1 = 0): void {
    const wasAsleep =
      this.sleepPhase === "drowsy" ||
      this.sleepPhase === "falling_asleep" ||
      this.sleepPhase === "sleeping";
    this.recordUserInteraction("face_touch");
    if (wasAsleep) {
      // Ao acordar por toque, prioriza a sequência suave de despertar (sem sorriso obrigatório)
      return;
    }
    this.touchSide = side;
    this.touchImpulseRemainingSec = 0.42;
    if (this.config.physicsEnabled) {
      const k = 32 * this.config.elasticityIntensity;
      this.leftY.velocity -= k;
      this.rightY.velocity -= k * 0.92;
      this.leftX.velocity += side * 18 * this.config.jiggleIntensity;
      this.rightX.velocity += side * 16 * this.config.jiggleIntensity;
    }
  }

  /** Dispara uma piscada manual (usado em prévias e testes). */
  triggerBlinkNow(): void {
    this.blinkPhase = "closing";
    this.blinkTimerSec = 0;
  }

  /** Dispara um olhar lateral suave (usado em prévias e testes). */
  triggerGlanceNow(direction: -1 | 1 = 1): void {
    if (this.phase !== "rest") return;
    this.glanceActive = true;
    this.glanceX = direction * 15 * this.config.idleMotionIntensity;
    this.glanceY = (this.nextRand() - 0.5) * 3.5 * this.config.idleMotionIntensity;
    this.glanceRemainingSec = 1.45;
  }

  /** Avança a simulação em `dtSec` segundos e retorna o frame reutilizável pronto para o Canvas. */
  step(dtSec: number): OrganicFaceFrame {
    const dt = clamp(dtSec, 0, 0.05);
    this.clockSec += dt;
    this.phaseElapsedMs += dt * 1000;
    this.sleepPhaseElapsedSec += dt;

    // Transição automática do estado curto de descoberta (~740 ms) para responding/rest
    if (this.phase === "discovery" && this.phaseElapsedMs >= DISCOVERY_DURATION_MS) {
      this.phase = this.activeTurnId !== null ? "responding" : "rest";
      this.phaseElapsedMs = 0;
    }

    // 0. Máquina de estados do NIX Organic Sleeping Mode 1.0 (prioridade inferior a atividades reais)
    const realActivityBusy =
      this.phase !== "rest" || this.speaking || this.inactivity.isBlockedByActivity();
    let sleepSubProgress = 0;

    if (realActivityBusy) {
      this.sleepPreviewPhase = null;
      if (this.sleepPhase !== "awake") {
        // Interrompe sono suavemente sem reiniciar molas nem atrasar Thinking Mode 3.0 / Online Awareness
        this.sleepPhase = "awake";
        this.sleepPhaseElapsedSec = 0;
      }
    } else if (this.sleepPreviewPhase !== null) {
      if (this.sleepPhase !== this.sleepPreviewPhase) {
        this.sleepPhase = this.sleepPreviewPhase;
        this.sleepPhaseElapsedSec = 0;
      }
      if (this.sleepPhase === "drowsy") {
        this.sleepPreviewProgress01 = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(this.sleepPhaseElapsedSec * 0.65));
      } else if (this.sleepPhase === "falling_asleep") {
        this.sleepPreviewProgress01 = clamp(this.sleepPhaseElapsedSec / 4.2, 0, 1);
      } else if (this.sleepPhase === "sleeping") {
        this.sleepPreviewProgress01 = 1;
      } else {
        this.sleepPreviewProgress01 = 0;
      }
      sleepSubProgress = this.sleepPreviewProgress01;
    } else if (this.forcedNightSleep) {
      if (this.sleepPhase !== "sleeping") {
        this.sleepPhase = "sleeping";
        this.sleepPhaseElapsedSec = 0;
      }
      sleepSubProgress = 1;
    } else if (this.sleepPhase === "waking_up") {
      const wakeDurSec = WAKE_UP_DURATION_MS / 1000;
      sleepSubProgress = clamp(this.sleepPhaseElapsedSec / wakeDurSec, 0, 1);
      if (sleepSubProgress >= 1) {
        this.sleepPhase = "awake";
        this.sleepPhaseElapsedSec = 0;
        sleepSubProgress = 0;
      }
    } else {
      const evalRes = this.inactivity.evaluate({
        sleepModeEnabled: this.config.sleepModeEnabled,
        sleepAfterMinutes: this.config.sleepAfterMinutes,
        drowsyPhaseEnabled: this.config.sleepDrowsyEnabled,
      });
      if (evalRes.targetPhase !== this.sleepPhase) {
        this.sleepPhase = evalRes.targetPhase;
        this.sleepPhaseElapsedSec = 0;
      }
      sleepSubProgress = evalRes.phaseProgress01;
    }

    const sleepingDeep = this.sleepPhase === "sleeping";
    const drowsyOrFalling = this.sleepPhase === "drowsy" || this.sleepPhase === "falling_asleep";

    // 1. Atualização de piscadas naturais (pausadas durante sono profundo; mais lentas em sonolência)
    let blinkCompress = 0; // 0 = aberto, 1 = fechado
    const blinksAllowed =
      this.config.naturalBlinks &&
      !sleepingDeep &&
      !(this.sleepPhase === "falling_asleep" && sleepSubProgress > 0.42);
    if (blinksAllowed) {
      const slowFactor = this.sleepPhase === "drowsy"
        ? 1.9 + sleepSubProgress * 0.7
        : this.sleepPhase === "falling_asleep"
          ? 2.4
          : this.sleepPhase === "waking_up"
            ? 1.75
            : 1.0;

      // Piscada lenta opcional de despertar no meio da sequência Waking Up
      if (
        this.sleepPhase === "waking_up" &&
        !this.sleepWakeBlinkDone &&
        sleepSubProgress >= 0.48 &&
        sleepSubProgress <= 0.62 &&
        this.blinkPhase === "idle"
      ) {
        this.sleepWakeBlinkDone = true;
        this.blinkPhase = "closing";
        this.blinkTimerSec = 0;
      }

      if (this.blinkPhase === "idle") {
        this.nextBlinkInSec -= dt;
        if (this.nextBlinkInSec <= 0) {
          this.blinkPhase = "closing";
          this.blinkTimerSec = 0;
        }
      } else if (this.blinkPhase === "closing") {
        this.blinkTimerSec += dt;
        const closeDur = 0.085 * slowFactor;
        const u = clamp(this.blinkTimerSec / closeDur, 0, 1);
        blinkCompress = u * u;
        if (u >= 1) {
          this.blinkPhase = "closed";
          this.blinkTimerSec = 0;
        }
      } else if (this.blinkPhase === "closed") {
        this.blinkTimerSec += dt;
        blinkCompress = 1;
        const holdDur = 0.042 * (slowFactor > 1.2 ? slowFactor * 1.35 : 1.0);
        if (this.blinkTimerSec >= holdDur) {
          this.blinkPhase = "opening";
          this.blinkTimerSec = 0;
        }
      } else {
        this.blinkTimerSec += dt;
        const openDur = 0.145 * slowFactor;
        const u = clamp(this.blinkTimerSec / openDur, 0, 1);
        blinkCompress = (1 - u) * (1 - u);
        if (u >= 1) {
          this.blinkPhase = "idle";
          if (this.pendingDoubleBlink && !drowsyOrFalling) {
            this.pendingDoubleBlink = false;
            this.nextBlinkInSec = 0.16;
          } else {
            this.pendingDoubleBlink = !drowsyOrFalling && this.nextRand() < 0.14;
            this.nextBlinkInSec = this.sampleNextBlinkInterval() * (drowsyOrFalling ? 1.25 : 1.0);
          }
        }
      }
    } else {
      this.blinkPhase = "idle";
      blinkCompress = 0;
    }

    // 2. Olhar ocasional em repouso (desativado durante fases de sono/despertar)
    if (
      this.phase === "rest" &&
      this.sleepPhase === "awake" &&
      !this.speaking &&
      this.config.idleGlanceFrequency !== "off"
    ) {
      if (this.glanceActive) {
        this.glanceRemainingSec -= dt;
        if (this.glanceRemainingSec <= 0) {
          this.glanceActive = false;
          this.glanceX = 0;
          this.glanceY = 0;
          this.nextGlanceInSec = this.sampleNextGlanceInterval();
        }
      } else {
        this.nextGlanceInSec -= dt;
        if (this.nextGlanceInSec <= 0) {
          const dir = this.nextRand() < 0.5 ? -1 : 1;
          this.glanceActive = true;
          this.glanceX = dir * (11 + this.nextRand() * 6) * this.config.idleMotionIntensity;
          this.glanceY = (this.nextRand() - 0.5) * 4 * this.config.idleMotionIntensity;
          this.glanceRemainingSec = 1.15 + this.nextRand() * 0.75;
        }
      }
    } else {
      this.glanceActive = false;
      this.glanceX = 0;
      this.glanceY = 0;
    }

    if (this.touchImpulseRemainingSec > 0) {
      this.touchImpulseRemainingSec = Math.max(0, this.touchImpulseRemainingSec - dt);
    }

    // 3. Alvos dos elementos faciais conforme o estado real
    let targetLeftX = 0;
    let targetLeftY = 0;
    let targetLeftSx = 1.0;
    let targetLeftSy = 1.0;
    let targetLeftTilt = 0;

    let targetRightX = 0;
    let targetRightY = 0;
    let targetRightSx = 1.0;
    let targetRightSy = 1.0;
    let targetRightTilt = 0;

    let targetMouthX = 0;
    let targetMouthY = 0;
    let targetMouthW = 1.0;
    let targetMouthOpen = 0.0;
    let targetMouthCurve = 0.08; // linha quase neutra e discreta em repouso
    let targetMouthAsym = 0.0;
    let targetMouthTilt = 0.0;

    let targetTongueOut = 0.0;
    let targetTongueSwayX = 0.0;
    let targetTongueSwayY = 0.0;
    let targetTongueTilt = 0.0;
    let targetDotsAlpha = 0.0;

    // 3 pontinhos animados (ondas sequenciais suaves durante Thinking Mode 3.0)
    const dotWaveFreq = 3.2;
    let activeDotXBias = 0;
    for (let i = 0; i < 3; i++) {
      const wave = Math.sin(this.clockSec * dotWaveFreq - i * 0.85);
      const pulse = 0.5 + 0.5 * wave; // 0..1
      const dot = this.frame.dots[i];
      dot.offsetY = -pulse * 4.2;
      dot.scale = 0.82 + pulse * 0.34;
      dot.opacity = 0.38 + pulse * 0.62;
      activeDotXBias += (i - 1) * pulse;
    }

    if (this.phase === "thinking") {
      // NIX Thinking Mode 3.0: concentrado olhando para os 3 pontinhos, olho levemente comprimido,
      // boca levemente assimétrica e linguinha delicada para fora no canto da boca.
      const trackX = clamp(activeDotXBias * 5.2, -7.5, 7.5);
      const subtleHeadSway = Math.sin(this.clockSec * 1.15) * 1.6;
      targetLeftX = trackX + subtleHeadSway;
      targetRightX = trackX + subtleHeadSway * 0.92;
      targetLeftY = 8.5 + Math.sin(this.clockSec * 1.6) * 1.0;
      targetRightY = 9.2 + Math.cos(this.clockSec * 1.5) * 1.0;
      // Um dos olhos (direito) levemente mais comprimido, concentração natural
      targetLeftSy = 0.94;
      targetRightSy = 0.82;
      targetLeftSx = 1.02;
      targetRightSx = 1.04;
      targetLeftTilt = -2.4 + Math.sin(this.clockSec * 0.9) * 0.8;
      targetRightTilt = 3.2 + Math.cos(this.clockSec * 0.95) * 0.8;

      targetMouthX = 3.2 + trackX * 0.25;
      targetMouthY = 2.0;
      targetMouthW = 0.88;
      targetMouthOpen = 0.06;
      targetMouthCurve = -0.06;
      targetMouthAsym = 0.42;
      targetMouthTilt = -2.8;

      if (this.config.showThinkingTongue && !this.speaking) {
        targetTongueOut = 1.0;
        targetTongueSwayX = Math.sin(this.clockSec * 2.1) * 1.2;
        targetTongueSwayY = Math.cos(this.clockSec * 1.8) * 0.8;
        targetTongueTilt = 8.5 + Math.sin(this.clockSec * 1.9) * 2.0;
      }
      targetDotsAlpha = this.config.showThinkingDots ? 1.0 : 0.0;
    } else if (this.phase === "discovery") {
      // Estado E — "Tive uma ideia!": olhos sobem ligeiramente e se alongam um pouco,
      // linguinha recolhe, pontinhos desaparecem e boca assume um pequeno formato de O.
      targetLeftY = -10.5;
      targetRightY = -10.5;
      targetLeftSx = 0.96;
      targetRightSx = 0.96;
      targetLeftSy = 1.09;
      targetRightSy = 1.09;
      targetLeftTilt = -1.6;
      targetRightTilt = 1.6;

      targetMouthX = 0;
      targetMouthY = -2.5;
      targetMouthW = 0.72;
      targetMouthOpen = 0.88; // pequeno formato de O simpático
      targetMouthCurve = 0.25;
      targetMouthAsym = 0.0;
      targetMouthTilt = 0.0;

      targetTongueOut = 0.0;
      targetDotsAlpha = 0.0;
    } else {
      // Estado A / B / F / G — Repouso tranquilo ou resposta progressiva
      targetLeftX = this.glanceX;
      targetRightX = this.glanceX;
      targetLeftY = this.glanceY;
      targetRightY = this.glanceY;
      if (this.touchImpulseRemainingSec > 0) {
        targetLeftY -= 4.0;
        targetRightY -= 4.0;
        targetLeftSy = 1.05;
        targetRightSy = 1.05;
        targetMouthCurve = 0.26;
        targetLeftX += this.touchSide * 4.5;
        targetRightX += this.touchSide * 4.5;
      }
      // Boca acompanha discretamente o olhar como parte do mesmo rosto
      targetMouthX = targetLeftX * 0.42;
      targetMouthY = targetLeftY * 0.35;
      targetTongueOut = 0.0;
      targetDotsAlpha = 0.0;

      // 3B. Estados orgânicos do NIX Sleeping Mode 1.0 (somente em repouso, nunca disputando com Thinking/Fala)
      if (this.sleepPhase === "drowsy") {
        // Fase 2 — Sonolento: compressão vertical suave, leve assimetria natural, leve descida e
        // ocasionais micro-cochilos ("lutando contra o sono" quase fechando e reabrindo lentamente).
        const p = sleepSubProgress;
        const nodCycle = (this.sleepPhaseElapsedSec % 6.4) / 6.4; // ~6.4s por tentativa de manter-se acordado
        let nodDroop = 0;
        if (nodCycle > 0.48 && nodCycle < 0.84) {
          const u = (nodCycle - 0.48) / 0.36;
          // Fecha quase totalmente (~0.55) e depois reabre suavemente
          nodDroop = Math.sin(u * Math.PI) * (0.48 + 0.12 * p);
        }
        const baseEyeSy = clamp(0.84 - p * 0.16 - nodDroop, 0.22, 0.92);
        targetLeftSy = baseEyeSy;
        targetRightSy = clamp(baseEyeSy - 0.045, 0.20, 0.90); // leve assimetria natural entre os olhos
        targetLeftSx = 1.0 + (1 - baseEyeSy) * 0.04;
        targetRightSx = 1.0 + (1 - targetRightSy) * 0.045;
        targetLeftY = 4.2 + p * 3.8 + nodDroop * 5.2;
        targetRightY = 4.8 + p * 4.0 + nodDroop * 5.4;
        targetLeftTilt = 0.9 + nodDroop * 1.4;
        targetRightTilt = 1.6 + nodDroop * 1.7;
        targetMouthY = 2.0 + p * 1.8 + nodDroop * 1.8;
        targetMouthW = 0.985;
        targetMouthOpen = 0.0;
        targetMouthCurve = 0.04;
      } else if (this.sleepPhase === "falling_asleep") {
        // Fase 3 — Adormecendo: fechamento progressivo dos retângulos arredondados existentes
        // com pequenas tentativas decrescentes de reabrir, inclinação suave e boca relaxada.
        const p = sleepSubProgress;
        const reopenWave =
          p < 0.78
            ? Math.max(0, Math.sin(this.sleepPhaseElapsedSec * 1.75)) * (1 - p / 0.78) * 0.22
            : 0;
        const closeSy = clamp(0.66 - p * 0.56 + reopenWave, 0.105, 0.76);
        targetLeftSy = closeSy;
        targetRightSy = clamp(closeSy - 0.025 * (1 - p), 0.105, 0.74);
        targetLeftSx = 1.02 + p * 0.02;
        targetRightSx = 1.02 + p * 0.02;
        targetLeftY = 8.0 + p * 4.6 - reopenWave * 4.0;
        targetRightY = 8.6 + p * 4.6 - reopenWave * 3.6;
        targetLeftTilt = 1.5 + p * 1.1;
        targetRightTilt = 2.0 + p * 1.2;
        targetMouthX = p * 0.6;
        targetMouthY = 3.8 + p * 2.2;
        targetMouthW = 0.975;
        targetMouthOpen = 0.0;
        targetMouthCurve = 0.01;
      } else if (this.sleepPhase === "sleeping") {
        // Fase 4 — Dormindo: olhos fechados em duas linhas horizontais arredondadas (mesma geometria),
        // micro-movimento sincronizado com a respiração e pílula bucal preparada para respirar suavemente.
        const breathInt = this.config.sleepBreathingEnabled ? this.config.sleepBreathIntensity : 0;
        const b = this.sleepBreathLevel * breathInt;
        targetLeftSy = 0.105 + b * 0.012;
        targetRightSy = 0.105 + b * 0.012;
        targetLeftSx = 1.035 + b * 0.012;
        targetRightSx = 1.035 + b * 0.012;
        targetLeftY = 12.2 - b * 1.45;
        targetRightY = 12.6 - b * 1.45;
        targetLeftTilt = 1.9;
        targetRightTilt = 2.3;
        targetMouthX = 0.4;
        targetMouthY = 5.4 - b * 0.85;
        targetMouthW = 1.0;
        targetMouthOpen = 0.0;
        targetMouthCurve = 0.0;
      } else if (this.sleepPhase === "waking_up") {
        // Fase 5 — Despertando (~920 ms): olhos abrem suavemente com leve impulso elástico,
        // boca retorna exatamente à pílula horizontal original (sem sorriso obrigatório).
        const u = sleepSubProgress;
        const openEase = u * u * (3 - 2 * u);
        const liftPulse = Math.sin(clamp(u * 1.25, 0, 1) * Math.PI) * 4.2;
        targetLeftSy = clamp(0.18 + openEase * 0.84, 0.18, 1.03);
        targetRightSy = clamp(0.16 + openEase * 0.86, 0.16, 1.03);
        targetLeftSx = 1.03 - openEase * 0.03;
        targetRightSx = 1.03 - openEase * 0.03;
        targetLeftY = 10.0 * (1 - openEase) - liftPulse;
        targetRightY = 10.4 * (1 - openEase) - liftPulse * 0.96;
        targetLeftTilt = 1.8 * (1 - openEase);
        targetRightTilt = 2.1 * (1 - openEase);
        targetMouthX = 0;
        targetMouthY = 4.2 * (1 - openEase) - liftPulse * 0.25;
        targetMouthW = 1.0;
        targetMouthOpen = 0.0;
        targetMouthCurve = 0.08 * openEase;
      }
    }

    // 3C. Atualização suave da respiração orgânica e das 3 letras Zzz flutuantes (zero alocações)
    const cycleSec = DEFAULT_SLEEP_BREATH_CYCLE_SEC / clamp(this.config.sleepBreathSpeed, 0.6, 1.5);
    if (this.sleepPhase === "sleeping" && this.config.sleepBreathingEnabled) {
      this.sleepBreathClockSec += dt;
      const rawBreath = evaluateOrganicBreathWave(this.sleepBreathClockSec / cycleSec);
      const breathRate = 1 - Math.exp(-dt * 6.5);
      this.sleepBreathLevel += (rawBreath - this.sleepBreathLevel) * breathRate;
    } else {
      // Decai suavemente ao acordar ou quando respiração está desativada
      const decayRate = 1 - Math.exp(-dt * 8.5);
      this.sleepBreathLevel += (0 - this.sleepBreathLevel) * decayRate;
      if (this.sleepBreathLevel < 0.002) {
        this.sleepBreathLevel = 0;
        if (this.sleepPhase === "awake") this.sleepBreathClockSec = 0;
      }
    }

    const wantZzz = this.sleepPhase === "sleeping" && this.config.sleepShowZzz;
    const zzzRate = wantZzz ? 2.4 : 4.2; // entra suave em ~420ms, some suave em ~240ms ao acordar
    if (wantZzz) {
      this.sleepZzzMasterAlpha = Math.min(1, this.sleepZzzMasterAlpha + dt * zzzRate);
    } else {
      this.sleepZzzMasterAlpha = Math.max(0, this.sleepZzzMasterAlpha - dt * zzzRate);
    }
    if (this.sleepZzzMasterAlpha > 0.002) {
      this.sleepZzzClockSec += dt;
      const zzzInt = clamp(this.config.sleepZzzIntensity, 0.3, 1.5);
      const zzzCycleSec = 3.9;
      for (let i = 0; i < 3; i++) {
        const p = ((this.sleepZzzClockSec / zzzCycleSec) + i / 3) % 1;
        // Fade-in inicial (0..0.18) e fade-out suave (0.68..1.0)
        const fadeIn = p < 0.18 ? p / 0.18 : 1;
        const fadeOut = p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 1;
        const easeOut = 1 - (1 - p) * (1 - p);
        const particle = this.frame.zzz[i];
        particle.opacity = clamp(fadeIn * fadeOut, 0, 1);
        particle.xOffset = (p * 42 + Math.sin(p * Math.PI * 2.1 + i * 1.4) * 6.5 * zzzInt);
        particle.yOffset = -(easeOut * 66 * (0.85 + 0.15 * zzzInt));
        particle.scale = 0.58 + p * 0.68; // z menor -> Z médio -> Z maior
        particle.rotationDeg = Math.sin(p * Math.PI * 1.8 + i * 0.9) * 11 * zzzInt - 4;
        particle.letter = i === 0 && p < 0.45 ? "z" : "Z";
      }
    } else {
      for (let i = 0; i < 3; i++) {
        this.frame.zzz[i].opacity = 0;
      }
    }

    // 3D. Composição de Expressões Contextuais (NIX Contextual Expression Engine 1.0)
    // Nunca substitui Sleeping Mode, Thinking Mode 3.0 (linguinha/pontinhos) nem Discovery,
    // e jamais disputa o controle da boca com o RMS real de áudio (Etapa 4 abaixo).
    if (this.activeContextualExpr && this.sleepPhase === "awake") {
      this.contextualExprElapsedMs += dt * 1000;
      const cmd = this.activeContextualExpr;
      const totalMs = Math.max(450, cmd.durationMs);
      if (this.contextualExprElapsedMs >= totalMs) {
        this.activeContextualExpr = null;
        this.contextualExprElapsedMs = 0;
      } else {
        const attackMs = Math.min(150, totalMs * 0.2);
        const releaseMs = Math.min(280, totalMs * 0.3);
        let env = 1.0;
        if (this.contextualExprElapsedMs < attackMs) {
          const u = this.contextualExprElapsedMs / attackMs;
          env = u * u * (3 - 2 * u);
        } else if (this.contextualExprElapsedMs > totalMs - releaseMs) {
          const u = (totalMs - this.contextualExprElapsedMs) / releaseMs;
          env = clamp(u * u * (3 - 2 * u), 0, 1);
        }

        // Prioridade de canais operacionais:
        // - Discovery domina durante seu pop curto (~740ms)
        // - Thinking Mode 3.0 permite apenas reação receptiva sutil nos olhos (jamais toca linguinha/pontinhos)
        const opGain =
          this.phase === "discovery"
            ? 0.0
            : this.phase === "thinking"
              ? cmd.role === "receptive"
                ? 0.34
                : 0.0
              : 1.0;

        const targetW = env * clamp(cmd.intensity, 0.15, 1.0) * opGain;
        const blendRate = 1 - Math.exp(-dt * 18);
        this.contextualExprWeight += (targetW - this.contextualExprWeight) * blendRate;

        if (this.contextualExprWeight > 0.005) {
          const spec = CONTEXTUAL_EXPRESSION_CATALOG[cmd.type];
          const w = this.contextualExprWeight;
          const flip = cmd.mirrorFlip ? -1 : 1;
          const lSrc = cmd.mirrorFlip ? spec.rightEye : spec.leftEye;
          const rSrc = cmd.mirrorFlip ? spec.leftEye : spec.rightEye;

          const jiggleY =
            spec.jiggleFreqHz > 0
              ? Math.sin((this.contextualExprElapsedMs / 1000) * Math.PI * 2 * spec.jiggleFreqHz) *
                spec.jiggleAmpY *
                w *
                this.config.jiggleIntensity
              : 0;
          const jiggleX =
            spec.jiggleFreqHz > 0
              ? Math.cos((this.contextualExprElapsedMs / 1000) * Math.PI * 2 * spec.jiggleFreqHz * 0.7) *
                spec.jiggleAmpX *
                w *
                flip *
                this.config.jiggleIntensity
              : 0;

          targetLeftX += (lSrc.dx * flip) * w + jiggleX;
          targetLeftY += lSrc.dy * w + jiggleY;
          targetLeftSx = clamp(targetLeftSx + lSrc.scaleX * w, 0.88, 1.12);
          targetLeftSy = clamp(targetLeftSy + lSrc.scaleY * w, 0.56, 1.16);
          targetLeftTilt += (lSrc.tiltDeg * flip + cmd.tiltJitterDeg) * w;

          targetRightX += (rSrc.dx * flip) * w + jiggleX * 0.92;
          targetRightY += rSrc.dy * w + jiggleY * 0.94;
          targetRightSx = clamp(targetRightSx + rSrc.scaleX * w, 0.88, 1.12);
          targetRightSy = clamp(targetRightSy + rSrc.scaleY * w, 0.56, 1.16);
          targetRightTilt += (rSrc.tiltDeg * flip + cmd.tiltJitterDeg) * w;

          // Boca: aplica deformação sutil na pílula SOMENTE quando não está em Thinking nem em fala real
          if (this.phase !== "thinking" && !this.speaking) {
            targetMouthX += (spec.mouth.dx * flip) * w + jiggleX * 0.35;
            targetMouthY += spec.mouth.dy * w + jiggleY * 0.4;
            targetMouthW = clamp(targetMouthW + spec.mouth.widthDelta * w, 0.72, 1.24);
            targetMouthOpen = clamp(targetMouthOpen + spec.mouth.openDelta * w, 0, 0.52);
            targetMouthCurve += spec.mouth.curveDelta * w;
            targetMouthAsym += (spec.mouth.asymDelta * flip) * w;
            targetMouthTilt += (spec.mouth.tiltDeg * flip) * w;
          }
        }
      }
    } else if (this.contextualExprWeight > 0.001) {
      this.contextualExprWeight *= Math.exp(-dt * 14);
      if (this.contextualExprWeight < 0.002) this.contextualExprWeight = 0;
    }

    // 4. Boca sincronizada com a voz real (RMS) — sempre recolhe a língua durante a fala
    const rmsTarget = this.speaking && this.config.voiceMouthSyncEnabled ? this.speakingRms : 0;
    const rmsSmoothRate = rmsTarget > this.smoothedRms ? 26 : 16;
    this.smoothedRms += (rmsTarget - this.smoothedRms) * (1 - Math.exp(-dt * rmsSmoothRate));
    if (this.speaking && this.config.voiceMouthSyncEnabled && this.phase !== "discovery") {
      const level = clamp(this.smoothedRms, 0, 1);
      // Modulação silábica orgânica proporcional ao RMS real (zero movimento quando RMS = 0)
      const speechPulse = level > 0.02 ? 0.85 + 0.15 * Math.sin(this.clockSec * 19.0) : 0;
      const openAmt = clamp(level * 1.15 * speechPulse, 0, 0.95);
      const visemeWidthMod = this.visemeHint === "oo" || this.visemeHint === "oh" ? 0.76
        : this.visemeHint === "ee" ? 1.16 : 1.0;
      targetMouthOpen = openAmt;
      targetMouthW = (0.94 + level * 0.20) * visemeWidthMod;
      targetMouthCurve = 0.14 + level * 0.18;
      targetMouthAsym = 0;
      targetMouthTilt = 0;
      targetTongueOut = 0; // regra obrigatória: língua nunca fica para fora durante a fala
    }

    // 5. Aplica compressão vertical da piscada nos alvos dos olhos (arredondados e suaves)
    if (blinkCompress > 0.001) {
      const openFactor = Math.max(0.09, 1 - blinkCompress * 0.91);
      targetLeftSy *= openFactor;
      targetRightSy *= openFactor;
      // Leve squash horizontal contido (<= 6%) durante a piscada
      const blinkStretchX = 1 + blinkCompress * 0.055;
      targetLeftSx *= blinkStretchX;
      targetRightSx *= blinkStretchX;
    }

    // 6. Integração das molas com parâmetros diferenciados por elemento (seção 2.4)
    const elast = this.config.elasticityIntensity;
    const dampScale = clamp(1.18 - (elast - 1.0) * 0.42, 0.72, 1.45);
    const stiffScale = clamp(0.85 + elast * 0.15, 0.75, 1.25);

    const ls = SPRING_PRESETS.leftEye.stiffness * stiffScale;
    const ld = SPRING_PRESETS.leftEye.damping * dampScale;
    const rs = SPRING_PRESETS.rightEye.stiffness * stiffScale;
    const rd = SPRING_PRESETS.rightEye.damping * dampScale;
    const ms = SPRING_PRESETS.mouth.stiffness * stiffScale;
    const md = SPRING_PRESETS.mouth.damping * dampScale;
    const ts = SPRING_PRESETS.tongue.stiffness * stiffScale;
    const td = SPRING_PRESETS.tongue.damping * dampScale;

    const phys = this.config.physicsEnabled;

    this.leftX.target = targetLeftX;
    this.leftY.target = targetLeftY;
    this.leftScaleX.target = targetLeftSx;
    this.leftScaleY.target = targetLeftSy;
    this.leftTilt.target = targetLeftTilt;

    this.rightX.target = targetRightX;
    this.rightY.target = targetRightY;
    this.rightScaleX.target = targetRightSx;
    this.rightScaleY.target = targetRightSy;
    this.rightTilt.target = targetRightTilt;

    this.mouthX.target = targetMouthX;
    this.mouthY.target = targetMouthY;
    this.mouthWidth.target = targetMouthW;
    this.mouthOpen.target = targetMouthOpen;
    this.mouthCurve.target = targetMouthCurve;
    this.mouthAsym.target = targetMouthAsym;
    this.mouthTilt.target = targetMouthTilt;

    this.tongueOut.target = targetTongueOut;
    this.tongueSwayX.target = targetTongueSwayX;
    this.tongueSwayY.target = targetTongueSwayY;
    this.tongueTilt.target = targetTongueTilt;

    this.dotsAlpha.target = targetDotsAlpha;

    const blinkStiffBoost = this.blinkPhase !== "idle" ? 2.6 : 1.0;
    const blinkDampBoost = this.blinkPhase === "closing" || this.blinkPhase === "closed" ? 1.55 : 1.0;
    // Molas ligeiramente mais lentas e tranquilas durante sono/sonolência (física orgânica sem rigidez)
    const sleepStiffFactor =
      this.sleepPhase === "drowsy"
        ? 0.68
        : this.sleepPhase === "falling_asleep"
          ? 0.55
          : this.sleepPhase === "sleeping"
            ? 0.48
            : this.sleepPhase === "waking_up"
              ? 0.78
              : 1.0;
    const sleepDampFactor =
      this.sleepPhase === "sleeping" || this.sleepPhase === "falling_asleep" ? 1.18 : 1.0;

    stepSpringChannel(this.leftX, ls * sleepStiffFactor, ld * sleepDampFactor, dt, phys);
    stepSpringChannel(this.leftY, ls * sleepStiffFactor, ld * sleepDampFactor, dt, phys);
    stepSpringChannel(this.leftScaleX, ls * 1.15 * sleepStiffFactor, ld * 1.05 * sleepDampFactor, dt, phys);
    stepSpringChannel(this.leftScaleY, ls * 1.45 * blinkStiffBoost * sleepStiffFactor, ld * 1.05 * blinkDampBoost * sleepDampFactor, dt, phys);
    stepSpringChannel(this.leftTilt, ls * 0.9 * sleepStiffFactor, ld * sleepDampFactor, dt, phys);

    stepSpringChannel(this.rightX, rs * sleepStiffFactor, rd * sleepDampFactor, dt, phys);
    stepSpringChannel(this.rightY, rs * sleepStiffFactor, rd * sleepDampFactor, dt, phys);
    stepSpringChannel(this.rightScaleX, rs * 1.15 * sleepStiffFactor, rd * 1.05 * sleepDampFactor, dt, phys);
    stepSpringChannel(this.rightScaleY, rs * 1.45 * blinkStiffBoost * sleepStiffFactor, rd * 1.05 * blinkDampBoost * sleepDampFactor, dt, phys);
    stepSpringChannel(this.rightTilt, rs * 0.9 * sleepStiffFactor, rd * sleepDampFactor, dt, phys);

    stepSpringChannel(this.mouthX, ms, md, dt, phys);
    stepSpringChannel(this.mouthY, ms, md, dt, phys);
    stepSpringChannel(this.mouthWidth, ms * 1.1, md * 1.05, dt, phys);
    stepSpringChannel(this.mouthOpen, ms * 1.4, md * 1.1, dt, phys);
    stepSpringChannel(this.mouthCurve, ms, md, dt, phys);
    stepSpringChannel(this.mouthAsym, ms, md, dt, phys);
    stepSpringChannel(this.mouthTilt, ms, md, dt, phys);

    stepSpringChannel(this.tongueOut, ts, td, dt, phys);
    stepSpringChannel(this.tongueSwayX, ts * 0.85, td * 0.85, dt, phys);
    stepSpringChannel(this.tongueSwayY, ts * 0.85, td * 0.85, dt, phys);
    stepSpringChannel(this.tongueTilt, ts * 0.9, td * 0.9, dt, phys);

    stepSpringChannel(this.dotsAlpha, 120, 18, dt, true);
    stepSpringChannel(this.stageX, 132 * stiffScale, 16.5 * dampScale, dt, phys);
    stepSpringChannel(this.stageY, 132 * stiffScale, 16.5 * dampScale, dt, phys);
    stepSpringChannel(this.stageScaleCh, 140 * stiffScale, 17.5 * dampScale, dt, phys);

    // 7. Squash & Stretch + chacoalhadinha orgânica acoplada à velocidade (limites: <= 9% stretch, <= 5° tilt)
    const jiggle = phys ? this.config.jiggleIntensity : 0;

    const leftVelStretchX = clamp(Math.abs(this.leftX.velocity) * 0.00055 * jiggle, 0, MAX_HORIZONTAL_STRETCH_DELTA);
    const leftVelStretchY = clamp(Math.abs(this.leftY.velocity) * 0.00045 * jiggle, 0, MAX_HORIZONTAL_STRETCH_DELTA);
    const leftExtraTilt = clamp(this.leftX.velocity * 0.022 * jiggle, -MAX_EXTRA_TILT_DEG, MAX_EXTRA_TILT_DEG);

    const rightVelStretchX = clamp(Math.abs(this.rightX.velocity) * 0.00058 * jiggle, 0, MAX_HORIZONTAL_STRETCH_DELTA);
    const rightVelStretchY = clamp(Math.abs(this.rightY.velocity) * 0.00048 * jiggle, 0, MAX_HORIZONTAL_STRETCH_DELTA);
    const rightExtraTilt = clamp(this.rightX.velocity * 0.024 * jiggle, -MAX_EXTRA_TILT_DEG, MAX_EXTRA_TILT_DEG);

    const mouthVelStretchX = clamp(Math.abs(this.mouthX.velocity) * 0.00045 * jiggle, 0, MAX_HORIZONTAL_STRETCH_DELTA);
    const mouthVelStretchY = clamp(Math.abs(this.mouthOpen.velocity) * 0.022 * jiggle, 0, MAX_HORIZONTAL_STRETCH_DELTA);

    // 8. Transição suave de cor do NIX Online Awareness (700–1200 ms, smoothstep sem flashes)
    const targetOnline = this.config.onlineAwarenessEnabled && this.onlineActive ? 1 : 0;
    const durationSec = Math.max(0.7, Math.min(1.2, this.config.onlineTransitionMs / 1000));
    const stepDelta = dt / durationSec;
    if (this.onlineProgress < targetOnline) {
      this.onlineProgress = Math.min(targetOnline, this.onlineProgress + stepDelta);
    } else if (this.onlineProgress > targetOnline) {
      this.onlineProgress = Math.max(targetOnline, this.onlineProgress - stepDelta);
    }
    const p = clamp(this.onlineProgress, 0, 1);
    const smoothOnlineBlend = p * p * (3 - 2 * p);

    const breathAmt = this.config.sleepBreathingEnabled
      ? this.sleepBreathLevel * this.config.sleepBreathIntensity
      : 0;
    const gesture = this.frame.gesture;
    if (this.kawaiiGesture) {
      const reduced = this.kawaiiReduced || this.config.kawaii.reducedMotion;
      const interrupted = !this.config.kawaii.enabled || this.speaking || this.phase === "thinking" || this.sleepPhase !== "awake";
      if (interrupted) {
        this.kawaiiVisible = Math.max(0, this.kawaiiVisible - dt * 6);
      } else if (!this.kawaiiPaused) {
        this.kawaiiTimeMs += dt * this.config.kawaii.speed * 1000;
      }
      sampleKawaiiGesture(gesture, this.kawaiiGesture, this.kawaiiTimeMs, this.config.kawaii.intensity, reduced);
      gesture.lift *= this.kawaiiVisible;
      gesture.accessory *= this.kawaiiVisible;
      gesture.sparkle *= this.kawaiiVisible;
      gesture.expression *= interrupted ? 0 : this.kawaiiVisible;
      if (!gesture.kind || this.kawaiiVisible <= 0) {
        this.kawaiiGesture = null;
        gesture.kind = null;
      }
    } else {
      gesture.kind = null;
    }
    this.frame.phase = this.phase;
    this.frame.agentState = this.agentState;
    this.frame.sleepPhase = this.sleepPhase;
    this.frame.sleepBreath = clamp(this.sleepBreathLevel, 0, 1);
    this.frame.sleepFaceBreathY = -breathAmt * 2.1;
    this.frame.sleepFaceBreathScale = 1 + breathAmt * 0.013;
    this.frame.zzzOpacity = clamp(this.sleepZzzMasterAlpha, 0, 1);
    this.frame.onlineBlend = smoothOnlineBlend;
    this.frame.stageOffsetX = this.stageX.value;
    this.frame.stageOffsetY = this.stageY.value;
    this.frame.stageScale = clamp(this.stageScaleCh.value, 0.65, 1.15);

    this.frame.leftEye.x = this.leftX.value;
    this.frame.leftEye.y = this.leftY.value;
    this.frame.leftEye.scaleX = clamp(
      this.leftScaleX.value + leftVelStretchX - leftVelStretchY * 0.45,
      1 - MAX_HORIZONTAL_STRETCH_DELTA,
      1 + MAX_HORIZONTAL_STRETCH_DELTA,
    );
    this.frame.leftEye.scaleY = clamp(
      this.leftScaleY.value + leftVelStretchY - leftVelStretchX * 0.35,
      0.08,
      1.14,
    );
    this.frame.leftEye.tiltDeg = this.leftTilt.value + leftExtraTilt;

    this.frame.rightEye.x = this.rightX.value;
    this.frame.rightEye.y = this.rightY.value;
    this.frame.rightEye.scaleX = clamp(
      this.rightScaleX.value + rightVelStretchX - rightVelStretchY * 0.45,
      1 - MAX_HORIZONTAL_STRETCH_DELTA,
      1 + MAX_HORIZONTAL_STRETCH_DELTA,
    );
    this.frame.rightEye.scaleY = clamp(
      this.rightScaleY.value + rightVelStretchY - rightVelStretchX * 0.35,
      0.08,
      1.14,
    );
    this.frame.rightEye.tiltDeg = this.rightTilt.value + rightExtraTilt;

    this.frame.mouth.x = this.mouthX.value;
    this.frame.mouth.y = this.mouthY.value;
    this.frame.mouth.width = clamp(this.mouthWidth.value, 0.55, 1.35);
    this.frame.mouth.openness = clamp(this.mouthOpen.value, 0, 1);
    this.frame.mouth.curve = clamp(this.mouthCurve.value, -1, 1);
    this.frame.mouth.asymmetry = clamp(this.mouthAsym.value, -1, 1);
    this.frame.mouth.tiltDeg = this.mouthTilt.value + clamp(this.mouthX.velocity * 0.015 * jiggle, -MAX_EXTRA_TILT_DEG, MAX_EXTRA_TILT_DEG);
    this.frame.mouth.scaleX = clamp(1 + mouthVelStretchX, 1 - MAX_HORIZONTAL_STRETCH_DELTA, 1 + MAX_HORIZONTAL_STRETCH_DELTA);
    this.frame.mouth.scaleY = clamp(1 + mouthVelStretchY, 0.90, 1.10);

    this.frame.tongue.out = clamp(this.tongueOut.value, 0, 1.08);
    this.frame.tongue.swayX = this.tongueSwayX.value;
    this.frame.tongue.swayY = this.tongueSwayY.value;
    this.frame.tongue.tiltDeg = this.tongueTilt.value;

    this.frame.dotsOpacity = clamp(this.dotsAlpha.value, 0, 1);

    if (this.activeFx && (this.speaking || this.fxRemainingSec > 0)) {
      if (!this.speaking) this.fxRemainingSec = Math.max(0, this.fxRemainingSec - dt);
      this.fxAlpha = Math.min(1, this.fxAlpha + dt * 7.5);
    } else {
      this.fxAlpha = Math.max(0, this.fxAlpha - dt * 5.5);
      if (this.fxAlpha <= 0.01) {
        this.fxAlpha = 0;
        this.activeFx = null;
      }
    }
    this.frame.activeFx = this.fxAlpha > 0.01 ? this.activeFx : null;
    this.frame.fxAlpha = clamp(this.fxAlpha, 0, 1);

    return this.frame;
  }
}
