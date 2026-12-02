import type { FaceExpression } from "./ui/face-recipes";
import type { MotionReaction } from "./nix-motion";
import { nixEyeAnimations, nixMotionEyes, nixStandbyAnimations, sampleNixEyes, type NixEyeAnimation, type NixEyePerformance, type NixEyePose } from "./nix-eye-animation";
import { findNixCatalogEntry, sampleCatalogEyes, type NixCatalogId } from "./nix-catalog-animations";

export const nixPersonalities = {
  calmo: { expression: "neutral", intervalMs: 43000, instruction: "Fale com calma, de forma tranquila e acolhedora." },
  brincalhao: { expression: "kitty_playful", intervalMs: 23000, instruction: "Seja brincalhão e curioso. Use humor leve e frases curtas." },
  quieto: { expression: "neutral", intervalMs: 70000, instruction: "Seja reservado. Use poucas palavras e pausas naturais." },
  rabugento: { expression: "grumpy_puff", intervalMs: 48000, instruction: "Faça uma cena de rabugento de brincadeira, com ironia leve e sem ofender." },
  melancolico: { expression: "sad_droop", intervalMs: 57000, instruction: "Fale com um jeito melancólico e gentil, sem desencorajar a pessoa." },
  ansioso: { expression: "nervous_sweat", intervalMs: 30000, instruction: "Demonstre curiosidade e um nervosismo leve de personagem. Seja prestativo." },
} as const satisfies Record<string, { expression: FaceExpression; intervalMs: number; instruction: string }>;

export type NixPersonality = keyof typeof nixPersonalities;
type Point = { x: number; y: number };
type Waypoint = readonly [progress: number, x: number, y: number];

const memeScenes = {
  side_eye: {
    expression: "smug_proud", ms: 9400,
    path: [[0, 0, 0], [0.22, -0.78, 0.14], [0.5, -0.8, 0.12], [0.67, 0.78, 0.08], [0.88, 0.78, 0.08], [1, 0, 0]],
  },
  buffering: {
    expression: "curious", ms: 10900,
    path: [[0, 0, 0.52], [0.24, -0.24, 0.49], [0.39, 0.35, 0.52], [0.67, 0.35, 0.52], [0.79, -0.62, 0.30], [1, -0.24, 0.32]],
  },
  wifi_drop: {
    expression: "nervous_sweat", ms: 10600,
    path: [[0, 0.71, 0.48], [0.36, 0.71, 0.48], [0.52, 0.76, 0.17], [0.70, -0.62, 0.18], [0.88, 0.73, 0.48], [1, 0.73, 0.48]],
  },
  popcorn: {
    expression: "kitty_playful", ms: 12000,
    path: [[0, -0.35, -0.61], [0.24, -0.69, 0.53], [0.35, -0.35, -0.61], [0.53, 0.47, 0.44], [0.68, -0.35, -0.61], [0.87, 0.79, 0.32], [1, 0.4, -0.61]],
  },
  notification: {
    expression: "shocked", ms: 9350,
    path: [[0, 0.75, 0.4], [0.31, 0.75, 0.4], [0.44, -0.85, 0.25], [0.63, -0.85, 0.25], [0.77, 0.78, 0.48], [1, 0.74, 0.37]],
  },
  plot_twist: {
    expression: "happy_squint", ms: 10800,
    path: [[0, -0.2, 0.52], [0.30, -0.65, 0.45], [0.44, -0.77, 0.5], [0.52, 0.74, -0.33], [0.8, 0.74, -0.33], [1, 0.62, 0.3]],
  },
} as const satisfies Record<string, { expression: FaceExpression; ms: number; path: readonly Waypoint[] }>;
type MemeScene = keyof typeof memeScenes;
type NixBuiltinScene = "ping_pong" | "butterfly" | "search" | "wave" | "photo" | "heart" | "cheer" | MemeScene | MotionReaction | NixEyeAnimation;
export type NixScene = NixBuiltinScene | NixCatalogId;
export type NixScenePlayback = { kind: NixScene; startedAt: number; mirror: boolean; eyes?: NixEyePerformance };

const motionScenes: Record<MotionReaction, { expression: FaceExpression; ms: number }> = {
  dizzy: { expression: "dizzy_spiral", ms: 4200 },
  grumpy: { expression: "angry_glare", ms: 3600 },
  surprised: { expression: "shocked", ms: 2300 },
  relieved: { expression: "relieved_sigh", ms: 2700 },
  waking: { expression: "happy_squint", ms: 3000 },
};

export const nixScenes: Record<NixBuiltinScene, { expression: FaceExpression; ms: number }> = {
  ping_pong: { expression: "excited_bounce", ms: 10000 },
  butterfly: { expression: "curious", ms: 12000 },
  search: { expression: "searching_radar", ms: 8000 },
  wave: { expression: "happy_squint", ms: 5000 },
  photo: { expression: "smug_proud", ms: 3200 },
  heart: { expression: "love_eyes", ms: 5000 },
  cheer: { expression: "celebrate_party", ms: 5200 },
  ...memeScenes,
  ...nixEyeAnimations,
  ...motionScenes,
};

export const isMotionScene = (kind: NixScene): kind is MotionReaction => Object.hasOwn(motionScenes, kind);
const isAuthoredScene = (kind: NixScene): kind is NixEyeAnimation => Object.hasOwn(nixEyeAnimations, kind);
const isCatalogScene = (kind: NixScene): kind is NixCatalogId => kind.startsWith("catalog:");
export const isEyeAnimation = (kind: NixScene) => isCatalogScene(kind) || isAuthoredScene(kind);

export function getNixSceneSpec(kind: NixScene): { expression: FaceExpression; ms: number } {
  if (!isCatalogScene(kind)) return nixScenes[kind];
  const entry = findNixCatalogEntry(kind);
  if (!entry) throw new Error(`Animação ausente no catálogo do NIX: ${kind}`);
  return { expression: nixEyeAnimations[entry.style].expression, ms: entry.ms };
}

const memeIds = Object.keys(memeScenes) as MemeScene[];
const standbyScenes: readonly NixScene[] = [...memeIds, ...nixStandbyAnimations];
export const nixIdleScenes: readonly NixScene[] = ["butterfly", "ping_pong", "search", ...standbyScenes];
export const isNixIdleScene = (kind: NixScene) => isCatalogScene(kind) || nixIdleScenes.includes(kind);
export function pickNixIdleScene(previous?: NixScene): NixScene {
  const choices = standbyScenes.filter((id) => id !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}
export function isMemeScene(kind: NixScene): kind is MemeScene {
  return Object.hasOwn(memeScenes, kind);
}

export interface NixSceneFrame {
  kind: NixScene;
  progress: number;
  focus: Point;
  gaze: Point;
  weight: number;
  blink: number;
  lift: number;
  eyes?: Pick<NixEyePose, "openness" | "tilt">;
}

const butterflyFlight: readonly Waypoint[] = [
  [0, -1, 0.08], [0.16, -0.61, 0.49], [0.28, -0.22, 0.30],
  [0.39, 0.20, 0.55], [0.50, 0.23, 0.57], [0.59, 0.04, 0.70],
  [0.68, 0.34, 0.28], [0.77, 0.56, 0.24], [0.88, 0.70, 0.61], [1, 1, 0.22],
];

const searchPath: readonly Waypoint[] = [
  [0, 0, 0], [0.18, -0.83, 0.18], [0.31, -0.77, 0.14],
  [0.51, 0.75, 0.2], [0.67, 0.71, 0.16], [0.8, 0.42, -0.35], [1, 0, 0],
];

export function nixSmoothstep(value: number): number {
  const p = Math.max(0, Math.min(1, value));
  return p * p * (3 - 2 * p);
}

function followPath(path: readonly Waypoint[], progress: number): Point {
  const endIndex = path.findIndex(([time]) => time >= progress && time > 0);
  const [start, x, y] = path[endIndex - 1];
  const [end, nextX, nextY] = path[endIndex];
  const blend = nixSmoothstep((progress - start) / (end - start));
  return { x: x + (nextX - x) * blend, y: y + (nextY - y) * blend };
}

export function sampleNixScene(kind: NixScene, elapsedMs: number, mirror = false, performance?: NixEyePerformance): NixSceneFrame {
  const duration = performance?.duration ?? getNixSceneSpec(kind).ms;
  const progress = Math.max(0, Math.min(1, elapsedMs / duration));
  const catalog = isCatalogScene(kind) ? findNixCatalogEntry(kind) : undefined;
  const beats = performance?.beats ?? (isAuthoredScene(kind) ? nixEyeAnimations[kind].beats : isMotionScene(kind) ? nixMotionEyes[kind] : undefined);
  const fadeIn = beats || catalog ? Math.min(210, duration * 0.11) : 320;
  const fadeOut = Math.min(670, duration * 0.26);
  const weight = nixSmoothstep(elapsedMs / fadeIn) * nixSmoothstep((duration - elapsedMs) / fadeOut);
  const eyes = catalog ? sampleCatalogEyes(catalog, progress, mirror) : beats ? sampleNixEyes(beats, progress, mirror) : undefined;
  if (eyes) {
    const { gaze, openness, tilt, lift } = eyes;
    return { kind, gaze, focus: gaze, progress, weight, blink: 0, lift: weight * lift, eyes: { openness, tilt } };
  }
  const blinkAt = kind === "photo" ? 470 : duration * 0.42;
  let blink = Math.max(blinkPulse(elapsedMs - blinkAt), blinkPulse(elapsedMs - duration * 0.79));
  let focus: Point;
  let gaze: Point | undefined;
  let lift = 0;
  if (isMemeScene(kind)) {
    const path = memeScenes[kind].path;
    focus = followPath(path, progress);
    gaze = followPath(path, Math.max(0, progress - 0.014));
    lift = focus.y * 5 + Math.sin(progress * Math.PI * 3) * 2;
    if (kind === "side_eye" || kind === "plot_twist")
      blink = Math.max(blink, 0.52 * blinkPulse(elapsedMs - duration * 0.55));
    return { kind, focus, gaze, progress, weight, lift: weight * lift, blink };
  }

  switch (kind) {
    case "butterfly":
      focus = followPath(butterflyFlight, progress);
      gaze = followPath(butterflyFlight, Math.max(0, progress - 0.008));
      lift = 4 * focus.y;
      break;
    case "ping_pong": {
      const travel = progress * 12;
      const leg = Math.floor(travel);
      const p = travel - leg;
      const direction = leg % 2 === 0 ? 1 : -1;
      focus = { x: direction * (2 * p - 1) * 0.83, y: -0.49 + 0.18 * 4 * p * (1 - p) };
      gaze = { x: Math.max(-0.83, Math.min(0.83, focus.x - direction * 0.085)), y: focus.y };
      break;
    }
    case "search":
      focus = followPath(searchPath, progress);
      lift = -3 * progress;
      break;
    case "wave":
      focus = { x: 0.68, y: 0.12 };
      lift = 6 * Math.sin(progress * Math.PI * 5) * (1 - progress);
      break;
    case "photo":
      focus = { x: 0.16 * (1 - nixSmoothstep(progress * 3)), y: -0.59 };
      break;
    case "heart":
      focus = { x: Math.sin(progress * Math.PI) * 0.12, y: -0.21 + 0.55 * nixSmoothstep(progress) };
      break;
    case "cheer":
      focus = { x: Math.sin(progress * Math.PI * 2) * 0.43, y: 0.38 };
      lift = 6 * Math.sin(progress * Math.PI * 3);
      break;
    default:
      throw new Error(`Animação do NIX sem sequência: ${kind}`);
  }
  return { kind, focus, gaze: gaze ?? focus, progress, weight, lift: weight * lift, blink };
}

function blinkPulse(elapsedMs: number): number {
  return nixSmoothstep(elapsedMs / 65) * nixSmoothstep((193 - elapsedMs) / 128);
}

export function encodeJpeg(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let result = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0, b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
    result += alphabet[a >> 2] + alphabet[((a & 3) << 4) | (b >> 4)]
      + (i + 1 < bytes.length ? alphabet[((b & 15) << 2) | (c >> 6)] : "=")
      + (i + 2 < bytes.length ? alphabet[c & 63] : "=");
  }
  return result;
}

export async function recognizeNixGesture(apiKey: string, frames: readonly Uint8Array[], signal: AbortSignal): Promise<NixScene | undefined> {
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    signal,
    body: JSON.stringify({
      contents: [{ parts: [
        { text: "Compare these consecutive camera images. Reply only WAVE for waving a hand, HEART for a hand heart, CHEER for thumbs up, peace sign or clapping, or NONE if there is no deliberate gesture. Never identify anyone." },
        ...frames.map((jpeg) => ({ inlineData: { mimeType: "image/jpeg", data: encodeJpeg(jpeg) } })),
      ] }],
      generationConfig: { temperature: 0 },
    }),
  });
  if (!response.ok) throw new Error(`Gemini câmera · HTTP ${response.status}`);
  const result = await response.json() as { candidates?: Array<{ content?: { parts?: { text?: string }[] } }> };
  const gesture = result.candidates?.[0]?.content?.parts?.find((part) => part.text)?.text?.trim().toLowerCase();
  return gesture === "wave" || gesture === "heart" || gesture === "cheer" ? gesture : undefined;
}
