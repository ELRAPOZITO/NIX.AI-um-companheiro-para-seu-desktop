import { encodeJpeg, type NixScene } from "./nix-interactions";
import type { NixGaze } from "./nix-motion";

export interface NixDetectedFace {
  readonly offsetX: number;
  readonly offsetY: number;
  readonly width?: number;
  readonly height?: number;
}

export interface NixFaceTrackUpdate {
  readonly gaze: NixGaze;
  readonly present: boolean;
  readonly arrived: boolean;
  readonly side: -1 | 1;
}

export type NixVisionMode = "describe" | "read_text" | "question";
export type NixRecognizedGesture = "wave" | "heart" | "cheer" | "photo" | "drowsy";
export type NixContinuousVisionKind = "text" | "object";

export interface NixContinuousVisionObservation {
  readonly kind: NixContinuousVisionKind;
  readonly summary: string;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function faceArea(face: NixDetectedFace): number {
  return Number.isFinite(face.width) && Number.isFinite(face.height)
    ? Math.max(0, face.width!) * Math.max(0, face.height!)
    : 0;
}

const finiteOr = (value: number | undefined, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

function selectPrimaryFace(
  faces: readonly NixDetectedFace[] | undefined,
  previousOffset?: { readonly x: number; readonly y: number },
  switchAreaMargin = 1.25,
  stickyRadius = 0.32,
): NixDetectedFace | undefined {
  if (!faces || faces.length === 0) return undefined;
  let largest: NixDetectedFace | undefined;
  let largestArea = -1;
  let sticky: NixDetectedFace | undefined;
  let stickyDist = Infinity;
  let stickyArea = -1;
  for (const face of faces) {
    if (!Number.isFinite(face.offsetX) || !Number.isFinite(face.offsetY)) continue;
    const area = faceArea(face);
    if (!largest || area > largestArea) {
      largest = face;
      largestArea = area;
    }
    if (previousOffset) {
      const dist = Math.hypot(face.offsetX - previousOffset.x, face.offsetY - previousOffset.y);
      if (dist <= stickyRadius && dist < stickyDist) {
        sticky = face;
        stickyDist = dist;
        stickyArea = area;
      }
    }
  }
  if (!largest) return undefined;
  if (sticky && largest !== sticky && largestArea <= stickyArea * switchAreaMargin) {
    return sticky;
  }
  return largest;
}

/**
 * Rastreamento local amplo de olhar a partir da detecção nativa de rosto (Camera2 / AVFoundation).
 * Opera 100% offline com ganho amplo para movimentos naturais na mesa, trava suave entre
 * múltiplos rostos, zona morta, suavização exponencial e retorno ao centro após ausência.
 */
export function createNixFaceTracker(options?: {
  deadZone?: number;
  smoothing?: number;
  centerAfterMs?: number;
  arrivalGapMs?: number;
  gainX?: number;
  gainY?: number;
  maxX?: number;
  maxY?: number;
  switchAreaMargin?: number;
}) {
  const deadZone = Math.max(0, finiteOr(options?.deadZone, 0.045));
  const smoothing = clamp(finiteOr(options?.smoothing, 0.38), 0.01, 1);
  const centerAfterMs = Math.max(0, finiteOr(options?.centerAfterMs, 1200));
  const arrivalGapMs = Math.max(0, finiteOr(options?.arrivalGapMs, 2500));
  const gainX = Math.max(0, finiteOr(options?.gainX, 1.45));
  const gainY = Math.max(0, finiteOr(options?.gainY, 1.35));
  const rawMaxX = finiteOr(options?.maxX, 1.0);
  const rawMaxY = finiteOr(options?.maxY, 0.86);
  const maxX = clamp(rawMaxX > 0 ? rawMaxX : 1.0, 0.1, 1);
  const maxY = clamp(rawMaxY > 0 ? rawMaxY : 0.86, 0.1, 1);
  const switchAreaMargin = Math.max(1, finiteOr(options?.switchAreaMargin, 1.25));

  let shown: NixGaze = { x: 0, y: 0 };
  let present = false;
  let lastSeenAt = -Infinity;
  let lastAbsentSince = -Infinity;
  let lastFaceOffset: { x: number; y: number } | undefined;

  return {
    update(faces: readonly NixDetectedFace[] | undefined, nowMs: number): NixFaceTrackUpdate {
      if (!Number.isFinite(nowMs)) {
        return { gaze: shown, present, arrived: false, side: shown.x < 0 ? -1 : 1 };
      }
      if (nowMs < lastSeenAt) lastSeenAt = nowMs;
      if (nowMs < lastAbsentSince) lastAbsentSince = nowMs;

      const face = selectPrimaryFace(faces, lastFaceOffset, switchAreaMargin);
      if (face) {
        const wasAbsentLong = !present && (lastSeenAt === -Infinity || nowMs - lastSeenAt >= arrivalGapMs);
        present = true;
        lastSeenAt = nowMs;
        lastAbsentSince = -Infinity;
        lastFaceOffset = { x: face.offsetX, y: face.offsetY };

        const targetX = clamp(face.offsetX * gainX, -maxX, maxX);
        const targetY = clamp(-face.offsetY * gainY, -maxY, maxY);
        const nextX = Math.abs(targetX - shown.x) <= deadZone ? shown.x : shown.x + (targetX - shown.x) * smoothing;
        const nextY = Math.abs(targetY - shown.y) <= deadZone ? shown.y : shown.y + (targetY - shown.y) * smoothing;
        shown = {
          x: clamp(nextX, -maxX, maxX),
          y: clamp(nextY, -maxY, maxY),
        };
        return {
          gaze: shown,
          present: true,
          arrived: wasAbsentLong,
          side: targetX < 0 ? -1 : 1,
        };
      }

      if (present) {
        present = false;
        lastAbsentSince = nowMs;
      }
      if (lastAbsentSince !== -Infinity && nowMs - lastAbsentSince >= centerAfterMs) {
        lastFaceOffset = undefined;
        const decay = 0.28;
        const nextX = Math.abs(shown.x) <= 0.02 ? 0 : shown.x * (1 - decay);
        const nextY = Math.abs(shown.y) <= 0.02 ? 0 : shown.y * (1 - decay);
        shown = { x: nextX, y: nextY };
      }
      return {
        gaze: shown,
        present: false,
        arrived: false,
        side: shown.x < 0 ? -1 : 1,
      };
    },
    reset() {
      shown = { x: 0, y: 0 };
      present = false;
      lastSeenAt = -Infinity;
      lastAbsentSince = -Infinity;
      lastFaceOffset = undefined;
    },
  };
}

export function parseNixGestureResponse(raw: string | undefined): NixRecognizedGesture | undefined {
  if (!raw) return undefined;
  const token = raw.trim().toUpperCase().replace(/[^A-Z_]/g, "");
  switch (token) {
    case "WAVE":
      return "wave";
    case "HEART":
      return "heart";
    case "CHEER":
      return "cheer";
    case "PEACE":
    case "VICTORY":
      return "photo";
    case "SHUSH":
    case "QUIET":
      return "drowsy";
    default:
      return undefined;
  }
}

/**
 * Evita disparar a mesma reação repetidamente enquanto a pessoa mantém o gesto na câmera.
 */
export function createNixGestureGate(cooldownMs = 9500) {
  let lastGesture: NixRecognizedGesture | undefined;
  let lastTriggeredAt = -Infinity;
  return {
    accept(gesture: NixRecognizedGesture | undefined, nowMs: number): NixRecognizedGesture | undefined {
      if (!gesture) {
        lastGesture = undefined;
        return undefined;
      }
      if (gesture === lastGesture && nowMs - lastTriggeredAt < cooldownMs) {
        return undefined;
      }
      lastGesture = gesture;
      lastTriggeredAt = nowMs;
      return gesture;
    },
    reset() {
      lastGesture = undefined;
      lastTriggeredAt = -Infinity;
    },
  };
}

export function gestureToNixScene(gesture: NixRecognizedGesture): NixScene {
  return gesture === "drowsy" ? "heavy_lids" : gesture;
}

type FetchResponseLike = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
};
type FetchLike = (input: string, init?: RequestInit) => Promise<FetchResponseLike>;

const GEMINI_VISION_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";

type GeminiPart = { text?: unknown; thought?: unknown };
type GeminiPayload = {
  candidates?: Array<{
    finishReason?: unknown;
    content?: { parts?: GeminiPart[] };
  }>;
  promptFeedback?: { blockReason?: unknown };
  error?: { status?: unknown; message?: unknown };
};

export function sanitizeVisionMessage(message: string, secret?: string): string {
  let cleaned = message;
  const trimmedSecret = secret?.trim();
  if (trimmedSecret) {
    cleaned = cleaned.split(trimmedSecret).join("[redacted]");
  }
  return cleaned.replace(/AIza[0-9A-Za-z\-_]{12,}/g, "[redacted]");
}

function extractGeminiText(payload: unknown): string | undefined {
  const result = payload as GeminiPayload | null;
  const parts = result?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return undefined;
  const joined = parts
    .filter((part): part is { text: string } => part?.thought !== true && typeof part?.text === "string")
    .map((part) => part.text.trim())
    .filter(Boolean)
    .join(" ")
    .trim();
  return joined || undefined;
}

function extractEmptyCause(payload: unknown): string {
  const result = payload as GeminiPayload | null;
  const blockReason = typeof result?.promptFeedback?.blockReason === "string" ? result.promptFeedback.blockReason : "";
  const finishReason = typeof result?.candidates?.[0]?.finishReason === "string" ? result.candidates[0].finishReason : "";
  return blockReason || finishReason || "sem texto retornado";
}

async function readGeminiErrorCause(response: FetchResponseLike, apiKey: string): Promise<string> {
  try {
    const payload = await response.json() as GeminiPayload | null;
    const status = typeof payload?.error?.status === "string" ? payload.error.status : "";
    const message = typeof payload?.error?.message === "string" ? payload.error.message : "";
    const detail = [status, message].filter(Boolean).join(": ");
    return detail ? sanitizeVisionMessage(detail, apiKey).slice(0, 140) : "";
  } catch {
    return "";
  }
}

async function callGeminiVision(
  stage: "gesture" | "vision" | "continuous_vision",
  label: string,
  apiKey: string,
  body: Record<string, unknown>,
  signal: AbortSignal | undefined,
  fetchImpl: FetchLike,
): Promise<unknown> {
  const trimmedKey = apiKey.trim();
  let response: FetchResponseLike;
  try {
    response = await fetchImpl(GEMINI_VISION_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": trimmedKey },
      signal,
      body: JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    const cause = sanitizeVisionMessage(error instanceof Error ? error.message : String(error), trimmedKey);
    throw new Error(`${label} [stage=${stage} code=ERR_NETWORK]: ${cause}`);
  }
  if (!response.ok) {
    const cause = await readGeminiErrorCause(response, trimmedKey);
    throw new Error(`${label} [stage=${stage} code=ERR_GEMINI_HTTP status=${response.status}]${cause ? `: ${cause}` : ""}`);
  }
  try {
    return await response.json();
  } catch (error) {
    if (signal?.aborted) throw error;
    const cause = sanitizeVisionMessage(error instanceof Error ? error.message : String(error), trimmedKey);
    throw new Error(`${label} [stage=${stage} code=ERR_INVALID_JSON]: ${cause}`);
  }
}

export async function recognizeNixGesture(
  apiKey: string,
  frames: readonly Uint8Array[],
  signal: AbortSignal,
  fetchImpl: FetchLike = fetch,
): Promise<NixRecognizedGesture | undefined> {
  if (!apiKey.trim()) {
    throw new Error("Câmera gestos [stage=gesture code=ERR_MISSING_KEY]: chave Gemini ausente.");
  }
  const payload = await callGeminiVision(
    "gesture",
    "Câmera gestos",
    apiKey,
    {
      contents: [{
        parts: [
          {
            text:
              "Compare these consecutive camera images. Reply with ONLY one word: " +
              "WAVE (waving a hand), HEART (forming a heart with hands), CHEER (thumbs up or clapping), " +
              "PEACE (two-finger peace/V sign for a photo), SHUSH (finger over lips or palm asking for quiet), " +
              "or NONE if there is no deliberate hand gesture. Never identify anyone.",
          },
          ...frames.map((jpeg) => ({ inlineData: { mimeType: "image/jpeg", data: encodeJpeg(jpeg) } })),
        ],
      }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 24,
        thinkingConfig: { thinkingBudget: 0 },
      },
    },
    signal,
    fetchImpl,
  );
  return parseNixGestureResponse(extractGeminiText(payload));
}

function visionLanguageName(locale: string): string {
  const lower = locale.toLowerCase();
  if (lower.startsWith("zh")) return "Simplified Chinese";
  if (lower.startsWith("en")) return "English";
  return "Brazilian Portuguese";
}

export function buildNixVisionPrompt(mode: NixVisionMode, locale: string, question?: string): string {
  const lang = visionLanguageName(locale);
  const privacy = "Never identify people by name or guess sensitive personal traits.";
  if (mode === "read_text") {
    return `Read and transcribe any clearly visible text in this camera image. Reply concisely in ${lang}. If no readable text is visible, say so briefly. ${privacy}`;
  }
  const trimmedQuestion = question?.trim();
  if (mode === "question" && trimmedQuestion) {
    return `Answer this question about the camera image concisely in ${lang} (1 to 2 short sentences): ${trimmedQuestion}. ${privacy}`;
  }
  return `Describe the main objects or scene visible in this camera image concisely in ${lang} (1 to 2 short sentences, suitable to display or speak as a desk companion). ${privacy}`;
}

export async function inspectNixCameraView(
  apiKey: string,
  jpeg: Uint8Array,
  options: {
    mode?: NixVisionMode;
    locale?: string;
    question?: string;
    signal?: AbortSignal;
    fetchImpl?: FetchLike;
  } = {},
): Promise<string> {
  if (!apiKey.trim()) {
    throw new Error("Visão do NIX [stage=vision code=ERR_MISSING_KEY]: chave Gemini ausente.");
  }
  if (!jpeg.length) {
    throw new Error("Visão do NIX [stage=vision code=ERR_EMPTY_FRAME]: quadro da câmera vazio.");
  }
  const mode = options.mode ?? "describe";
  const prompt = buildNixVisionPrompt(mode, options.locale ?? "pt-BR", options.question);
  const fetchImpl = options.fetchImpl ?? fetch;
  const payload = await callGeminiVision(
    "vision",
    "Visão do NIX",
    apiKey,
    {
      contents: [{
        parts: [
          { text: prompt },
          { inlineData: { mimeType: "image/jpeg", data: encodeJpeg(jpeg) } },
        ],
      }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 160,
        thinkingConfig: { thinkingBudget: 0 },
      },
    },
    options.signal,
    fetchImpl,
  );
  const summary = extractGeminiText(payload);
  if (!summary) {
    const cause = extractEmptyCause(payload);
    throw new Error(`Visão do NIX [stage=vision code=ERR_EMPTY_RESPONSE]: ${cause}`);
  }
  return summary.replace(/\s+/g, " ").trim().slice(0, 280);
}

export function parseNixContinuousVisionResponse(raw: string | undefined): NixContinuousVisionObservation | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/\r/g, "").trim();
  if (!cleaned) return undefined;
  const lines = cleaned.split("\n").map((line) => line.trim()).filter(Boolean);
  for (const rawLine of lines) {
    // Remove marcadores de lista e envoltórios Markdown (`**TEXT:**`, `` `TEXT: ...` ``, etc.)
    const line = rawLine
      .replace(/^[-*•>\s]+/, "")
      .replace(/^`+|`+$/g, "")
      .replace(/^[*_]+/, "")
      .trim();
    if (!line || /^NONE\b[.!]?$/i.test(line)) continue;
    const match = /^(TEXT|OBJECT)[*_]*\s*(?::[*_]*|\s+[-–]\s+)\s*(.+)$/i.exec(line);
    if (!match) continue;
    const kind: NixContinuousVisionKind = match[1].toUpperCase() === "TEXT" ? "text" : "object";
    const summary = match[2]
      .replace(/^[*_"'`<\s]+|[*_"'`>\s]+$/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 220);
    if (!summary || /^none\b[.!]?$/i.test(summary)) continue;
    return { kind, summary };
  }
  return undefined;
}

export function formatNixContinuousObservation(
  observation: NixContinuousVisionObservation,
  locale: string,
): string {
  const lower = locale.toLowerCase();
  if (lower.startsWith("zh")) {
    return observation.kind === "text" ? `文字：${observation.summary}` : `看到：${observation.summary}`;
  }
  if (lower.startsWith("en")) {
    return observation.kind === "text" ? `Text: ${observation.summary}` : `Seen: ${observation.summary}`;
  }
  return observation.kind === "text" ? `Texto: ${observation.summary}` : `Vejo: ${observation.summary}`;
}

function normalizeVisionText(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function tokenizeVisionSummary(text: string, kind: NixContinuousVisionKind): Set<string> {
  const normalized = normalizeVisionText(text);
  const tokens = new Set<string>();
  const pattern = kind === "text"
    ? /[\p{Script=Han}]|\p{N}+|\p{L}+/gu
    : /[\p{Script=Han}]|\p{N}+|[\p{L}\p{N}]{2,}/gu;
  const matches = normalized.match(pattern);
  if (matches) {
    for (const token of matches) tokens.add(token);
  }
  return tokens;
}

function visionSimilarity(a: string, b: string, kind: NixContinuousVisionKind): number {
  const normA = normalizeVisionText(a);
  const normB = normalizeVisionText(b);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  // Textos curtos (ex.: "Página 1" vs "Página 2", "Nota A" vs "Nota B") exigem igualdade de tokens numéricos/letras
  const setA = tokenizeVisionSummary(normA, kind);
  const setB = tokenizeVisionSummary(normB, kind);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

/**
 * Controla a cadência do reconhecimento contínuo de objetos e texto com aceleração
 * quando o quadro muda de complexidade/presença, desaceleração progressiva em cena parada
 * e supressão deslizante por categoria (evita repetir cena estática ou oscilar TEXT <-> OBJECT).
 */
export function createNixContinuousVisionGate(options?: {
  minIntervalMs?: number;
  fastIntervalMs?: number;
  maxIntervalMs?: number;
  sizeDeltaThreshold?: number;
  repeatCooldownMs?: number;
  similarityThreshold?: number;
}) {
  const minIntervalMs = Math.max(1000, finiteOr(options?.minIntervalMs, 11_000));
  const fastIntervalMs = clamp(finiteOr(options?.fastIntervalMs, 6_500), 500, minIntervalMs);
  const maxIntervalMs = Math.max(minIntervalMs, finiteOr(options?.maxIntervalMs, 28_000));
  const sizeDeltaThreshold = clamp(finiteOr(options?.sizeDeltaThreshold, 0.11), 0.01, 1);
  const repeatCooldownMs = Math.max(0, finiteOr(options?.repeatCooldownMs, 45_000));
  const similarityThreshold = clamp(finiteOr(options?.similarityThreshold, 0.72), 0.1, 1);

  let lastScanAt = -Infinity;
  let backoffSetAt = -Infinity;
  let backoffUntil = -Infinity;
  let steadyScans = 0;
  let lastJpegBytes = 0;
  let lastFacePresent: boolean | undefined;
  let lastAcceptedByKind: Partial<Record<NixContinuousVisionKind, { observation: NixContinuousVisionObservation; at: number }>> = {};

  return {
    shouldScan(nowMs: number, frame: { readonly jpegBytes: number; readonly facePresent: boolean }): boolean {
      if (!Number.isFinite(nowMs) || !Number.isFinite(frame.jpegBytes) || frame.jpegBytes <= 0) return false;
      if (nowMs < lastScanAt) {
        lastScanAt = -Infinity;
        steadyScans = 0;
      }
      if (nowMs < backoffSetAt) {
        backoffSetAt = -Infinity;
        backoffUntil = -Infinity;
      }
      if (nowMs < backoffUntil) return false;

      let sceneChanged = true;
      if (lastScanAt !== -Infinity) {
        const sizeDelta = lastJpegBytes > 0
          ? Math.abs(frame.jpegBytes - lastJpegBytes) / Math.max(frame.jpegBytes, lastJpegBytes)
          : 1;
        sceneChanged = sizeDelta >= sizeDeltaThreshold || frame.facePresent !== lastFacePresent;
        const steadyInterval = Math.min(maxIntervalMs, minIntervalMs * (1 + Math.min(steadyScans, 3) * 0.5));
        const requiredGap = sceneChanged ? fastIntervalMs : steadyInterval;
        if (nowMs - lastScanAt < requiredGap) return false;
      }

      steadyScans = sceneChanged ? 0 : steadyScans + 1;
      lastScanAt = nowMs;
      lastJpegBytes = frame.jpegBytes;
      lastFacePresent = frame.facePresent;
      return true;
    },
    accept(
      observation: NixContinuousVisionObservation | undefined,
      nowMs: number,
    ): NixContinuousVisionObservation | undefined {
      if (!observation || !Number.isFinite(nowMs)) return undefined;
      const prev = lastAcceptedByKind[observation.kind];
      if (prev && nowMs < prev.at) {
        delete lastAcceptedByKind[observation.kind];
      }
      const existing = lastAcceptedByKind[observation.kind];
      if (existing) {
        const threshold = observation.kind === "text" ? Math.max(similarityThreshold, 0.88) : similarityThreshold;
        const same = visionSimilarity(existing.observation.summary, observation.summary, observation.kind) >= threshold;
        if (same && nowMs - existing.at < repeatCooldownMs) {
          // Atualiza o carimbo deslizante enquanto a mesma cena estática permanecer visível
          existing.at = nowMs;
          return undefined;
        }
      }
      lastAcceptedByKind[observation.kind] = { observation, at: nowMs };
      return observation;
    },
    backoff(nowMs: number, durationMs: number) {
      if (Number.isFinite(nowMs) && Number.isFinite(durationMs) && durationMs > 0) {
        backoffSetAt = nowMs;
        backoffUntil = Math.max(backoffUntil, nowMs + durationMs);
      }
    },
    reset() {
      lastScanAt = -Infinity;
      backoffSetAt = -Infinity;
      backoffUntil = -Infinity;
      steadyScans = 0;
      lastJpegBytes = 0;
      lastFacePresent = undefined;
      lastAcceptedByKind = {};
    },
  };
}

export async function scanNixContinuousVision(
  apiKey: string,
  jpeg: Uint8Array,
  options: {
    locale?: string;
    signal?: AbortSignal;
    fetchImpl?: FetchLike;
  } = {},
): Promise<NixContinuousVisionObservation | undefined> {
  if (!apiKey.trim()) {
    throw new Error("Visão contínua do NIX [stage=continuous_vision code=ERR_MISSING_KEY]: chave Gemini ausente.");
  }
  if (!jpeg.length) {
    throw new Error("Visão contínua do NIX [stage=continuous_vision code=ERR_EMPTY_FRAME]: quadro da câmera vazio.");
  }
  const lang = visionLanguageName(options.locale ?? "pt-BR");
  const prompt =
    "Inspect this desk companion camera frame. Reply with ONLY ONE line using one of these exact prefixes: " +
    `TEXT: <concise transcription in ${lang} if clear readable text, label, note, book or screen text is prominently shown> | ` +
    `OBJECT: <short 3 to 10 word phrase in ${lang} describing a notable object held up or clearly visible on the desk> | ` +
    "NONE (if blurry, empty, or only a plain background/face with no notable object or readable text). " +
    "Prioritize TEXT if readable text is clearly visible. Never identify people by name or guess sensitive traits.";
  const payload = await callGeminiVision(
    "continuous_vision",
    "Visão contínua do NIX",
    apiKey,
    {
      contents: [{
        parts: [
          { text: prompt },
          { inlineData: { mimeType: "image/jpeg", data: encodeJpeg(jpeg) } },
        ],
      }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 120,
        thinkingConfig: { thinkingBudget: 0 },
      },
    },
    options.signal,
    options.fetchImpl ?? fetch,
  );
  return parseNixContinuousVisionResponse(extractGeminiText(payload));
}
