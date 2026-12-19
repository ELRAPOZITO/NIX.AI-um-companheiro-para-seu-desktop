import { signal } from "nsh";

export type DuoThemeId = "rose" | "gold" | "ai" | "ai-blue";
export type DuoHeaderMode = "gradient" | "transparent";

export interface DuoPalette {
  theme: DuoThemeId;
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
  text: string;
  muted: string;
  tileBg: string;
  tileBorder: string;
  okBg: string;
  okBorder: string;
  okText: string;
  warnBg: string;
  warnBorder: string;
  warnText: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "efd39a";
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveDuoPalette(options: {
  theme?: DuoThemeId;
  accent?: string;
  tint?: string;
  glow?: number;
  headerMode?: DuoHeaderMode;
}): DuoPalette {
  const theme: DuoThemeId = options.theme ?? "rose";
  const isAi = theme === "ai" || theme === "ai-blue";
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
        ? "#1f1536"
        : theme === "ai-blue"
          ? "#0d2236"
          : "#351524";
  const rawGlow = Number.isFinite(options.glow) ? (options.glow as number) : 45;
  const glow = Math.max(0, Math.min(1, rawGlow > 1 ? rawGlow / 100 : rawGlow));
  const headerMode: DuoHeaderMode = options.headerMode === "transparent" ? "transparent" : "gradient";

  return {
    theme,
    accent,
    accentText,
    accentSoft: rgba(accent, 0.16),
    accentLine: rgba(accent, 0.36),
    tint,
    glow,
    headerMode,
    pageBg: isAi ? "#080912" : "#070509",
    headerBg: headerMode === "transparent" ? "rgba(0, 0, 0, 0)" : rgba(tint, 0.04),
    surface: "rgba(255, 255, 255, 0.075)",
    surfaceStrong: "rgba(255, 255, 255, 0.105)",
    surfaceInset: "rgba(14, 12, 18, 0.48)",
    border: rgba(accent, 0.24),
    text: isAi ? "#f6f4ff" : "#f5ede6",
    muted: isAi ? "#b8b3cf" : "#c5b3a2",
    tileBg: rgba(accent, 0.10),
    tileBorder: rgba(accent, 0.36),
    okBg: "rgba(127, 224, 160, 0.14)",
    okBorder: "rgba(127, 224, 160, 0.42)",
    okText: "#7fe0a0",
    warnBg: rgba(accent, 0.12),
    warnBorder: rgba(accent, 0.48),
    warnText: accent,
  };
}

/**
 * Contexto reativo de paleta usado exclusivamente no modo Android Duo (`duoBack` ativo).
 * No desktop/Windows permanece `null`, preservando o visual existente sem alterações.
 */
export const duoThemeContext = signal<DuoPalette | null>(null);
