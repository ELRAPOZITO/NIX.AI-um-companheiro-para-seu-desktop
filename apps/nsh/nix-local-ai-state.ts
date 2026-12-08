import { signal, Storage } from "nsh";
import type { ComputeBackendId, InferenceMetrics } from "./nix-ai-engine";
import {
  formatBackendShort,
  type DirectTelemetrySnapshot,
  type NixIntelligenceLevel,
  type NixResolvedTier,
} from "./nix-intelligence-router";
import type { ThermalState } from "./nix-thermal-manager";
import {
  DEFAULT_NIX_LIVE_CONFIG,
  sanitizeNixLiveConfig,
  type NixLiveConfig,
} from "./nix-live-config";
import type { AttachedVisionImage, NixCameraFacing } from "./nix-local-vision";
import {
  canActivateConversationMode,
  clampVoiceProfile,
  DEFAULT_HEARING_CONFIG,
  DEFAULT_PRIVACY_CONTROLS,
  DEFAULT_VOICE_PROFILE,
  sanitizeWakeWordPhrase,
  type NixAudioNativeStatus,
  type NixConversationMode,
  type NixHearingConfig,
  type NixPrivacyControls,
  type NixVoiceProfile,
} from "./nix-hearing-voice";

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
const VOICE_PROFILE_STORAGE_KEY = "nix-voice-profile-v1";
const HEARING_CONFIG_STORAGE_KEY = "nix-hearing-config-v1";
const PRIVACY_CONTROLS_STORAGE_KEY = "nix-privacy-controls-v1";
const CONVERSATION_MODE_STORAGE_KEY = "nix-conversation-mode-v1";
const LIVE_BACKEND_STORAGE_KEY = "nix-live-backend-v1";
const LIVE_CONFIG_STORAGE_KEY = "nix-live-config-v1";

export type NixLiveBackendMode = "local" | "online";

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
export const nixVoiceProfile = signal<NixVoiceProfile>({ ...DEFAULT_VOICE_PROFILE });
export const nixHearingConfig = signal<NixHearingConfig>({ ...DEFAULT_HEARING_CONFIG });
export const nixPrivacyControls = signal<NixPrivacyControls>({ ...DEFAULT_PRIVACY_CONTROLS });
export const nixConversationMode = signal<NixConversationMode>("text");
export const nixLiveBackendMode = signal<NixLiveBackendMode>("local");
export const nixLiveConfig = signal<NixLiveConfig>({ ...DEFAULT_NIX_LIVE_CONFIG });
export const nixLiveSessionActive = signal<boolean>(false);
export const nixAudioNotice = signal<string | null>(null);
export const nixAudioStatus = signal<NixAudioNativeStatus>({
  micPermission: "undetermined",
  micActive: false,
  listening: false,
  speaking: false,
  phase: "off",
  audioLevel: 0,
  aecAvailable: false,
  aecActive: false,
  nsAvailable: false,
  nsActive: false,
  ttsReady: false,
  ttsEngineActive: "android-offline-tts",
  ttsVoiceName: null,
  ttsFallbackReason: null,
  sherpaBundled: false,
  jniLoaded: false,
  jniAbiVersion: null,
  sileroVadActive: false,
  sherpaKwsActive: false,
  installedHearingModels: [],
  installedVoiceModels: [],
  lastTranscript: null,
  lastError: null,
});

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
  Storage.getItem(VOICE_PROFILE_STORAGE_KEY).then((raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<NixVoiceProfile>;
      if (parsed && typeof parsed === "object") nixVoiceProfile.set(clampVoiceProfile(parsed));
    } catch { }
  }).catch(() => {}),
  Storage.getItem(HEARING_CONFIG_STORAGE_KEY).then((raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<NixHearingConfig>;
      if (parsed && typeof parsed === "object") {
        nixHearingConfig.set({
          ...DEFAULT_HEARING_CONFIG,
          ...parsed,
          wakeWordPhrase: sanitizeWakeWordPhrase(parsed.wakeWordPhrase ?? DEFAULT_HEARING_CONFIG.wakeWordPhrase),
        });
      }
    } catch { }
  }).catch(() => {}),
  Storage.getItem(PRIVACY_CONTROLS_STORAGE_KEY).then((raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<NixPrivacyControls>;
      if (parsed && typeof parsed === "object") {
        nixPrivacyControls.set({
          micAllowed: Boolean(parsed.micAllowed),
          cameraAllowed: Boolean(parsed.cameraAllowed),
          continuousModeAuthorized: Boolean(parsed.continuousModeAuthorized),
          offlineOnlyLocked: true,
        });
      }
    } catch { }
  }).catch(() => {}),
  Storage.getItem(CONVERSATION_MODE_STORAGE_KEY).then((raw) => {
    if (raw === "text" || raw === "push_to_talk" || raw === "wake_word" || raw === "continuous" || raw === "silent") {
      nixConversationMode.set(raw);
    }
  }).catch(() => {}),
  Storage.getItem(LIVE_BACKEND_STORAGE_KEY).then((raw) => {
    if (raw === "local" || raw === "online") {
      nixLiveBackendMode.set(raw);
      nixLiveConfig.update((prev) => sanitizeNixLiveConfig({ mode: raw }, prev));
    }
  }).catch(() => {}),
  Storage.getItem(LIVE_CONFIG_STORAGE_KEY).then((raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Partial<NixLiveConfig>;
      if (parsed && typeof parsed === "object") {
        const sanitized = sanitizeNixLiveConfig(parsed, DEFAULT_NIX_LIVE_CONFIG);
        nixLiveConfig.set(sanitized);
        nixLiveBackendMode.set(sanitized.mode);
      }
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
let audioCommandSender: ((payload: Record<string, unknown>) => void) | null = null;
let audioCommandSeq = 0;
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

export function registerLocalAudioCommandSender(sender: ((payload: Record<string, unknown>) => void) | null): void {
  audioCommandSender = sender;
}

export function dispatchLocalAudioCommand(payload: Record<string, unknown>): boolean {
  if (!audioCommandSender) return false;
  audioCommandSender({ ...payload, sequence: ++audioCommandSeq });
  return true;
}

export function updateNixAudioStatus(patch: Partial<NixAudioNativeStatus>): void {
  nixAudioStatus.update((prev) => ({
    ...prev,
    ...patch,
    installedHearingModels: Array.isArray(patch.installedHearingModels)
      ? [...patch.installedHearingModels]
      : prev.installedHearingModels,
    installedVoiceModels: Array.isArray(patch.installedVoiceModels)
      ? [...patch.installedVoiceModels]
      : prev.installedVoiceModels,
  }));
}

export function setNixPrivacyControls(patch: Partial<Omit<NixPrivacyControls, "offlineOnlyLocked">>): void {
  nixPrivacyControls.update((prev) => {
    const next: NixPrivacyControls = {
      micAllowed: patch.micAllowed !== undefined ? Boolean(patch.micAllowed) : prev.micAllowed,
      cameraAllowed: patch.cameraAllowed !== undefined ? Boolean(patch.cameraAllowed) : prev.cameraAllowed,
      continuousModeAuthorized: patch.continuousModeAuthorized !== undefined
        ? Boolean(patch.continuousModeAuthorized)
        : prev.continuousModeAuthorized,
      offlineOnlyLocked: true,
    };
    void Storage.setItem(PRIVACY_CONTROLS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    dispatchLocalAudioCommand({ action: "setPrivacy", micAllowed: next.micAllowed });
    // Se o microfone ou a autorização contínua foram revogados, volta para modo texto seguro
    const activeMode = nixConversationMode();
    if (!canActivateConversationMode(activeMode, next).allowed) {
      nixConversationMode.set("text");
      void Storage.setItem(CONVERSATION_MODE_STORAGE_KEY, "text").catch(() => {});
      dispatchLocalAudioCommand({ action: "setMode", mode: "text" });
    }
    return next;
  });
}

export function setNixConversationMode(mode: NixConversationMode): { ok: boolean; reason: string | null } {
  const check = canActivateConversationMode(mode, nixPrivacyControls());
  if (!check.allowed) {
    nixAudioNotice.set(check.reason);
    return { ok: false, reason: check.reason };
  }
  nixConversationMode.set(mode);
  void Storage.setItem(CONVERSATION_MODE_STORAGE_KEY, mode).catch(() => {});
  dispatchLocalAudioCommand({ action: "setMode", mode });
  return { ok: true, reason: null };
}

export function setNixLiveBackendMode(mode: NixLiveBackendMode): void {
  nixLiveBackendMode.set(mode);
  void Storage.setItem(LIVE_BACKEND_STORAGE_KEY, mode).catch(() => {});
  updateNixLiveConfig({ mode });
}

export function updateNixLiveConfig(patch: Partial<NixLiveConfig>): void {
  nixLiveConfig.update((prev) => {
    const next = sanitizeNixLiveConfig(patch, prev);
    nixLiveBackendMode.set(next.mode);
    void Storage.setItem(LIVE_CONFIG_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    void Storage.setItem(LIVE_BACKEND_STORAGE_KEY, next.mode).catch(() => {});
    return next;
  });
}

export function updateNixVoiceProfile(patch: Partial<NixVoiceProfile>): void {
  nixVoiceProfile.update((prev) => {
    const next = clampVoiceProfile(patch, prev);
    void Storage.setItem(VOICE_PROFILE_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    dispatchLocalAudioCommand({
      action: "configureVoice",
      engine: next.engine,
      voiceId: next.voiceId,
      speed: next.speed,
      pitch: next.pitch,
      volume: next.volume,
      quality: next.quality,
    });
    return next;
  });
}

export function updateNixHearingConfig(patch: Partial<NixHearingConfig>): void {
  nixHearingConfig.update((prev) => {
    const next: NixHearingConfig = {
      ...prev,
      ...patch,
      wakeWordPhrase: patch.wakeWordPhrase !== undefined
        ? sanitizeWakeWordPhrase(patch.wakeWordPhrase)
        : prev.wakeWordPhrase,
    };
    void Storage.setItem(HEARING_CONFIG_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    dispatchLocalAudioCommand({
      action: "configureHearing",
      vadSpeechThreshold: next.vadSpeechThreshold,
      vadSilenceEndMs: next.vadSilenceEndMs,
    });
    return next;
  });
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
