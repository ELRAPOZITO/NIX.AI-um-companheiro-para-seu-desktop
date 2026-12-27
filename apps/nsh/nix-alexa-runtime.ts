/**
 * NIX & Amber — Estado reativo unificado dos Módulos 1–4 (Fast Path, Voice Pack,
 * Modo Alexa / Smart Display e Modo Satélite LAN).
 *
 * Persiste preferências em `Storage` local (zero telemetria, 100% offline-first).
 * Licença: GNU GPL-3.0-only.
 */

import { signal, Storage } from "nsh";
import {
  sanitizeLocalWebhookRules,
  type NixLocalWebhookRule,
} from "./nix-fast-path";
import {
  DEFAULT_SMART_DISPLAY_CONFIG,
  sanitizeSmartDisplayConfig,
  type SmartDisplayConfig,
} from "./nix-smart-display";
import {
  DEFAULT_SATELLITE_CONFIG,
  sanitizeSatelliteConfig,
  type DiscoveredLanHost,
  type SatelliteConfig,
} from "./nix-satellite-provider";
import { NixTimerManager, type NixTimerSnapshot } from "./nix-timers";
import { VoicePackManager, type VoicePackCharacter } from "./nix-voicepack-manager";

const SMART_DISPLAY_KEY = "nix-smart-display-config-v1";
const SATELLITE_CONFIG_KEY = "nix-satellite-config-v1";
const LOCAL_WEBHOOKS_KEY = "nix-local-webhooks-v1";

export const smartDisplayConfig = signal<SmartDisplayConfig>(DEFAULT_SMART_DISPLAY_CONFIG);
export const satelliteConfig = signal<SatelliteConfig>(DEFAULT_SATELLITE_CONFIG);
export const localWebhookRules = signal<NixLocalWebhookRule[]>([]);

export const dockModeActive = signal(false);
export const wakeServiceStatus = signal<{
  running: boolean;
  listening: boolean;
  micPermissionGranted: boolean;
  reason: string;
}>({
  running: false,
  listening: false,
  micPermissionGranted: true,
  reason: "Chamar por voz desativado.",
});

export const discoveredSatelliteHosts = signal<DiscoveredLanHost[]>([]);
export const satellitePingStatus = signal<string | null>(null);
export const voicePackLoadedSummary = signal<{ amberClips: number; nixClips: number }>({
  amberClips: 0,
  nixClips: 0,
});

export const nixTimerManager = new NixTimerManager();
export const activeTimerSnapshots = signal<readonly NixTimerSnapshot[]>([]);
export const nixVoicePackManager = new VoicePackManager();

// Comandos nativos despachados via props para os componentes Java no App.tsx
export const deviceActionCommand = signal("");
export const voicePackCommand = signal("");
export const wakeControllerCommand = signal("");
export const lanSatelliteCommand = signal("");

let cmdSeq = 0;
function nextCmdId(prefix: string): string {
  return `${prefix}-${Date.now()}-${++cmdSeq}`;
}

export function dispatchDeviceAction(payload: Record<string, unknown>): string {
  const reqId = typeof payload.reqId === "string" && payload.reqId ? payload.reqId : nextCmdId("act");
  deviceActionCommand.set(JSON.stringify({ ...payload, reqId }));
  return reqId;
}

export function dispatchVoicePackCommand(payload: Record<string, unknown>): string {
  const playbackId = typeof payload.playbackId === "string" && payload.playbackId ? payload.playbackId : nextCmdId("vp");
  voicePackCommand.set(JSON.stringify({ ...payload, playbackId }));
  return playbackId;
}

export function dispatchWakeControllerCommand(payload: Record<string, unknown>): void {
  wakeControllerCommand.set(JSON.stringify({ ...payload, _seq: ++cmdSeq }));
}

export function dispatchLanSatelliteCommand(payload: Record<string, unknown>): string {
  const reqId = typeof payload.reqId === "string" && payload.reqId ? payload.reqId : nextCmdId("sat");
  lanSatelliteCommand.set(JSON.stringify({ ...payload, reqId }));
  return reqId;
}

export function refreshTimerSnapshots(): readonly NixTimerSnapshot[] {
  const snaps = nixTimerManager.listSnapshots();
  activeTimerSnapshots.set(snaps);
  return snaps;
}

export function updateSmartDisplayConfig(patch: Partial<SmartDisplayConfig>): SmartDisplayConfig {
  const next = sanitizeSmartDisplayConfig({ ...smartDisplayConfig(), ...patch });
  smartDisplayConfig.set(next);
  nixVoicePackManager.setActiveCharacter(next.activeCharacter);
  void Storage.setItem(SMART_DISPLAY_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export function setActiveCharacter(character: VoicePackCharacter): void {
  updateSmartDisplayConfig({ activeCharacter: character });
  dispatchWakeControllerCommand({ action: "setCharacter", character });
}

export function updateSatelliteConfig(patch: Partial<SatelliteConfig>): SatelliteConfig {
  const next = sanitizeSatelliteConfig({ ...satelliteConfig(), ...patch });
  satelliteConfig.set(next);
  void Storage.setItem(SATELLITE_CONFIG_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export function updateLocalWebhookRules(rules: readonly NixLocalWebhookRule[]): NixLocalWebhookRule[] {
  const clean = sanitizeLocalWebhookRules(rules);
  localWebhookRules.set(clean);
  void Storage.setItem(LOCAL_WEBHOOKS_KEY, JSON.stringify(clean)).catch(() => {});
  return clean;
}

export function addOrReplaceLocalWebhook(rule: NixLocalWebhookRule): NixLocalWebhookRule[] {
  const current = localWebhookRules().filter((r: NixLocalWebhookRule) => r.id !== rule.id);
  return updateLocalWebhookRules([...current, rule]);
}

export function removeLocalWebhook(id: string): NixLocalWebhookRule[] {
  return updateLocalWebhookRules(localWebhookRules().filter((r: NixLocalWebhookRule) => r.id !== id));
}

let hydrated = false;
export async function hydrateAlexaRuntime(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const [rawDisplay, rawSat, rawHooks] = await Promise.all([
      Storage.getItem(SMART_DISPLAY_KEY),
      Storage.getItem(SATELLITE_CONFIG_KEY),
      Storage.getItem(LOCAL_WEBHOOKS_KEY),
    ]);
    if (rawDisplay) {
      const cfg = sanitizeSmartDisplayConfig(JSON.parse(rawDisplay));
      smartDisplayConfig.set(cfg);
      nixVoicePackManager.setActiveCharacter(cfg.activeCharacter);
    }
    if (rawSat) {
      satelliteConfig.set(sanitizeSatelliteConfig(JSON.parse(rawSat)));
    }
    if (rawHooks) {
      localWebhookRules.set(sanitizeLocalWebhookRules(JSON.parse(rawHooks)));
    }
  } catch {
    // Mantém padrões seguros em caso de storage vazio ou corrompido
  }
}
