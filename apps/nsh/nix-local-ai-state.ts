import { signal, Storage } from "nsh";
import type { ComputeBackendId, InferenceMetrics } from "./nix-ai-engine";
import {
  formatBackendShort,
  type DirectTelemetrySnapshot,
  type NixIntelligenceLevel,
  type NixResolvedTier,
} from "./nix-intelligence-router";
import type { ThermalState } from "./nix-thermal-manager";
import type { AttachedVisionImage, NixCameraFacing } from "./nix-local-vision";

export interface LocalAiEngineStatus {
  enabled: boolean;
  resident: boolean;
  activeModel: string | null;
  configuredModel: string | null;
  activeBackend: ComputeBackendId | null;
  activeBackendLabel: string | null;
  preferredBackend: "auto" | "HTP0" | "CPU" | "GPUOpenCL";
  availableModels: string[];
  fallbackReason: string | null;
  modelsDir: string | null;
  lastSwapMs: number | null;
  switching: boolean;
  switchingTarget: string | null;
  lastError: string | null;
  previousModel: string | null;
  serverPid: number | null;
  contextLimit: number | null;
  noHostActive: boolean;
  offloadLayers: number | null;
  flashAttention: boolean;
  kvCacheType: string | null;
  loadMode: string | null;
  storageKind: string | null;
  visionSupported: boolean;
  visionActive: boolean;
  mmprojFile: string | null;
  visionDevice: string | null;
  visionAvailableModels: string[];
  internalModelsCount: number;
  externalModelsCount: number;
  migratingF2fs: boolean;
}

export interface ComparisonResultEntry {
  model: string;
  tier: NixResolvedTier;
  backendLabel: string;
  answer: string | null;
  error: string | null;
  ttftMs: number | null;
  tokensPerSecond: number | null;
  latencyMs: number | null;
  swapMs: number | null;
  rating: number | null;
}

export interface ComparisonSessionState {
  running: boolean;
  currentModel: string | null;
  prompt: string;
  results: ComparisonResultEntry[];
}

export interface SharedTelemetrySummary {
  ramAvailMb: number | null;
  thermalState: ThermalState | null;
  batteryPercent: number | null;
  direct: DirectTelemetrySnapshot;
}

const LEVEL_STORAGE_KEY = "nix-intelligence-level-v1";
const RATINGS_STORAGE_KEY = "nix-model-ratings-0-10-v2";
const TIER_OVERRIDES_STORAGE_KEY = "nix-tier-overrides-v1";

export const localAiStatus = signal<LocalAiEngineStatus>({
  enabled: false,
  resident: false,
  activeModel: null,
  configuredModel: null,
  activeBackend: null,
  activeBackendLabel: null,
  preferredBackend: "auto",
  availableModels: [],
  fallbackReason: null,
  modelsDir: null,
  lastSwapMs: null,
  switching: false,
  switchingTarget: null,
  lastError: null,
  previousModel: null,
  serverPid: null,
  contextLimit: null,
  noHostActive: false,
  offloadLayers: null,
  flashAttention: false,
  kvCacheType: null,
  loadMode: null,
  storageKind: null,
  visionSupported: false,
  visionActive: false,
  mmprojFile: null,
  visionDevice: null,
  visionAvailableModels: [],
  internalModelsCount: 0,
  externalModelsCount: 0,
  migratingF2fs: false,
});

export const localAiMetrics = signal<InferenceMetrics>({
  activeModelId: null,
  activeBackend: null,
  tokensPerSecond: null,
  ttftMs: null,
  lastLatencyMs: null,
  contextUsed: null,
  contextLimit: null,
});

export const selectedIntelligenceLevel = signal<NixIntelligenceLevel>("media");
export const resolvedIntelligenceTier = signal<NixResolvedTier>("media");
export const routerNotice = signal<string | null>(null);
export const lastModelSwitchAtMs = signal<number | null>(null);
export const intelligenceStorageReady = signal<boolean>(false);
export const attachedVisionImage = signal<AttachedVisionImage | null>(null);
export const visionCameraFacing = signal<NixCameraFacing>("back");
export const visionCameraBusy = signal<boolean>(false);
export const visionPendingSwitchReturnTier = signal<NixResolvedTier | null>(null);
export const visionNotice = signal<string | null>(null);

export const sharedTelemetrySummary = signal<SharedTelemetrySummary>({
  ramAvailMb: null,
  thermalState: null,
  batteryPercent: null,
  direct: {},
});

export const comparisonSession = signal<ComparisonSessionState>({
  running: false,
  currentModel: null,
  prompt: "",
  results: [],
});

export const savedModelRatings = signal<Record<string, number[]>>({});
export const customTierOverrides = signal<Partial<Record<NixResolvedTier, string>>>({});

// Restaura nível escolhido, atribuições manuais de níveis e notas 0–10 salvas localmente
void Promise.all([
  Storage.getItem(LEVEL_STORAGE_KEY).then((raw) => {
    if (raw === "baixa" || raw === "media" || raw === "alta") {
      selectedIntelligenceLevel.set(raw);
      resolvedIntelligenceTier.set(raw);
    } else if (raw === "automatica") {
      selectedIntelligenceLevel.set("media");
      resolvedIntelligenceTier.set("media");
    }
  }).catch(() => {}),
  Storage.getItem(TIER_OVERRIDES_STORAGE_KEY).then((raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<Record<NixResolvedTier, string>>;
      if (parsed && typeof parsed === "object") customTierOverrides.set(parsed);
    } catch { }
  }).catch(() => {}),
  Storage.getItem(RATINGS_STORAGE_KEY).then((raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Record<string, number[]>;
      if (parsed && typeof parsed === "object") savedModelRatings.set(parsed);
    } catch { }
  }).catch(() => {}),
]).finally(() => {
  intelligenceStorageReady.set(true);
});

export function setSelectedIntelligenceLevel(level: NixIntelligenceLevel): void {
  selectedIntelligenceLevel.set(level);
  void Storage.setItem(LEVEL_STORAGE_KEY, level).catch(() => {});
}

export function setCustomTierOverride(tier: NixResolvedTier, model: string | null): void {
  customTierOverrides.update((prev) => {
    const next = { ...prev };
    if (model && model.trim()) {
      next[tier] = model.trim();
    } else {
      delete next[tier];
    }
    void Storage.setItem(TIER_OVERRIDES_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    return next;
  });
}

export function recordComparisonRating(model: string, rating: number): void {
  const clamped = Math.max(0, Math.min(10, Math.round(rating)));
  comparisonSession.update((prev) => ({
    ...prev,
    results: prev.results.map((entry) =>
      entry.model === model ? { ...entry, rating: clamped } : entry
    ),
  }));
  savedModelRatings.update((prev) => {
    const next = { ...prev, [model]: [...(prev[model] ?? []), clamped].slice(-30) };
    void Storage.setItem(RATINGS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    return next;
  });
}

let controlSender: ((payload: Record<string, unknown>) => void) | null = null;
let directRunner: ((params: {
  prompt: string;
  model: string;
  systemPrompt: string;
  maxTokens: number;
  contextLimit: number;
  temperature: number;
}) => Promise<{
  answer: string;
  model?: string;
  backend?: ComputeBackendId;
  backendLabel?: string;
  tokensPerSecond?: number;
  ttftMs?: number;
  latencyMs?: number;
  swapMs?: number;
}>) | null = null;
let controlSeq = 0;

export function registerLocalAiControlSender(sender: ((payload: Record<string, unknown>) => void) | null): void {
  controlSender = sender;
}

export function registerLocalAiDirectRunner(runner: typeof directRunner): void {
  directRunner = runner;
}

export function getLocalAiDirectRunner() {
  return directRunner;
}

export function dispatchLocalAiControl(payload: Record<string, unknown>): boolean {
  if (!controlSender) return false;
  controlSender({ ...payload, sequence: ++controlSeq });
  return true;
}

export function updateLocalAiStatus(patch: Partial<LocalAiEngineStatus>): void {
  localAiStatus.update((prev) => ({
    ...prev,
    ...patch,
    availableModels: Array.isArray(patch.availableModels) ? [...patch.availableModels] : prev.availableModels,
    visionAvailableModels: Array.isArray(patch.visionAvailableModels)
      ? [...patch.visionAvailableModels]
      : prev.visionAvailableModels,
  }));
  const current = localAiStatus();
  localAiMetrics.update((prev) => ({
    ...prev,
    activeModelId: current.activeModel ?? prev.activeModelId,
    activeBackend: current.activeBackend ?? prev.activeBackend,
  }));
}

export function updateLocalAiMetrics(patch: Partial<InferenceMetrics>): void {
  localAiMetrics.update((prev) => ({ ...prev, ...patch }));
}

export function formatLocalModelBadge(status: LocalAiEngineStatus): string {
  const rawName = status.activeModel?.replace(/\.gguf$/i, "") ?? "";
  const shortName = rawName.length > 20 ? `${rawName.slice(0, 18)}…` : rawName;
  const backend = formatBackendShort(status.activeBackendLabel || status.activeBackend);
  if (shortName && backend !== "pendente") return `NIX · ${shortName} · ${backend}`;
  if (shortName) return `NIX · ${shortName}`;
  return "NIX · local";
}
