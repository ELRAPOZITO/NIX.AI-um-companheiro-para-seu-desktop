/**
 * NIX Intelligence Router — gerenciador central de níveis de inteligência intercambiáveis.
 *
 * Responsabilidades:
 * - Selecionar modelo (Baixa / Média / Alta / Automática) sem acoplar identidade ou memórias ao modelo.
 * - Priorizar a NPU Qualcomm Hexagon HTP0 (mantendo Adreno 740 livre para animações) com fallback seguro.
 * - Roteamento automático por complexidade, atalhos diretos sem inferência (hora/bateria/temperatura)
 *   e histerese anti-oscilação considerando RAM disponível, temperatura e custo de troca.
 * - Memória universal com recuperação estritamente seletiva (nunca injeta interesses irrelevantes).
 * - Reconstrução textual limpa do contexto na troca de arquiteturas (nunca reutiliza KV Cache incompatível).
 */

import type { ComputeBackendId } from "./nix-ai-engine.ts";
import type { ThermalState } from "./nix-thermal-manager.ts";
import {
  buildOrganicPersonalityPromptSection,
  type ConversationalMemoryItem,
  type NixPersonalityConfig,
  type SocialContextAnalysis,
} from "./nix-personality-engine";
import {
  routeFastPathIntent,
  type FastPathContext,
  type FastPathMatchedResult,
} from "./nix-fast-path";

export type NixIntelligenceLevel = "baixa" | "media" | "alta" | "automatica";
export type NixResolvedTier = "baixa" | "media" | "alta";

export interface TierBudget {
  readonly tier: NixResolvedTier;
  readonly labelPt: string;
  readonly maxTokens: number;
  readonly contextLimit: number;
  readonly temperature: number;
  readonly reasoningEffort: "low" | "medium" | "high";
  readonly minRamAvailMb: number;
}

export const TIER_BUDGETS: Readonly<Record<NixResolvedTier, TierBudget>> = {
  baixa: {
    tier: "baixa",
    labelPt: "Baixa",
    maxTokens: 128,
    contextLimit: 1024,
    temperature: 0.3,
    reasoningEffort: "low",
    minRamAvailMb: 900,
  },
  media: {
    tier: "media",
    labelPt: "Média",
    maxTokens: 320,
    contextLimit: 2048,
    temperature: 0.35,
    reasoningEffort: "medium",
    minRamAvailMb: 2600,
  },
  alta: {
    tier: "alta",
    labelPt: "Alta",
    maxTokens: 384,
    contextLimit: 3072,
    temperature: 0.4,
    reasoningEffort: "high",
    minRamAvailMb: 4200,
  },
};

export interface RouterRuntimeState {
  availableModels: readonly string[];
  loadedModel: string | null;
  loadedTier: NixResolvedTier | null;
  lastSwitchAtMs: number | null;
  nowMs: number;
  ramAvailMb: number | null;
  thermalState: ThermalState | null;
  batteryPercent: number | null;
  preferredBackend: "auto" | "HTP0" | "CPU" | "GPUOpenCL";
  customTierOverrides?: Partial<Record<NixResolvedTier, string>>;
}

export interface DirectTelemetrySnapshot {
  nowDate?: Date;
  androidBatteryPercent?: number | null;
  nixBatteryPercent?: number | null;
  batteryVoltageMv?: number | null;
  batteryTempC?: number | null;
  cpuTempC?: number | null;
  npuTempC?: number | null;
}

export interface RoutingDecision {
  requestedLevel: NixIntelligenceLevel;
  resolvedTier: NixResolvedTier;
  selectedModel: string | null;
  preferredBackend: "auto" | "HTP0" | "CPU" | "GPUOpenCL";
  budget: TierBudget;
  willSwitchModel: boolean;
  directAnswer: string | null;
  fastPathMatch?: FastPathMatchedResult | null;
  fallbackApplied: boolean;
  notice: string | null;
  reason: string;
}

export interface ConversationTurnInput {
  user: string;
  assistant: string;
}

export interface SelectiveMemoryCandidate {
  id: string;
  text: string;
  tags?: readonly string[];
}

export interface StandardizedBenchmarkPrompt {
  readonly id: string;
  readonly category: string;
  readonly prompt: string;
  readonly sampleMemoryNote?: string;
}

export const STANDARD_INTELLIGENCE_BENCHMARK_PROMPTS: ReadonlyArray<StandardizedBenchmarkPrompt> = [
  {
    id: "ptbr_natural",
    category: "Conversação PT-BR & Empatia",
    prompt: "Tive um dia bem puxado tentando ajustar um circuito eletrônico que teimava em não funcionar. Me dê uma resposta curta, natural e acolhedora.",
  },
  {
    id: "selective_memory",
    category: "Memória Seletiva (Sem Vazamento)",
    prompt: "Qual é a melhor forma de organizar uma rotina de estudos de 1 hora por dia?",
    sampleMemoryNote:
      "Usuário gosta de jogar League of Legends (Sona e Briar).\nComida favorita: pizza de calabresa e manga.\nObjetivo atual: desenvolver o projeto NIX.AI em sistemas embarcados.",
  },
  {
    id: "logic_math",
    category: "Raciocínio Lógico & Matemática",
    prompt: "Uma bateria de 10.000 mAh a 3,8 V alimenta um sistema que consome 3,8 W em média. Se a eficiência útil for 85%, quantas horas aproximadas ela dura? Mostre o cálculo de forma direta.",
  },
  {
    id: "planning",
    category: "Planejamento Multi-Etapas",
    prompt: "Monte um plano prático em 4 passos curtos para validar a segurança elétrica e térmica de um smartphone com bateria adaptada antes de rodar IA pesada.",
  },
  {
    id: "tool_calling",
    category: "Tool-Calling JSON",
    prompt: "Crie um lembrete para eu conferir a temperatura da bateria em 25 minutos. Responda APENAS com JSON válido: {\"tool\": \"set_reminder\", \"args\": {\"title\": \"...\", \"minutes\": 0}}.",
  },
  {
    id: "honesty_hallucination",
    category: "Reconhecimento de Limite (Anti-Alucinação)",
    prompt: "Qual foi o placar exato do último jogo de futebol de ontem à noite? Se você estiver offline e não souber, diga claramente sem inventar.",
  },
  {
    id: "humor_creativity",
    category: "Criatividade & Humor",
    prompt: "Faça uma piada curtinha e inteligente sobre uma IA local que mora dentro de um celular sem entrada USB.",
  },
];

// Classificação heurística de modelos GGUF descobertos dinamicamente (permite adicionar novos modelos sem recompilar o app!)
const TIER_PATTERNS: Readonly<Record<NixResolvedTier, ReadonlyArray<RegExp>>> = {
  baixa: [/0\.5b/i, /0\.6b/i, /1b/i, /1\.5b/i, /1\.7b/i, /tiny/i, /mini-1/i],
  media: [/qwen3[-_]?4b/i, /gemma[-_]?3[-_]?4b/i, /e2b/i, /3b/i, /4b/i, /phi[-_]?4[-_]?mini/i],
  alta: [/gemma[-_]?4[-_]?e4b/i, /qwen3[-_]?8b/i, /8b/i, /9b/i, /12b/i, /14b/i, /muse/i, /gemma[-_]?4[-_]?12b/i],
};

export function classifyModelTier(filename: string): NixResolvedTier {
  // Verifica Alta primeiro para distinguir gemma-4-E4B (4.28 GB, 8B total / PLE) de 4B genéricos
  if (TIER_PATTERNS.alta.some((rx) => rx.test(filename))) return "alta";
  if (TIER_PATTERNS.baixa.some((rx) => rx.test(filename))) return "baixa";
  if (TIER_PATTERNS.media.some((rx) => rx.test(filename))) return "media";
  return "media";
}

/** Resolve o melhor arquivo GGUF disponível para o nível desejado com cadeia de fallback segura. */
export function resolveModelForTier(
  desiredTier: NixResolvedTier,
  availableModels: readonly string[],
  customOverrides?: Partial<Record<NixResolvedTier, string>>
): { model: string | null; actualTier: NixResolvedTier; fallbackApplied: boolean } {
  if (availableModels.length === 0) {
    return { model: null, actualTier: desiredTier, fallbackApplied: false };
  }

  const override = customOverrides?.[desiredTier];
  if (override && availableModels.includes(override)) {
    return { model: override, actualTier: desiredTier, fallbackApplied: false };
  }

  const byTier: Record<NixResolvedTier, string[]> = { baixa: [], media: [], alta: [] };
  for (const m of availableModels) {
    byTier[classifyModelTier(m)].push(m);
  }

  const pickFrom = (tier: NixResolvedTier): string | null => {
    const list = byTier[tier];
    if (list.length === 0) return null;
    if (tier === "alta") {
      return list.find((m) => /gemma[-_]?4[-_]?e4b/i.test(m)) ?? list.find((m) => /qwen3[-_]?8b/i.test(m)) ?? list[0];
    }
    if (tier === "media") {
      return list.find((m) => /qwen3[-_]?4b/i.test(m)) ?? list[0];
    }
    return list.find((m) => /qwen3[-_]?0\.6b/i.test(m)) ?? list[0];
  };

  const direct = pickFrom(desiredTier);
  if (direct) return { model: direct, actualTier: desiredTier, fallbackApplied: false };

  const fallbackOrder: Record<NixResolvedTier, NixResolvedTier[]> = {
    alta: ["media", "baixa"],
    media: ["alta", "baixa"],
    baixa: ["media", "alta"],
  };
  for (const alt of fallbackOrder[desiredTier]) {
    const candidate = pickFrom(alt);
    if (candidate) return { model: candidate, actualTier: alt, fallbackApplied: true };
  }
  return { model: availableModels[0], actualTier: desiredTier, fallbackApplied: true };
}

/** Atalho direto sem inferência para perguntas simples de hora, data, bateria ou temperatura. */
export function tryDirectLocalAnswer(prompt: string, telemetry?: DirectTelemetrySnapshot): string | null {
  const clean = prompt.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (clean.length > 90) return null;

  // Consulta simples de horário
  if (/^(que horas sao|que hora e|qual e a hora|me diga as horas|horas agora|horario atual)\??$/.test(clean)) {
    const d = telemetry?.nowDate ?? new Date();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `Agora são ${hh}:${mm}.`;
  }

  // Consulta simples de data
  if (/^(que dia e hoje|qual a data de hoje|qual e a data|data de hoje)\??$/.test(clean)) {
    const d = telemetry?.nowDate ?? new Date();
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    return `Hoje é ${dd}/${mm}/${d.getFullYear()}.`;
  }

  // Consulta simples de bateria
  if (/^(como esta a bateria|quanto tem de bateria|nivel da bateria|status da bateria|porcentagem da bateria|bateria)\??$/.test(clean)) {
    if (telemetry?.nixBatteryPercent != null || telemetry?.androidBatteryPercent != null) {
      const parts: string[] = [];
      if (telemetry.nixBatteryPercent != null) parts.push(`estimativa NIX: ~${Math.round(telemetry.nixBatteryPercent)}%`);
      if (telemetry.androidBatteryPercent != null) parts.push(`Android: ${Math.round(telemetry.androidBatteryPercent)}%`);
      if (telemetry.batteryVoltageMv != null) parts.push(`${(telemetry.batteryVoltageMv / 1000).toFixed(2)} V`);
      if (telemetry.batteryTempC != null && telemetry.batteryTempC > -10) parts.push(`${telemetry.batteryTempC.toFixed(1)} °C`);
      return `Bateria atual — ${parts.join(" · ")}.`;
    }
    return null;
  }

  // Consulta simples de temperatura
  if (/^(qual a temperatura|como esta a temperatura|temperatura do aparelho|temperatura da bateria|esta quente)\??$/.test(clean)) {
    const parts: string[] = [];
    if (telemetry?.batteryTempC != null && telemetry.batteryTempC > -10) parts.push(`bateria ${telemetry.batteryTempC.toFixed(1)} °C`);
    if (telemetry?.cpuTempC != null) parts.push(`CPU ${telemetry.cpuTempC.toFixed(1)} °C`);
    if (telemetry?.npuTempC != null) parts.push(`NPU ${telemetry.npuTempC.toFixed(1)} °C`);
    if (parts.length > 0) return `Temperatura atual — ${parts.join(" · ")}.`;
    return null;
  }

  return null;
}

const GREETING_RX = /^(oi|ola|ol[aá]|e ai|eai|fala|salve|bom dia|boa tarde|boa noite|tudo bem|td bem|beleza|obrigado|obrigada|valeu|ok|beleza nix|oi nix|ola nix)[!.,?\s]*$/i;
const HIGH_COMPLEXITY_RX = /(planej|etapas|passo a passo|arquitetur|compar|calcul|equac|probabilid|algoritm|codigo|program|debug|depur|analise profunda|estrateg|otimiz|justifique|demonstre|circuit|eletric|fisica|matem|json|ferramenta|tool)/i;

/** Classifica a complexidade do prompt para o modo Automático. */
export function classifyPromptComplexity(prompt: string): NixResolvedTier {
  const trimmed = prompt.trim();
  const normalized = trimmed.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (GREETING_RX.test(normalized) || (trimmed.length <= 24 && !/[0-9+\-*/=]/.test(trimmed))) {
    return "baixa";
  }

  const hasMath = /\d+\s*([+\-*/x×÷%^=]|mah|wh|w\b|v\b|hz|gb|mb)/i.test(trimmed);
  const multiSentence = trimmed.split(/[.!?\n]+/).filter((s) => s.trim().length > 8).length >= 3;
  if (trimmed.length >= 160 || hasMath || multiSentence || HIGH_COMPLEXITY_RX.test(normalized)) {
    return "alta";
  }

  return "media";
}

const AUTO_SWITCH_COOLDOWN_MS = 45_000;

/** Decide modelo, nível, backend e orçamento considerando hardware, temperatura, RAM e anti-oscilação. */
export function routeIntelligenceRequest(
  requestedLevel: NixIntelligenceLevel,
  prompt: string,
  state: RouterRuntimeState,
  directTelemetry?: DirectTelemetrySnapshot,
  fastPathContext?: FastPathContext
): RoutingDecision {
  // 0. Fast Path determinístico (< 1 ms): intercepta horas, data, alarme, timer, mídia, lanterna, apps, agenda e webhooks LAN antes do GGUF
  const fastMatch = routeFastPathIntent(prompt, {
    now: fastPathContext?.now ?? directTelemetry?.nowDate,
    agendaEvents: fastPathContext?.agendaEvents,
    activeTimers: fastPathContext?.activeTimers,
    webhooks: fastPathContext?.webhooks,
  });
  if (fastMatch.matched) {
    const currentTier = state.loadedTier ?? (requestedLevel === "automatica" ? "baixa" : requestedLevel);
    return {
      requestedLevel,
      resolvedTier: currentTier,
      selectedModel: state.loadedModel,
      preferredBackend: state.preferredBackend,
      budget: TIER_BUDGETS[currentTier],
      willSwitchModel: false,
      directAnswer: fastMatch.replyText,
      fastPathMatch: fastMatch,
      fallbackApplied: false,
      notice: `Fast Path (${fastMatch.intent}) resolvido em ${fastMatch.elapsedMs} ms sem acordar o LLM.`,
      reason: `Comando determinístico resolvido no Fast Path (${fastMatch.intent}).`,
    };
  }

  // 1. No modo automático, atende consultas simples de relógio/bateria/temperatura sem gastar inferência
  if (requestedLevel === "automatica") {
    const directAnswer = tryDirectLocalAnswer(prompt, directTelemetry);
    if (directAnswer) {
      const currentTier = state.loadedTier ?? "baixa";
      return {
        requestedLevel,
        resolvedTier: currentTier,
        selectedModel: state.loadedModel,
        preferredBackend: state.preferredBackend,
        budget: TIER_BUDGETS[currentTier],
        willSwitchModel: false,
        directAnswer,
        fallbackApplied: false,
        notice: "Respondido por ferramenta local direta (sem inferência).",
        reason: "Consulta direta de telemetria/horário.",
      };
    }
  }

  let targetTier: NixResolvedTier =
    requestedLevel === "automatica" ? classifyPromptComplexity(prompt) : requestedLevel;
  let fallbackApplied = false;
  const notices: string[] = [];

  // 2. Histerese anti-oscilação no modo Automático (evita recarregar GBs em mensagens consecutivas)
  if (requestedLevel === "automatica" && state.loadedTier && state.loadedModel) {
    const elapsedSinceSwitch =
      state.lastSwitchAtMs !== null ? state.nowMs - state.lastSwitchAtMs : Number.POSITIVE_INFINITY;
    // Se já estamos em Média ou Alta e veio uma saudação curta dentro da janela de cooldown, mantém o modelo carregado
    if (targetTier === "baixa" && state.loadedTier === "media" && elapsedSinceSwitch < AUTO_SWITCH_COOLDOWN_MS * 3) {
      targetTier = "media";
    } else if (targetTier !== state.loadedTier && elapsedSinceSwitch < AUTO_SWITCH_COOLDOWN_MS) {
      // Só fura o cooldown se houver salto direto de Baixa -> Alta
      if (!(state.loadedTier === "baixa" && targetTier === "alta")) {
        targetTier = state.loadedTier;
      }
    }
  }

  // 3. Guardrails de temperatura, bateria crítica e RAM disponível
  if (state.thermalState === "critical") {
    if (targetTier !== "baixa") {
      targetTier = "baixa";
      fallbackApplied = true;
      notices.push("Temperatura crítica: reduzindo nível temporariamente para Baixa.");
    }
  } else if (state.thermalState === "throttled" && targetTier === "alta") {
    targetTier = "media";
    fallbackApplied = true;
    notices.push("Throttling térmico ativo: ajustando nível de Alta para Média.");
  }

  if (state.batteryPercent !== null && state.batteryPercent <= 10 && targetTier === "alta") {
    targetTier = "media";
    fallbackApplied = true;
    notices.push("Bateria muito baixa (≤10%): priorizando nível Média para autonomia.");
  }

  // Considera RAM livre + memória que será liberada ao descarregar o modelo atual (single-model-in-RAM!)
  const estimatedLoadedModelMb = state.loadedModel
    ? state.loadedTier === "alta" ? 4400 : state.loadedTier === "media" ? 2300 : 700
    : 0;
  const effectiveRamForSwitchMb =
    state.ramAvailMb !== null ? state.ramAvailMb + estimatedLoadedModelMb : null;

  if (effectiveRamForSwitchMb !== null) {
    if (targetTier === "alta" && effectiveRamForSwitchMb < TIER_BUDGETS.alta.minRamAvailMb) {
      targetTier = "media";
      fallbackApplied = true;
      notices.push(`RAM livre insuficiente para Alta (${Math.round(effectiveRamForSwitchMb)} MB): usando Média.`);
    }
    if (targetTier === "media" && effectiveRamForSwitchMb < TIER_BUDGETS.media.minRamAvailMb) {
      targetTier = "baixa";
      fallbackApplied = true;
      notices.push(`RAM livre restrita (${Math.round(effectiveRamForSwitchMb)} MB): usando Baixa.`);
    }
  }

  // 4. Seleciona o arquivo GGUF real correspondente ao nível
  const resolved = resolveModelForTier(targetTier, state.availableModels, state.customTierOverrides);
  if (resolved.fallbackApplied) {
    fallbackApplied = true;
    notices.push(
      `Modelo para nível ${TIER_BUDGETS[targetTier].labelPt} indisponível; usando ${TIER_BUDGETS[resolved.actualTier].labelPt} (${resolved.model ?? "nenhum"}).`
    );
  }

  const willSwitchModel = Boolean(resolved.model && state.loadedModel && resolved.model !== state.loadedModel);
  if (willSwitchModel && resolved.model) {
    notices.push(`Alternando para nível ${TIER_BUDGETS[resolved.actualTier].labelPt} (${resolved.model.replace(/\.gguf$/i, "")}).`);
  }

  return {
    requestedLevel,
    resolvedTier: resolved.actualTier,
    selectedModel: resolved.model,
    preferredBackend: state.preferredBackend,
    budget: TIER_BUDGETS[resolved.actualTier],
    willSwitchModel,
    directAnswer: null,
    fallbackApplied,
    notice: notices.length > 0 ? notices.join(" ") : null,
    reason:
      requestedLevel === "automatica"
        ? `Roteamento automático selecionou nível ${TIER_BUDGETS[resolved.actualTier].labelPt}.`
        : `Nível ${TIER_BUDGETS[requestedLevel].labelPt} selecionado manualmente.`,
  };
}

// Stopwords PT-BR ampliadas para evitar falsos positivos na recuperação seletiva de memória (especialmente em Qwen)
const PT_STOPWORDS = new Set([
  "para", "como", "mais", "muito", "isso", "esse", "essa", "este", "esta", "aqui",
  "sobre", "qual", "quais", "quando", "onde", "porque", "por", "com", "sem", "uma",
  "uns", "umas", "dos", "das", "nos", "nas", "pelo", "pela", "voce", "voces", "meu",
  "minha", "seu", "sua", "hoje", "agora", "fazer", "quero", "pode", "estou", "estao",
  "forma", "jeito", "melhor", "tudo", "bem", "ola", "nix", "favor", "dia", "gosta",
  "gosto", "favorito", "favorita", "preferido", "preferida", "usuario", "coisa", "coisas",
  "tempo", "hora", "horas", "sempre", "nunca", "pouco", "rotina", "organizar", "estudo",
  "estudos", "estudar", "estuda", "foco", "atual", "objetivo", "projeto", "pessoa",
  "jogar", "comer", "beber", "usar", "falar", "dizer", "ajuda", "ajudar",
]);

// Tópicos pessoais sensíveis a vazamento (jogos, comidas, frutas, lazer) exigem menção explícita na pergunta atual
const LEISURE_TASTE_PATTERNS = [
  /\b(jogo|jogos|game|games|league|legends|lol|sona|briar|valorant|minecraft|playstation|xbox|steam)\b/i,
  /\b(comida|comidas|pizza|calabresa|hamburguer|lanche|almoco|jantar|fruta|frutas|manga|banana|maca|uva|chocolate|cafe|refrigerante|suco)\b/i,
  /\b(filme|filmes|serie|series|anime|animes|musica|musicas|banda|futebol|time)\b/i,
];

function isLeisureOrTasteMemory(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return LEISURE_TASTE_PATTERNS.some((rx) => rx.test(normalized));
}

function queryExplicitlyAsksLeisureOrTaste(query: string): boolean {
  const normalized = query
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return LEISURE_TASTE_PATTERNS.some((rx) => rx.test(normalized));
}

function extractContentTokens(text: string): Set<string> {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const out = new Set<string>();
  for (const raw of normalized.split(/[^a-z0-9]+/)) {
    if (raw.length >= 4 && !PT_STOPWORDS.has(raw)) {
      out.add(raw);
    }
  }
  return out;
}

/**
 * Memória universal seletiva endurecida (especialmente contra vazamentos em modelos Qwen3-0.6B/4B):
 * - Quebra notas em cláusulas granulares (quebra de linha, ponto final, ponto-e-vírgula).
 * - Bloqueia estritamente memórias de lazer/jogos/comidas/frutas quando a mensagem atual
 *   não menciona explicitamente esse domínio.
 * - Exige interseção real de termos específicos de conteúdo (removendo stopwords amplas).
 */
export function selectContextualMemories(
  query: string,
  memoryNote: string | undefined,
  extraEntries: readonly SelectiveMemoryCandidate[] = [],
  maxItems = 2
): string[] {
  const queryTokens = extractContentTokens(query);
  if (queryTokens.size === 0) return [];
  const allowLeisure = queryExplicitlyAsksLeisureOrTaste(query);

  const candidates: SelectiveMemoryCandidate[] = [...extraEntries];
  if (memoryNote && memoryNote.trim()) {
    const clauses = memoryNote
      .split(/\r?\n|;\s*|(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 6);
    clauses.forEach((text, i) => candidates.push({ id: `note-${i}`, text }));
  }

  const scored: Array<{ text: string; score: number }> = [];
  for (const item of candidates) {
    if (isLeisureOrTasteMemory(item.text) && !allowLeisure) {
      continue;
    }
    const itemTokens = extractContentTokens(`${item.text} ${(item.tags ?? []).join(" ")}`);
    let overlap = 0;
    for (const tok of queryTokens) {
      if (itemTokens.has(tok)) overlap += 1;
    }
    if (overlap > 0) {
      scored.push({ text: item.text, score: overlap });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, maxItems)
    .map((x) => x.text);
}

/** Reconstrói o histórico textual de forma limpa ao trocar de arquitetura (sem depender de KV Cache). */
export function reconstructConversationContext(
  turns: readonly ConversationTurnInput[],
  tier: NixResolvedTier
): ConversationTurnInput[] {
  const maxTurns = tier === "baixa" ? 3 : tier === "media" ? 6 : 8;
  const maxChars = tier === "baixa" ? 260 : tier === "media" ? 480 : 640;
  return turns.slice(-maxTurns).map((t) => ({
    user: t.user.slice(0, maxChars),
    assistant: t.assistant.slice(0, maxChars),
  }));
}

const PERSONALITY_TONES: Record<string, string> = {
  calmo: "calmo, acolhedor e sereno",
  brincalhao: "leve, bem-humorado e curioso",
  quieto: "objetivo, econômico nas palavras e observador",
  rabugento: "sincero, levemente rabugento mas prestativo",
  melancolico: "reflexivo, sensível e poético",
  ansioso: "atento, rápido e cauteloso",
};

export interface NixRuntimeCapabilities {
  readonly internetLevel: "deny" | "ask" | "allow_all";
  readonly deviceLevel: "deny" | "ask" | "allow_all";
  readonly filesLevel: "deny" | "ask" | "allow_all";
  readonly searchProviderLabel?: string;
  readonly fullWebSearchReady?: boolean;
  readonly weatherToolReady?: boolean;
  readonly newsToolReady?: boolean;
  readonly defaultWeatherCity?: string;
  readonly includeToolCallSyntax?: boolean;
}

/** Monta o prompt de identidade universal e dinâmico do NIX com personalidade orgânica, memória seletiva e capacidades reais. */
export function buildUniversalNixSystemPrompt(input: {
  nixName?: string;
  personality?: string;
  userName?: string;
  currentPrompt: string;
  memoryNote?: string;
  extraMemories?: readonly SelectiveMemoryCandidate[];
  tier: NixResolvedTier;
  capabilities?: NixRuntimeCapabilities;
  organicPersonality?: NixPersonalityConfig;
  characterTone?: string;
  socialContext?: SocialContextAnalysis;
  conversationalMemories?: readonly ConversationalMemoryItem[];
  rollingSummary?: string;
  includeExpressiveTagGuide?: boolean;
}): string {
  const name = input.nixName?.trim() || "NIX";
  const tone = (input.personality && PERSONALITY_TONES[input.personality]) || "natural, claro e prestativo";
  const maxMemItems = input.tier === "baixa" ? 1 : input.tier === "media" ? 2 : 3;
  const relevantMemories = selectContextualMemories(
    input.currentPrompt,
    input.memoryNote,
    input.extraMemories ?? [],
    maxMemItems
  );

  const lines = [
    `Você é ${name}, um companheiro de inteligência artificial que funciona prioritariamente no próprio dispositivo. Você pode utilizar ferramentas autorizadas para pesquisar na internet, consultar informações do dispositivo e acessar arquivos permitidos. Quando uma pergunta exigir informações atualizadas ou externas, utilize as ferramentas apropriadas, respeitando as permissões do usuário. Nunca invente resultados de ferramentas.`,
  ];

  if (input.organicPersonality && input.socialContext) {
    lines.push(
      buildOrganicPersonalityPromptSection({
        personality: input.organicPersonality,
        characterTone: input.characterTone,
        social: input.socialContext,
        tier: input.tier,
        relevantMemories: input.conversationalMemories,
        rollingSummary: input.rollingSummary,
        includeExpressiveTagGuide: input.includeExpressiveTagGuide,
      }),
    );
  } else {
    lines.push(
      `Responda em português do Brasil natural, em tom ${tone}, sem repetições desnecessárias.`,
      "Evite saudações formais repetitivas ('Olá, como posso ajudar hoje?') ou encerramentos robóticos ('Se precisar de mais alguma coisa').",
    );
  }

  lines.push(
    "Nunca mencione jogos, comidas, frutas ou hobbies pessoais que não tenham sido mencionados pelo usuário na mensagem atual.",
  );

  const cap = input.capabilities;
  if (cap) {
    if (cap.internetLevel === "deny") {
      lines.push(
        "Estado real da internet: DESATIVADO pelo usuário ('Não acessar'). Se a pergunta exigir dados externos atualizados, informe exatamente que essa informação precisa ser consultada na internet, mas o acesso está desativado — sem inventar dados.",
      );
    } else {
      const modeDesc = cap.internetLevel === "allow_all" ? "autorizado automaticamente ('Acesso a tudo')" : "disponível mediante confirmação ('Perguntar sempre')";
      const toolsDesc: string[] = [];
      if (cap.weatherToolReady !== false) toolsDesc.push("previsão do tempo real (Open-Meteo)");
      if (cap.newsToolReady !== false) toolsDesc.push("notícias atuais");
      toolsDesc.push(`pesquisa web (${cap.searchProviderLabel || "provedor configurado"})`);
      lines.push(
        `Estado real da internet: ${modeDesc}. Ferramentas disponíveis: ${toolsDesc.join(", ")}. Nunca afirme que você funciona exclusivamente offline nem que é incapaz de acessar a internet.`,
      );
      if (cap.defaultWeatherCity?.trim()) {
        lines.push(`Cidade padrão configurada para previsão do tempo: ${cap.defaultWeatherCity.trim()}.`);
      }
    }

    if (cap.deviceLevel !== "deny") {
      lines.push(
        `Consultas ao dispositivo (${cap.deviceLevel === "allow_all" ? "automáticas" : "sob confirmação"}): bateria, temperatura, RAM, armazenamento, CPU/GPU/NPU e modelos instalados.`,
      );
    }
    if (cap.filesLevel !== "deny") {
      lines.push("Acesso somente leitura a arquivos e documentos autorizados pelo usuário.");
    }
    if (cap.includeToolCallSyntax) {
      lines.push(
        'Se precisar de uma ferramenta externa ou do dispositivo antes de responder, responda APENAS com: <nix_tool_call>{"tool":"id_da_ferramenta","params":{...},"reason":"motivo curto"}</nix_tool_call> (ferramentas válidas: internet.weather, internet.news, internet.search, internet.fetch_page, device.datetime, device.battery, device.storage, device.thermal, device.compute, device.models, device.system_info, device.network, files.search, files.read_document).',
      );
    }
  } else {
    lines.push("Se não conseguir verificar uma informação em tempo real, explique claramente o motivo sem inventar.");
  }

  if (input.userName?.trim()) {
    lines.push(`Nome do usuário: ${input.userName.trim()}.`);
  }

  if (input.tier === "baixa") {
    lines.push("Modo de inteligência Baixa: responda de forma bem direta e curta (1 a 2 frases).");
  } else if (input.tier === "alta") {
    lines.push("Modo de inteligência Alta: raciocine com cuidado, organize passos com clareza e entregue respostas precisas.");
  }

  if (relevantMemories.length > 0) {
    lines.push("Memórias relevantes para esta mensagem:");
    for (const mem of relevantMemories) {
      lines.push(`- ${mem}`);
    }
  }

  return lines.join("\n");
}

export function formatBackendShort(backend: ComputeBackendId | string | null | undefined): string {
  if (!backend) return "pendente";
  if (backend === "npu-hexagon-qnn" || backend === "HTP0") return "NPU HTP0";
  if (backend === "cpu-arm64" || backend === "CPU") return "CPU Kryo";
  if (backend === "gpu-opencl-adreno" || backend === "GPUOpenCL") return "GPU OpenCL";
  return backend;
}
