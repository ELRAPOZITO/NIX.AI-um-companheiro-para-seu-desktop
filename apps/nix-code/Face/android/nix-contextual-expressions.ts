/**
 * NIX Contextual Expression Engine 1.0
 *
 * Conecta o significado real da conversa (receptive + expressive) ao rosto
 * orgânico do NIX sem adicionar novos elementos gráficos e sem alterar a
 * geometria oficial (olhos retangulares verticais arredondados 58x90 +
 * boquinha original em formato de pílula horizontal 26x5.2).
 *
 * Funcionalidades:
 * - Catálogo parametrizado com 10 expressões autorizadas (Seção 23).
 * - Variações naturais controladas dentro de limites físicos seguros (Seção 47).
 * - Limitador de frequência e supressão em conversas sérias (Seção 48).
 * - Filtro de streaming blindado (`NixExpressiveStreamFilter`) que separa
 *   100% os metadados expressivos do texto exibido no chat e enviado ao TTS (Seções 29-31).
 * - Analisador contextual leve para reação receptiva e cláusulas completas (zero inferência extra).
 * - Buffer de diagnóstico expressivo sem gravar conversas privadas (Seção 55).
 */

import type { SocialContextAnalysis } from "./nix-personality-engine";

export type ContextualExpressionType =
  | "neutral"
  | "playful"
  | "amused"
  | "surprised"
  | "curious"
  | "playful_skeptic"
  | "enthusiastic"
  | "attentive"
  | "reflective"
  | "playful_embarrassed";

export const AUTHORIZED_CONTEXTUAL_EXPRESSIONS: readonly ContextualExpressionType[] = [
  "neutral",
  "playful",
  "amused",
  "surprised",
  "curious",
  "playful_skeptic",
  "enthusiastic",
  "attentive",
  "reflective",
  "playful_embarrassed",
] as const;

const AUTHORIZED_SET = new Set<string>(AUTHORIZED_CONTEXTUAL_EXPRESSIONS);

export type ExpressivityLevel = "discreet" | "natural" | "expressive";

export interface ContextualExpressionSettings {
  readonly enabled: boolean;
  readonly level: ExpressivityLevel;
  /** 0..100 */
  readonly intensity: number;
  /** 0..100 */
  readonly frequency: number;
  /** 0..100 */
  readonly spontaneity: number;
  readonly receptiveEnabled: boolean;
  readonly expressiveEnabled: boolean;
  readonly voiceExpressionsEnabled: boolean;
  readonly reduceInSeriousMode: boolean;
  readonly diagnosticsEnabled: boolean;
}

export const EXPRESSIVITY_LEVEL_PRESETS: Readonly<
  Record<ExpressivityLevel, { label: string; summary: string; intensity: number; frequency: number; spontaneity: number }>
> = {
  discreet: {
    label: "Discreto",
    summary: "Movimentos pequenos e pouco frequentes.",
    intensity: 55,
    frequency: 45,
    spontaneity: 45,
  },
  natural: {
    label: "Natural",
    summary: "Equilíbrio orgânico entre expressividade e repouso.",
    intensity: 80,
    frequency: 72,
    spontaneity: 75,
  },
  expressive: {
    label: "Expressivo",
    summary: "Maior intensidade dentro dos limites da geometria oficial.",
    intensity: 100,
    frequency: 90,
    spontaneity: 90,
  },
};

export const DEFAULT_CONTEXTUAL_EXPRESSION_SETTINGS: ContextualExpressionSettings = {
  enabled: true,
  level: "natural",
  intensity: EXPRESSIVITY_LEVEL_PRESETS.natural.intensity,
  frequency: EXPRESSIVITY_LEVEL_PRESETS.natural.frequency,
  spontaneity: EXPRESSIVITY_LEVEL_PRESETS.natural.spontaneity,
  receptiveEnabled: true,
  expressiveEnabled: true,
  voiceExpressionsEnabled: true,
  reduceInSeriousMode: true,
  diagnosticsEnabled: false,
};

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function sanitizeContextualExpressionSettings(
  raw?: Partial<ContextualExpressionSettings> | null,
): ContextualExpressionSettings {
  const base = DEFAULT_CONTEXTUAL_EXPRESSION_SETTINGS;
  if (!raw || typeof raw !== "object") return { ...base };
  const level: ExpressivityLevel =
    raw.level === "discreet" || raw.level === "natural" || raw.level === "expressive"
      ? raw.level
      : base.level;
  const num = (v: unknown, fb: number) =>
    typeof v === "number" && Number.isFinite(v) ? clamp(Math.round(v), 0, 100) : fb;
  return {
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : base.enabled,
    level,
    intensity: num(raw.intensity, base.intensity),
    frequency: num(raw.frequency, base.frequency),
    spontaneity: num(raw.spontaneity, base.spontaneity),
    receptiveEnabled:
      typeof raw.receptiveEnabled === "boolean" ? raw.receptiveEnabled : base.receptiveEnabled,
    expressiveEnabled:
      typeof raw.expressiveEnabled === "boolean" ? raw.expressiveEnabled : base.expressiveEnabled,
    voiceExpressionsEnabled:
      typeof raw.voiceExpressionsEnabled === "boolean"
        ? raw.voiceExpressionsEnabled
        : base.voiceExpressionsEnabled,
    reduceInSeriousMode:
      typeof raw.reduceInSeriousMode === "boolean"
        ? raw.reduceInSeriousMode
        : base.reduceInSeriousMode,
    diagnosticsEnabled:
      typeof raw.diagnosticsEnabled === "boolean"
        ? raw.diagnosticsEnabled
        : base.diagnosticsEnabled,
  };
}

export function applyExpressivityLevelPreset(
  current: ContextualExpressionSettings,
  level: ExpressivityLevel,
): ContextualExpressionSettings {
  const p = EXPRESSIVITY_LEVEL_PRESETS[level];
  return {
    ...current,
    level,
    intensity: p.intensity,
    frequency: p.frequency,
    spontaneity: p.spontaneity,
  };
}

// ---------------------------------------------------------------------------
// 2. Catálogo Parametrizado de Expressões (Deformações Puras da Geometria Oficial)
// ---------------------------------------------------------------------------

export interface EyeDeformationDelta {
  readonly dx: number;      // deslocamento em unidades faciais
  readonly dy: number;
  readonly scaleX: number;  // delta aditivo em torno de 0 (ex.: +0.05 -> 1.05)
  readonly scaleY: number;  // delta aditivo em torno de 0 (ex.: -0.18 -> 0.82)
  readonly tiltDeg: number; // graus (respeitando limites suaves)
}

export interface MouthDeformationDelta {
  readonly dx: number;
  readonly dy: number;
  readonly widthDelta: number; // delta aditivo em torno de 0
  readonly openDelta: number;  // 0..0.48 (nunca ultrapassa pílula arredondada)
  readonly curveDelta: number; // sutil (-0.18 .. +0.35)
  readonly asymDelta: number;  // sutil (-0.35 .. +0.35)
  readonly tiltDeg: number;
}

export interface ContextualExpressionSpec {
  readonly type: ContextualExpressionType;
  readonly labelPt: string;
  readonly descriptionPt: string;
  readonly defaultIntensity: number;
  readonly defaultDurationMs: number;
  readonly leftEye: EyeDeformationDelta;
  readonly rightEye: EyeDeformationDelta;
  readonly mouth: MouthDeformationDelta;
  readonly jiggleFreqHz: number;
  readonly jiggleAmpY: number;
  readonly jiggleAmpX: number;
  readonly impulseY: number;
  readonly allowMirrorFlip: boolean;
  readonly playfulCategory: boolean;
}

export const CONTEXTUAL_EXPRESSION_CATALOG: Readonly<
  Record<ContextualExpressionType, ContextualExpressionSpec>
> = {
  neutral: {
    type: "neutral",
    labelPt: "Neutra",
    descriptionPt: "Geometria oficial de repouso, boca horizontal em pílula e piscadas naturais.",
    defaultIntensity: 0.0,
    defaultDurationMs: 600,
    leftEye: { dx: 0, dy: 0, scaleX: 0, scaleY: 0, tiltDeg: 0 },
    rightEye: { dx: 0, dy: 0, scaleX: 0, scaleY: 0, tiltDeg: 0 },
    mouth: { dx: 0, dy: 0, widthDelta: 0, openDelta: 0, curveDelta: 0, asymDelta: 0, tiltDeg: 0 },
    jiggleFreqHz: 0,
    jiggleAmpY: 0,
    jiggleAmpX: 0,
    impulseY: 0,
    allowMirrorFlip: false,
    playfulCategory: false,
  },
  playful: {
    type: "playful",
    labelPt: "Brincalhona",
    descriptionPt: "Pequena inclinação do conjunto facial, compressão suave e assimetria leve.",
    defaultIntensity: 0.55,
    defaultDurationMs: 1100,
    leftEye: { dx: 2.2, dy: -2.0, scaleX: 0.04, scaleY: -0.14, tiltDeg: -3.2 },
    rightEye: { dx: 2.2, dy: -0.4, scaleX: 0.02, scaleY: -0.05, tiltDeg: -1.8 },
    mouth: { dx: 2.0, dy: -1.0, widthDelta: 0.08, openDelta: 0.04, curveDelta: 0.16, asymDelta: 0.24, tiltDeg: -2.2 },
    jiggleFreqHz: 2.2,
    jiggleAmpY: 1.2,
    jiggleAmpX: 0.6,
    impulseY: -12,
    allowMirrorFlip: true,
    playfulCategory: true,
  },
  amused: {
    type: "amused",
    labelPt: "Diversão",
    descriptionPt: "Olhos suavemente comprimidos com pequenas chacoalhadinhas elásticas de risadinha.",
    defaultIntensity: 0.68,
    defaultDurationMs: 1450,
    leftEye: { dx: 0, dy: -2.4, scaleX: 0.06, scaleY: -0.24, tiltDeg: -2.6 },
    rightEye: { dx: 0, dy: -2.4, scaleX: 0.06, scaleY: -0.22, tiltDeg: 2.6 },
    mouth: { dx: 0, dy: -1.6, widthDelta: 0.10, openDelta: 0.14, curveDelta: 0.22, asymDelta: 0.08, tiltDeg: 0 },
    jiggleFreqHz: 6.2,
    jiggleAmpY: 2.8,
    jiggleAmpX: 1.0,
    impulseY: -18,
    allowMirrorFlip: true,
    playfulCategory: true,
  },
  surprised: {
    type: "surprised",
    labelPt: "Surpresa",
    descriptionPt: "Expansão rápida e suave dos olhos com pequena abertura vertical da pílula.",
    defaultIntensity: 0.65,
    defaultDurationMs: 950,
    leftEye: { dx: -1.2, dy: -6.5, scaleX: -0.02, scaleY: 0.13, tiltDeg: -1.2 },
    rightEye: { dx: 1.2, dy: -6.5, scaleX: -0.02, scaleY: 0.13, tiltDeg: 1.2 },
    mouth: { dx: 0, dy: -1.2, widthDelta: -0.14, openDelta: 0.36, curveDelta: 0.05, asymDelta: 0, tiltDeg: 0 },
    jiggleFreqHz: 0,
    jiggleAmpY: 0,
    jiggleAmpX: 0,
    impulseY: -26,
    allowMirrorFlip: false,
    playfulCategory: false,
  },
  curious: {
    type: "curious",
    labelPt: "Curiosidade",
    descriptionPt: "Um olho discretamente mais expandido que o outro com pequena inclinação lateral.",
    defaultIntensity: 0.55,
    defaultDurationMs: 1200,
    leftEye: { dx: -2.6, dy: -2.6, scaleX: -0.01, scaleY: 0.08, tiltDeg: -3.2 },
    rightEye: { dx: -2.0, dy: 0.8, scaleX: 0.02, scaleY: -0.06, tiltDeg: -2.0 },
    mouth: { dx: -1.4, dy: 0.4, widthDelta: -0.04, openDelta: 0.0, curveDelta: 0.02, asymDelta: -0.14, tiltDeg: -1.8 },
    jiggleFreqHz: 0,
    jiggleAmpY: 0,
    jiggleAmpX: 0,
    impulseY: -8,
    allowMirrorFlip: true,
    playfulCategory: false,
  },
  playful_skeptic: {
    type: "playful_skeptic",
    labelPt: "Desconfiança brincalhona",
    descriptionPt: 'Compressão assimétrica dos olhos com inclinação leve ("Ah, é?").',
    defaultIntensity: 0.62,
    defaultDurationMs: 1250,
    leftEye: { dx: 2.0, dy: 1.6, scaleX: 0.05, scaleY: -0.26, tiltDeg: 2.8 },
    rightEye: { dx: 2.2, dy: -2.2, scaleX: -0.01, scaleY: 0.06, tiltDeg: -1.8 },
    mouth: { dx: 2.6, dy: 0.4, widthDelta: -0.06, openDelta: 0.0, curveDelta: -0.05, asymDelta: 0.28, tiltDeg: -3.0 },
    jiggleFreqHz: 0,
    jiggleAmpY: 0,
    jiggleAmpX: 0,
    impulseY: -6,
    allowMirrorFlip: true,
    playfulCategory: true,
  },
  enthusiastic: {
    type: "enthusiastic",
    labelPt: "Entusiasmo",
    descriptionPt: "Pequena expansão dos olhos com movimento elástico vibrante e retorno suave.",
    defaultIntensity: 0.72,
    defaultDurationMs: 1350,
    leftEye: { dx: 0, dy: -5.2, scaleX: 0.02, scaleY: 0.11, tiltDeg: -1.6 },
    rightEye: { dx: 0, dy: -5.2, scaleX: 0.02, scaleY: 0.11, tiltDeg: 1.6 },
    mouth: { dx: 0, dy: -1.8, widthDelta: 0.12, openDelta: 0.20, curveDelta: 0.24, asymDelta: 0, tiltDeg: 0 },
    jiggleFreqHz: 4.5,
    jiggleAmpY: 2.4,
    jiggleAmpX: 0,
    impulseY: -24,
    allowMirrorFlip: false,
    playfulCategory: false,
  },
  attentive: {
    type: "attentive",
    labelPt: "Atenciosa",
    descriptionPt: "Olhos relaxados, movimentos reduzidos e boca neutra para momentos sérios ou desabafos.",
    defaultIntensity: 0.45,
    defaultDurationMs: 1600,
    leftEye: { dx: 0, dy: 1.8, scaleX: 0.01, scaleY: -0.06, tiltDeg: 0.8 },
    rightEye: { dx: 0, dy: 1.8, scaleX: 0.01, scaleY: -0.06, tiltDeg: -0.8 },
    mouth: { dx: 0, dy: 0.4, widthDelta: -0.04, openDelta: 0.0, curveDelta: 0.0, asymDelta: 0, tiltDeg: 0 },
    jiggleFreqHz: 0,
    jiggleAmpY: 0,
    jiggleAmpX: 0,
    impulseY: 0,
    allowMirrorFlip: false,
    playfulCategory: false,
  },
  reflective: {
    type: "reflective",
    labelPt: "Reflexiva",
    descriptionPt: "Compressão discreta e estável dos olhos, distinta do Thinking Mode operacional.",
    defaultIntensity: 0.48,
    defaultDurationMs: 1400,
    leftEye: { dx: 3.0, dy: -1.4, scaleX: 0.02, scaleY: -0.10, tiltDeg: -1.2 },
    rightEye: { dx: 3.0, dy: -1.4, scaleX: 0.02, scaleY: -0.10, tiltDeg: -0.8 },
    mouth: { dx: 1.0, dy: 0.6, widthDelta: -0.08, openDelta: 0.0, curveDelta: -0.02, asymDelta: 0.06, tiltDeg: -0.8 },
    jiggleFreqHz: 0,
    jiggleAmpY: 0,
    jiggleAmpX: 0,
    impulseY: 0,
    allowMirrorFlip: true,
    playfulCategory: false,
  },
  playful_embarrassed: {
    type: "playful_embarrassed",
    labelPt: "Constrangimento brincalhão",
    descriptionPt: "Assimetria discreta com olhar lateral leve e compressão momentânea em falhas leves.",
    defaultIntensity: 0.55,
    defaultDurationMs: 1200,
    leftEye: { dx: 5.5, dy: 2.0, scaleX: 0.03, scaleY: -0.16, tiltDeg: 2.2 },
    rightEye: { dx: 5.5, dy: 2.4, scaleX: 0.04, scaleY: -0.20, tiltDeg: 3.0 },
    mouth: { dx: 2.4, dy: 1.0, widthDelta: -0.10, openDelta: 0.02, curveDelta: -0.04, asymDelta: -0.22, tiltDeg: 2.2 },
    jiggleFreqHz: 2.5,
    jiggleAmpY: 0.8,
    jiggleAmpX: 1.2,
    impulseY: 6,
    allowMirrorFlip: true,
    playfulCategory: true,
  },
};

export interface ValidatedExpressionCommand {
  readonly type: ContextualExpressionType;
  readonly role: "receptive" | "expressive" | "preview";
  readonly intensity: number;   // 0..1
  readonly durationMs: number;  // 450..2200
  readonly mirrorFlip: boolean; // variação controlada de lateralidade
  readonly tiltJitterDeg: number;
  readonly source: "model_tag" | "context_analyzer" | "clause_analyzer" | "preview" | "neutral_fallback";
  readonly turnId?: number;
}

export interface ExpressiveDiagnosticRecord {
  readonly atMs: number;
  readonly turnId: number | null;
  readonly operationalState: string;
  readonly receptiveType: ContextualExpressionType | null;
  readonly responseType: ContextualExpressionType | null;
  readonly intensity: number;
  readonly durationMs: number;
  readonly source: string;
  readonly activeModel: string | null;
  readonly overheadMs: number;
  readonly fallbackReason: string | null;
}

// ---------------------------------------------------------------------------
// 3. Validação Estrita de Metadados Expressivos & Filtro de Streaming Blindado
// ---------------------------------------------------------------------------

export function isAuthorizedExpressionType(raw: unknown): raw is ContextualExpressionType {
  return typeof raw === "string" && AUTHORIZED_SET.has(raw.trim().toLowerCase());
}

/** Valida metadado JSON ou tag estruturada vinda do modelo sem jamais permitir propriedades arbitrárias. */
export function validateExpressionMetadata(raw: {
  type?: unknown;
  intensity?: unknown;
  duration_ms?: unknown;
  durationMs?: unknown;
}): { type: ContextualExpressionType; intensity: number; durationMs: number } | null {
  if (!raw || typeof raw !== "object") return null;
  if (!isAuthorizedExpressionType(raw.type)) return null;
  const type = raw.type.trim().toLowerCase() as ContextualExpressionType;
  const spec = CONTEXTUAL_EXPRESSION_CATALOG[type];
  const rawInt = typeof raw.intensity === "number" && Number.isFinite(raw.intensity)
    ? raw.intensity
    : spec.defaultIntensity;
  const rawDur =
    typeof raw.duration_ms === "number" && Number.isFinite(raw.duration_ms)
      ? raw.duration_ms
      : typeof raw.durationMs === "number" && Number.isFinite(raw.durationMs)
        ? raw.durationMs
        : spec.defaultDurationMs;
  return {
    type,
    intensity: clamp(rawInt, 0.15, 1.0),
    durationMs: Math.round(clamp(rawDur, 450, 2200)),
  };
}

/** Remove qualquer marca de controle expressivo remanescente de um texto completo (chat ou TTS). */
export function stripExpressiveControlTags(raw: string): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .replace(/\[\[\s*nix_expr\s*:[^\]]*\]\]/gi, "")
    .replace(/<\s*nix_expr\b[^>]*\/?\s*>/gi, "")
    .replace(/\[\s*EXPRESS[AÃ]O\s*:[^\]]*\]/gi, "")
    .replace(/^\s*\{\s*"(?:reaction|response_expression|expression)"\s*:[\s\S]*?\}\s*(?=\S)/i, "")
    .replace(/^\s+/, (m) => (m.includes("\n") ? "" : ""));
}

const STREAM_TAG_COMPLETE_RX =
  /\[\[\s*nix_expr\s*:\s*([a-z_]+)(?:\s*:\s*([0-9.]+))?(?:\s*:\s*([0-9]+))?\s*\]\]/i;
const STREAM_XML_TAG_COMPLETE_RX =
  /<\s*nix_expr\s+type=["']?([a-z_]+)["']?(?:\s+intensity=["']?([0-9.]+)["']?)?[^>]*\/?\s*>/i;
const STREAM_BRACKET_PT_RX = /\[\s*EXPRESS[AÃ]O\s*:\s*([^\]]+)\]/i;

const PT_ALIAS_MAP: Record<string, ContextualExpressionType> = {
  neutro: "neutral",
  neutra: "neutral",
  brincalhao: "playful",
  brincalhona: "playful",
  divertido: "amused",
  diversao: "amused",
  surpreso: "surprised",
  surpresa: "surprised",
  curioso: "curious",
  curiosidade: "curious",
  desconfiado: "playful_skeptic",
  entusiasmo: "enthusiastic",
  entusiasmado: "enthusiastic",
  atencioso: "attentive",
  atenciosa: "attentive",
  reflexivo: "reflective",
  reflexiva: "reflective",
  constrangido: "playful_embarrassed",
};

/**
 * Filtro de streaming seguro contra tags fragmentadas entre chunks.
 * Garante que NENHUM metadado expressivo (`[[nix_expr:...]]`, `<nix_expr .../>`, `[EXPRESSAO:...]`)
 * jamais apareça no Compact Side Chat nem seja lido pelo sintetizador de voz.
 */
export class NixExpressiveStreamFilter {
  private pending = "";
  private extracted: Array<{ type: ContextualExpressionType; intensity: number; durationMs: number }> = [];

  reset(): void {
    this.pending = "";
    this.extracted = [];
  }

  push(chunk: unknown): {
    readonly cleanText: string;
    readonly expressions: readonly { type: ContextualExpressionType; intensity: number; durationMs: number }[];
  } {
    if (typeof chunk !== "string" || !chunk) {
      return { cleanText: "", expressions: [] };
    }
    this.pending += chunk;
    const found: Array<{ type: ContextualExpressionType; intensity: number; durationMs: number }> = [];
    let output = "";

    while (this.pending.length > 0) {
      // 1. Procura início de possível tag de controle: "[[", "<nix_expr", "[EXPRESS"
      const idxDoubleBracket = this.pending.indexOf("[[");
      const idxXml = this.pending.toLowerCase().indexOf("<nix_expr");
      const idxPt = this.pending.search(/\[\s*EXPRESS/i);

      const candidates = [idxDoubleBracket, idxXml, idxPt].filter((i) => i >= 0);
      if (candidates.length === 0) {
        // Verifica se termina com prefixo parcial de uma tag (ex.: "[" ou "<nix_")
        const tailHold = this.findPartialTagSuffix(this.pending);
        if (tailHold > 0) {
          output += this.pending.slice(0, this.pending.length - tailHold);
          this.pending = this.pending.slice(this.pending.length - tailHold);
        } else {
          output += this.pending;
          this.pending = "";
        }
        break;
      }

      const start = Math.min(...candidates);
      if (start > 0) {
        output += this.pending.slice(0, start);
        this.pending = this.pending.slice(start);
      }

      // Agora `this.pending` começa exatamente no marcador de abertura
      if (this.pending.startsWith("[[")) {
        const closeIdx = this.pending.indexOf("]]");
        if (closeIdx < 0) {
          // Aguarda próximo token se ainda dentro do tamanho razoável de uma tag
          if (this.pending.length > 72) {
            output += this.pending.slice(0, 2);
            this.pending = this.pending.slice(2);
            continue;
          }
          break;
        }
        const rawTag = this.pending.slice(0, closeIdx + 2);
        this.pending = this.pending.slice(closeIdx + 2);
        const match = STREAM_TAG_COMPLETE_RX.exec(rawTag);
        if (match) {
          const v = validateExpressionMetadata({
            type: match[1],
            intensity: match[2] ? Number(match[2]) : undefined,
            durationMs: match[3] ? Number(match[3]) : undefined,
          });
          if (v) {
            found.push(v);
            this.extracted.push(v);
          }
          // Consome espaço inicial imediato após tag no início da resposta
          if (output.length === 0) {
            this.pending = this.pending.replace(/^[ \t]+/, "");
          }
        } else if (!/nix_expr/i.test(rawTag)) {
          // Não era tag do NIX — preserva texto literal do usuário/modelo
          output += rawTag;
        }
        continue;
      }

      if (this.pending.toLowerCase().startsWith("<nix_expr")) {
        const closeIdx = this.pending.indexOf(">");
        if (closeIdx < 0) {
          if (this.pending.length > 96) {
            output += this.pending.slice(0, 9);
            this.pending = this.pending.slice(9);
            continue;
          }
          break;
        }
        const rawTag = this.pending.slice(0, closeIdx + 1);
        this.pending = this.pending.slice(closeIdx + 1);
        const match = STREAM_XML_TAG_COMPLETE_RX.exec(rawTag);
        if (match) {
          const v = validateExpressionMetadata({
            type: match[1],
            intensity: match[2] ? Number(match[2]) : undefined,
          });
          if (v) {
            found.push(v);
            this.extracted.push(v);
          }
        }
        continue;
      }

      // [EXPRESSAO: ...] legado/indesejado — remove sempre do texto visível
      const closeBracket = this.pending.indexOf("]");
      if (closeBracket < 0) {
        if (this.pending.length > 48) {
          output += this.pending.slice(0, 1);
          this.pending = this.pending.slice(1);
          continue;
        }
        break;
      }
      const rawPt = this.pending.slice(0, closeBracket + 1);
      this.pending = this.pending.slice(closeBracket + 1);
      const mPt = STREAM_BRACKET_PT_RX.exec(rawPt);
      if (mPt) {
        const key = mPt[1]
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .trim();
        const mapped = PT_ALIAS_MAP[key];
        if (mapped) {
          const v = validateExpressionMetadata({ type: mapped });
          if (v) {
            found.push(v);
            this.extracted.push(v);
          }
        }
      }
    }

    return { cleanText: output, expressions: found };
  }

  /** Descarrega qualquer sobra no fim da resposta, eliminando tags truncadas/incompletas. */
  flush(): string {
    const rest = this.pending;
    this.pending = "";
    if (!rest) return "";
    // Se sobrou uma tag claramente incompleta do NIX (`[[nix_expr:...` ou `<nix_expr...`), descarta
    if (/^\[\[\s*nix_expr/i.test(rest) || /^<\s*nix_expr/i.test(rest) || /^\[\s*EXPRESS/i.test(rest)) {
      return "";
    }
    return stripExpressiveControlTags(rest);
  }

  getAllExtracted(): readonly { type: ContextualExpressionType; intensity: number; durationMs: number }[] {
    return [...this.extracted];
  }

  private findPartialTagSuffix(text: string): number {
    const prefixes = ["[[nix_expr", "[[", "<nix_expr", "[EXPRESS", "[express"];
    const maxLen = Math.min(text.length, 10);
    for (let len = maxLen; len >= 1; len--) {
      const tail = text.slice(text.length - len);
      for (const p of prefixes) {
        if (p.toLowerCase().startsWith(tail.toLowerCase())) {
          return len;
        }
      }
    }
    return 0;
  }
}

// ---------------------------------------------------------------------------
// 4. Coordenador de Expressões Receptivas & Expressivas + Variações + Limites
// ---------------------------------------------------------------------------

function normalizeSimple(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Analisa uma cláusula completa da própria resposta do NIX para modelos que não emitem tags explícitas. */
export function inferResponseExpressionFromClause(
  clause: string,
  social: SocialContextAnalysis,
): { type: ContextualExpressionType; intensity: number } | null {
  const norm = normalizeSimple(clause);
  if (norm.length < 10) return null;

  if (social.kind === "serious" || social.kind === "venting") {
    return { type: "attentive", intensity: 0.45 };
  }

  // Risada / piada evidente na resposta do próprio NIX
  if (/\b(k{3,}|haha+|hehe+|rsrs+)\b/.test(norm) || /\b(exodo\s+dos\s+bugs|apocalipse\s+dos\s+bugs|manutencao\s+preventiva|olhinhos)\b/.test(norm)) {
    return { type: "amused", intensity: 0.64 };
  }

  // Entusiasmo / comemoração
  if (/[!]{1,3}$/.test(clause.trim()) && /\b(parabens|incrivel|mandou\s+bem|conseguimos|show|demais|empresario|mil\b|sensacional|arrasou)\b/.test(norm)) {
    return { type: "enthusiastic", intensity: 0.68 };
  }

  // Surpresa exclamativa
  if (/\?!|\b(nossa|caramba|serio\?|uau|eita)\b/.test(norm)) {
    return { type: "surprised", intensity: 0.58 };
  }

  // Provocação leve / "Ah, é?"
  if (/\b(ah,?\s+e\?|sei\s+sei|sera\s+mesmo|quero\s+ver|duvido)\b/.test(norm)) {
    return { type: "playful_skeptic", intensity: 0.58 };
  }

  // Pequena correção brincalhona de falha própria
  if (/\b(ops|foi\s+mal|vacilei|erro\s+meu|me\s+empolguei)\b/.test(norm)) {
    return { type: "playful_embarrassed", intensity: 0.52 };
  }

  // Continuidade de brincadeira ativa mesmo sem risada explícita
  if (social.kind === "playful_joke" && social.humorAllowed) {
    return { type: "playful", intensity: 0.52 };
  }

  // Pergunta curiosa do NIX
  if (clause.trim().endsWith("?") && social.kind === "casual" && norm.length <= 120) {
    return { type: "curious", intensity: 0.46 };
  }

  return null;
}

export class NixContextualExpressionCoordinator {
  private settings: ContextualExpressionSettings = { ...DEFAULT_CONTEXTUAL_EXPRESSION_SETTINGS };
  private lastTriggeredAtMs = -10_000;
  private lastExpressionType: ContextualExpressionType = "neutral";
  private consecutiveExpressiveTurns = 0;
  private variationSeed = 0x51a7c3;
  private diagnostics: ExpressiveDiagnosticRecord[] = [];
  private listeners = new Set<() => void>();

  getSettings(): ContextualExpressionSettings {
    return { ...this.settings };
  }

  updateSettings(patch: Partial<ContextualExpressionSettings>): ContextualExpressionSettings {
    this.settings = sanitizeContextualExpressionSettings({ ...this.settings, ...patch });
    this.notify();
    return this.getSettings();
  }

  resetSettings(): ContextualExpressionSettings {
    this.settings = { ...DEFAULT_CONTEXTUAL_EXPRESSION_SETTINGS };
    this.notify();
    return this.getSettings();
  }

  getDiagnostics(): readonly ExpressiveDiagnosticRecord[] {
    return [...this.diagnostics];
  }

  clearDiagnostics(): void {
    this.diagnostics = [];
    this.notify();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  private nextUnitRand(): number {
    let x = this.variationSeed | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.variationSeed = x;
    return ((x >>> 0) % 10000) / 10000;
  }

  private recordDiag(rec: ExpressiveDiagnosticRecord): void {
    this.diagnostics = [rec, ...this.diagnostics].slice(0, 24);
    this.notify();
  }

  /**
   * Decide a expressão receptiva (baixa latência) ao receber a mensagem do usuário.
   * Retorna `null` (neutro) quando não houver evidência contextual suficiente ou
   * quando o limitador de frequência pedir repouso natural.
   */
  decideReceptiveExpression(input: {
    readonly social: SocialContextAnalysis;
    readonly turnId: number;
    readonly activeModel?: string | null;
    readonly nowMs?: number;
  }): ValidatedExpressionCommand | null {
    const startMs = input.nowMs ?? Date.now();
    if (!this.settings.enabled || !this.settings.receptiveEnabled) {
      this.recordDiag({
        atMs: startMs,
        turnId: input.turnId,
        operationalState: "receptive",
        receptiveType: null,
        responseType: null,
        intensity: 0,
        durationMs: 0,
        source: "neutral_fallback",
        activeModel: input.activeModel ?? null,
        overheadMs: 0,
        fallbackReason: "Expressões receptivas desativadas nas configurações.",
      });
      return null;
    }

    const { social } = input;
    let candidate: ContextualExpressionType | null = null;
    let baseIntensity = 0.5;

    switch (social.kind) {
      case "serious":
      case "venting":
        candidate = "attentive";
        baseIntensity = this.settings.reduceInSeriousMode ? 0.36 : 0.48;
        break;
      case "frustration":
        candidate = "attentive";
        baseIntensity = 0.42;
        break;
      case "celebration":
        candidate = "surprised";
        baseIntensity = 0.64;
        break;
      case "playful_joke":
        if (!social.humorAllowed) {
          candidate = null;
        } else if (social.isFriendlyTease) {
          candidate = "playful_skeptic";
          baseIntensity = 0.60;
        } else if (social.isHyperboleOrIrony || social.jokeContinuation) {
          candidate = "playful";
          baseIntensity = 0.54;
        } else {
          candidate = "playful";
          baseIntensity = 0.48;
        }
        break;
      case "technical":
        // Técnico puro mantém neutro na maior parte do tempo (ou reflexivo muito discreto)
        candidate = null;
        break;
      case "objective":
      case "ambiguous":
      case "casual":
        candidate = null;
        break;
    }

    if (!candidate) {
      this.consecutiveExpressiveTurns = 0;
      this.recordDiag({
        atMs: startMs,
        turnId: input.turnId,
        operationalState: "receptive",
        receptiveType: "neutral",
        responseType: null,
        intensity: 0,
        durationMs: 0,
        source: "neutral_fallback",
        activeModel: input.activeModel ?? null,
        overheadMs: 0,
        fallbackReason: `Contexto '${social.kind}' sem necessidade de reação prévia.`,
      });
      return null;
    }

    return this.buildControlledCommand({
      type: candidate,
      role: "receptive",
      baseIntensity,
      social,
      source: "context_analyzer",
      turnId: input.turnId,
      activeModel: input.activeModel,
      nowMs: startMs,
    });
  }

  /**
   * Decide a expressão expressiva durante a resposta do próprio NIX
   * (seja via metadado estruturado do modelo ou por análise de cláusula completa).
   */
  decideResponseExpression(input: {
    readonly rawType: ContextualExpressionType;
    readonly rawIntensity?: number;
    readonly rawDurationMs?: number;
    readonly source: "model_tag" | "clause_analyzer";
    readonly social: SocialContextAnalysis;
    readonly isVoiceTurn?: boolean;
    readonly turnId: number;
    readonly activeModel?: string | null;
    readonly nowMs?: number;
  }): ValidatedExpressionCommand | null {
    const now = input.nowMs ?? Date.now();
    if (!this.settings.enabled || !this.settings.expressiveEnabled) {
      return null;
    }
    if (input.isVoiceTurn && !this.settings.voiceExpressionsEnabled) {
      return null;
    }
    if (input.rawType === "neutral") {
      return null;
    }

    const spec = CONTEXTUAL_EXPRESSION_CATALOG[input.rawType];
    // Barreira estrita: NUNCA dispara expressões brincalhonas/divertidas em contexto sério ou desabafo
    if (
      spec.playfulCategory &&
      (input.social.kind === "serious" ||
        input.social.kind === "venting" ||
        (input.social.kind === "frustration" && !input.social.isHyperboleOrIrony))
    ) {
      this.recordDiag({
        atMs: now,
        turnId: input.turnId,
        operationalState: "responding",
        receptiveType: null,
        responseType: "attentive",
        intensity: 0.35,
        durationMs: 1200,
        source: "neutral_fallback",
        activeModel: input.activeModel ?? null,
        overheadMs: 0,
        fallbackReason: `Expressão '${input.rawType}' bloqueada em contexto '${input.social.kind}'.`,
      });
      return this.buildControlledCommand({
        type: "attentive",
        role: "expressive",
        baseIntensity: 0.36,
        social: input.social,
        source: "context_analyzer",
        turnId: input.turnId,
        activeModel: input.activeModel,
        nowMs: now,
      });
    }

    return this.buildControlledCommand({
      type: input.rawType,
      role: "expressive",
      baseIntensity: input.rawIntensity ?? spec.defaultIntensity,
      baseDurationMs: input.rawDurationMs ?? spec.defaultDurationMs,
      social: input.social,
      source: input.source,
      turnId: input.turnId,
      activeModel: input.activeModel,
      nowMs: now,
    });
  }

  /** Gera comando de pré-visualização limpa para as Configurações (ignora cooldown). */
  buildPreviewCommand(type: ContextualExpressionType): ValidatedExpressionCommand {
    const spec = CONTEXTUAL_EXPRESSION_CATALOG[type];
    const scale = clamp(this.settings.intensity / 100, 0.25, 1.15);
    return {
      type,
      role: "preview",
      intensity: clamp(spec.defaultIntensity * scale, 0.25, 1.0),
      durationMs: spec.defaultDurationMs,
      mirrorFlip: false,
      tiltJitterDeg: 0,
      source: "preview",
    };
  }

  private buildControlledCommand(input: {
    readonly type: ContextualExpressionType;
    readonly role: "receptive" | "expressive";
    readonly baseIntensity: number;
    readonly baseDurationMs?: number;
    readonly social: SocialContextAnalysis;
    readonly source: "model_tag" | "context_analyzer" | "clause_analyzer";
    readonly turnId: number;
    readonly activeModel?: string | null;
    readonly nowMs: number;
  }): ValidatedExpressionCommand | null {
    const spec = CONTEXTUAL_EXPRESSION_CATALOG[input.type];
    // Cooldown adaptativo pela configuração de frequência (frequência baixa -> cooldown mais longo)
    const minCooldownMs = Math.round(
      clamp(2600 - (this.settings.frequency / 100) * 1900, 700, 2600),
    );
    const elapsed = input.nowMs - this.lastTriggeredAtMs;
    const isSameAsLast = this.lastExpressionType === input.type;

    if (input.role === "expressive" && elapsed < minCooldownMs && isSameAsLast) {
      this.recordDiag({
        atMs: input.nowMs,
        turnId: input.turnId,
        operationalState: "responding",
        receptiveType: null,
        responseType: null,
        intensity: 0,
        durationMs: 0,
        source: "neutral_fallback",
        activeModel: input.activeModel ?? null,
        overheadMs: 0,
        fallbackReason: `Cooldown anti-repetição ativo (${elapsed} ms < ${minCooldownMs} ms).`,
      });
      return null;
    }

    // Limite anti-fadiga: após muitas expressões seguidas com frequência reduzida, reduz intensidade
    const fatigueFactor =
      this.consecutiveExpressiveTurns >= 3 && this.settings.frequency < 75 ? 0.78 : 1.0;

    // Variação controlada (Seção 47): nunca muda categoria, varia apenas duração, intensidade e lateralidade
    const r1 = this.nextUnitRand();
    const r2 = this.nextUnitRand();
    const r3 = this.nextUnitRand();
    const spontRatio = clamp(this.settings.spontaneity / 100, 0, 1);

    const intensityScale = clamp(this.settings.intensity / 100, 0.25, 1.15);
    const seriousScale =
      this.settings.reduceInSeriousMode &&
      (input.social.kind === "serious" || input.social.kind === "venting")
        ? 0.72
        : 1.0;

    const variedIntensity = clamp(
      input.baseIntensity * intensityScale * seriousScale * fatigueFactor * (0.9 + r1 * 0.2 * spontRatio),
      0.18,
      1.0,
    );
    const baseDur = input.baseDurationMs ?? spec.defaultDurationMs;
    const variedDuration = Math.round(
      clamp(baseDur * (0.9 + r2 * 0.22 * spontRatio), 450, 2200),
    );
    const mirrorFlip = spec.allowMirrorFlip && r3 > 0.5;
    const tiltJitterDeg = Number((((r1 - 0.5) * 1.1) * spontRatio).toFixed(2));

    this.lastTriggeredAtMs = input.nowMs;
    this.lastExpressionType = input.type;
    this.consecutiveExpressiveTurns += 1;

    this.recordDiag({
      atMs: input.nowMs,
      turnId: input.turnId,
      operationalState: input.role === "receptive" ? "receptive" : "responding",
      receptiveType: input.role === "receptive" ? input.type : null,
      responseType: input.role === "expressive" ? input.type : null,
      intensity: Number(variedIntensity.toFixed(2)),
      durationMs: variedDuration,
      source: input.source,
      activeModel: input.activeModel ?? null,
      overheadMs: 0,
      fallbackReason: null,
    });

    return {
      type: input.type,
      role: input.role,
      intensity: Number(variedIntensity.toFixed(2)),
      durationMs: variedDuration,
      mirrorFlip,
      tiltJitterDeg,
      source: input.source,
      turnId: input.turnId,
    };
  }
}
