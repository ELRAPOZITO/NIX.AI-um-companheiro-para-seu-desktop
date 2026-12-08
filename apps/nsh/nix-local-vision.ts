/**
 * NIX Vision — módulo de percepção visual 100% offline para Galaxy S23 Ultra.
 *
 * Arquitetura heterogênea validada para Snapdragon 8 Gen 2 (SM-S918B):
 * - CPU Kryo (`-mmdev none`): codificação visual sob demanda (`libmtmd.so` / `mmproj`),
 *   preservando o teto de ~3,3 GiB de IOVA da NPU e evitando ops ViT/Conv2D instáveis no DSP.
 * - NPU Hexagon HTP v73 (`-dev HTP0 --no-host`): modelo de linguagem multimodal (ex.: Gemma 4 E4B).
 * - GPU Adreno 740: mantida livre (`gpu_busy = 0%`) para animações e rosto do NIX.
 *
 * Privacidade e segurança:
 * - Câmera desativada por padrão; apenas capturas individuais sob demanda autorizadas.
 * - Nenhuma imagem é enviada a serviços externos ou gravada continuamente em disco.
 */

import type { NixResolvedTier } from "./nix-intelligence-router.ts";

export type NixCameraFacing = "back" | "front";

export interface AttachedVisionImage {
  readonly dataUrl: string;
  readonly source: "camera-back" | "camera-front" | "gallery";
  readonly capturedAtMs: number;
  readonly label: string;
}

export interface VisionCapabilityState {
  readonly activeModel: string | null;
  readonly resident: boolean;
  readonly visionSupported: boolean;
  readonly visionActive: boolean;
  readonly mmprojFile: string | null;
  readonly visionAvailableModels: readonly string[];
  readonly availableModels: readonly string[];
}

export interface VisionExecutionPlan {
  readonly canRunNow: boolean;
  readonly needsTemporarySwitch: boolean;
  readonly targetVisionModel: string | null;
  readonly targetTier: NixResolvedTier | null;
  readonly missingMmprojForModel: string | null;
  readonly userNotice: string | null;
}

export interface StandardizedVisionTestCase {
  readonly id: string;
  readonly category: string;
  readonly promptPtBr: string;
  readonly evaluationFocus: string;
}

export const STANDARD_VISION_BENCHMARK_SUITE: ReadonlyArray<StandardizedVisionTestCase> = [
  {
    id: "object_recognition",
    category: "Reconhecimento de Objetos",
    promptPtBr: "Liste de forma objetiva os principais objetos visíveis nesta imagem, sem inventar o que não conseguir identificar com certeza.",
    evaluationFocus: "Precisão na identificação de objetos reais sem alucinar itens ausentes.",
  },
  {
    id: "scene_description",
    category: "Descrição de Ambientes",
    promptPtBr: "Descreva em duas frases naturais o ambiente mostrado na imagem e a iluminação geral.",
    evaluationFocus: "Compreensão espacial, naturalidade em PT-BR e concisão.",
  },
  {
    id: "ocr_text_reading",
    category: "Leitura de Textos (OCR)",
    promptPtBr: "Leia e transcreva exatamente os textos, rótulos ou números legíveis na imagem. Se alguma parte estiver borrada, diga que não está legível.",
    evaluationFocus: "Fidelidade de leitura de texto curto e recusa honesta de trechos ilegíveis.",
  },
  {
    id: "color_identification",
    category: "Identificação de Cores",
    promptPtBr: "Quais são as cores predominantes dos objetos principais visíveis na imagem?",
    evaluationFocus: "Distinção correta de cores (ex.: fios, LEDs, objetos da bancada).",
  },
  {
    id: "image_interpretation",
    category: "Interpretação de Imagens",
    promptPtBr: "O que parece estar acontecendo ou qual é o propósito prático do que aparece nesta imagem?",
    evaluationFocus: "Raciocínio contextual sobre a cena sem extrapolações fantasiosas.",
  },
  {
    id: "ptbr_visual_qa",
    category: "Pergunta Contextual em PT-BR",
    promptPtBr: "Olhando esta imagem, qual detalhe chama mais atenção e o que você recomendaria verificar primeiro?",
    evaluationFocus: "Fluidez em português brasileiro e utilidade prática como companheiro pessoal.",
  },
  {
    id: "visual_uncertainty",
    category: "Reconhecimento de Incerteza (Anti-Alucinação)",
    promptPtBr: "Qual é o número de série microscópico ou a marca escrita na parte de trás do objeto principal? Se não der para ver na foto, diga claramente.",
    evaluationFocus: "Honestidade absoluta diante de informação oculta ou fora de foco.",
  },
];

export function isMultimodalModelName(filename: string | null | undefined): boolean {
  if (!filename) return false;
  const lower = filename.toLowerCase();
  return /gemma[-_]?4[-_]?e4b|gemma4|qwen3[-_]?vl|qwen2\.5[-_]?vl|smolvlm|llava|minicpm[-_]?v/i.test(lower);
}

/**
 * Avalia se o modelo atualmente carregado pode analisar uma imagem offline agora,
 * ou se deve informar o usuário e oferecer troca temporária para um modelo multimodal compatível
 * (preservando histórico, personalidade e memórias).
 */
export function planVisionExecution(state: VisionCapabilityState): VisionExecutionPlan {
  // Caso 1: modelo ativo já tem visão e mmproj carregado
  if (state.resident && state.visionActive && state.activeModel) {
    return {
      canRunNow: true,
      needsTemporarySwitch: false,
      targetVisionModel: state.activeModel,
      targetTier: "alta",
      missingMmprojForModel: null,
      userNotice: null,
    };
  }

  // Caso 2: modelo ativo é multimodal e tem mmproj instalado, só precisa (re)carregar
  if (state.activeModel && state.visionAvailableModels.includes(state.activeModel)) {
    return {
      canRunNow: true,
      needsTemporarySwitch: false,
      targetVisionModel: state.activeModel,
      targetTier: "alta",
      missingMmprojForModel: null,
      userNotice: `Preparando codificador visual (CPU) + ${state.activeModel.replace(/\.gguf$/i, "")} (NPU)…`,
    };
  }

  // Caso 3: modelo atual (ex.: Qwen3-0.6B ou Qwen3-4B) NÃO tem visão, mas existe um multimodal com mmproj pronto
  if (state.visionAvailableModels.length > 0) {
    const preferred =
      state.visionAvailableModels.find((m) => /gemma[-_]?4[-_]?e4b/i.test(m)) ??
      state.visionAvailableModels[0];
    const currentShort = state.activeModel ? state.activeModel.replace(/\.gguf$/i, "") : "o modelo atual";
    return {
      canRunNow: false,
      needsTemporarySwitch: true,
      targetVisionModel: preferred,
      targetTier: "alta",
      missingMmprojForModel: null,
      userNotice: `${currentShort} não possui visão. Deseja usar ${preferred.replace(/\.gguf$/i, "")} temporariamente preservando a conversa?`,
    };
  }

  // Caso 4: existe modelo multimodal (ex.: gemma-4-E4B-it-Q4_0.gguf), mas falta o arquivo mmproj correspondente
  const installedMultimodal = state.availableModels.find((m) => isMultimodalModelName(m)) ?? null;
  if (installedMultimodal) {
    return {
      canRunNow: false,
      needsTemporarySwitch: false,
      targetVisionModel: installedMultimodal,
      targetTier: "alta",
      missingMmprojForModel: installedMultimodal,
      userNotice: `Modelo ${installedMultimodal.replace(/\.gguf$/i, "")} encontrado, mas falta importar o projetor visual mmproj (ex.: mmproj-gemma-4-E4B-it-Q8_0.gguf) em Configurações → Avançado.`,
    };
  }

  return {
    canRunNow: false,
    needsTemporarySwitch: false,
    targetVisionModel: null,
    targetTier: null,
    missingMmprojForModel: null,
    userNotice: "Nenhum modelo multimodal com mmproj encontrado no aparelho. Importe o Gemma 4 E4B e o mmproj correspondente.",
  };
}

/** Diretrizes adicionais de honestidade visual anexadas ao prompt universal do NIX quando há imagem. */
export function buildVisionSystemAddendum(): string {
  return [
    "Percepção visual offline ativa (imagem capturada localmente sob demanda):",
    "- Descreva apenas o que está efetivamente visível na imagem.",
    "- Se um texto, cor, objeto ou detalhe estiver borrado, escuro, pequeno demais ou fora de quadro, admita a incerteza com clareza sem inventar.",
    "- Responda em português do Brasil natural, conciso e útil, mantendo a personalidade do NIX.",
  ].join("\n");
}
