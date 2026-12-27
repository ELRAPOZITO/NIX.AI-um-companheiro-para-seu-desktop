/**
 * NixMicroBrain — Micro-IA embutida (< 15 KB, zero download, < 1 ms)
 * Portada fielmente de apps/nix-code/Electron/ui/amber-micro-ai.mjs para o runtime Android NSH.
 *
 * Classificador linear/softmax + parser de sinais do sistema para comandar
 * as animações orgânicas de NIX e Amber desde o primeiro segundo offline.
 * Licença: GNU GPL-3.0-only (zero telemetria, 100% local).
 */

import type { ContextualExpressionType } from "./nix-contextual-expressions";

export const MICRO_REACTION_IDS = [
  "web_search",
  "scared_horror",
  "scared_heavy",
  "coding_focus",
  "bug_dizzy",
  "idea_spark",
  "celebrate_win",
  "affection_kawaii",
  "amused_laugh",
  "curious_tilt",
  "empathy_soft",
  "vibing_music",
  "night_sleepy",
  "hardware_proud",
] as const;

export type MicroReactionId = (typeof MICRO_REACTION_IDS)[number];

export interface MicroReactionMetaEntry {
  readonly label: string;
  readonly duration: number;
  readonly captionAmber: string;
  readonly captionAi: string;
}

export const MICRO_REACTION_META: Readonly<Record<MicroReactionId, MicroReactionMetaEntry>> = {
  web_search: {
    label: "Pesquisando na internet",
    duration: 4.2,
    captionAmber: "Pesquisando na internet…",
    captionAi: "Consultando a web…",
  },
  scared_horror: {
    label: "Medo · Terror / susto",
    duration: 4.4,
    captionAmber: "Ai… isso deu arrepio!",
    captionAi: "Opa… clima de terror por aqui!",
  },
  scared_heavy: {
    label: "Medo · Arquivo gigante (GB)",
    duration: 4.6,
    captionAmber: "Nossa, quantos gigas! Que peso!",
    captionAi: "Caramba, quantos gigas! Haja memória!",
  },
  coding_focus: {
    label: "Foco em código",
    duration: 3.8,
    captionAmber: "Focada no código…",
    captionAi: "Modo engenharia ativado…",
  },
  bug_dizzy: {
    label: "Bug / erro (tonto)",
    duration: 4.0,
    captionAmber: "Eita, deu erro… vamos investigar!",
    captionAi: "Ops, bug detectado — analisando!",
  },
  idea_spark: {
    label: "Ideia / descoberta",
    duration: 3.8,
    captionAmber: "Tive uma ideia brilhante!",
    captionAi: "Opa, tive uma ideia!",
  },
  celebrate_win: {
    label: "Comemoração / vitória",
    duration: 4.0,
    captionAmber: "Mandou super bem!",
    captionAi: "Aí sim, deu bom demais!",
  },
  affection_kawaii: {
    label: "Carinho / kawaii",
    duration: 4.0,
    captionAmber: "Own, obrigada pelo carinho!",
    captionAi: "Valeu demais, tamo junto!",
  },
  amused_laugh: {
    label: "Risada / diversão",
    duration: 3.6,
    captionAmber: "Hahaha, adorei essa!",
    captionAi: "Kkkk, boa demais!",
  },
  curious_tilt: {
    label: "Curiosidade",
    duration: 3.4,
    captionAmber: "Hmm, interessante…",
    captionAi: "Curioso isso aí…",
  },
  empathy_soft: {
    label: "Acolhimento / empatia",
    duration: 4.2,
    captionAmber: "Estou aqui com você.",
    captionAi: "Tô aqui com você, pode falar.",
  },
  vibing_music: {
    label: "Música / diversão",
    duration: 4.0,
    captionAmber: "Entrando no ritmo!",
    captionAi: "No ritmo por aqui!",
  },
  night_sleepy: {
    label: "Sono / boa noite",
    duration: 4.5,
    captionAmber: "Que soninho bom…",
    captionAi: "Modo soneca… zzz",
  },
  hardware_proud: {
    label: "Hardware potente / GPU",
    duration: 3.8,
    captionAmber: "Máquina potente detectada!",
    captionAi: "Hardware pronto pra voar!",
  },
};

export interface MicroReactionInput {
  readonly text?: string;
  readonly mode?: "amber" | "ai";
  readonly fileSizeGb?: number;
  readonly modelFit?: "ideal" | "hybrid" | "cpu_ok" | "too_heavy" | "no_disk";
  readonly signal?: "web_search" | "error" | "success" | "hardware_strong" | "downloading" | "idle_night";
}

export interface MicroReactionResult {
  readonly id: MicroReactionId;
  readonly confidence: number;
  readonly intensity: number;
  readonly duration: number;
  readonly label: string;
  readonly caption: string;
}

const FEATURE_WEIGHTS: Readonly<Record<MicroReactionId, ReadonlyArray<readonly [RegExp, number]>>> = {
  web_search: [
    [/https?:\/\/|www\.|\.(com|org|net|gov|io|dev|br)\b/i, 4.2],
    [/\b(pesquis\w*|procur\w*\s+na\s+(net|web|internet)|google|buscar?\s+(na\s+)?(web|internet|online)|wikipedia|wiki|noticia\w*|previsao\s+do\s+tempo|clima|site|navegador|chrome|edge|link|url|online|baixar\s+da\s+internet|search\s+the\s+web)\b/i, 3.4],
    [/\b(internet|web|navegando|googleando|bing|duckduckgo|youtube|reddit|github\.com)\b/i, 2.2],
  ],
  scared_horror: [
    [/\b(terror|horror|assombr\w*|fantasma\w*|demoni\w*|susto\w*|assustad\w*|assustador\w*|sinistr\w*|macabr\w*|pesadelo\w*|jumpscare|creepy|creepypasta|zumbi\w*|monstro\w*|maldicao|amaldicoad\w*|exorc\w*|invocacao|espirito\w*|sobrenatural|poltergeist|slender|fnaf|outlast|resident\s+evil|silent\s+hill|phasmophobia)\b/i, 4.4],
    [/\b(medo|pavor|arrepio\w*|arrepian\w*|sombrio|tenebroso|horripilante|sangue|grito\w*\s+no\s+escuro|escuro\s+demais|barulho\s+estranho)\b/i, 2.9],
    [/👻|😱|💀|🕯️|🩸|🕷️/, 3.0],
  ],
  scared_heavy: [
    [/\b(pesad\w*\s+(demais|pra\s+caramba|absurdo)|enorme\s+em\s+gigas|gigas?\s+demais|muitos?\s+gigas?|lotou\s+o\s+(hd|ssd|disco)|sem\s+espaco|estourou\s+a?\s*(ram|vram|memoria)|vai\s+explodir\s+o?\s*pc|arquivo\s+gigante|download\s+gigante|modelo\s+gigante)\b/i, 4.5],
    [/\b(terabytes?|tb|tib|petabytes?|pb|gigabytes?|gib|gb|gigas?)\b/i, 1.4],
    [/\b(muito\s+grande|gigantesc\w*|colossal|monstruoso|sobrecarga|pesadissimo|pesadao|ocupando\s+tudo)\b/i, 2.4],
  ],
  coding_focus: [
    [/\b(codigo|programar|programacao|compil\w*|build|typescript|javascript|python|rust|c#|csharp|dotnet|electron|winforms|react|html|css|sql|git\s+(commit|push|pull|branch|merge|clone)|terminal|powershell|wsl|algoritmo|refator\w*|api|endpoint|servidor|docker|regex|funcao|classe|variavel|json)\b/i, 2.8],
    [/```|=>|function\s+\w+|const\s+\w+|class\s+\w+/, 3.1],
  ],
  bug_dizzy: [
    [/\b(erro\w*|bug\w*|crash\w*|travou|travando|quebrou|excecao|exception|stack\s*trace|nullreference|segfault|falhou|falha|tela\s+azul|bsod|congelou|deu\s+ruim|nao\s+funciona|quebrado|corrompid\w*|erro\s+critico|fatal)\b/i, 3.6],
    [/❌|💥|🐛|😵/, 2.8],
  ],
  idea_spark: [
    [/\b(tive\s+uma\s+ideia|ideia\s+genial|eureka|descobri|genial|insight|solucao\s+perfeita|inventar|criar\s+um\s+sistema|vamos\s+criar|que\s+tal\s+fazer|tive\s+um\s+estalo)\b/i, 3.7],
    [/💡|✨|⚡/, 2.5],
  ],
  celebrate_win: [
    [/\b(consegui\w*|passou|funcionou|vitoria|parabens|sucesso|aprovad\w*|100%|ganhei|festa|ueba|show\s+de\s+bola|arrasou|mandou\s+bem|sensacional|perfeito|concluido|terminamos|deu\s+certo)\b/i, 3.4],
    [/🎉|🥳|🏆|🙌|🎊/, 3.2],
  ],
  affection_kawaii: [
    [/\b(fof\w+|kawaii|lind\w+|querid\w+|obrigad\w+|te\s+amo|amo\s+voce|carinho|abraco|coracao|meu\s+anjo|melhor\s+ia|voce\s+e\s+incrivel|adoro\s+voce|muito\s+grato|gratidao|meiga|gracinha)\b/i, 3.5],
    [/❤️|💖|💕|🥰|🥺|🫶|💜|💛/, 3.2],
  ],
  amused_laugh: [
    [/\b(k{3,}|h+a+h+a+|h+e+h+e+|r+s+r+s+|huehue|piada|engracad\w*|morri\s+de\s+rir|meme|hilario|comedia|rachando\s+o\s+bico)\b/i, 3.8],
    [/😂|🤣|😆|😜/, 3.2],
  ],
  curious_tilt: [
    [/\b(como\s+funciona|por\s+que|o\s+que\s+e|qual\s+a\s+diferenca|sera\s+que|explica|me\s+explica|curios\w+|duvida|voce\s+consegue|seria\s+possivel|o\s+que\s+significa)\b/i, 2.5],
    [/\?\?+/, 2.2],
  ],
  empathy_soft: [
    [/\b(triste\w*|cansad\w+|exaust\w+|desanimad\w+|ansios\w+|chorando|saudade|sozinh\w+|desabafo|estressad\w+|dia\s+ruim|to\s+mal|estou\s+mal|sem\s+forca|sobrecarregad\w+)\b/i, 3.6],
    [/😢|😔|💔|🫂/, 3.0],
  ],
  vibing_music: [
    [/\b(musica\w*|playlist|spotify|lo-?fi|lofi|ritmo|dancar|cantar|tocar\s+uma|album|show\s+ao\s+vivo|jogar|game\w*|gameplay|anime\w*|stream|live|diversao|batalha|boss)\b/i, 3.0],
    [/🎵|🎶|🎧|🎮|🎸/, 3.2],
  ],
  night_sleepy: [
    [/\b(sono|soninho|dormir|boa\s+noite|bocejo|soneca|madrugada|zzz+|cochilar|indo\s+deitar|cama|descansar)\b/i, 3.6],
    [/😴|🌙|💤|🥱/, 3.2],
  ],
  hardware_proud: [
    [/\b(rx\s*5700|rtx\s*\d+|gtx\s*\d+|radeon|placa\s+de\s+video|vram|vulkan|cuda|pc\s+gamer|nasa|benchmark|tokens\/?s|fps\s+alto|overclock|ryzen|gpu\s+dedicada|voando\s+baixo|snapdragon|hexagon|adreno)\b/i, 3.3],
    [/🚀|🔥|💪/, 2.2],
  ],
};

function normalizeText(raw: unknown): string {
  return String(raw ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Extrai o maior tamanho em GB citado em texto livre (ex.: "120 GB", "2.5 TB", "80 gigas"). */
export function extractMentionedGigabytes(raw: string): number {
  const norm = normalizeText(raw);
  if (!norm) return 0;
  let maxGb = 0;
  const rx = /(\d+(?:[.,]\d+)?)\s*(tb|tib|terabytes?|terabites?|gb|gib|gigabytes?|gigas?|mb|mib|megabytes?)\b/gi;
  for (const match of norm.matchAll(rx)) {
    const num = Number.parseFloat(match[1].replace(",", "."));
    if (!Number.isFinite(num) || num <= 0) continue;
    const unit = match[2].toLowerCase();
    const gb = unit.startsWith("t") ? num * 1024 : unit.startsWith("m") ? num / 1024 : num;
    if (gb > maxGb) maxGb = gb;
  }
  return maxGb;
}

function softmax(scores: Record<string, number>, temperature = 1.15): Record<string, number> {
  const entries = Object.entries(scores);
  const max = Math.max(...entries.map(([, v]) => v));
  const exps = entries.map(([k, v]) => [k, Math.exp((v - max) / temperature)] as const);
  const sum = exps.reduce((acc, [, v]) => acc + v, 0) || 1;
  return Object.fromEntries(exps.map(([k, v]) => [k, v / sum]));
}

/**
 * Classifica texto e sinais do ambiente em < 1 ms usando a Micro-IA embutida.
 * Retorna `null` quando a entrada for neutra ou abaixo do limiar de confiança.
 */
export function classifyMicroReaction(input: string | MicroReactionInput = {}): MicroReactionResult | null {
  const raw = typeof input === "string" ? input : (input.text ?? "");
  const mode = typeof input === "object" && input.mode === "ai" ? "ai" : "amber";
  const norm = normalizeText(raw);

  const logits: Record<string, number> = { neutral: 1.55 };
  for (const id of MICRO_REACTION_IDS) logits[id] = 0;

  if (typeof input === "object" && input !== null) {
    if (input.signal === "web_search") logits.web_search += 5.5;
    if (input.signal === "error") logits.bug_dizzy += 5.0;
    if (input.signal === "success") logits.celebrate_win += 4.6;
    if (input.signal === "hardware_strong") logits.hardware_proud += 4.6;
    if (input.signal === "idle_night") logits.night_sleepy += 4.8;
    if (input.modelFit === "too_heavy" || input.modelFit === "no_disk") logits.scared_heavy += 6.0;
    if (typeof input.fileSizeGb === "number" && Number.isFinite(input.fileSizeGb)) {
      if (input.fileSizeGb >= 20) logits.scared_heavy += 5.4;
      else if (input.fileSizeGb >= 8) logits.scared_heavy += 3.8;
    }
  }

  if (norm.length >= 2) {
    const mentionedGb = extractMentionedGigabytes(raw);
    if (mentionedGb >= 100) logits.scared_heavy += 5.2;
    else if (mentionedGb >= 20) logits.scared_heavy += 4.1;
    else if (mentionedGb >= 8) logits.scared_heavy += 2.6;

    for (const id of MICRO_REACTION_IDS) {
      for (const [pattern, weight] of FEATURE_WEIGHTS[id]) {
        const target = pattern.source.includes("\\u") || /[^\x00-\x7F]/.test(pattern.source) ? raw : norm;
        if (pattern.test(target)) logits[id] += weight;
      }
    }

    if (raw.includes("?!") || raw.includes("!?")) {
      logits.curious_tilt += 0.9;
      logits.scared_horror += 0.4;
    } else if (raw.trim().endsWith("?") && norm.length >= 8) {
      logits.curious_tilt += 1.25;
    }
    if (/!{2,}/.test(raw)) {
      logits.celebrate_win += 0.65;
      logits.idea_spark += 0.55;
    }
    if (mentionedGb >= 8 && logits.scared_heavy > 0) {
      logits.scared_heavy += 1.2;
      logits.scared_horror = Math.max(0, logits.scared_horror - 1.4);
    }
  }

  const probs = softmax(logits);
  let bestId: "neutral" | MicroReactionId = "neutral";
  let bestProb = probs.neutral;
  for (const id of MICRO_REACTION_IDS) {
    if (probs[id] > bestProb) {
      bestProb = probs[id];
      bestId = id;
    }
  }

  if (bestId === "neutral" || bestProb < 0.34) return null;

  const meta = MICRO_REACTION_META[bestId];
  const intensity = Math.min(1, Math.max(0.5, (bestProb - 0.25) / 0.65));
  return {
    id: bestId,
    confidence: Number(bestProb.toFixed(3)),
    intensity: Number(intensity.toFixed(2)),
    duration: meta.duration,
    label: meta.label,
    caption: mode === "ai" ? meta.captionAi : meta.captionAmber,
  };
}

/** Traduz uma reação da Micro-IA para o catálogo contextual do NixOrganicFaceEngine. */
export function mapMicroReactionToContextualExpression(id: MicroReactionId): ContextualExpressionType {
  switch (id) {
    case "amused_laugh":
      return "amused";
    case "celebrate_win":
    case "hardware_proud":
    case "idea_spark":
      return "enthusiastic";
    case "affection_kawaii":
      return "playful_embarrassed";
    case "scared_horror":
    case "scared_heavy":
    case "bug_dizzy":
      return "surprised";
    case "curious_tilt":
    case "coding_focus":
    case "web_search":
      return "curious";
    case "empathy_soft":
      return "attentive";
    case "vibing_music":
      return "playful";
    case "night_sleepy":
    default:
      return "neutral";
  }
}
