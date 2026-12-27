import { signal } from "nsh";
import {
  resolveNixSurfacePalette,
  rgbaHex,
  type NixSurfacePalette,
} from "../nix-theme-tokens";
import { nixPureBlackOled } from "../nix-theme-runtime";

export type DuoThemeId = "rose" | "gold" | "ai" | "ai-blue";
export type DuoHeaderMode = "gradient" | "transparent";

export interface DuoPalette {
  theme: DuoThemeId;
  pureBlackOled: boolean;
  accent: string;
  accentText: string;
  accentSoft: string;
  accentLine: string;
  tint: string;
  glow: number;
  headerMode: DuoHeaderMode;
  pageBg: string;
  headerBg: string;
  surface: string;
  surfaceStrong: string;
  surfaceInset: string;
  border: string;
  divider: string;
  text: string;
  muted: string;
  tileBg: string;
  tileBorder: string;
  bgPalette: readonly [string, string, string];
  okBg: string;
  okBorder: string;
  okText: string;
  warnBg: string;
  warnBorder: string;
  warnText: string;
  surfaceTokens: NixSurfacePalette;
}

export function resolveDuoPalette(options: {
  theme?: DuoThemeId;
  accent?: string;
  tint?: string;
  glow?: number;
  headerMode?: DuoHeaderMode;
  pureBlackOled?: boolean;
}): DuoPalette {
  const theme: DuoThemeId = options.theme ?? "rose";
  const isAi = theme === "ai" || theme === "ai-blue";
  const oled = options.pureBlackOled ?? nixPureBlackOled();

  const defaultAccent =
    theme === "gold"
      ? "#efd39a"
      : theme === "ai"
        ? "#cabaff"
        : theme === "ai-blue"
          ? "#9fd7ff"
          : "#f7c3d6";
  const accent =
    options.accent && /^#[0-9a-f]{6}$/i.test(options.accent)
      ? options.accent
      : defaultAccent;
  const tint =
    options.tint && /^#[0-9a-f]{6}$/i.test(options.tint)
      ? options.tint
      : theme === "gold"
        ? "#e69a34"
        : theme === "ai"
          ? "#9e86ff"
          : theme === "ai-blue"
            ? "#277aff"
            : "#f384ac";
  const accentText =
    theme === "gold"
      ? "#3a2410"
      : theme === "ai"
        ? "#1d1236"
        : theme === "ai-blue"
          ? "#0d2236"
          : "#2f1120";
  const rawGlow = Number.isFinite(options.glow) ? (options.glow as number) : 45;
  const glow = Math.max(0, Math.min(1, rawGlow > 1 ? rawGlow / 100 : rawGlow));
  const headerMode: DuoHeaderMode = options.headerMode === "transparent" ? "transparent" : "gradient";

  const surfaceTokens = resolveNixSurfacePalette({
    character: isAi ? "nix" : "amber",
    pureBlackOled: oled,
    accentOverride: accent,
    glowOverride: tint,
  });

  return {
    theme,
    pureBlackOled: oled,
    accent,
    accentText,
    accentSoft: surfaceTokens.primaryContainer,
    accentLine: surfaceTokens.outline,
    tint,
    glow,
    headerMode,
    pageBg: surfaceTokens.background,
    headerBg: "rgba(0, 0, 0, 0)",
    surface: surfaceTokens.surfaceContainer,
    surfaceStrong: surfaceTokens.surfaceContainerHigh,
    surfaceInset: surfaceTokens.surfaceContainerLowest,
    border: surfaceTokens.outlineVariant,
    divider: surfaceTokens.divider,
    text: surfaceTokens.onSurface,
    muted: surfaceTokens.onSurfaceVariant,
    tileBg: rgbaHex(accent, oled ? 0.14 : 0.13),
    tileBorder: rgbaHex(accent, oled ? 0.24 : 0.26),
    bgPalette: surfaceTokens.bgPalette,
    okBg: surfaceTokens.okBg,
    okBorder: surfaceTokens.okBorder,
    okText: surfaceTokens.okText,
    warnBg: surfaceTokens.warnBg,
    warnBorder: surfaceTokens.warnBorder,
    warnText: surfaceTokens.warnText,
    surfaceTokens,
  };
}

/**
 * Contexto reativo de paleta usado nas telas Android Duo (`duoBack` ativo).
 * No desktop/Windows permanece `null`, preservando o visual desktop existente.
 */
export const duoThemeContext = signal<DuoPalette | null>(null);
