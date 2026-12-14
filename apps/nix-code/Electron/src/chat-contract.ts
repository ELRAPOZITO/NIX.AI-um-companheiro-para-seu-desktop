export type ChatMode = 'amber' | 'ai';
export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type ChatProvider = 'local' | 'gemini' | 'nix-cloud';
export type ModelId = number | ChatProvider;
export type ModelStatus = {
  ready: boolean; runtime: string; model: string; localServer: boolean;
  provider: ChatProvider; geminiConfigured: boolean; nixCloudConfigured: boolean;
  models: { id: ModelId; name: string; active: boolean }[];
};
export type ChatProgress = { kind: 'loading' | 'thinking' | 'delta'; text?: string };
export type ChatResult = { kind: 'done' | 'error' | 'cancelled'; text?: string };

export type GpuInfo = { name: string; vramBytes: number; dedicated: boolean };
export type HardwareProfile = {
  cpuName: string;
  logicalCores: number;
  totalRamBytes: number;
  availableRamBytes: number;
  freeDiskBytes: number;
  storageDrive: string;
  gpus: GpuInfo[];
  primaryGpu: GpuInfo | null;
  hasVulkanDll: boolean;
  hasCudaDll: boolean;
  recommendedBackend: 'vulkan' | 'cpu';
  recommendedGpuLayers: number;
};
export type ModelRecommendation = {
  name: string;
  label: string;
  sizeBytes: number;
  estimatedMemoryGb: number;
  tier: 'recommended' | 'fast' | 'max' | 'available';
  fit: 'ideal' | 'hybrid' | 'cpu_ok' | 'too_heavy' | 'no_disk';
  recommended: boolean;
  useVulkan: boolean;
  suggestedGpuLayers: number;
  enoughDisk: boolean;
  reason: string;
};
export type DownloadedModelInfo = {
  name: string;
  fullPath: string;
  sizeBytes: number;
};
export type StoreRuntimeInfo = {
  channel: 'microsoft-store' | 'standalone';
  isPackagedMsix: boolean;
  packageFullName: string | null;
  packageFamilyName: string | null;
  installRoot: string;
  dataRoot: string;
  modelsDirectory: string;
  bundledVulkanRuntimePath: string | null;
  bundledCpuRuntimePath: string | null;
  allowRuntimeExecutableDownload: boolean;
  updatesManagedByStore: boolean;
  updateChannelLabel: string;
  downloadedModels: DownloadedModelInfo[];
  totalModelsBytes: number;
};
export type HardwareReport = {
  hardware: HardwareProfile;
  models: ModelRecommendation[];
  recommendedModelName: string;
  fastModelName: string;
  maxModelName: string | null;
  summary: string;
  distribution?: StoreRuntimeInfo;
};
export type DownloadProgress = { text: string; percent: number };
