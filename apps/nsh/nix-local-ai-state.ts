import { signal } from "nsh";
import type { ComputeBackendId, InferenceMetrics } from "./nix-ai-engine";

export interface LocalAiEngineStatus {
  enabled: boolean;
  resident: boolean;
  activeModel: string | null;
  activeBackend: ComputeBackendId | null;
  activeBackendLabel: string | null;
  preferredBackend: string;
  availableModels: string[];
  fallbackReason: string | null;
  modelsDir: string | null;
}

export const localAiStatus = signal<LocalAiEngineStatus>({
  enabled: false,
  resident: false,
  activeModel: null,
  activeBackend: null,
  activeBackendLabel: null,
  preferredBackend: "auto",
  availableModels: [],
  fallbackReason: null,
  modelsDir: null,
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

let controlSender: ((payload: Record<string, unknown>) => void) | null = null;
let controlSeq = 0;

export function registerLocalAiControlSender(sender: ((payload: Record<string, unknown>) => void) | null): void {
  controlSender = sender;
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
  const shortName = rawName.length > 22 ? `${rawName.slice(0, 20)}…` : rawName;
  const backend = status.activeBackendLabel || (status.activeBackend === "npu-hexagon-qnn" ? "HTP0" : "");
  if (shortName && backend) return `NIX · ${shortName} · ${backend}`;
  if (shortName) return `NIX · ${shortName}`;
  return "NIX · local";
}

const PERSONALITY_HINTS: Record<string, string> = {
  calmo: "calmo, acolhedor e sereno",
  brincalhao: "leve, bem-humorado e curioso",
  quieto: "objetivo, econômico nas palavras e observador",
  rabugento: "sincero, levemente rabugento mas prestativo",
  melancolico: "reflexivo, sensível e poético",
  ansioso: "atento, rápido e cauteloso",
};

/**
 * Monta o prompt de identidade e memórias do NIX Core independente do modelo GGUF ativo,
 * garantindo que trocar ou atualizar modelos nunca apague personalidade nem memórias.
 */
export function buildNixLocalSystemPrompt(input: {
  nixName?: string;
  personality?: string;
  profileContext?: string;
  memoryNote?: string;
}): string {
  const name = input.nixName?.trim() || "NIX";
  const tone = (input.personality && PERSONALITY_HINTS[input.personality]) || "natural, direto e prestativo";
  const parts = [
    `Você é ${name}, um companheiro de inteligência artificial pessoal rodando 100% offline no aparelho dedicado.`,
    `Responda sempre em português do Brasil, em tom ${tone}, de forma clara e concisa.`,
    "Preserve sua identidade e consistência independentemente do modelo de linguagem ativo.",
  ];
  if (input.profileContext?.trim()) {
    parts.push(`Contexto do usuário: ${input.profileContext.trim().slice(0, 320)}`);
  }
  if (input.memoryNote?.trim()) {
    parts.push(`Memórias persistentes salvas pelo usuário: ${input.memoryNote.trim().slice(0, 480)}`);
  }
  return parts.join("\n");
}
