/**
 * Arquitetura modular do cérebro do NIX.AI (S23 Ultra / Snapdragon 8 Gen 2).
 *
 * Separa completamente a identidade, memória e autonomia do NIX do motor/modelo
 * de linguagem ativo, permitindo trocar backends (CPU, Adreno OpenCL/Vulkan,
 * Hexagon NPU QNN) sem perder personalidade, memórias ou preferências.
 */

import type { PowerEstimate } from "./nix-power-manager.ts";
import type { ThermalPolicyDecision } from "./nix-thermal-manager.ts";

export type ComputeBackendId =
  | "cpu-arm64"
  | "gpu-opencl-adreno"
  | "gpu-vulkan-adreno"
  | "npu-hexagon-qnn"
  | "hybrid-npu-cpu"
  | "hybrid-gpu-cpu";

export type EngineFamily =
  | "llama.cpp"
  | "qnn-genie"
  | "executorch"
  | "litert-lm"
  | "onnxruntime"
  | "mlc-llm";

export interface ModelDescriptor {
  id: string;
  displayName: string;
  family: string;
  parametersB: number;
  quantization: "INT8" | "Q8_0" | "Q4_K_M" | "Q4_0" | "Q3_K_M" | "Q2_K" | "INT4_HTP";
  estimatedRamMb: number;
  supportsPtBr: boolean;
  supportsTools: boolean;
  supportsVision: boolean;
  engine: EngineFamily;
  supportedBackends: ComputeBackendId[];
  filePath?: string;
}

export interface HardwareCapabilities {
  cpuIsa: { fp16: boolean; dotprod: boolean; i8mm: boolean; bf16: boolean };
  openClReady: boolean;
  vulkanReady: boolean;
  hexagonRpcReady: boolean;
  qnnHtpBundled: boolean;
  ramAvailMb: number | null;
  nixAnimationsActive: boolean;
}

export interface BackendSelection {
  backend: ComputeBackendId;
  reason: string;
  threads: number;
  gpuLayers: number;
  maxContext: number;
}

/** 1. NIX Core — identidade imutável independente do modelo LLM ativo. */
export interface NixIdentityProfile {
  name: string;
  ownerName: string;
  language: string;
  traits: string[];
  coreDirectives: string[];
}

export const DEFAULT_NIX_IDENTITY: NixIdentityProfile = {
  name: "NIX",
  ownerName: "Maicon",
  language: "pt-BR",
  traits: ["companheiro curioso", "direto", "observador", "respeitoso", "autônomo dentro de limites claros"],
  coreDirectives: [
    "Operar prioritariamente offline no hardware dedicado Galaxy S23 Ultra.",
    "Preservar personalidade, memórias e preferências independentemente do modelo ativo.",
    "Pedir confirmação explícita antes de ações sensíveis, destrutivas ou com efeito externo.",
    "Nunca fabricar leituras de sensores ou resultados de execução.",
  ],
};

/** 2. NIX Hardware Manager — seleção dinâmica de CPU, Adreno 740 e Hexagon NPU. */
export function selectOptimalBackend(
  model: ModelDescriptor,
  hw: HardwareCapabilities,
  thermal: ThermalPolicyDecision
): BackendSelection {
  if (thermal.pauseHeavyInference) {
    return {
      backend: "cpu-arm64",
      reason: "Política térmica crítica ativa: fallback conservador em CPU reduzida.",
      threads: thermal.recommendedThreads,
      gpuLayers: 0,
      maxContext: thermal.recommendedMaxContext,
    };
  }

  // Prioridade 1: NPU Hexagon HTP (eficiência energética superior e zero disputa com animações da GPU)
  if (
    thermal.allowNpuOffload &&
    hw.hexagonRpcReady &&
    hw.qnnHtpBundled &&
    (model.supportedBackends.includes("npu-hexagon-qnn") || model.supportedBackends.includes("hybrid-npu-cpu"))
  ) {
    const backend: ComputeBackendId = model.supportedBackends.includes("npu-hexagon-qnn")
      ? "npu-hexagon-qnn"
      : "hybrid-npu-cpu";
    return {
      backend,
      reason: "Hexagon HTP v73 disponível via QNN: melhor eficiência térmica/energética e livre de disputa com renderização.",
      threads: Math.min(4, thermal.recommendedThreads),
      gpuLayers: 0,
      maxContext: thermal.recommendedMaxContext,
    };
  }

  // Prioridade 2: GPU Adreno 740 OpenCL (melhor suporte em llama.cpp para Q4_0/Q6_K quando não há disputa severa)
  if (
    thermal.allowGpuOffload &&
    hw.openClReady &&
    model.supportedBackends.includes("gpu-opencl-adreno")
  ) {
    // Se as animações do rosto do NIX estiverem ativas, preserva margem de GPU com offload parcial em modo híbrido
    const hybrid = hw.nixAnimationsActive && model.supportedBackends.includes("hybrid-gpu-cpu");
    return {
      backend: hybrid ? "hybrid-gpu-cpu" : "gpu-opencl-adreno",
      reason: hybrid
        ? "Adreno 740 OpenCL em modo híbrido para conviver suavemente com as animações do rosto do NIX."
        : "Adreno 740 OpenCL 3.0 com cl_qcom_dot_product8 e cl_khr_fp16 validados.",
      threads: thermal.recommendedThreads,
      gpuLayers: hybrid ? 16 : 99,
      maxContext: thermal.recommendedMaxContext,
    };
  }

  // Prioridade 3: GPU Adreno 740 Vulkan 1.3
  if (
    thermal.allowGpuOffload &&
    hw.vulkanReady &&
    model.supportedBackends.includes("gpu-vulkan-adreno")
  ) {
    return {
      backend: "gpu-vulkan-adreno",
      reason: "Adreno 740 Vulkan 1.3 disponível com acesso à heap unificada LPDDR5X.",
      threads: thermal.recommendedThreads,
      gpuLayers: hw.nixAnimationsActive ? 16 : 99,
      maxContext: thermal.recommendedMaxContext,
    };
  }

  // Fallback universal: CPU ARM64 Kryo com i8mm + dotprod + fp16
  return {
    backend: "cpu-arm64",
    reason: hw.cpuIsa.i8mm
      ? "CPU Kryo ARM64 com i8mm/dotprod/fp16 (fallback confiável e sem disputa de GPU)."
      : "CPU ARM64 padrão.",
    threads: thermal.recommendedThreads,
    gpuLayers: 0,
    maxContext: thermal.recommendedMaxContext,
  };
}

/** 3. NIX Memory — memória persistente desacoplada do modelo LLM. */
export type MemoryCategory = "short_term" | "long_term" | "preference" | "event" | "summary";

export interface NixMemoryEntry {
  id: string;
  category: MemoryCategory;
  content: string;
  tags: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export class NixMemoryStore {
  private readonly entries = new Map<string, NixMemoryEntry>();

  upsert(entry: Omit<NixMemoryEntry, "createdAtMs" | "updatedAtMs"> & { nowMs?: number }): NixMemoryEntry {
    const now = entry.nowMs ?? Date.now();
    const existing = this.entries.get(entry.id);
    const saved: NixMemoryEntry = {
      id: entry.id,
      category: entry.category,
      content: entry.content,
      tags: [...entry.tags],
      createdAtMs: existing ? existing.createdAtMs : now,
      updatedAtMs: now,
    };
    this.entries.set(saved.id, saved);
    return saved;
  }

  delete(id: string): boolean {
    return this.entries.delete(id);
  }

  search(query: string, category?: MemoryCategory): NixMemoryEntry[] {
    const tokens = query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const results: Array<{ item: NixMemoryEntry; score: number }> = [];
    for (const item of this.entries.values()) {
      if (category && item.category !== category) continue;
      const hay = `${item.content} ${item.tags.join(" ")}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 1;
      }
      if (tokens.length === 0 || score > 0) {
        results.push({ item, score });
      }
    }
    return results
      .sort((a, b) => b.score - a.score || b.item.updatedAtMs - a.item.updatedAtMs)
      .map((r) => r.item);
  }

  exportJson(): string {
    return JSON.stringify(Array.from(this.entries.values()), null, 2);
  }
}

/** 4. NIX Actions — ferramentas com barreira de confirmação para ações sensíveis. */
export interface NixActionDefinition {
  id: string;
  description: string;
  riskLevel: "read_only" | "safe_local" | "sensitive" | "external";
  requiresConfirmation: boolean;
}

export function canExecuteActionAutomatically(action: NixActionDefinition, userConfirmed: boolean): boolean {
  if (action.requiresConfirmation || action.riskLevel === "sensitive" || action.riskLevel === "external") {
    return userConfirmed;
  }
  return true;
}

/** 5. NIX Initiative — iniciativa contextual com horários de silêncio e limite de frequência. */
export interface InitiativePolicy {
  enabled: boolean;
  minIntervalMs: number;
  quietHoursStart: number; // 0..23
  quietHoursEnd: number;   // 0..23
}

export function isInitiativeAllowed(
  policy: InitiativePolicy,
  nowMs: number,
  lastInitiativeMs: number | null,
  localHour: number
): { allowed: boolean; reason: string } {
  if (!policy.enabled) return { allowed: false, reason: "Iniciativa desativada pelo usuário." };
  const inQuiet =
    policy.quietHoursStart <= policy.quietHoursEnd
      ? localHour >= policy.quietHoursStart && localHour < policy.quietHoursEnd
      : localHour >= policy.quietHoursStart || localHour < policy.quietHoursEnd;
  if (inQuiet) return { allowed: false, reason: "Horário de silêncio ativo." };
  if (lastInitiativeMs !== null && nowMs - lastInitiativeMs < policy.minIntervalMs) {
    return { allowed: false, reason: "Intervalo mínimo entre iniciativas ainda não atingido." };
  }
  return { allowed: true, reason: "Permitido." };
}

/** 6. NIX Intelligence Engine — gerenciador de modelos intercambiáveis + telemetria de diagnóstico. */
export interface InferenceMetrics {
  activeModelId: string | null;
  activeBackend: ComputeBackendId | null;
  tokensPerSecond: number | null;
  ttftMs: number | null;
  lastLatencyMs: number | null;
  contextUsed: number | null;
  contextLimit: number | null;
}

export interface NixDeveloperDiagnostics {
  identityName: string;
  power: PowerEstimate | null;
  thermal: ThermalPolicyDecision | null;
  inference: InferenceMetrics;
  ramUsedMb: number | null;
  ramAvailMb: number | null;
  storageAvailGb: number | null;
  recentErrors: string[];
  services: Record<string, "ready" | "degraded" | "unavailable">;
}

export class NixBrainOrchestrator {
  readonly identity: NixIdentityProfile;
  readonly memory: NixMemoryStore;
  private readonly models = new Map<string, ModelDescriptor>();
  private activeModelId: string | null = null;
  private activeBackend: ComputeBackendId | null = null;
  private readonly recentErrors: string[] = [];

  constructor(identity: NixIdentityProfile = DEFAULT_NIX_IDENTITY) {
    this.identity = identity;
    this.memory = new NixMemoryStore();
  }

  registerModel(model: ModelDescriptor): void {
    this.models.set(model.id, model);
  }

  switchModel(modelId: string, hw: HardwareCapabilities, thermal: ThermalPolicyDecision): BackendSelection {
    const model = this.models.get(modelId);
    if (!model) {
      this.recordError(`Modelo não registrado: ${modelId}`);
      throw new Error(`Modelo não registrado: ${modelId}`);
    }
    const selection = selectOptimalBackend(model, hw, thermal);
    this.activeModelId = model.id;
    this.activeBackend = selection.backend;
    return selection;
  }

  getActiveModel(): ModelDescriptor | null {
    return this.activeModelId ? this.models.get(this.activeModelId) ?? null : null;
  }

  getActiveBackend(): ComputeBackendId | null {
    return this.activeBackend;
  }

  recordError(message: string): void {
    this.recentErrors.push(message);
    if (this.recentErrors.length > 50) this.recentErrors.shift();
  }

  buildSystemPrompt(contextQuery: string): string {
    const memories = this.memory.search(contextQuery).slice(0, 5);
    const lines = [
      `Você é ${this.identity.name}, companheiro de IA pessoal de ${this.identity.ownerName} (${this.identity.language}).`,
      `Traços: ${this.identity.traits.join(", ")}.`,
      ...this.identity.coreDirectives.map((d) => `- ${d}`),
    ];
    if (memories.length > 0) {
      lines.push("Memórias relevantes:");
      for (const m of memories) {
        lines.push(`- [${m.category}] ${m.content}`);
      }
    }
    return lines.join("\n");
  }

  buildDiagnostics(
    power: PowerEstimate | null,
    thermal: ThermalPolicyDecision | null,
    ramTotalMb: number | null,
    ramAvailMb: number | null,
    storageAvailGb: number | null,
    metrics: Partial<InferenceMetrics> = {}
  ): NixDeveloperDiagnostics {
    return {
      identityName: this.identity.name,
      power,
      thermal,
      inference: {
        activeModelId: this.activeModelId,
        activeBackend: this.activeBackend,
        tokensPerSecond: metrics.tokensPerSecond ?? null,
        ttftMs: metrics.ttftMs ?? null,
        lastLatencyMs: metrics.lastLatencyMs ?? null,
        contextUsed: metrics.contextUsed ?? null,
        contextLimit: metrics.contextLimit ?? null,
      },
      ramUsedMb: ramTotalMb !== null && ramAvailMb !== null ? Math.max(0, ramTotalMb - ramAvailMb) : null,
      ramAvailMb,
      storageAvailGb,
      recentErrors: [...this.recentErrors],
      services: {
        core: "ready",
        memory: "ready",
        powerManager: power ? (power.thermistorValid ? "ready" : "degraded") : "unavailable",
        thermalManager: thermal ? (thermal.state === "normal" || thermal.state === "warm" ? "ready" : "degraded") : "unavailable",
        intelligenceEngine: this.activeModelId ? "ready" : "unavailable",
      },
    };
  }
}

/** Perfil empírico de execução por modelo respeitando o teto de ~3,3 GiB de IOVA do Hexagon HTP v73 (SM8550). */
export interface ModelHardwareProfile {
  readonly profileId: string;
  readonly htpNglLadder: readonly number[];
  readonly useNoHost: boolean;
  readonly loadMode: "mmap" | "auto";
  readonly flashAttention: boolean;
  readonly htpKvTypeK: "f16" | "q8_0";
  readonly htpKvTypeV: "f16" | "q8_0";
  readonly cpuKvTypeK: "f16" | "q8_0";
  readonly cpuKvTypeV: "f16" | "q8_0";
  readonly supportsThinking: boolean;
  readonly recommendedContext: number;
}

export const S23_VALIDATED_MODEL_CATALOG: ReadonlyArray<ModelDescriptor> = [
  {
    id: "Qwen3-0.6B-Q8_0.gguf",
    displayName: "Qwen3 0.6B (Q8_0)",
    family: "qwen3",
    parametersB: 0.6,
    quantization: "Q8_0",
    estimatedRamMb: 950,
    supportsPtBr: true,
    supportsTools: true,
    supportsVision: false,
    engine: "llama.cpp",
    supportedBackends: ["npu-hexagon-qnn", "cpu-arm64"],
  },
  {
    id: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
    displayName: "Qwen3 4B Instruct (Q4_0)",
    family: "qwen3",
    parametersB: 4.0,
    quantization: "Q4_0",
    estimatedRamMb: 2900,
    supportsPtBr: true,
    supportsTools: true,
    supportsVision: false,
    engine: "llama.cpp",
    supportedBackends: ["npu-hexagon-qnn", "cpu-arm64"],
  },
  {
    id: "gemma-4-E4B-it-Q4_0.gguf",
    displayName: "Gemma 4 E4B (Q4_0)",
    family: "gemma4",
    parametersB: 7.46,
    quantization: "Q4_0",
    estimatedRamMb: 5400,
    supportsPtBr: true,
    supportsTools: true,
    supportsVision: true,
    engine: "llama.cpp",
    supportedBackends: ["npu-hexagon-qnn", "cpu-arm64"],
  },
  {
    id: "Qwen3-8B-Q4_0.gguf",
    displayName: "Qwen3 8B (Q4_0)",
    family: "qwen3",
    parametersB: 8.19,
    quantization: "Q4_0",
    estimatedRamMb: 5600,
    supportsPtBr: true,
    supportsTools: true,
    supportsVision: false,
    engine: "llama.cpp",
    supportedBackends: ["hybrid-npu-cpu", "cpu-arm64"],
  },
];

/**
 * Seleciona perfil seguro por modelo para o SM-S918B (Hexagon HTP v73 com IOVA FastRPC 32 bits ≈ 3,3 GiB).
 * Nota validada em silício real: em HTP0, `-ctk q8_0` causa falha `dspqueue_read 0x2e` em Qwen3;
 * portanto `htpKvTypeK` permanece `f16`, enquanto CPU Kryo usa `q8_0/q8_0` completo com segurança.
 */
export function resolveModelHardwareProfile(filename: string, sizeBytes?: number): ModelHardwareProfile {
  const lower = filename.toLowerCase();
  if (/0\.5b|0\.6b|1b|1\.5b|1\.7b/.test(lower)) {
    return {
      profileId: "qwen3-tiny-htp",
      htpNglLadder: [99],
      useNoHost: false,
      loadMode: "mmap",
      flashAttention: true,
      htpKvTypeK: "f16",
      htpKvTypeV: "f16",
      cpuKvTypeK: "q8_0",
      cpuKvTypeV: "q8_0",
      supportsThinking: /qwen3/i.test(lower),
      recommendedContext: 1024,
    };
  }
  if (/gemma[-_]?4[-_]?e4b|gemma4/.test(lower)) {
    return {
      profileId: "gemma4-e4b-htp-nohost",
      htpNglLadder: [99, 32, 24],
      useNoHost: true,
      loadMode: "mmap",
      flashAttention: true,
      htpKvTypeK: "f16",
      htpKvTypeV: "q8_0",
      cpuKvTypeK: "q8_0",
      cpuKvTypeV: "q8_0",
      supportsThinking: true,
      recommendedContext: 3072,
    };
  }
  if (/qwen3[-_]?8b|8b/.test(lower)) {
    return {
      profileId: "qwen3-8b-hybrid-htp",
      htpNglLadder: [28, 24, 18],
      useNoHost: true,
      loadMode: "mmap",
      flashAttention: true,
      htpKvTypeK: "f16",
      htpKvTypeV: "f16",
      cpuKvTypeK: "q8_0",
      cpuKvTypeV: "q8_0",
      supportsThinking: true,
      recommendedContext: 2048,
    };
  }
  if (/qwen3[-_]?4b|4b/.test(lower)) {
    return {
      profileId: "qwen3-4b-htp",
      htpNglLadder: [99, 28, 20],
      useNoHost: false,
      loadMode: "mmap",
      flashAttention: true,
      htpKvTypeK: "f16",
      htpKvTypeV: "f16",
      cpuKvTypeK: "q8_0",
      cpuKvTypeV: "q8_0",
      supportsThinking: false,
      recommendedContext: 2048,
    };
  }
  const large = typeof sizeBytes === "number" && sizeBytes > 2_500_000_000;
  return {
    profileId: large ? "generic-large-progressive-htp" : "generic-standard-htp",
    htpNglLadder: large ? [99, 28, 24, 16] : [99, 24],
    useNoHost: large,
    loadMode: "mmap",
    flashAttention: true,
    htpKvTypeK: "f16",
    htpKvTypeV: "f16",
    cpuKvTypeK: "q8_0",
    cpuKvTypeV: "q8_0",
    supportsThinking: /qwen3|gemma[-_]?4/i.test(lower),
    recommendedContext: 2048,
  };
}
