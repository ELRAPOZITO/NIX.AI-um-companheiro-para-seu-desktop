/**
 * NIX Organic Face Physics + NIX Thinking Mode 3.0 + NIX Thinking & Discovery
 *
 * Motor facial centralizado, independente da taxa de quadros e livre de alocações por frame:
 * - Spring Physics (inércia, elasticidade, amortecimento, overshoot, squash & stretch, follow-through)
 * - Máquina de estados contextual (Repouso -> Pensando 3.0 -> Descoberta "Tive uma ideia!" -> Resposta progressiva -> Repouso)
 * - Sincronização com áudio real (RMS) preparada para futura camada de fonemas/visemas
 * - Paleta facial unificada (#FFF8DB -> #FFF0B1 padrão, acompanhando automaticamente a cor escolhida pelo usuário)
 */

export type IdleGlanceFrequency = "off" | "rarely" | "occasionally";

export type OrganicFacePhase = "rest" | "thinking" | "discovery" | "responding";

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

export interface NixFaceConfig {
  // Aparência facial
  readonly eyeScale: number;             // 0.75 .. 1.30 (padrão 1.0)
  readonly eyeSpacingScale: number;      // 0.80 .. 1.30 (padrão 1.0)
  readonly glowIntensity: number;        // 0.00 .. 1.50 (padrão 1.0)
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
}

/** Gradiente azul-bebê oficial do NIX Online Awareness. */
export const DEFAULT_ONLINE_GRADIENT_START = "#E0F6FF";
export const DEFAULT_ONLINE_GRADIENT_END = "#97D3FF";
export const DEFAULT_ONLINE_TRANSITION_MS = 900;

export const DEFAULT_NIX_FACE_CONFIG: NixFaceConfig = {
  eyeScale: 1.0,
  eyeSpacingScale: 1.0,
  glowIntensity: 1.0,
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
      haloCore: "rgba(255, 244, 198, 0.24)",
      haloMid: "rgba(255, 240, 177, 0.08)",
      haloZero: "rgba(255, 240, 177, 0)",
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

export interface OrganicFaceFrame {
  phase: OrganicFacePhase;
  agentState: OrganicFaceAgentState;
  /** Fator suave 0..1 entre cor facial do usuário (0) e cor Online Awareness azul-bebê (1). */
  onlineBlend: number;
  stageOffsetX: number;
  stageOffsetY: number;
  stageScale: number;
  leftEye: EyeRenderState;
  rightEye: EyeRenderState;
  mouth: MouthRenderState;
  tongue: TongueRenderState;
  dotsOpacity: number;
  dots: readonly [ThinkingDotState, ThinkingDotState, ThinkingDotState];
}

export interface OrganicFaceSnapshot {
  readonly phase: OrganicFacePhase;
  readonly agentState: OrganicFaceAgentState;
  readonly onlineBlend: number;
  readonly onlineActive: boolean;
  readonly activeTurnId: number | null;
  readonly discoveryTriggeredForTurn: boolean;
  readonly speaking: boolean;
  readonly tongueOut: number;
  readonly dotsOpacity: number;
}

/**
 * Motor centralizado NIX Organic Face Physics + Thinking Mode 3.0 + Thinking & Discovery.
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

  // Buffer de frame reutilizável (zero alocações no loop 60 FPS)
  private readonly frame: OrganicFaceFrame = {
    phase: "rest",
    agentState: "idle",
    onlineBlend: 0,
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
  };

  constructor(config?: Partial<NixFaceConfig>, seed = 1337) {
    this.config = sanitizeNixFaceConfig(config);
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
  }

  getConfig(): NixFaceConfig {
    return this.config;
  }

  getSnapshot(): OrganicFaceSnapshot {
    return {
      phase: this.phase,
      agentState: this.agentState,
      onlineBlend: this.frame.onlineBlend,
      onlineActive: this.onlineActive,
      activeTurnId: this.activeTurnId,
      discoveryTriggeredForTurn: this.discoveryTriggeredForTurn,
      speaking: this.speaking,
      tongueOut: this.tongueOut.value,
      dotsOpacity: this.dotsAlpha.value,
    };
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
        break;
      case "listening":
        this.onlineActive = Boolean(options?.internetActive);
        this.phase = "rest";
        this.phaseElapsedMs = 0;
        break;
      case "awaiting_permission":
        // Regra estrita: aguardando autorização NÃO fica azul nem simula pesquisa/Thinking Mode
        this.onlineActive = false;
        this.phase = "rest";
        this.phaseElapsedMs = 0;
        break;
      case "local_thinking":
      case "device_query":
        this.onlineActive = Boolean(options?.internetActive);
        if (this.config.thinkingModeEnabled) {
          this.phase = "thinking";
          this.phaseElapsedMs = 0;
        }
        break;
      case "internet_research":
      case "cloud_processing":
        this.onlineActive = true;
        if (this.config.thinkingModeEnabled) {
          this.phase = "thinking";
          this.phaseElapsedMs = 0;
        }
        break;
      case "discovery":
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
        this.onlineActive = Boolean(options?.internetActive);
        this.phase = "responding";
        this.phaseElapsedMs = 0;
        break;
      case "speaking":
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
        break;
    }
  }

  /**
   * Estado B (usuário digitando): propositalmente NÃO altera o estado para Thinking.
   * Mantido como método explícito para clareza da máquina de estados e cobertura de testes.
   */
  onUserTyping(): void {
    // Regra obrigatória: digitar ou abrir teclado mantém o NIX em repouso.
  }

  /** Estado C -> D: ativado exclusivamente após envio real da solicitação. */
  onRequestSent(turnId: number): void {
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
    this.phase = "rest";
    this.phaseElapsedMs = 0;
  }

  /** Erro: encerra indicador de pensamento imediatamente sem simular descoberta. */
  onRequestError(turnId?: number): void {
    if (turnId !== undefined && this.activeTurnId !== null && this.activeTurnId !== turnId) return;
    this.onlineActive = false;
    this.agentState = "error";
    this.activeTurnId = null;
    this.discoveryTriggeredForTurn = false;
    this.phase = "rest";
    this.phaseElapsedMs = 0;
  }

  /** Sincronização real da boca com a reprodução de voz (RMS 0..1 + gancho de visema). */
  setSpeakingAudio(speaking: boolean, rmsLevel: number, viseme: NixVisemeHint = "neutral"): void {
    this.speaking = Boolean(speaking);
    this.speakingRms = this.speaking ? clamp(rmsLevel, 0, 1) : 0;
    this.visemeHint = this.speaking ? viseme : "neutral";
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

    // Transição automática do estado curto de descoberta (~740 ms) para responding/rest
    if (this.phase === "discovery" && this.phaseElapsedMs >= DISCOVERY_DURATION_MS) {
      this.phase = this.activeTurnId !== null ? "responding" : "rest";
      this.phaseElapsedMs = 0;
    }

    // 1. Atualização de piscadas naturais
    let blinkCompress = 0; // 0 = aberto, 1 = fechado
    if (this.config.naturalBlinks) {
      if (this.blinkPhase === "idle") {
        this.nextBlinkInSec -= dt;
        if (this.nextBlinkInSec <= 0) {
          this.blinkPhase = "closing";
          this.blinkTimerSec = 0;
        }
      } else if (this.blinkPhase === "closing") {
        this.blinkTimerSec += dt;
        const closeDur = 0.085;
        const u = clamp(this.blinkTimerSec / closeDur, 0, 1);
        blinkCompress = u * u;
        if (u >= 1) {
          this.blinkPhase = "closed";
          this.blinkTimerSec = 0;
        }
      } else if (this.blinkPhase === "closed") {
        this.blinkTimerSec += dt;
        blinkCompress = 1;
        if (this.blinkTimerSec >= 0.042) {
          this.blinkPhase = "opening";
          this.blinkTimerSec = 0;
        }
      } else {
        this.blinkTimerSec += dt;
        const openDur = 0.145;
        const u = clamp(this.blinkTimerSec / openDur, 0, 1);
        blinkCompress = (1 - u) * (1 - u);
        if (u >= 1) {
          this.blinkPhase = "idle";
          if (this.pendingDoubleBlink) {
            this.pendingDoubleBlink = false;
            this.nextBlinkInSec = 0.16;
          } else {
            this.pendingDoubleBlink = this.nextRand() < 0.14;
            this.nextBlinkInSec = this.sampleNextBlinkInterval();
          }
        }
      }
    } else {
      this.blinkPhase = "idle";
      blinkCompress = 0;
    }

    // 2. Olhar ocasional em repouso (raramente por padrão; desligado = sempre centralizado)
    if (this.phase === "rest" && !this.speaking && this.config.idleGlanceFrequency !== "off") {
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

    stepSpringChannel(this.leftX, ls, ld, dt, phys);
    stepSpringChannel(this.leftY, ls, ld, dt, phys);
    stepSpringChannel(this.leftScaleX, ls * 1.15, ld * 1.05, dt, phys);
    stepSpringChannel(this.leftScaleY, ls * 1.45 * blinkStiffBoost, ld * 1.05 * blinkDampBoost, dt, phys);
    stepSpringChannel(this.leftTilt, ls * 0.9, ld, dt, phys);

    stepSpringChannel(this.rightX, rs, rd, dt, phys);
    stepSpringChannel(this.rightY, rs, rd, dt, phys);
    stepSpringChannel(this.rightScaleX, rs * 1.15, rd * 1.05, dt, phys);
    stepSpringChannel(this.rightScaleY, rs * 1.45 * blinkStiffBoost, rd * 1.05 * blinkDampBoost, dt, phys);
    stepSpringChannel(this.rightTilt, rs * 0.9, rd, dt, phys);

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

    this.frame.phase = this.phase;
    this.frame.agentState = this.agentState;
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

    return this.frame;
  }
}
