/**
 * Motor de Tema Dinâmico NIX & Amber — Material 3 Expressive + Pure Black OLED.
 *
 * Centraliza tokens de cor, superfícies em camadas, cantos conectados de listas agrupadas
 * (20 px externos / 4 px internos), escalas de espaçamento em grade de 4 px, curvas de
 * transição suaves e interpolação de cores ao alternar entre NIX e Amber.
 *
 * 100% identidade própria NIX & Amber. Licença: GNU GPL-3.0-only (zero telemetria).
 */

export type NixThemeCharacter = "amber" | "nix";
export type NixBackgroundStyle = "circles" | "rings" | "particles" | "none";
export type ConnectedSegmentPosition = "single" | "top" | "middle" | "bottom";

export interface CornerRadii {
  readonly topLeft: number;
  readonly topRight: number;
  readonly bottomLeft: number;
  readonly bottomRight: number;
}

export interface NixSurfacePalette {
  readonly character: NixThemeCharacter;
  readonly pureBlackOled: boolean;
  /** Fundo base da janela/tela (nunca branco). */
  readonly background: string;
  readonly surface: string;
  readonly surfaceDim: string;
  readonly surfaceContainerLowest: string;
  readonly surfaceContainerLow: string;
  readonly surfaceContainer: string;
  readonly surfaceContainerHigh: string;
  readonly surfaceContainerHighest: string;
  /** Acento principal do personagem ativo (NIX lilás / Amber rosé). */
  readonly primary: string;
  readonly onPrimary: string;
  readonly primaryContainer: string;
  readonly onPrimaryContainer: string;
  readonly secondary: string;
  readonly tertiary: string;
  readonly onSurface: string;
  readonly onSurfaceVariant: string;
  readonly outline: string;
  readonly outlineVariant: string;
  readonly divider: string;
  /** Cor da luz difusa / Ambient Glow do personagem ativo. */
  readonly glowColor: string;
  /** Três cores tonais suaves para os fundos animados GPU/Canvas. */
  readonly bgPalette: readonly [string, string, string];
  readonly okBg: string;
  readonly okBorder: string;
  readonly okText: string;
  readonly warnBg: string;
  readonly warnBorder: string;
  readonly warnText: string;
  readonly dangerBg: string;
  readonly dangerBorder: string;
  readonly dangerText: string;
}

/** Escala espacial em grade de 4 px e raios Material 3 Expressive. */
export const NIX_METRICS = {
  spaceXs: 4,
  spaceSm: 8,
  spaceMd: 12,
  spaceLg: 16,
  spaceXl: 24,
  cornerInner: 4,
  cornerSm: 8,
  cornerMd: 12,
  cornerLg: 16,
  cornerCard: 20,
  cornerSheet: 28,
  cornerPill: 999,
  segmentGap: 2,
  minTouch: 48,
  tallTouch: 52,
  headerActionSize: 40,
  iconSize: 24,
  iconTileSize: 40,
  motionDurationMs: 220,
  motionShortMs: 180,
  themeTransitionMs: 340,
  pressedScale: 0.97,
} as const;

export const NIX_CHARACTER_PRESETS: Readonly<
  Record<
    NixThemeCharacter,
    {
      readonly primary: string;
      readonly onPrimary: string;
      readonly secondary: string;
      readonly tertiary: string;
      readonly glowColor: string;
      readonly bgPalette: readonly [string, string, string];
    }
  >
> = {
  nix: {
    primary: "#cabaff",
    onPrimary: "#1d1236",
    secondary: "#9e86ff",
    tertiary: "#8fc4ff",
    glowColor: "#9e86ff",
    bgPalette: ["#cabaff", "#9e86ff", "#88b8ff"],
  },
  amber: {
    primary: "#f7c3d6",
    onPrimary: "#2f1120",
    secondary: "#f384ac",
    tertiary: "#f6c9a8",
    glowColor: "#f384ac",
    bgPalette: ["#f7c3d6", "#f384ac", "#e5a8d8"],
  },
};

export function parseHexRgb(hex: string): readonly [number, number, number] {
  const clean = /^#[0-9a-f]{6}$/i.test(hex.trim()) ? hex.trim().slice(1) : "cabaff";
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${clamp(r).toString(16).padStart(2, "0")}${clamp(g).toString(16).padStart(2, "0")}${clamp(b).toString(16).padStart(2, "0")}`;
}

export function rgbaHex(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

/** Interpola suavemente duas cores hex (#RRGGBB) para transições fluidas NIX ↔ Amber. */
export function lerpHexColor(fromHex: string, toHex: string, progress: number): string {
  const t = Math.max(0, Math.min(1, progress));
  if (t <= 0) return fromHex;
  if (t >= 1) return toHex;
  const [r1, g1, b1] = parseHexRgb(fromHex);
  const [r2, g2, b2] = parseHexRgb(toHex);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

/**
 * Calcula os raios de borda de um item em um grupo conectado de configurações:
 * - Cantos externos do grupo: 20 px
 * - Cantos internos onde duas linhas se encontram: 4 px
 * - Item isolado ("single"): 20 px nos 4 cantos.
 */
export function connectedCardRadius(position: ConnectedSegmentPosition): CornerRadii {
  const outer = NIX_METRICS.cornerCard;
  const inner = NIX_METRICS.cornerInner;
  switch (position) {
    case "top":
      return { topLeft: outer, topRight: outer, bottomLeft: inner, bottomRight: inner };
    case "middle":
      return { topLeft: inner, topRight: inner, bottomLeft: inner, bottomRight: inner };
    case "bottom":
      return { topLeft: inner, topRight: inner, bottomLeft: outer, bottomRight: outer };
    default:
      return { topLeft: outer, topRight: outer, bottomLeft: outer, bottomRight: outer };
  }
}

export function segmentPositionForIndex(index: number, count: number): ConnectedSegmentPosition {
  if (count <= 1) return "single";
  if (index <= 0) return "top";
  if (index >= count - 1) return "bottom";
  return "middle";
}

/**
 * Raios para grupo conectado horizontal de botões segmentados (ex.: "Só na tomada" | "Sempre").
 * O item selecionado arredonda totalmente em pílula; os adjacentes mantêm canto interno de 6 px.
 */
export function connectedPillRadius(index: number, count: number, selected: boolean): CornerRadii {
  const pill = 999;
  const inner = selected ? pill : 6;
  if (count <= 1 || selected) {
    return { topLeft: pill, topRight: pill, bottomLeft: pill, bottomRight: pill };
  }
  if (index === 0) {
    return { topLeft: pill, topRight: inner, bottomLeft: pill, bottomRight: inner };
  }
  if (index === count - 1) {
    return { topLeft: inner, topRight: pill, bottomLeft: inner, bottomRight: pill };
  }
  return { topLeft: inner, topRight: inner, bottomLeft: inner, bottomRight: inner };
}

/** Resolve o conjunto completo de superfícies Material 3 para NIX ou Amber (+ modo Preto Puro OLED). */
export function resolveNixSurfacePalette(options: {
  readonly character: NixThemeCharacter;
  readonly pureBlackOled?: boolean;
  readonly accentOverride?: string;
  readonly glowOverride?: string;
}): NixSurfacePalette {
  const isNix = options.character === "nix";
  const oled = Boolean(options.pureBlackOled);
  const preset = NIX_CHARACTER_PRESETS[options.character];
  const primary =
    options.accentOverride && /^#[0-9a-f]{6}$/i.test(options.accentOverride)
      ? options.accentOverride
      : preset.primary;
  const glowColor =
    options.glowOverride && /^#[0-9a-f]{6}$/i.test(options.glowOverride)
      ? options.glowOverride
      : preset.glowColor;

  const baseBg = oled ? "#000000" : isNix ? "#0c0a14" : "#110b10";
  const surface = oled ? "#000000" : isNix ? "#120f1e" : "#170f17";
  const surfaceDim = oled ? "#000000" : "#08060c";

  // Superfícies limpas e estáveis nas configurações (alinhadas ao Duo WebView)
  const containerLowest = oled ? "rgba(10, 9, 14, 0.96)" : "rgba(12, 10, 20, 0.86)";
  const containerLow = oled
    ? isNix
      ? "rgba(17, 14, 28, 0.94)"
      : "rgba(21, 14, 22, 0.94)"
    : isNix
      ? "rgba(24, 19, 40, 0.92)"
      : "rgba(31, 20, 32, 0.92)";
  const container = oled
    ? isNix
      ? "rgba(20, 17, 32, 0.96)"
      : "rgba(24, 17, 26, 0.96)"
    : isNix
      ? "rgba(28, 22, 46, 0.94)"
      : "rgba(36, 24, 38, 0.94)";
  const containerHigh = oled
    ? isNix
      ? "rgba(28, 23, 44, 0.96)"
      : "rgba(34, 23, 36, 0.96)"
    : isNix
      ? "rgba(37, 29, 60, 0.95)"
      : "rgba(46, 30, 49, 0.95)";
  const containerHighest = oled
    ? rgbaHex(primary, 0.16)
    : rgbaHex(primary, 0.20);

  return {
    character: options.character,
    pureBlackOled: oled,
    background: baseBg,
    surface,
    surfaceDim,
    surfaceContainerLowest: containerLowest,
    surfaceContainerLow: containerLow,
    surfaceContainer: container,
    surfaceContainerHigh: containerHigh,
    surfaceContainerHighest: containerHighest,
    primary,
    onPrimary: preset.onPrimary,
    primaryContainer: rgbaHex(primary, oled ? 0.18 : 0.16),
    onPrimaryContainer: primary,
    secondary: preset.secondary,
    tertiary: preset.tertiary,
    onSurface: isNix ? "#f6f3ff" : "#fdf1f6",
    onSurfaceVariant: isNix ? "#bab2d2" : "#cfb5c3",
    outline: rgbaHex(primary, 0.34),
    outlineVariant: rgbaHex(primary, oled ? 0.15 : 0.17),
    divider: rgbaHex(primary, 0.13),
    glowColor,
    bgPalette: [primary, glowColor, preset.tertiary],
    okBg: "rgba(127, 224, 160, 0.13)",
    okBorder: "rgba(127, 224, 160, 0.34)",
    okText: "#8ce8ae",
    warnBg: rgbaHex(primary, 0.14),
    warnBorder: rgbaHex(primary, 0.40),
    warnText: primary,
    dangerBg: "rgba(255, 132, 148, 0.12)",
    dangerBorder: "rgba(255, 132, 148, 0.38)",
    dangerText: "#ffadb8",
  };
}

export function sanitizeBackgroundStyle(raw: unknown): NixBackgroundStyle {
  if (raw === "circles" || raw === "rings" || raw === "particles" || raw === "none") {
    return raw;
  }
  return "circles";
}
