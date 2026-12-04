import { isNixHex } from "./nix-look";

export interface NixHsvColor {
  /** Matiz em graus [0, 360). */
  h: number;
  /** Saturação [0, 1]. */
  s: number;
  /** Brilho / valor [0, 1]. */
  v: number;
}

export interface NixColorPickerLayout {
  dialogWidth: number;
  dialogHeight: number;
  wheelSize: number;
  sideBySide: boolean;
  compact: boolean;
}

export const nixColorPresets: readonly string[] = [
  "#e0d1b4",
  "#78bbfe",
  "#f08078",
  "#76d69d",
  "#a882ff",
  "#f5c26b",
  "#1a1625",
  "#f8f6f2",
];

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = isNixHex(hex) ? hex.slice(1) : "e0d1b4";
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (channel: number) =>
    Math.round(clamp(channel, 0, 255)).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Converte #rrggbb, #rgb ou rgb/rgba(...) em #rrggbb para inicializar a roda de cores. */
export function parseCssColorToHex(value: string | undefined, fallback = "#a882ff"): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (isNixHex(trimmed)) return trimmed.toLowerCase();
    const shortHex = /^#([0-9a-f]{3})$/i.exec(trimmed);
    if (shortHex) {
      const [r, g, b] = shortHex[1].split("");
      return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(trimmed);
    if (rgbMatch) {
      return rgbToHex(Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3]));
    }
  }
  return isNixHex(fallback) ? fallback.toLowerCase() : "#a882ff";
}

export function hexToHsv(hex: string): NixHsvColor {
  const [rRaw, gRaw, bRaw] = hexToRgb(hex);
  const r = rRaw / 255;
  const g = gRaw / 255;
  const b = bRaw / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta > 0) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : delta / max;
  return { h, s, v: max };
}

export function hsvToHex(hRaw: number, sRaw: number, vRaw: number): string {
  const h = ((Number.isFinite(hRaw) ? hRaw : 0) % 360 + 360) % 360;
  const s = clamp(sRaw, 0, 1);
  const v = clamp(vRaw, 0, 1);
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** Converte um ponto (x, y) dentro do canvas quadrado da roda em matiz e saturação. */
export function wheelPointToHs(
  localX: number,
  localY: number,
  wheelSize: number,
  padding = 8,
): { h: number; s: number } {
  const half = wheelSize / 2;
  const radius = Math.max(12, half - padding);
  const dx = localX - half;
  const dy = localY - half;
  const dist = Math.hypot(dx, dy);
  const s = clamp(dist / radius, 0, 1);
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle < 0) angle += 360;
  return { h: angle, s };
}

/** Converte matiz e saturação para a posição do marcador na roda de cores. */
export function hsToWheelPoint(
  h: number,
  s: number,
  wheelSize: number,
  padding = 8,
): { x: number; y: number } {
  const half = wheelSize / 2;
  const radius = Math.max(12, half - padding);
  const rad = ((Number.isFinite(h) ? h : 0) * Math.PI) / 180;
  const dist = clamp(s, 0, 1) * radius;
  return {
    x: half + Math.cos(rad) * dist,
    y: half + Math.sin(rad) * dist,
  };
}

/**
 * Calcula dimensões do diálogo e da roda de cores para caber inteiros na tela
 * em retrato e paisagem (Moto G84 5G e Galaxy S23 Ultra).
 */
export function computeColorPickerLayout(
  windowWidth: number,
  windowHeight: number,
  insets: { top: number; bottom: number; left: number; right: number } = { top: 0, bottom: 0, left: 0, right: 0 },
  keyboardHeight = 0,
): NixColorPickerLayout {
  const availW = Math.max(260, windowWidth - insets.left - insets.right - 20);
  const availH = Math.max(240, windowHeight - insets.top - insets.bottom - keyboardHeight - 20);
  const sideBySide = availW >= 460 && availW > availH;
  const compact = availH < 430;
  if (sideBySide) {
    const dialogWidth = Math.min(580, availW);
    const dialogHeight = Math.min(368, availH);
    const wheelSize = Math.round(clamp(Math.min(dialogHeight - 86, dialogWidth * 0.40), 124, 212));
    return { dialogWidth, dialogHeight, wheelSize, sideBySide: true, compact };
  }
  const dialogWidth = Math.min(392, availW);
  const dialogHeight = Math.min(548, availH);
  const wheelSize = Math.round(clamp(Math.min(dialogWidth - 52, dialogHeight - 266), 140, 224));
  return { dialogWidth, dialogHeight, wheelSize, sideBySide: false, compact };
}
