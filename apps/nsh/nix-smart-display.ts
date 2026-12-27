/**
 * Módulo 3 — Modo Alexa / Smart Display / Echo Show (regras puras e políticas OLED/Bateria)
 *
 * Centraliza de forma determinística e testável:
 * - Economia de bateria inteligente (escuta contínua automática no carregador/dock + opção manual na bateria);
 * - Mapeamento de palavras de ativação ("Oi Amber" / "Ei NIX") para Sherpa-ONNX KWS;
 * - Modo noturno automático com expressão `sleepy`, brilho reduzido e pixel-shift anti-burn-in OLED;
 * - Seleção do próximo evento da miniagenda local para o painel Echo Show.
 *
 * Licença: GNU GPL-3.0-only (100% local-first, zero telemetria).
 */

import { nixDayKey, type NixAgendaEvent } from "./nix-agenda";
import type { VoicePackCharacter } from "./nix-voicepack-manager";

export interface SmartDisplayConfig {
  readonly alexaModeEnabled: boolean;
  /** Quando true, ativa escuta contínua automaticamente ao conectar carregador/dock. */
  readonly wakeWordOnlyWhileCharging: boolean;
  /** Permite manter Wake Word ligado manualmente mesmo fora da tomada (desliga abaixo de 12%). */
  readonly allowWakeWordOnBattery: boolean;
  readonly activeCharacter: VoicePackCharacter;
  readonly wakeWordPhrases: readonly string[];
  readonly dockModeEnabled: boolean;
  readonly autoEnterDockOnCharge: boolean;
  readonly nightModeEnabled: boolean;
  readonly nightStartHour: number; // 0..23 (padrão 22)
  readonly nightEndHour: number;   // 0..23 (padrão 6)
  readonly nightBrightness: number; // 0.05..0.50 (padrão 0.12)
  readonly nightDimAlpha: number;   // 0.30..0.85 (padrão 0.48)
  readonly oledPixelShiftEnabled: boolean;
  readonly oledPixelShiftIntervalSec: number; // 30..300 (padrão 60)
  readonly oledPixelShiftRadiusPx: number;    // 2..12 (padrão 6)
}

export const DEFAULT_SMART_DISPLAY_CONFIG: SmartDisplayConfig = {
  alexaModeEnabled: false,
  wakeWordOnlyWhileCharging: true,
  allowWakeWordOnBattery: false,
  activeCharacter: "amber",
  wakeWordPhrases: ["Oi Amber", "Ei NIX"],
  dockModeEnabled: false,
  autoEnterDockOnCharge: true,
  nightModeEnabled: true,
  nightStartHour: 22,
  nightEndHour: 6,
  nightBrightness: 0.12,
  nightDimAlpha: 0.48,
  oledPixelShiftEnabled: true,
  oledPixelShiftIntervalSec: 60,
  oledPixelShiftRadiusPx: 6,
};

export interface BatteryPowerSnapshot {
  readonly charging: boolean;
  readonly plugged: string; // "none" | "ac" | "usb" | "wireless" | "dock"
  readonly level: number;   // 0..100
}

export interface WakeWordPowerDecision {
  readonly active: boolean;
  readonly reason: string;
}

export interface OledShiftOffset {
  readonly x: number;
  readonly y: number;
}

export interface NextAgendaDisplayItem {
  readonly id: number;
  readonly title: string;
  readonly day: string;
  readonly dayLabel: string;
  readonly isToday: boolean;
}

const CRITICAL_BATTERY_PERCENT = 12;

export function sanitizeSmartDisplayConfig(raw?: Partial<SmartDisplayConfig> | null): SmartDisplayConfig {
  const s = raw && typeof raw === "object" ? raw : {};
  const clampNum = (v: unknown, min: number, max: number, fb: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;
  const phrases = Array.isArray(s.wakeWordPhrases)
    ? s.wakeWordPhrases
        .filter((p): p is string => typeof p === "string" && p.trim().length >= 2)
        .map((p) => p.trim().slice(0, 32))
    : DEFAULT_SMART_DISPLAY_CONFIG.wakeWordPhrases;

  return {
    alexaModeEnabled: Boolean(s.alexaModeEnabled),
    wakeWordOnlyWhileCharging:
      typeof s.wakeWordOnlyWhileCharging === "boolean"
        ? s.wakeWordOnlyWhileCharging
        : DEFAULT_SMART_DISPLAY_CONFIG.wakeWordOnlyWhileCharging,
    allowWakeWordOnBattery: Boolean(s.allowWakeWordOnBattery),
    activeCharacter: s.activeCharacter === "nix" ? "nix" : "amber",
    wakeWordPhrases: phrases.length > 0 ? phrases : DEFAULT_SMART_DISPLAY_CONFIG.wakeWordPhrases,
    dockModeEnabled: Boolean(s.dockModeEnabled),
    autoEnterDockOnCharge:
      typeof s.autoEnterDockOnCharge === "boolean"
        ? s.autoEnterDockOnCharge
        : DEFAULT_SMART_DISPLAY_CONFIG.autoEnterDockOnCharge,
    nightModeEnabled:
      typeof s.nightModeEnabled === "boolean"
        ? s.nightModeEnabled
        : DEFAULT_SMART_DISPLAY_CONFIG.nightModeEnabled,
    nightStartHour: Math.round(clampNum(s.nightStartHour, 0, 23, DEFAULT_SMART_DISPLAY_CONFIG.nightStartHour)),
    nightEndHour: Math.round(clampNum(s.nightEndHour, 0, 23, DEFAULT_SMART_DISPLAY_CONFIG.nightEndHour)),
    nightBrightness: clampNum(s.nightBrightness, 0.05, 0.5, DEFAULT_SMART_DISPLAY_CONFIG.nightBrightness),
    nightDimAlpha: clampNum(s.nightDimAlpha, 0.3, 0.85, DEFAULT_SMART_DISPLAY_CONFIG.nightDimAlpha),
    oledPixelShiftEnabled:
      typeof s.oledPixelShiftEnabled === "boolean"
        ? s.oledPixelShiftEnabled
        : DEFAULT_SMART_DISPLAY_CONFIG.oledPixelShiftEnabled,
    oledPixelShiftIntervalSec: Math.round(
      clampNum(s.oledPixelShiftIntervalSec, 15, 300, DEFAULT_SMART_DISPLAY_CONFIG.oledPixelShiftIntervalSec),
    ),
    oledPixelShiftRadiusPx: Math.round(
      clampNum(s.oledPixelShiftRadiusPx, 2, 12, DEFAULT_SMART_DISPLAY_CONFIG.oledPixelShiftRadiusPx),
    ),
  };
}

/**
 * Decide se a escuta contínua de Wake Word deve rodar agora considerando economia de bateria:
 * - No carregador/dock: liga automaticamente quando o Modo Alexa está habilitado.
 * - Fora da tomada: só permanece ligado se `allowWakeWordOnBattery` estiver ativo (ou `wakeWordOnlyWhileCharging=false`)
 *   e a bateria estiver acima do limiar crítico (12%).
 */
export function shouldRunContinuousWakeWord(
  config: SmartDisplayConfig,
  battery: BatteryPowerSnapshot,
): WakeWordPowerDecision {
  if (!config.alexaModeEnabled) {
    return { active: false, reason: "Chamar por voz desativado." };
  }
  const pluggedIn = battery.charging || (battery.plugged !== "" && battery.plugged !== "none");
  if (pluggedIn) {
    return {
      active: true,
      reason: battery.plugged === "dock"
        ? "Na tomada — ouvindo \"Oi Amber\" ou \"Ei NIX\"."
        : "Conectado ao carregador — ouvindo \"Oi Amber\" ou \"Ei NIX\".",
    };
  }
  if (config.wakeWordOnlyWhileCharging && !config.allowWakeWordOnBattery) {
    return {
      active: false,
      reason: "Aguardando carregador para ouvir por voz.",
    };
  }
  if (battery.level > 0 && battery.level <= CRITICAL_BATTERY_PERCENT) {
    return {
      active: false,
      reason: `Bateria baixa (${battery.level}%) — escuta pausada para economizar energia.`,
    };
  }
  return {
    active: true,
    reason: "Ouvindo \"Oi Amber\" ou \"Ei NIX\".",
  };
}

/** Verifica se o horário atual está dentro da janela do modo noturno OLED (suporta virada da meia-noite). */
export function isNightModeWindow(now: Date, startHour: number, endHour: number): boolean {
  const h = now.getHours();
  if (startHour === endHour) return false;
  if (startHour < endHour) {
    return h >= startHour && h < endHour;
  }
  return h >= startHour || h < endHour;
}

/**
 * Deslocamento periódico sutil anti-burn-in para telas OLED/AMOLED.
 * Move o rosto e o relógio em passos discretos suaves dentro de ±radiusPx sem vibração visível.
 */
export function computeOledPixelShift(
  nowMs: number,
  intervalSec = 60,
  radiusPx = 6,
): OledShiftOffset {
  const safeInterval = Math.max(15, intervalSec) * 1000;
  const step = Math.floor(Math.max(0, nowMs) / safeInterval);
  const angleX = step * 0.85;
  const angleY = step * 0.55;
  const r = Math.max(1, Math.min(12, radiusPx));
  return {
    x: Math.round(Math.sin(angleX) * r),
    y: Math.round(Math.cos(angleY) * (r * 0.75)),
  };
}

/** Identifica qual personagem foi chamado pela palavra de ativação detectada pelo Sherpa-ONNX. */
export function resolveWakeWordCharacter(keyword: string): VoicePackCharacter | null {
  const norm = keyword
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (!norm) return null;
  if (norm.includes("amber")) return "amber";
  if (norm.includes("nix")) return "nix";
  return null;
}

/**
 * Monta a definição fonética ARPAbet calibrada para português brasileiro no Sherpa-ONNX KWS
 * (modelo zh-en 3M int8) cobrindo variações espontâneas de "Oi Amber" e "Ei NIX" a distância de mesa.
 */
export function buildSherpaKeywordsText(phrases: readonly string[] = ["Oi Amber", "Ei NIX"]): string {
  const lines: string[] = [];
  const joined = phrases.join(" ").toLowerCase();
  if (joined.includes("amber") || phrases.length === 0) {
    lines.push("OY1 AE1 M B ER0 :1.8 #0.20 @Oi_Amber");
    lines.push("OY1 AH1 M B ER0 :1.8 #0.20 @Oi_Amber");
    lines.push("OY1 AA1 M B ER0 :1.8 #0.20 @Oi_Amber");
    lines.push("OW1 IY0 AE1 M B ER0 :1.8 #0.20 @Oi_Amber");
    lines.push("OY1 AE1 M B EH1 R :1.8 #0.20 @Oi_Amber");
    lines.push("AE1 M B ER0 :1.5 #0.26 @Amber");
    lines.push("AH1 M B ER0 :1.5 #0.26 @Amber");
  }
  if (joined.includes("nix") || phrases.length === 0) {
    lines.push("EY1 N IH1 K S :1.8 #0.20 @Ei_NIX");
    lines.push("EY1 N IY1 K S :1.8 #0.20 @Ei_NIX");
    lines.push("HH EY1 N IH1 K S :1.8 #0.20 @Ei_NIX");
    lines.push("EH1 IY0 N IH1 K S :1.8 #0.20 @Ei_NIX");
    lines.push("N IH1 K S :1.6 #0.28 @Nix");
    lines.push("N IY1 K S :1.6 #0.28 @Nix");
  }
  if (lines.length === 0) {
    lines.push("N IH1 K S :1.6 #0.28 @Nix");
  }
  return `${lines.join("\n")}\n`;
}

/** Seleciona o próximo evento da miniagenda local para exibição no Modo Dock / Echo Show. */
export function selectNextAgendaEvent(
  events: readonly NixAgendaEvent[],
  now: Date = new Date(),
): NextAgendaDisplayItem | null {
  if (!events.length) return null;
  const today = nixDayKey(now);
  const tomorrowDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 12);
  const tomorrow = nixDayKey(tomorrowDate);

  const upcoming = [...events]
    .filter((e) => e.day >= today)
    .sort((a, b) => a.day.localeCompare(b.day) || a.id - b.id);
  if (upcoming.length === 0) return null;

  const first = upcoming[0];
  let dayLabel: string;
  if (first.day === today) {
    dayLabel = "Hoje";
  } else if (first.day === tomorrow) {
    dayLabel = "Amanhã";
  } else {
    const [, m, d] = first.day.split("-");
    dayLabel = `${d}/${m}`;
  }
  return {
    id: first.id,
    title: first.title,
    day: first.day,
    dayLabel,
    isToday: first.day === today,
  };
}
