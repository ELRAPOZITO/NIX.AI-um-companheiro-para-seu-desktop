/**
 * NIX Live — Configuração Unificada (IA Local Offline S23 NPU + IA Online Realtime)
 *
 * Regras de segurança e privacidade:
 * - Nunca alterna automaticamente de processamento Local para Online (`allowAutoCloudFallback: false`).
 * - Nunca envia memórias pessoais desnecessárias para APIs externas (`sendPersonalMemoriesToCloud: false` por padrão;
 *   mesmo quando autorizado, aplica seleção estritamente contextual).
 * - Credenciais online são armazenadas exclusivamente no Vault criptografado nativo (`VoiceCredentialStore`).
 * - Ao iniciar o Live, o menu recolhe automaticamente mantendo o rosto do NIX como protagonista.
 */

import { selectContextualMemories } from "./nix-intelligence-router";
import type { OfflineSttEngineId, OfflineTtsEngineId } from "./nix-hearing-voice";

export type NixLiveMode = "local" | "online";
export type NixOnlineLiveProviderId = "google" | "openai";
export type NixLocalLlmPreference = "active" | "qwen3" | "gemma4";

export interface OnlineLiveModelSpec {
  readonly id: string;
  readonly label: string;
  readonly tier: "economico" | "equilibrado" | "avancado";
  readonly audioInputPer1MUsd: number;
  readonly audioOutputPer1MUsd: number;
  readonly cachedInputPer1MUsd?: number;
  readonly supportsVisionFrames: boolean;
  readonly notes: string;
}

export interface OnlineLiveProviderSpec {
  readonly id: NixOnlineLiveProviderId;
  readonly label: string;
  readonly protocolLabel: string;
  readonly audioFormatSummary: string;
  readonly defaultModelId: string;
  readonly docsUrl: string;
  readonly pricingSummaryPtBr: string;
  readonly models: readonly OnlineLiveModelSpec[];
}

export interface NixLiveConfig {
  mode: NixLiveMode;
  /** Travado em false: o NIX nunca cai automaticamente para a nuvem sem autorização explícita. */
  allowAutoCloudFallback: false;
  /** Recolhe o menu Soft Glow ao iniciar Live para manter o rosto como protagonista. */
  autoCollapseMenuOnStart: boolean;
  /** Permite enviar uma foto sob demanda durante a sessão Live (respeita kill switch de câmera). */
  allowOnDemandVisionInLive: boolean;
  /** Padrão false: impede o envio de memórias pessoais do usuário para provedores online. */
  sendPersonalMemoriesToCloud: boolean;
  local: {
    sttEngine: OfflineSttEngineId;
    llmPreference: NixLocalLlmPreference;
    npuBackend: "HTP0";
    ttsEngine: OfflineTtsEngineId;
  };
  online: {
    providerId: NixOnlineLiveProviderId;
    modelId: string;
    onlineAuthorized: boolean;
  };
}

/** Catálogo validado oficialmente (Gemini Live API & OpenAI Realtime API). */
export const ONLINE_LIVE_PROVIDERS: readonly OnlineLiveProviderSpec[] = [
  {
    id: "google",
    label: "Gemini Live API",
    protocolLabel: "WebSocket BidiGenerateContent (WSS)",
    audioFormatSummary: "PCM 16 kHz entrada / 24 kHz saída + frames JPEG sob demanda",
    defaultModelId: "gemini-3.8-live",
    docsUrl: "https://ai.google.dev/gemini-api/docs/live",
    pricingSummaryPtBr:
      "Entrada áudio ~US$ 3,00/1M tokens (~US$ 0,005/min) · Saída áudio ~US$ 12,00/1M (~US$ 0,018/min) · Tier gratuito limitado no AI Studio (contexto acumula por turno).",
    models: [
      {
        id: "gemini-3.8-live",
        label: "Gemini 3.8 Live (Equilibrado)",
        tier: "equilibrado",
        audioInputPer1MUsd: 3.0,
        audioOutputPer1MUsd: 12.0,
        supportsVisionFrames: true,
        notes: "Baixa latência bidirecional, áudio nativo e visão sob demanda.",
      },
      {
        id: "gemini-4-live",
        label: "Gemini 4 Live (Avançado)",
        tier: "avancado",
        audioInputPer1MUsd: 3.0,
        audioOutputPer1MUsd: 12.0,
        supportsVisionFrames: true,
        notes: "Conversação multimodal avançada com função assíncrona e contexto visual.",
      },
      {
        id: "gemini-3.8-live-extended-thinking",
        label: "Gemini 3.8 Live Extended Thinking",
        tier: "avancado",
        audioInputPer1MUsd: 3.0,
        audioOutputPer1MUsd: 12.0,
        supportsVisionFrames: true,
        notes: "Raciocínio estendido configurável em conversas por voz.",
      },
    ],
  },
  {
    id: "openai",
    label: "OpenAI Realtime API",
    protocolLabel: "WebSocket Realtime Speech-to-Speech",
    audioFormatSummary: "Áudio nativo bidirecional + prompt caching por turno",
    defaultModelId: "gpt-realtime-2.1-mini",
    docsUrl: "https://platform.openai.com/docs/guides/realtime",
    pricingSummaryPtBr:
      "Mini: US$ 10/1M entrada (US$ 0,30 cache) · US$ 20/1M saída | Flagship 2.1: US$ 32/1M entrada (US$ 0,40 cache) · US$ 64/1M saída.",
    models: [
      {
        id: "gpt-realtime-2.1-mini",
        label: "GPT Realtime 2.1 Mini (Econômico)",
        tier: "economico",
        audioInputPer1MUsd: 10.0,
        audioOutputPer1MUsd: 20.0,
        cachedInputPer1MUsd: 0.3,
        supportsVisionFrames: true,
        notes: "Melhor custo-benefício para voz contínua na OpenAI com prompt caching.",
      },
      {
        id: "gpt-realtime-2.1",
        label: "GPT Realtime 2.1 (Flagship)",
        tier: "avancado",
        audioInputPer1MUsd: 32.0,
        audioOutputPer1MUsd: 64.0,
        cachedInputPer1MUsd: 0.4,
        supportsVisionFrames: true,
        notes: "Máxima fluidez conversacional speech-to-speech da OpenAI.",
      },
    ],
  },
];

export const DEFAULT_NIX_LIVE_CONFIG: NixLiveConfig = {
  mode: "local",
  allowAutoCloudFallback: false,
  autoCollapseMenuOnStart: true,
  allowOnDemandVisionInLive: true,
  sendPersonalMemoriesToCloud: false,
  local: {
    sttEngine: "sherpa-whisper-int8",
    llmPreference: "active",
    npuBackend: "HTP0",
    ttsEngine: "piper-vits-ptbr",
  },
  online: {
    providerId: "google",
    modelId: "gemini-3.8-live",
    onlineAuthorized: false,
  },
};

export function sanitizeNixLiveConfig(
  patch: Partial<NixLiveConfig>,
  base: NixLiveConfig = DEFAULT_NIX_LIVE_CONFIG,
): NixLiveConfig {
  const onlineProviderId: NixOnlineLiveProviderId =
    patch.online?.providerId === "openai"
      ? "openai"
      : patch.online?.providerId === "google"
        ? "google"
        : base.online.providerId;
  const providerSpec =
    ONLINE_LIVE_PROVIDERS.find((p) => p.id === onlineProviderId) ?? ONLINE_LIVE_PROVIDERS[0];
  const candidateModel = (patch.online?.modelId ?? base.online.modelId).trim();
  const modelValid = candidateModel.length >= 3 && !/\s/.test(candidateModel);

  return {
    mode: patch.mode === "online" ? "online" : patch.mode === "local" ? "local" : base.mode,
    allowAutoCloudFallback: false,
    autoCollapseMenuOnStart: patch.autoCollapseMenuOnStart ?? base.autoCollapseMenuOnStart,
    allowOnDemandVisionInLive: patch.allowOnDemandVisionInLive ?? base.allowOnDemandVisionInLive,
    sendPersonalMemoriesToCloud: patch.sendPersonalMemoriesToCloud ?? base.sendPersonalMemoriesToCloud,
    local: {
      sttEngine: patch.local?.sttEngine ?? base.local.sttEngine,
      llmPreference: patch.local?.llmPreference ?? base.local.llmPreference,
      npuBackend: "HTP0",
      ttsEngine: patch.local?.ttsEngine ?? base.local.ttsEngine,
    },
    online: {
      providerId: onlineProviderId,
      modelId: modelValid ? candidateModel : providerSpec.defaultModelId,
      onlineAuthorized: patch.online?.onlineAuthorized ?? base.online.onlineAuthorized,
    },
  };
}

export interface LiveStartDecision {
  allowed: boolean;
  effectiveMode: NixLiveMode;
  reason: string | null;
  requiresMicPermission: boolean;
  shouldCollapseMenu: boolean;
}

/**
 * Avalia se o NIX Live pode iniciar no modo escolhido pelo usuário.
 * Garante contratualmente que uma falha ou indisponibilidade local NUNCA redireciona para a nuvem.
 */
export function evaluateLiveStartGuard(params: {
  config: NixLiveConfig;
  micAllowed: boolean;
  localEngineReady: boolean;
  onlineKeyConfigured: boolean;
}): LiveStartDecision {
  if (params.config.mode === "local") {
    if (!params.micAllowed) {
      return {
        allowed: false,
        effectiveMode: "local",
        reason: "Autorize o microfone antes de iniciar o NIX Live local (100% offline).",
        requiresMicPermission: true,
        shouldCollapseMenu: false,
      };
    }
    if (!params.localEngineReady) {
      return {
        allowed: false,
        effectiveMode: "local",
        reason: "Motor local na NPU não está pronto. O NIX não alterna automaticamente para a nuvem.",
        requiresMicPermission: false,
        shouldCollapseMenu: false,
      };
    }
    return {
      allowed: true,
      effectiveMode: "local",
      reason: null,
      requiresMicPermission: false,
      shouldCollapseMenu: params.config.autoCollapseMenuOnStart,
    };
  }

  // Modo Online exige autorização explícita + credencial no Vault seguro
  if (!params.config.online.onlineAuthorized) {
    return {
      allowed: false,
      effectiveMode: "online",
      reason: "O NIX Live Online exige autorização explícita nas configurações antes de enviar áudio à nuvem.",
      requiresMicPermission: false,
      shouldCollapseMenu: false,
    };
  }
  if (!params.onlineKeyConfigured) {
    return {
      allowed: false,
      effectiveMode: "online",
      reason: `Configure a chave segura de ${params.config.online.providerId === "google" ? "Gemini Live API" : "OpenAI Realtime API"} nas configurações.`,
      requiresMicPermission: false,
      shouldCollapseMenu: false,
    };
  }
  return {
    allowed: true,
    effectiveMode: "online",
    reason: null,
    requiresMicPermission: false,
    shouldCollapseMenu: params.config.autoCollapseMenuOnStart,
  };
}

/**
 * Monta instruções de sessão para o NIX Live Online preservando identidade, personalidade e contexto recente,
 * SEM enviar memórias pessoais desnecessárias à nuvem.
 */
export function buildCloudLiveContextNote(params: {
  nixName: string;
  personality: string;
  userName?: string;
  recentTurns: ReadonlyArray<{ user: string; assistant: string }>;
  currentTopic?: string;
  memoryNote?: string;
  sendPersonalMemoriesToCloud: boolean;
}): string {
  const name = params.nixName.trim() || "NIX";
  const lines: string[] = [
    `Identidade: você é ${name}, companheiro virtual pessoal falando em português do Brasil natural, conciso e expressivo.`,
  ];
  if (params.personality.trim()) {
    lines.push(`Personalidade: ${params.personality.trim().slice(0, 260)}`);
  }
  if (params.userName?.trim()) {
    lines.push(`Usuário atual: ${params.userName.trim().slice(0, 48)}.`);
  }
  if (params.sendPersonalMemoriesToCloud && params.memoryNote?.trim() && params.currentTopic?.trim()) {
    const selected = selectContextualMemories(params.currentTopic, params.memoryNote);
    if (selected.length > 0) {
      lines.push(`Memória contextual autorizada: ${selected.join("; ")}`);
    }
  } else {
    lines.push("Privacidade: memórias pessoais locais não foram enviadas à nuvem nesta sessão.");
  }
  const tail = params.recentTurns.slice(-3);
  if (tail.length > 0) {
    lines.push("Contexto recente da conversa:");
    for (const turn of tail) {
      lines.push(`- Usuário: ${turn.user.slice(0, 140)}`);
      lines.push(`- ${name}: ${turn.assistant.slice(0, 160)}`);
    }
  }
  return lines.join("\n");
}
