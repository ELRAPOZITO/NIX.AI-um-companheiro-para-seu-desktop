/**
 * Estado reativo persistido do motor de tema NIX & Amber (Preto Puro OLED + Fundo Animado).
 * Separado de `nix-theme-tokens.ts` para manter os tokens puros 100% testáveis em Node.js.
 * Licença: GNU GPL-3.0-only (zero telemetria).
 */

import { signal, Storage } from "nsh";
import { sanitizeBackgroundStyle, type NixBackgroundStyle } from "./nix-theme-tokens";

const THEME_PREFS_KEY = "nix-theme-appearance-v2";

export const nixPureBlackOled = signal(false);
export const nixAnimatedBgStyle = signal<NixBackgroundStyle>("circles");

function persistThemePrefs(): void {
  void Storage.setItem(
    THEME_PREFS_KEY,
    JSON.stringify({
      pureBlackOled: nixPureBlackOled(),
      animatedBgStyle: nixAnimatedBgStyle(),
    }),
  ).catch(() => {});
}

export function setNixPureBlackOled(enabled: boolean): void {
  const next = Boolean(enabled);
  if (nixPureBlackOled() === next) return;
  nixPureBlackOled.set(next);
  persistThemePrefs();
}

export function setNixAnimatedBgStyle(style: NixBackgroundStyle): void {
  const next = sanitizeBackgroundStyle(style);
  if (nixAnimatedBgStyle() === next) return;
  nixAnimatedBgStyle.set(next);
  persistThemePrefs();
}

let themeHydrated = false;
export async function hydrateNixThemePrefs(): Promise<void> {
  if (themeHydrated) return;
  themeHydrated = true;
  try {
    const raw = await Storage.getItem(THEME_PREFS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { pureBlackOled?: unknown; animatedBgStyle?: unknown };
    if (typeof parsed.pureBlackOled === "boolean") {
      nixPureBlackOled.set(parsed.pureBlackOled);
    }
    if (parsed.animatedBgStyle !== undefined) {
      nixAnimatedBgStyle.set(sanitizeBackgroundStyle(parsed.animatedBgStyle));
    }
  } catch {
    // Mantém padrões seguros
  }
}
