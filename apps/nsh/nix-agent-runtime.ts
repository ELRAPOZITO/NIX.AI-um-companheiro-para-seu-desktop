/**
 * Runtime reativo unificado do NIX Agent Evolution 1.0:
 * conecta Tool Registry, Permission Manager, Device Agent, Internet Engine e Activity Log
 * aos sinais da interface do aplicativo sem serviços em segundo plano desnecessários.
 */

import { signal, Storage } from "nsh";
import { NixActivityLog, type NixActivityEntry } from "./nix-activity-log";
import {
  registerNixDeviceAgentTools,
  type AuthorizedFileEntry,
  type DeviceTelemetrySourceSnapshot,
} from "./nix-device-agent";
import {
  DEFAULT_INTERNET_ENGINE_CONFIG,
  NixInternetEngine,
  registerNixInternetEngineTools,
  type InternetSearchProviderId,
  type NixInternetEngineConfig,
} from "./nix-internet-engine";
import { localAiStatus, nixAudioStatus } from "./nix-local-ai-state";
import {
  NixPermissionManager,
  type NixPermissionPolicy,
  type PendingPermissionPrompt,
  type PermissionAccessLevel,
  type PermissionPromptChoice,
} from "./nix-permission-manager";
import {
  NixToolRegistry,
  type DeviceDataCategory,
  type PermissionCategory,
  type ToolProcessingMode,
} from "./nix-tool-registry";

const PERMISSIONS_STORAGE_KEY = "nix-agent-permissions-v1";
const ACTIVITY_STORAGE_KEY = "nix-agent-activity-log-v1";
const INTERNET_CONFIG_STORAGE_KEY = "nix-internet-engine-config-v1";
const SEARCH_KEY_PREFIX = "nix-search-provider-key-v1:";

export const nixToolRegistry = new NixToolRegistry();
export const nixPermissionManager = new NixPermissionManager();
export const nixActivityLog = new NixActivityLog();

let latestHardwareSnapshot: DeviceTelemetrySourceSnapshot = {};
let authorizedSafFiles: AuthorizedFileEntry[] = [];
let activeTaskAbort: AbortController | null = null;
let pendingPromptResolver: ((choice: PermissionPromptChoice) => void) | null = null;
let runtimeHydrated = false;

export const nixPermissionPolicy = signal<NixPermissionPolicy>(nixPermissionManager.getPolicy());
export const nixPendingPermissionPrompt = signal<PendingPermissionPrompt | null>(null);
export const nixActivityEntries = signal<readonly NixActivityEntry[]>([]);
export const nixInternetConfig = signal<NixInternetEngineConfig>({ ...DEFAULT_INTERNET_ENGINE_CONFIG });
export const nixLiveActivityBanner = signal<string | null>(null);
export const nixOperationalMode = signal<ToolProcessingMode>("offline");
export const nixAgentTaskActive = signal<boolean>(false);

const inMemorySearchKeys = new Map<InternetSearchProviderId, string>();

export const nixInternetEngine = new NixInternetEngine({
  config: DEFAULT_INTERNET_ENGINE_CONFIG,
  getApiKey: async (provider) => {
    const cached = inMemorySearchKeys.get(provider);
    if (cached) return cached;
    try {
      const stored = await Storage.getItem(`${SEARCH_KEY_PREFIX}${provider}`);
      if (stored && stored.trim()) {
        inMemorySearchKeys.set(provider, stored.trim());
        return stored.trim();
      }
    } catch {
      // Sem Storage disponível em ambiente isolado
    }
    return null;
  },
});

// Conecta observador de auditoria do Tool Registry ao Activity Log
nixToolRegistry.addActivityObserver((record) => {
  nixActivityLog.record(record);
});

nixPermissionManager.subscribe((policy) => {
  nixPermissionPolicy.set(policy);
  void Storage.setItem(PERMISSIONS_STORAGE_KEY, nixPermissionManager.serialize()).catch(() => {});
});

nixActivityLog.subscribe((entries) => {
  nixActivityEntries.set(entries);
  void Storage.setItem(ACTIVITY_STORAGE_KEY, nixActivityLog.serialize()).catch(() => {});
});

// Registra ferramentas do NIX Device Agent e NIX Internet Engine
registerNixDeviceAgentTools(nixToolRegistry, {
  getHardwareSnapshot: () => latestHardwareSnapshot,
  getLocalAiStatus: () => localAiStatus(),
  getInstalledHearingModels: () => nixAudioStatus().installedHearingModels,
  getInstalledVoiceModels: () => nixAudioStatus().installedVoiceModels,
  listAuthorizedFiles: () => authorizedSafFiles,
});

registerNixInternetEngineTools(nixToolRegistry, nixInternetEngine);

export function updateAgentHardwareSnapshot(snapshot: DeviceTelemetrySourceSnapshot): void {
  latestHardwareSnapshot = { ...latestHardwareSnapshot, ...snapshot };
}

export function setAuthorizedSafFiles(files: readonly AuthorizedFileEntry[]): void {
  authorizedSafFiles = [...files];
}

export async function hydrateNixAgentRuntime(): Promise<void> {
  if (runtimeHydrated) return;
  runtimeHydrated = true;
  try {
    const [permJson, actJson, netJson] = await Promise.all([
      Storage.getItem(PERMISSIONS_STORAGE_KEY),
      Storage.getItem(ACTIVITY_STORAGE_KEY),
      Storage.getItem(INTERNET_CONFIG_STORAGE_KEY),
    ]);
    if (permJson) nixPermissionManager.loadFromJson(permJson);
    if (actJson) nixActivityLog.loadFromJson(actJson);
    if (netJson) {
      const parsed = JSON.parse(netJson) as Partial<NixInternetEngineConfig>;
      const updated = nixInternetEngine.updateConfig(parsed);
      nixInternetConfig.set(updated);
    }
  } catch {
    // Mantém padrões seguros ("Perguntar sempre" + provedor gratuito)
  }
}

export function setUserPermissionLevel(
  category: PermissionCategory,
  level: PermissionAccessLevel,
): void {
  nixPermissionManager.setCategoryLevel(category, level, { source: "user" });
}

export function setUserDeviceSubcategory(
  subcat: DeviceDataCategory,
  enabled: boolean,
): void {
  nixPermissionManager.setDeviceSubcategoryEnabled(subcat, enabled, { source: "user" });
}

export function revokeAllUserPermissions(): void {
  nixPermissionManager.revokeAll({ source: "user" });
}

export function clearNixActivityHistory(): void {
  nixActivityLog.clear();
}

export function updateInternetSearchConfig(patch: Partial<NixInternetEngineConfig>): void {
  const next = nixInternetEngine.updateConfig(patch);
  nixInternetConfig.set(next);
  void Storage.setItem(INTERNET_CONFIG_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
}

export async function saveSearchProviderApiKey(
  provider: InternetSearchProviderId,
  apiKey: string,
): Promise<void> {
  const clean = apiKey.trim();
  if (!clean) {
    inMemorySearchKeys.delete(provider);
    await Storage.removeItem(`${SEARCH_KEY_PREFIX}${provider}`).catch(() => {});
    return;
  }
  inMemorySearchKeys.set(provider, clean);
  await Storage.setItem(`${SEARCH_KEY_PREFIX}${provider}`, clean).catch(() => {});
}

export function requestUserPermissionInteractive(
  prompt: PendingPermissionPrompt,
): Promise<PermissionPromptChoice> {
  return new Promise<PermissionPromptChoice>((resolve) => {
    if (pendingPromptResolver) {
      pendingPromptResolver("deny");
    }
    pendingPromptResolver = resolve;
    nixPendingPermissionPrompt.set(prompt);
  });
}

export function respondToPermissionPrompt(choice: PermissionPromptChoice): void {
  const resolver = pendingPromptResolver;
  pendingPromptResolver = null;
  nixPendingPermissionPrompt.set(null);
  resolver?.(choice);
}

export function beginAgentTaskAbortController(): AbortController {
  cancelActiveAgentTask();
  const ac = new AbortController();
  activeTaskAbort = ac;
  nixAgentTaskActive.set(true);
  return ac;
}

export function endAgentTaskAbortController(ac: AbortController): void {
  if (activeTaskAbort === ac) {
    activeTaskAbort = null;
    nixAgentTaskActive.set(false);
    nixLiveActivityBanner.set(null);
  }
}

export function cancelActiveAgentTask(): void {
  if (pendingPromptResolver) {
    respondToPermissionPrompt("deny");
  }
  if (activeTaskAbort) {
    activeTaskAbort.abort();
    activeTaskAbort = null;
  }
  nixAgentTaskActive.set(false);
  nixLiveActivityBanner.set(null);
}
