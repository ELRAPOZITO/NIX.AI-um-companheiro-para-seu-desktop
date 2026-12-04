export const nixEyeColors = ["original", "blue", "red", "green"] as const;
export type NixEyeColor = (typeof nixEyeColors)[number];

export const nixEyeSwatches: Record<NixEyeColor, string> = {
  original: "rgb(224, 209, 180)",
  blue: "rgb(126, 195, 255)",
  red: "rgb(255, 111, 119)",
  green: "rgb(132, 234, 162)",
};

export function isNixEyeColor(value: unknown): value is NixEyeColor {
  return typeof value === "string" && nixEyeColors.some((color) => color === value);
}

function makeEyePalette(core: string, edge: string) {
  const halo = (opacity: number) => core.replace("rgb(", "rgba(").replace(")", `, ${opacity})`);
  return {
    core,
    mid: core,
    edge,
    haloCore: halo(.24),
    haloMid: halo(.10),
    haloLow: halo(.03),
    haloZero: "rgba(0, 0, 0, 0)",
    stroke: core,
  };
}

const palettes = {
  blue: makeEyePalette(nixEyeSwatches.blue, "rgb(67, 128, 223)"),
  red: makeEyePalette(nixEyeSwatches.red, "rgb(200, 55, 71)"),
  green: makeEyePalette(nixEyeSwatches.green, "rgb(54, 166, 102)"),
};

export function nixEyePalette(color: Exclude<NixEyeColor, "original">) {
  return palettes[color];
}

export function nixCustomEyePalette(color: string) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return undefined;
  const channels = [1, 3, 5].map(index => Number.parseInt(color.slice(index, index + 2), 16));
  const rgb = (values: number[]) => "rgb(" + values.join(", ") + ")";
  return makeEyePalette(rgb(channels), rgb(channels.map(value => Math.round(value * .77))));
}

export const nixOpeningDuration = 1540;
export const nixFaceEyeDiameter = (width: number) => Math.max(52, Math.min(108, width * .235));
export const nixFaceEyeGap = (width: number) => Math.max(28, Math.min(60, width * .09));
export interface NixOpeningFrame {
  spacing: number;
  scale: number;
  opacity: number;
  blink: number;
}

export function sampleNixOpening(ms: number): NixOpeningFrame {
  const smooth = (p: number) => {
    const t = Math.max(0, Math.min(1, p));
    return t * t * (3 - 2 * t);
  };
  const spread = smooth((ms - 230) / 690);
  // Let the eyes settle before the short blink.
  const settle = Math.sin(Math.PI * spread) * .055;
  return {
    spacing: .30 + .70 * spread + settle,
    scale: .46 + .54 * spread,
    opacity: smooth((ms - 40) / 225),
    blink: smooth((ms - 1030) / 105) * (1 - smooth((ms - 1160) / 205)),
  };
}
