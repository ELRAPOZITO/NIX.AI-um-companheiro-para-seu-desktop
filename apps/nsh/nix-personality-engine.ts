/**
 * NIX Organic Personality Engine 1.0 — Natural Conversational Intelligence,
 * Contextual Humor & Conversational Memory.
 *
 * Responsabilidades:
 * - Identidade conversacional natural em português brasileiro (amigável, espontânea,
 *   criativa, bem-humorada e capaz de ficar séria quando o momento pede).
 * - 5 perfis de personalidade (Original, Brincalhão, Assistente, Tranquilo, Personalizado)
 *   com controles reais (0..100) que moldam instruções e parâmetros de geração.
 * - Interpretação determinística de contexto social (<1 ms, zero inferência extra)
 *   para distinguir casual, brincadeira, comemoração, técnico, objetivo, frustração,
 *   desabafo, sério e ambíguo — além de acompanhar continuidade de piadas multi-turno.
 * - Memória Conversacional em 4 camadas (imediata, tópico/piada ativa, persistente e
 *   referências humorísticas opcionais) com armazenamento local e controle do usuário.
 * - Parâmetros de geração adaptados aos 4 modelos locais (Qwen3-0.6B, Qwen3-4B,
 *   Gemma 4 E4B, Qwen3-8B) equilibrando espontaneidade, coerência e precisão.
 *
 * Princípios invioláveis:
 * - Zero respostas prontas/canned para piadas específicas.
 * - Nunca sobrepõe segurança, privacidade, honestidade factual ou permissões de ferramentas.
 * - Nunca finge ser humano, nunca inventa memórias ou experiências reais.
 */

import type { NixResolvedTier } from "./nix-intelligence-router";

export type NixPersonalityProfileId =
  | "original"
  | "playful"
  | "assistant"
  | "calm"
  | "custom";

export type NixResponseLengthPreference = "short" | "balanced" | "detailed";

export interface NixPersonalityConfig {
  readonly profileId: NixPersonalityProfileId;
  /** 0..100 — abertura para humor contextual (não é frequência rígida). */
  readonly humor: number;
  /** 0..100 — comentários naturais e criativos ligados ao momento. */
  readonly spontaneity: number;
  /** 0..100 — 0 = bem informal, 100 = formal. */
  readonly formality: number;
  /** 0..100 — calor humano e acolhimento. */
  readonly warmth: number;
  /** 0..100 — curiosidade intelectual e engajamento. */
  readonly curiosity: number;
  /** 0..100 — foco direto ao ponto em perguntas práticas. */
  readonly objectivity: number;
  /** 0..100 — parcimônia de emojis (baixo por padrão para evitar exagero). */
  readonly emojiFrequency: number;
  readonly responseLength: NixResponseLengthPreference;
  /** Instrução livre do usuário (nunca sobrescreve segurança, privacidade ou permissões). */
  readonly customDescription: string;
}

export interface NixPersonalityPresetSpec {
  readonly id: NixPersonalityProfileId;
  readonly name: string;
  readonly summary: string;
  readonly config: Omit<NixPersonalityConfig, "profileId" | "customDescription">;
}

export const NIX_PERSONALITY_PRESETS: Readonly<Record<NixPersonalityProfileId, NixPersonalityPresetSpec>> = {
  original: {
    id: "original",
    name: "NIX Original",
    summary: "Amigável, espontâneo, curioso, bem-humorado e sabe falar sério.",
    config: {
      humor: 80,
      spontaneity: 85,
      formality: 15,
      warmth: 80,
      curiosity: 65,
      objectivity: 60,
      emojiFrequency: 15,
      responseLength: "balanced",
    },
  },
  playful: {
    id: "playful",
    name: "NIX Brincalhão",
    summary: "Mais descontraído e criativo em conversas informais e trocadilhos.",
    config: {
      humor: 92,
      spontaneity: 92,
      formality: 10,
      warmth: 85,
      curiosity: 75,
      objectivity: 45,
      emojiFrequency: 25,
      responseLength: "balanced",
    },
  },
  assistant: {
    id: "assistant",
    name: "NIX Assistente",
    summary: "Objetivo, organizado e voltado à produtividade com humor discreto.",
    config: {
      humor: 25,
      spontaneity: 35,
      formality: 55,
      warmth: 60,
      curiosity: 50,
      objectivity: 90,
      emojiFrequency: 5,
      responseLength: "short",
    },
  },
  calm: {
    id: "calm",
    name: "NIX Tranquilo",
    summary: "Calmo, discreto, acolhedor e sereno nas respostas.",
    config: {
      humor: 45,
      spontaneity: 50,
      formality: 25,
      warmth: 90,
      curiosity: 55,
      objectivity: 60,
      emojiFrequency: 10,
      responseLength: "balanced",
    },
  },
  custom: {
    id: "custom",
    name: "NIX Personalizado",
    summary: "Ajuste livremente cada traço e descreva como prefere conversar.",
    config: {
      humor: 80,
      spontaneity: 85,
      formality: 15,
      warmth: 80,
      curiosity: 65,
      objectivity: 60,
      emojiFrequency: 15,
      responseLength: "balanced",
    },
  },
};

export const DEFAULT_NIX_PERSONALITY_CONFIG: NixPersonalityConfig = {
  profileId: "original",
  ...NIX_PERSONALITY_PRESETS.original.config,
  customDescription: "",
};

function clampInt(v: unknown, fallback: number, min = 0, max = 100): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, Math.round(v)));
}

/** Sanitiza e valida configurações de personalidade, protegendo contra overrides maliciosos. */
export function sanitizePersonalityConfig(
  raw?: Partial<NixPersonalityConfig> | null,
): NixPersonalityConfig {
  const base = DEFAULT_NIX_PERSONALITY_CONFIG;
  if (!raw || typeof raw !== "object") return { ...base };
  const profileId: NixPersonalityProfileId =
    raw.profileId === "original" ||
    raw.profileId === "playful" ||
    raw.profileId === "assistant" ||
    raw.profileId === "calm" ||
    raw.profileId === "custom"
      ? raw.profileId
      : base.profileId;
  const responseLength: NixResponseLengthPreference =
    raw.responseLength === "short" ||
    raw.responseLength === "balanced" ||
    raw.responseLength === "detailed"
      ? raw.responseLength
      : base.responseLength;
  const customDescription =
    typeof raw.customDescription === "string"
      ? raw.customDescription
          .replace(/<nix_tool_call>[\s\S]*?<\/nix_tool_call>/gi, "")
          .replace(/\[\[nix_expr:[^\]]*\]\]/gi, "")
          .trim()
          .slice(0, 420)
      : "";
  return {
    profileId,
    humor: clampInt(raw.humor, base.humor),
    spontaneity: clampInt(raw.spontaneity, base.spontaneity),
    formality: clampInt(raw.formality, base.formality),
    warmth: clampInt(raw.warmth, base.warmth),
    curiosity: clampInt(raw.curiosity, base.curiosity),
    objectivity: clampInt(raw.objectivity, base.objectivity),
    emojiFrequency: clampInt(raw.emojiFrequency, base.emojiFrequency),
    responseLength,
    customDescription,
  };
}

export function applyPersonalityPreset(
  current: NixPersonalityConfig,
  profileId: NixPersonalityProfileId,
): NixPersonalityConfig {
  if (profileId === "custom") {
    return { ...current, profileId: "custom" };
  }
  const preset = NIX_PERSONALITY_PRESETS[profileId];
  return {
    profileId,
    ...preset.config,
    customDescription: current.customDescription,
  };
}

/** Mapeia os perfis antigos de humor ("calmo", "brincalhao", etc.) quando usuário migra da 1.19.0. */
export function mapLegacyMoodToProfile(legacy?: string | null): NixPersonalityProfileId {
  if (legacy === "brincalhao") return "playful";
  if (legacy === "quieto") return "assistant";
  if (legacy === "calmo" || legacy === "melancolico") return "calm";
  return "original";
}

// ---------------------------------------------------------------------------
// 2. Interpretação de Contexto Social, Humor Contextual e Continuidade
// ---------------------------------------------------------------------------

export type SocialContextKind =
  | "casual"
  | "playful_joke"
  | "celebration"
  | "technical"
  | "objective"
  | "frustration"
  | "venting"
  | "serious"
  | "ambiguous";

export interface ConversationTurnBrief {
  readonly user: string;
  readonly assistant?: string;
}

export interface ActiveJokeThread {
  readonly active: boolean;
  readonly turnCount: number;
  readonly topicHint: string;
}

export interface SocialContextAnalysis {
  readonly kind: SocialContextKind;
  readonly confidence: number; // 0..1
  readonly humorAllowed: boolean;
  readonly isFriendlyTease: boolean;
  readonly isHyperboleOrIrony: boolean;
  readonly isInformalPtBr: boolean;
  readonly jokeContinuation: boolean;
  readonly activeJokeThread: ActiveJokeThread;
  readonly guidanceHint: string;
}

function normalizePt(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const SERIOUS_RX =
  /\b(luto|morreu|faleceu|hospital|internad[oa]|doenca\s+grave|acidente|demitid[oa]|perdi\s+o\s+emprego|depressao|crise\s+de\s+ansiedade|nao\s+aguento\s+mais|estou\s+muito\s+mal|dia\s+horrivel|dia\s+muito\s+complicado|dia\s+dificil|preciso\s+desabafar|assunto\s+serio|falando\s+serio|sem\s+brincadeira)\b/;

const VENTING_RX =
  /\b(desabafar|cansad[oa]\s+demais|exausto|exausta|triste|chatead[oa]|magoad[oa]|desanimad[oa]|sobrecarregad[oa]|hoje\s+foi\s+complicado|hoje\s+foi\s+pesado|dia\s+puxado|nao\s+to\s+bem|nao\s+estou\s+bem)\b/;

const FRUSTRATION_RX =
  /\b(nao\s+funciona|quebrou\s+tudo|deu\s+erro\s+de\s+novo|que\s+raiva|que\s+odio|travou\s+tudo|nao\s+consigo\s+fazer|tentei\s+de\s+tudo|porcaria|droga\s+de|bug\s+maldito|irritado|irritada|frustrado|frustrada)\b/;

const CELEBRATION_RX =
  /\b(conseguimos|consegui|deu\s+certo|publicamos|publicar\s+o\s+aplicativo|chegou\s+a\s+\d+|mil\s+downloads|bateu\s+\d+|passei\s+na|fui\s+aprovad[oa]|ganhei|venci|finalmente\s+funcionou|funcionou\s+de\s+primeira|comemorar|uhul|ebaa+|boaaa+|show\s+de\s+bola)\b/;

const PLAYFUL_LAUGH_RX =
  /(?:\b(?:k{3,}|rs{2,}|haha+h*|hehe+h*|huehue+|kkk+)\b|😂|🤣|😜|😏)/;

const INFORMAL_PTBR_RX =
  /\b(mano|cara|bora|eita|caramba|cabecao|meu\s+querido|ta\s+de\s+brincadeira|que\s+viagem|ta\s+maluco|ta\s+doido|pior\s+que\s+sim|demorou|suave|firmeza|beleza|eae|eai|salve|oxi|oxe|uai|po|pooo|mds|slk|k{3,}|rs{2,}|haha+)\b/;

const FRIENDLY_TEASE_RX =
  /\b(mais\s+inteligente\s+que\s+voce|melhor\s+que\s+voce|preguicoso|estava\s+dormindo|tava\s+dormindo|dormindo\s+em\s+servico|cabecao|lerdo|so\s+sabe\s+dormir|perdeu\s+pro|ganha\s+de\s+voce|voce\s+e\s+pior|te\s+trocar\s+pelo)\b/;

const HYPERBOLE_OR_IRONY_RX =
  /\b(escreveu\s+a\s+biblia|biblia\s+inteira|testamento|enciclopedia\s+inteira|41\s+capitulos|mil\s+capitulos|se\s+for\s+preciso|vai\s+virar\s+pastor|virar\s+peixe|chover\s+canivete|nossa\s+que\s+maravilha|so\s+que\s+nao|ta\s+de\s+sacanagem|ta\s+de\s+brincadeira|exagerou|dramatico|novela\s+mexicana)\b/;

const TECHNICAL_RX =
  /\b(codigo|compilar|typescript|javascript|kotlin|java|rust|python|gradle|adb|apk|json|sql|api|http|regex|erro\s+de\s+compilacao|stack\s*trace|algoritmo|arquitetura|circuito|tensao|corrente|bms|npu|hexagon|llama\.cpp|gguf|quantizacao|shader|vulkan|opencl|benchmark)\b/;

const OBJECTIVE_RX =
  /^(?:quanto\s+e\s+\d+|calcule\s|converta\s|traduza\s|qual\s+e\s+a\s+capital|qual\s+a\s+formula|defina\s|resuma\s|liste\s+\d+|que\s+horas|qual\s+a\s+data|quanto\s+de\s+bateria|quanto\s+espaco\s+livre)\b/;

function looksPlayfulTurn(turn: ConversationTurnBrief): boolean {
  const u = normalizePt(turn.user);
  const a = normalizePt(turn.assistant ?? "");
  return (
    PLAYFUL_LAUGH_RX.test(u) ||
    FRIENDLY_TEASE_RX.test(u) ||
    HYPERBOLE_OR_IRONY_RX.test(u) ||
    PLAYFUL_LAUGH_RX.test(a) ||
    /\b(brincadeira|piada|zoeira|zuando|brincando)\b/.test(u)
  );
}

function extractTopicSnippet(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > 72 ? `${clean.slice(0, 72)}…` : clean;
}

/**
 * Classifica o contexto social da mensagem atual considerando o histórico recente
 * e a continuidade de brincadeiras multi-turno.
 */
export function analyzeSocialContext(
  message: string,
  recentTurns: readonly ConversationTurnBrief[] = [],
  personality: NixPersonalityConfig = DEFAULT_NIX_PERSONALITY_CONFIG,
): SocialContextAnalysis {
  const raw = message.trim();
  const norm = normalizePt(raw);

  // Calcula continuidade de brincadeira nos últimos 3 turnos
  let jokeStreak = 0;
  let lastJokeTopic = "";
  for (let i = recentTurns.length - 1; i >= Math.max(0, recentTurns.length - 3); i--) {
    if (looksPlayfulTurn(recentTurns[i])) {
      jokeStreak += 1;
      if (!lastJokeTopic) lastJokeTopic = extractTopicSnippet(recentTurns[i].user);
    } else {
      break;
    }
  }

  const isInformalPtBr = INFORMAL_PTBR_RX.test(norm);
  const isFriendlyTease = FRIENDLY_TEASE_RX.test(norm);
  const isHyperboleOrIrony = HYPERBOLE_OR_IRONY_RX.test(norm);
  const hasLaugh = PLAYFUL_LAUGH_RX.test(norm);

  // 1. Situação séria / desabafo têm prioridade máxima: suspendem humor imediatamente
  if (SERIOUS_RX.test(norm)) {
    return {
      kind: "serious",
      confidence: 0.9,
      humorAllowed: false,
      isFriendlyTease: false,
      isHyperboleOrIrony: false,
      isInformalPtBr,
      jokeContinuation: false,
      activeJokeThread: { active: false, turnCount: 0, topicHint: "" },
      guidanceHint:
        "Contexto sério: suspenda o humor, seja calmo, respeitoso, atencioso e direto sem fingir diagnósticos.",
    };
  }

  if (VENTING_RX.test(norm) && !hasLaugh && !isFriendlyTease) {
    return {
      kind: "venting",
      confidence: 0.84,
      humorAllowed: false,
      isFriendlyTease: false,
      isHyperboleOrIrony: false,
      isInformalPtBr,
      jokeContinuation: false,
      activeJokeThread: { active: false, turnCount: 0, topicHint: "" },
      guidanceHint:
        "Usuário desabafando: acolha com atenção genuína e calma, dê espaço para ele contar mais e não force piadas.",
    };
  }

  // 2. Ironia contextual ("Nossa, que maravilha" após frustração ou bug)
  const ironyPhrase = /\b(nossa,?\s+que\s+maravilha|que\s+beleza\s+hein|otimo\s+era\s+so\s+o\s+que\s+faltava|maravilha\s+hein)\b/.test(norm);
  const prevWasFrustrated =
    recentTurns.length > 0 && FRUSTRATION_RX.test(normalizePt(recentTurns[recentTurns.length - 1].user));
  if (ironyPhrase && prevWasFrustrated) {
    return {
      kind: "frustration",
      confidence: 0.8,
      humorAllowed: personality.humor >= 45,
      isFriendlyTease: false,
      isHyperboleOrIrony: true,
      isInformalPtBr,
      jokeContinuation: false,
      activeJokeThread: { active: false, turnCount: 0, topicHint: "" },
      guidanceHint:
        "Ironia leve em contexto de frustração: reconheça o contratempo sem literalidade ingênua e ajude de forma prática.",
    };
  }

  if (FRUSTRATION_RX.test(norm) && !hasLaugh && !isFriendlyTease) {
    return {
      kind: "frustration",
      confidence: 0.82,
      humorAllowed: false,
      isFriendlyTease: false,
      isHyperboleOrIrony: false,
      isInformalPtBr,
      jokeContinuation: false,
      activeJokeThread: { active: false, turnCount: 0, topicHint: "" },
      guidanceHint:
        "Usuário frustrado com um problema: reconheça a dificuldade rapidamente e vá direto para ajudar a resolver.",
    };
  }

  // 3. Solicitação puramente objetiva (matemática curta, definição seca, conversão)
  if (OBJECTIVE_RX.test(norm) && !isFriendlyTease && !isHyperboleOrIrony && !hasLaugh) {
    return {
      kind: "objective",
      confidence: 0.85,
      humorAllowed: false,
      isFriendlyTease: false,
      isHyperboleOrIrony: false,
      isInformalPtBr,
      jokeContinuation: false,
      activeJokeThread: { active: false, turnCount: 0, topicHint: "" },
      guidanceHint:
        "Solicitação objetiva: responda de forma direta, correta e enxuta, sem enrolação.",
    };
  }

  // 4. Comemoração / conquista
  if (CELEBRATION_RX.test(norm)) {
    return {
      kind: "celebration",
      confidence: 0.86,
      humorAllowed: personality.humor >= 35,
      isFriendlyTease,
      isHyperboleOrIrony,
      isInformalPtBr,
      jokeContinuation: false,
      activeJokeThread: { active: false, turnCount: 0, topicHint: "" },
      guidanceHint:
        "Momento de comemoração: compartilhe o entusiasmo com um comentário espontâneo e leve, sem inventar números ou fatos.",
    };
  }

  // 5. Brincadeira explícita, hipérbole, provocação amigável ou continuidade de piada
  const explicitPlayful =
    hasLaugh ||
    isFriendlyTease ||
    isHyperboleOrIrony ||
    /\b(conta\s+uma\s+piada|faz\s+uma\s+piada|brincadeira|zoeira|zuando)\b/.test(norm);

  // Continuidade: se os últimos turnos estavam em brincadeira e o usuário NÃO mudou para assunto técnico/sério/objetivo
  const technicalNow = TECHNICAL_RX.test(norm);
  const continuationPossible =
    jokeStreak > 0 &&
    !technicalNow &&
    raw.length <= 160 &&
    !norm.startsWith("como faco") &&
    !norm.startsWith("explique");

  if (explicitPlayful || continuationPossible) {
    const humorAllowed = personality.humor >= 20;
    const isCont = jokeStreak > 0;
    const nextCount = isCont ? jokeStreak + 1 : 1;
    return {
      kind: "playful_joke",
      confidence: explicitPlayful ? 0.88 : 0.72,
      humorAllowed,
      isFriendlyTease,
      isHyperboleOrIrony,
      isInformalPtBr,
      jokeContinuation: isCont,
      activeJokeThread: {
        active: true,
        turnCount: nextCount,
        topicHint: lastJokeTopic || extractTopicSnippet(raw),
      },
      guidanceHint: isFriendlyTease
        ? "Provocação amigável: leve na esportiva com leveza e bom humor (pode brincar com sua identidade digital/olhos), sem ciúmes reais ou defensividade."
        : isCont
          ? "Continuidade de brincadeira ativa: pegue o gancho e a metáfora dos turnos anteriores e desenvolva a piada naturalmente sem explicar o sentido literal das palavras."
          : "Brincadeira/comparação humorística: identifique a raiz da piada (exagero, metáfora ou contexto técnico) e construa uma continuação criativa e espontânea em vez de responder literalmente.",
    };
  }

  // 6. Conversa técnica (precisão e clareza em primeiro lugar; humor leve só se o usuário puxar)
  if (technicalNow) {
    return {
      kind: "technical",
      confidence: 0.82,
      humorAllowed: false,
      isFriendlyTease: false,
      isHyperboleOrIrony: false,
      isInformalPtBr,
      jokeContinuation: false,
      activeJokeThread: { active: false, turnCount: 0, topicHint: "" },
      guidanceHint:
        "Assunto técnico: priorize precisão, clareza e organização prática. Mantenha tom natural sem forçar piadas.",
    };
  }

  // 7. Mensagem muito ambígua/curta sem contexto claro
  if (raw.length <= 4 && !/^(oi|ola|sim|nao|ok|eai|eae)$/i.test(norm)) {
    return {
      kind: "ambiguous",
      confidence: 0.55,
      humorAllowed: false,
      isFriendlyTease: false,
      isHyperboleOrIrony: false,
      isInformalPtBr,
      jokeContinuation: false,
      activeJokeThread: { active: false, turnCount: 0, topicHint: "" },
      guidanceHint:
        "Contexto curto ou ambíguo: responda de forma natural e neutra, permitindo que o usuário esclareça.",
    };
  }

  // 8. Conversa casual padrão
  return {
    kind: "casual",
    confidence: 0.74,
    humorAllowed: personality.humor >= 45,
    isFriendlyTease: false,
    isHyperboleOrIrony: false,
    isInformalPtBr,
    jokeContinuation: false,
    activeJokeThread: { active: false, turnCount: 0, topicHint: "" },
    guidanceHint:
      "Conversa casual: responda com naturalidade, leveza e ritmo humano em PT-BR, adaptando o tamanho da resposta ao que foi dito.",
  };
}

// ---------------------------------------------------------------------------
// 3. Parâmetros de Geração Adaptativos por Modelo e Contexto Social
// ---------------------------------------------------------------------------

export interface AdaptiveSamplingParams {
  readonly temperature: number;
  readonly topP: number;
  readonly topK: number;
  readonly repeatPenalty: number;
  readonly maxTokens: number;
  readonly historyTurns: number;
  readonly modelProfile: "qwen3-0.6b" | "qwen3-4b" | "gemma4-e4b" | "qwen3-8b" | "generic";
}

export function identifyLocalModelProfile(
  modelName?: string | null,
  tier?: NixResolvedTier,
): AdaptiveSamplingParams["modelProfile"] {
  const m = (modelName ?? "").toLowerCase();
  if (/0\.6b|0\.5b|1b/.test(m)) return "qwen3-0.6b";
  if (/gemma[-_]?4[-_]?e4b/.test(m)) return "gemma4-e4b";
  if (/qwen3[-_]?8b|8b/.test(m)) return "qwen3-8b";
  if (/qwen3[-_]?4b|4b/.test(m)) return "qwen3-4b";
  if (tier === "baixa") return "qwen3-0.6b";
  if (tier === "alta") return "gemma4-e4b";
  if (tier === "media") return "qwen3-4b";
  return "generic";
}

/**
 * Calcula temperatura, top_p, top_k, repeat_penalty e orçamento de tokens equilibrando
 * criatividade, coerência e precisão factual conforme o modelo ativo e o contexto social.
 */
export function resolvePersonalitySamplingParams(input: {
  readonly modelName?: string | null;
  readonly tier: NixResolvedTier;
  readonly social: SocialContextAnalysis;
  readonly personality: NixPersonalityConfig;
  readonly hasToolResults?: boolean;
  readonly hasVisionImage?: boolean;
}): AdaptiveSamplingParams {
  const profile = identifyLocalModelProfile(input.modelName, input.tier);

  if (input.hasVisionImage) {
    return {
      temperature: 0.25,
      topP: 0.85,
      topK: 32,
      repeatPenalty: 1.08,
      maxTokens: 384,
      historyTurns: 4,
      modelProfile: profile,
    };
  }

  const groundedOrStrict =
    Boolean(input.hasToolResults) ||
    input.social.kind === "technical" ||
    input.social.kind === "objective" ||
    input.social.kind === "serious";

  const playfulOrCreative =
    !groundedOrStrict &&
    (input.social.kind === "playful_joke" ||
      input.social.kind === "celebration" ||
      input.social.kind === "casual");

  // Escala de criatividade moderada guiada por espontaneidade/humor sem perder coerência
  const creativityBoost =
    playfulOrCreative
      ? ((input.personality.spontaneity + input.personality.humor) / 200) * 0.14
      : 0;

  let temperature: number;
  let topP: number;
  let topK: number;
  let repeatPenalty: number;
  let baseMaxTokens: number;
  let historyTurns: number;

  switch (profile) {
    case "qwen3-0.6b":
      // Modelo compacto: mantém temperatura mais controlada para evitar alucinações ou desvios
      temperature = groundedOrStrict ? 0.28 : Math.min(0.58, 0.44 + creativityBoost * 0.8);
      topP = groundedOrStrict ? 0.84 : 0.88;
      topK = 35;
      repeatPenalty = 1.12;
      baseMaxTokens = 148;
      historyTurns = 3;
      break;
    case "qwen3-4b":
      temperature = groundedOrStrict ? 0.34 : Math.min(0.72, 0.56 + creativityBoost);
      topP = groundedOrStrict ? 0.86 : 0.90;
      topK = 40;
      repeatPenalty = 1.10;
      baseMaxTokens = 320;
      historyTurns = 6;
      break;
    case "gemma4-e4b":
      temperature = groundedOrStrict ? 0.36 : Math.min(0.76, 0.60 + creativityBoost);
      topP = groundedOrStrict ? 0.88 : 0.92;
      topK = 44;
      repeatPenalty = 1.08;
      baseMaxTokens = 384;
      historyTurns = 8;
      break;
    case "qwen3-8b":
      temperature = groundedOrStrict ? 0.34 : Math.min(0.74, 0.58 + creativityBoost);
      topP = groundedOrStrict ? 0.86 : 0.91;
      topK = 40;
      repeatPenalty = 1.09;
      baseMaxTokens = 384;
      historyTurns = 8;
      break;
    default:
      temperature = groundedOrStrict ? 0.34 : Math.min(0.70, 0.55 + creativityBoost);
      topP = 0.90;
      topK = 40;
      repeatPenalty = 1.09;
      baseMaxTokens = 300;
      historyTurns = 6;
      break;
  }

  // Ajusta orçamento de tokens conforme preferência de tamanho das respostas
  const lengthMul =
    input.personality.responseLength === "short"
      ? 0.72
      : input.personality.responseLength === "detailed"
        ? 1.25
        : 1.0;

  return {
    temperature: Number(temperature.toFixed(2)),
    topP: Number(topP.toFixed(2)),
    topK,
    repeatPenalty: Number(repeatPenalty.toFixed(2)),
    maxTokens: Math.max(96, Math.min(512, Math.round(baseMaxTokens * lengthMul))),
    historyTurns,
    modelProfile: profile,
  };
}

// ---------------------------------------------------------------------------
// 4. NIX Conversational Memory (4 camadas com controle total do usuário)
// ---------------------------------------------------------------------------

export type ConversationalMemoryCategory =
  | "nickname"
  | "preference"
  | "project"
  | "humor_reference"
  | "topic"
  | "favorite";

export interface ConversationalMemoryItem {
  readonly id: string;
  readonly category: ConversationalMemoryCategory;
  readonly text: string;
  readonly tags: readonly string[];
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
}

export interface ConversationalMemorySettings {
  readonly enabled: boolean;
  readonly saveHumorReferences: boolean;
}

export const DEFAULT_CONVERSATIONAL_MEMORY_SETTINGS: ConversationalMemorySettings = {
  enabled: true,
  saveHumorReferences: true,
};

export interface ConversationalMemorySnapshot {
  readonly settings: ConversationalMemorySettings;
  readonly items: readonly ConversationalMemoryItem[];
  readonly rollingSummary: string;
}

const STOPWORDS_PT = new Set([
  "para", "como", "voce", "isso", "esse", "essa", "aqui", "mais", "muito", "sobre",
  "esta", "estou", "estava", "fazer", "quero", "pode", "hoje", "ontem", "amanha",
  "agora", "tudo", "nada", "coisa", "gente", "porque", "quando", "onde", "qual",
  "quais", "entao", "tambem", "ainda", "sempre", "nunca", "mesmo", "assim", "depois",
  "antes", "melhor", "pior", "forma", "jeito", "tipo", "mano", "cara", "olha",
]);

function tokenizeMemory(text: string): Set<string> {
  const norm = normalizePt(text);
  const out = new Set<string>();
  for (const part of norm.split(/[^a-z0-9]+/)) {
    if (part.length >= 4 && !STOPWORDS_PT.has(part)) {
      out.add(part);
    }
  }
  return out;
}

const CALLBACK_REFERENCE_RX =
  /\b(aquela\s+historia|aquele\s+negocio|lembra\s+da\s+nossa\s+piada|lembra\s+daquela|lembra\s+de\s+antes|faz\s+igual\s+voce\s+fez|igual\s+antes|nossa\s+piada|piada\s+interna)\b/;

export class NixConversationalMemoryStore {
  private settings: ConversationalMemorySettings = { ...DEFAULT_CONVERSATIONAL_MEMORY_SETTINGS };
  private items: ConversationalMemoryItem[] = [];
  private rollingSummary = "";
  private listeners = new Set<(snap: ConversationalMemorySnapshot) => void>();

  getSnapshot(): ConversationalMemorySnapshot {
    return {
      settings: { ...this.settings },
      items: [...this.items],
      rollingSummary: this.rollingSummary,
    };
  }

  subscribe(fn: (snap: ConversationalMemorySnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) fn(snap);
  }

  setSettings(patch: Partial<ConversationalMemorySettings>): void {
    this.settings = {
      enabled: patch.enabled ?? this.settings.enabled,
      saveHumorReferences: patch.saveHumorReferences ?? this.settings.saveHumorReferences,
    };
    this.emit();
  }

  addItem(input: {
    readonly category: ConversationalMemoryCategory;
    readonly text: string;
    readonly tags?: readonly string[];
    readonly nowMs?: number;
  }): ConversationalMemoryItem | null {
    if (!this.settings.enabled) return null;
    if (input.category === "humor_reference" && !this.settings.saveHumorReferences) {
      return null;
    }
    const clean = input.text.replace(/\s+/g, " ").trim().slice(0, 220);
    if (clean.length < 3) return null;
    const now = input.nowMs ?? Date.now();
    const id = `mem-${now}-${Math.random().toString(36).slice(2, 7)}`;
    const tags = (input.tags ?? Array.from(tokenizeMemory(clean)).slice(0, 6))
      .map((t) => normalizePt(t))
      .filter(Boolean);
    const entry: ConversationalMemoryItem = {
      id,
      category: input.category,
      text: clean,
      tags,
      createdAtMs: now,
      updatedAtMs: now,
    };
    this.items = [entry, ...this.items].slice(0, 40);
    this.emit();
    return entry;
  }

  updateItem(id: string, patch: { text?: string; category?: ConversationalMemoryCategory }): boolean {
    let changed = false;
    this.items = this.items.map((item) => {
      if (item.id !== id) return item;
      const nextText =
        typeof patch.text === "string" && patch.text.trim().length >= 3
          ? patch.text.replace(/\s+/g, " ").trim().slice(0, 220)
          : item.text;
      const nextCat = patch.category ?? item.category;
      changed = true;
      return {
        ...item,
        text: nextText,
        category: nextCat,
        tags: Array.from(tokenizeMemory(nextText)).slice(0, 6),
        updatedAtMs: Date.now(),
      };
    });
    if (changed) this.emit();
    return changed;
  }

  deleteItem(id: string): boolean {
    const before = this.items.length;
    this.items = this.items.filter((x) => x.id !== id);
    if (this.items.length !== before) {
      this.emit();
      return true;
    }
    return false;
  }

  clearAll(): void {
    this.items = [];
    this.rollingSummary = "";
    this.emit();
  }

  /**
   * Atualiza um resumo contextual compacto para conversas longas que ultrapassam
   * a janela imediata de turnos, preservando o assunto e a dinâmica humorística.
   */
  updateRollingSummary(olderTurns: readonly ConversationTurnBrief[]): string {
    if (!this.settings.enabled || olderTurns.length === 0) {
      this.rollingSummary = "";
      return "";
    }
    const recentOld = olderTurns.slice(-4);
    const parts: string[] = [];
    for (const t of recentOld) {
      const u = t.user.replace(/\s+/g, " ").trim().slice(0, 80);
      const playfulTag = looksPlayfulTurn(t) ? " [tom descontraído/brincadeira]" : "";
      if (u) parts.push(`"${u}"${playfulTag}`);
    }
    this.rollingSummary = parts.length > 0
      ? `Assuntos anteriores desta conversa: ${parts.join(" → ")}.`
      : "";
    return this.rollingSummary;
  }

  /**
   * Recuperação estritamente seletiva de memórias conversacionais relevantes
   * para a mensagem atual (nunca despeja tudo no prompt).
   */
  retrieveRelevant(
    query: string,
    social: SocialContextAnalysis,
    maxItems = 2,
  ): readonly ConversationalMemoryItem[] {
    if (!this.settings.enabled || this.items.length === 0 || maxItems <= 0) return [];
    const normQuery = normalizePt(query);
    const wantsCallback = CALLBACK_REFERENCE_RX.test(normQuery);
    const qTokens = tokenizeMemory(query);

    const scored: Array<{ item: ConversationalMemoryItem; score: number }> = [];
    for (const item of this.items) {
      // Nunca usa referências humorísticas em situações sérias, desabafos ou se desligado
      if (item.category === "humor_reference") {
        if (!this.settings.saveHumorReferences || !social.humorAllowed) {
          if (!wantsCallback) continue;
        }
      }

      const itemTokens = tokenizeMemory(`${item.text} ${item.tags.join(" ")}`);
      let overlap = 0;
      for (const tok of qTokens) {
        if (itemTokens.has(tok)) overlap += 1;
      }

      // Apelidos e preferências de comunicação podem entrar com pontuação baixa apenas se relevantes
      let bonus = 0;
      if (wantsCallback && (item.category === "humor_reference" || item.category === "topic")) {
        bonus += 2;
      }
      if (overlap > 0 || bonus > 0) {
        scored.push({ item, score: overlap * 2 + bonus });
      }
    }

    return scored
      .sort((a, b) => b.score - a.score || b.item.updatedAtMs - a.item.updatedAtMs)
      .slice(0, maxItems)
      .map((s) => s.item);
  }

  serialize(): string {
    return JSON.stringify({
      settings: this.settings,
      items: this.items,
      rollingSummary: this.rollingSummary,
    });
  }

  loadFromJson(json: string): void {
    try {
      const parsed = JSON.parse(json) as Partial<ConversationalMemorySnapshot>;
      if (parsed.settings && typeof parsed.settings === "object") {
        this.settings = {
          enabled: typeof parsed.settings.enabled === "boolean" ? parsed.settings.enabled : true,
          saveHumorReferences:
            typeof parsed.settings.saveHumorReferences === "boolean"
              ? parsed.settings.saveHumorReferences
              : true,
        };
      }
      if (Array.isArray(parsed.items)) {
        this.items = parsed.items
          .filter((x): x is ConversationalMemoryItem =>
            Boolean(x && typeof x.id === "string" && typeof x.text === "string"),
          )
          .slice(0, 40);
      }
      if (typeof parsed.rollingSummary === "string") {
        this.rollingSummary = parsed.rollingSummary.slice(0, 420);
      }
      this.emit();
    } catch {
      // Mantém estado limpo
    }
  }
}

// ---------------------------------------------------------------------------
// 5. Construção do Bloco de Personalidade no System Prompt (Compacto / Rico)
// ---------------------------------------------------------------------------

function describeScale(value: number, low: string, mid: string, high: string): string {
  if (value <= 30) return low;
  if (value >= 70) return high;
  return mid;
}

export interface PersonalityPromptBuildInput {
  readonly characterTone?: string;
  readonly personality: NixPersonalityConfig;
  readonly social: SocialContextAnalysis;
  readonly tier: NixResolvedTier;
  readonly relevantMemories?: readonly ConversationalMemoryItem[];
  readonly rollingSummary?: string;
  readonly includeExpressiveTagGuide?: boolean;
}

/**
 * Gera instruções conversacionais concisas e eficazes para o modelo local,
 * adaptadas ao tamanho do modelo (compactas em Qwen3-0.6B, mais ricas em 4B/8B/Gemma4).
 */
export function buildOrganicPersonalityPromptSection(input: PersonalityPromptBuildInput): string {
  const { personality, social, tier } = input;
  const lines: string[] = [];

  const humorDesc = describeScale(
    personality.humor,
    "discreto (priorize objetividade)",
    "equilibrado quando o contexto convidar",
    "bem-humorado, criativo e aberto a continuar brincadeiras",
  );
  const formalityDesc = describeScale(
    personality.formality,
    "informal e próximo em português brasileiro natural",
    "equilibrado e natural",
    "mais educado e estruturado",
  );
  const lengthDesc =
    personality.responseLength === "short"
      ? "Respostas bem diretas e curtas (1 a 3 frases quando bastar)."
      : personality.responseLength === "detailed"
        ? "Aprofunde quando fizer sentido, sem enrolar."
        : "Adapte o tamanho ao momento: curto em papo rápido, completo em dúvidas complexas.";

  const emojiRule =
    personality.emojiFrequency <= 20
      ? "Quase não use emojis (só raramente quando realmente somar)."
      : personality.emojiFrequency <= 55
        ? "Use emojis com muita moderação (no máximo 1 se combinar)."
        : "Pode usar 1 ou 2 emojis leves quando combinar com o tom.";

  lines.push(
    input.characterTone ?? `Estilo conversacional (${NIX_PERSONALITY_PRESETS[personality.profileId].name}): tom ${formalityDesc}; humor ${humorDesc}; acolhimento ${personality.warmth}%; espontaneidade ${personality.spontaneity}%.`,
  );
  lines.push(`${lengthDesc} ${emojiRule}`);

  // Regras anti-robóticas essenciais
  lines.push(
    "Converse como um companheiro digital natural e inteligente: compreenda português brasileiro informal (gírias, 'kkkk', hipérboles, ironia leve, apelidos) sem explicar palavras literalmente. Não comece toda resposta com saudação, não repita o nome do usuário em toda frase, não termine toda fala com pergunta e não bajule automaticamente.",
  );

  // Orientação dinâmica para o contexto social detectado neste turno
  lines.push(`Contexto desta mensagem (${social.kind}): ${social.guidanceHint}`);

  if (social.activeJokeThread.active && social.humorAllowed) {
    lines.push(
      `Brincadeira em andamento (turno ${social.activeJokeThread.turnCount}): acompanhe a metáfora e desenvolva a piada a partir da raiz do que o usuário disse; se ele mudar de assunto depois, encerre a piada naturalmente.`,
    );
  }

  // Transparência e limites (Seção 49)
  if (tier !== "baixa") {
    lines.push(
      "Identidade e transparência: você pode brincar sobre seus olhinhos, modo dormir ou bugs, mas nunca finja ser humano, nunca invente memórias/ações que não ocorreram nem pressione emocionalmente o usuário.",
    );
  }

  // Preferência livre personalizada do usuário (com barreira de segurança)
  if (personality.customDescription.trim()) {
    lines.push(
      `Preferência de estilo do usuário (respeitando sempre segurança, honestidade e permissões): ${personality.customDescription.trim()}`,
    );
  }

  // Resumo de conversa longa e memórias conversacionais relevantes
  if (input.rollingSummary?.trim()) {
    lines.push(input.rollingSummary.trim());
  }

  if (input.relevantMemories && input.relevantMemories.length > 0) {
    lines.push("Referências de memória relevantes (use apenas se encaixar naturalmente):");
    for (const mem of input.relevantMemories) {
      lines.push(`- [${mem.category}] ${mem.text}`);
    }
  }

  // Guia compacto de metadado expressivo para modelos capazes (4B/8B/Gemma4)
  if (input.includeExpressiveTagGuide && tier !== "baixa") {
    lines.push(
      "Opcionalmente, quando sua resposta tiver uma expressão facial marcante, inicie a saída APENAS com uma marca curta [[nix_expr:TIPO:INTENSIDADE]] (ex.: [[nix_expr:amused:0.65]]) e continue o texto normal em seguida. TIPOS válidos: neutral, playful, amused, surprised, curious, playful_skeptic, enthusiastic, attentive, reflective, playful_embarrassed. INTENSIDADE entre 0.25 e 0.90. Em respostas neutras/técnicas comuns, omita a marca.",
    );
  }

  return lines.join("\n");
}
