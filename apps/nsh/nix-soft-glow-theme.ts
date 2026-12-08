/**
 * NIX Soft Glow — Sistema de Paleta e Tema Dinâmico (puro TS, reutilizável e testável)
 *
 * Paleta de referência:
 * - Fundo: #151321
 * - Destaque: #B89CFF
 * - Brilho principal: #9D6CFF
 * - Texto: #F2EDFF
 * - Texto secundário: #A79DBB
 */

export interface SoftGlowPalette {
  readonly surfaceHex: string;
  readonly highlightHex: string;
  readonly glowHex: string;
  readonly textHex: string;
  readonly mutedHex: string;
  readonly dividerRgba: string;
  readonly activeFillRgba: string;
  readonly activeBorderRgba: string;
  readonly highlightRgb: readonly [number, number, number];
  readonly glowRgb: readonly [number, number, number];
}

export const DEFAULT_SOFT_GLOW_SURFACE = "#151321";
export const DEFAULT_SOFT_GLOW_HIGHLIGHT = "#B89CFF";
export const DEFAULT_SOFT_GLOW_PRIMARY = "#9D6CFF";
export const DEFAULT_SOFT_GLOW_TEXT = "#F2EDFF";
export const DEFAULT_SOFT_GLOW_MUTED = "#A79DBB";

function parseHexRgb(hex?: string | null): [number, number, number] | null {
  if (!hex || typeof hex !== "string") return null;
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

function rgbToHex(rgb: readonly [number, number, number]): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

function lightenRgb(rgb: readonly [number, number, number], amount: number): [number, number, number] {
  return [
    rgb[0] + (255 - rgb[0]) * amount,
    rgb[1] + (255 - rgb[1]) * amount,
    rgb[2] + (255 - rgb[2]) * amount,
  ];
}

export function rgba(rgb: readonly [number, number, number], alpha: number): string {
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha.toFixed(3)})`;
}

export function resolveSoftGlowPalette(accentHex?: string | null): SoftGlowPalette {
  const custom = parseHexRgb(accentHex);
  const glowRgb: [number, number, number] = custom ?? [157, 108, 255]; // #9D6CFF
  const highlightRgb: [number, number, number] = custom ? lightenRgb(custom, 0.28) : [184, 156, 255]; // #B89CFF

  return {
    surfaceHex: DEFAULT_SOFT_GLOW_SURFACE,
    highlightHex: custom ? rgbToHex(highlightRgb) : DEFAULT_SOFT_GLOW_HIGHLIGHT,
    glowHex: custom ? rgbToHex(glowRgb) : DEFAULT_SOFT_GLOW_PRIMARY,
    textHex: DEFAULT_SOFT_GLOW_TEXT,
    mutedHex: DEFAULT_SOFT_GLOW_MUTED,
    dividerRgba: "rgba(242, 237, 255, 0.042)",
    activeFillRgba: rgba(glowRgb, 0.125),
    activeBorderRgba: rgba(highlightRgb, 0.36),
    highlightRgb,
    glowRgb,
  };
}

export interface SoftGlowCornerBloom {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  readonly clearanceLeft: number;
  readonly clearanceBottom: number;
  /** Alcance horizontal do círculo (onde alpha já é 0,000) além do fim da curva do canto inferior esquerdo. */
  readonly horizontalZeroBeyondCorner: number;
}

/**
 * Calcula um halo circular puro ancorado exclusivamente na curva do canto inferior esquerdo.
 * - ZERO geometria retangular externa (elimina qualquer faixa/base reta horizontal sob o menu).
 * - Garante matematicamente folga >= 4 px antes das bordas esquerda e inferior do `<Canvas>`
 *   no ponto em que a opacidade já atingiu 0,000.
 */
export function computeSoftGlowCornerBloom(
  canvasWidth: number,
  canvasHeight: number,
  inset: number,
  cornerRadius: number,
): SoftGlowCornerBloom {
  const safeInset = Math.max(12, inset);
  const w = Math.max(4, canvasWidth - safeInset * 2);
  const h = Math.max(4, canvasHeight - safeInset * 2);
  const r = Math.max(2, Math.min(cornerRadius, w / 2, h / 2));
  const x = safeInset;
  const y = safeInset;

  const cornerOffset = Math.min(r * 0.62, w * 0.28, h * 0.28);
  const cx = x + cornerOffset;
  const cy = y + h - cornerOffset;

  const maxSafeRadius = Math.min(cx, canvasHeight - cy, cy, canvasWidth - cx) - 4.0;
  const desiredRadius = Math.min(r * 1.42 + 5.5, Math.min(w, h) * 0.44 + 7.5);
  const radius = Math.max(4, Math.min(maxSafeRadius, desiredRadius));

  const dyToBase = y + h - cy; // == cornerOffset
  const dxAtBase = radius > dyToBase ? Math.sqrt(radius * radius - dyToBase * dyToBase) : 0;
  const cornerCurveEndX = x + r;
  const horizontalZeroBeyondCorner = Math.max(0, cx + dxAtBase - cornerCurveEndX);

  return {
    cx,
    cy,
    radius,
    clearanceLeft: cx - radius,
    clearanceBottom: canvasHeight - (cy + radius),
    horizontalZeroBeyondCorner,
  };
}
