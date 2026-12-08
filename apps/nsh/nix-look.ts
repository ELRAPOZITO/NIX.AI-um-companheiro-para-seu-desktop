import { sanitizeNixFaceConfig, type NixFaceConfig } from "./nix-organic-face-physics";

export const nixLookColors = ["background", "surface", "accent", "foreground", "eyes"] as const;
export type NixLookColor = (typeof nixLookColors)[number];
export const nixLookFonts = ["system", "sans-serif", "serif", "monospace"] as const;
export type NixLook = {
  colors: Partial<Record<NixLookColor, string>>;
  font: (typeof nixLookFonts)[number];
  scale: number;
  bold: boolean;
  name: string;
  showConversationBar: boolean;
  /** Tela cheia imersiva (edge-to-edge com barras do sistema ocultas por padrão na tela principal). */
  immersiveFullscreen: boolean;
  face: NixFaceConfig;
};

export const isNixHex = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

export function nixLookFrom(value?: unknown): NixLook {
  const source = value && typeof value === "object" ? value as Partial<NixLook> : {};
  return {
    colors: Object.fromEntries(nixLookColors.flatMap(key => {
      const color = source.colors?.[key];
      return isNixHex(color) ? [[key, color.toLowerCase()]] : [];
    })),
    font: nixLookFonts.find(font => font === source.font) ?? "system",
    scale: typeof source.scale === "number" && [90, 100, 110, 125].includes(source.scale) ? source.scale : 100,
    bold: source.bold === true,
    name: typeof source.name === "string" ? source.name.trim().slice(0, 28) : "",
    showConversationBar: source.showConversationBar === true,
    immersiveFullscreen: source.immersiveFullscreen !== false,
    face: sanitizeNixFaceConfig(source.face),
  };
}
