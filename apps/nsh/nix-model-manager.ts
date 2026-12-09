/**
 * NIX AI Model Recommendation & Safe Download Manager
 *
 * - Não empacota modelos GGUF dentro dos APKs (mantém distribuição limpa e respeita licenças).
 * - Recomenda modelos exclusivamente com base na RAM física real, memória disponível,
 *   espaço de armazenamento livre e backend efetivo (nunca marca modelos pesados como compatíveis
 *   em aparelhos sem memória suficiente).
 * - Inclui metadados de tamanho, espaço necessário, requisitos, licença oficial,
 *   estado de download (pausar/cancelar), verificação SHA-256, limpeza de arquivos parciais
 *   e exclusão somente mediante confirmação explícita.
 */

import type { HardwareCompatibilityReport } from "./nix-hardware-compatibility";

export type ModelRecommendationStatus =
  | "recommended"
  | "compatible"
  | "tight_memory"
  | "incompatible";

export type ModelDownloadPhase =
  | "idle"
  | "downloading"
  | "paused"
  | "verifying"
  | "installed"
  | "cancelled"
  | "error";

export interface NixPublicModelSpec {
  readonly id: string;
  readonly filename: string;
  readonly displayName: string;
  readonly tierLabel: "Baixo" | "Médio" | "Alto" | "Extra";
  readonly quantization: string;
  readonly downloadSizeMb: number;
  /** Espaço livre recomendado (arquivo + margem temporária/KV cache). */
  readonly requiredStorageGb: number;
  /** Memória RAM física mínima recomendada em MB (exclui RAM Plus). */
  readonly minPhysicalRamMb: number;
  /** RAM disponível mínima estimada para carregar com segurança em MB. */
  readonly minAvailableRamMb: number;
  readonly multimodalVision: boolean;
  readonly licenseName: string;
  readonly licenseUrl: string;
  readonly sourceUrl: string;
  readonly descriptionPt: string;
}

export const NIX_PUBLIC_MODEL_CATALOG: readonly NixPublicModelSpec[] = [
  {
    id: "qwen3-0.6b-q8_0",
    filename: "Qwen3-0.6B-Q8_0.gguf",
    displayName: "Qwen3 0.6B (Q8_0)",
    tierLabel: "Baixo",
    quantization: "Q8_0",
    downloadSizeMb: 610,
    requiredStorageGb: 1.0,
    minPhysicalRamMb: 3800,
    minAvailableRamMb: 1100,
    multimodalVision: false,
    licenseName: "Apache-2.0",
    licenseUrl: "https://www.apache.org/licenses/LICENSE-2.0",
    sourceUrl: "https://huggingface.co/Qwen/Qwen3-0.6B-GGUF",
    descriptionPt: "Ultra leve e instantâneo. Ideal para celulares com 4–6 GB de RAM ou respostas rápidas em CPU.",
  },
  {
    id: "qwen3-4b-q4_0",
    filename: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
    displayName: "Qwen3 4B Instruct (Q4_0)",
    tierLabel: "Médio",
    quantization: "Q4_0",
    downloadSizeMb: 2250,
    requiredStorageGb: 3.2,
    minPhysicalRamMb: 7400,
    minAvailableRamMb: 2800,
    multimodalVision: false,
    licenseName: "Apache-2.0",
    licenseUrl: "https://www.apache.org/licenses/LICENSE-2.0",
    sourceUrl: "https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507-GGUF",
    descriptionPt: "Equilíbrio ideal entre qualidade de conversação em português, raciocínio e velocidade.",
  },
  {
    id: "gemma-4-e4b-q4_0",
    filename: "gemma-4-E4B-it-Q4_0.gguf",
    displayName: "Gemma 4 E4B IT (Q4_0 · Multimodal)",
    tierLabel: "Alto",
    quantization: "Q4_0",
    downloadSizeMb: 4300,
    requiredStorageGb: 5.8,
    minPhysicalRamMb: 10500,
    minAvailableRamMb: 4200,
    multimodalVision: true,
    licenseName: "Gemma Terms of Use",
    licenseUrl: "https://ai.google.dev/gemma/terms",
    sourceUrl: "https://huggingface.co/google",
    descriptionPt: "Alta qualidade multimodal com suporte à visão offline (requer projetor mmproj separado).",
  },
  {
    id: "qwen3-8b-q4_0",
    filename: "Qwen3-8B-Q4_0.gguf",
    displayName: "Qwen3 8B (Q4_0)",
    tierLabel: "Extra",
    quantization: "Q4_0",
    downloadSizeMb: 4500,
    requiredStorageGb: 6.0,
    minPhysicalRamMb: 11000,
    minAvailableRamMb: 4600,
    multimodalVision: false,
    licenseName: "Apache-2.0",
    licenseUrl: "https://www.apache.org/licenses/LICENSE-2.0",
    sourceUrl: "https://huggingface.co/Qwen/Qwen3-8B-GGUF",
    descriptionPt: "Modelo pesado de máxima capacidade local. Recomendado apenas em dispositivos com 12 GB+ de RAM.",
  },
];

export interface ModelRecommendationEntry {
  readonly spec: NixPublicModelSpec;
  readonly installed: boolean;
  readonly status: ModelRecommendationStatus;
  readonly statusLabel: string;
  readonly reason: string;
  readonly expectedPerformance: string;
}

/**
 * Avalia e recomenda os modelos compatíveis com o hardware real detectado.
 * Nunca recomenda modelos pesados acima da RAM física ou armazenamento livre do aparelho.
 */
export function recommendModelsForHardware(
  hardware: Pick<
    HardwareCompatibilityReport,
    "edition" | "npuCompatible" | "physicalRamMb" | "availableRamMb" | "storageAvailGb"
  >,
  installedFilenames: readonly string[] = [],
): readonly ModelRecommendationEntry[] {
  const installedSet = new Set(installedFilenames.map((f) => f.toLowerCase()));
  const ramTotal = hardware.physicalRamMb;
  const ramAvail = hardware.availableRamMb;
  const storageGb = hardware.storageAvailGb;
  const hasNpu = hardware.edition === "npu" && hardware.npuCompatible;

  // Escolhe o melhor modelo dentro do orçamento real de RAM física
  const bestCandidateId =
    ramTotal === null
      ? "qwen3-0.6b-q8_0"
      : ramTotal >= 10500 && hasNpu
        ? "gemma-4-e4b-q4_0"
        : ramTotal >= 7400
          ? "qwen3-4b-q4_0"
          : "qwen3-0.6b-q8_0";

  return NIX_PUBLIC_MODEL_CATALOG.map((spec) => {
    const installed = installedSet.has(spec.filename.toLowerCase());
    const storageInsufficient =
      !installed && storageGb !== null && storageGb < spec.requiredStorageGb;
    const ramTooLow = ramTotal !== null && ramTotal < spec.minPhysicalRamMb;
    const availTight = ramAvail !== null && ramAvail < spec.minAvailableRamMb;

    let status: ModelRecommendationStatus;
    let statusLabel: string;
    let reason: string;

    if (ramTooLow || storageInsufficient) {
      status = "incompatible";
      statusLabel = "Incompatível com os recursos atuais";
      const parts: string[] = [];
      if (ramTooLow && ramTotal !== null) {
        parts.push(
          `Requer ~${(spec.minPhysicalRamMb / 1024).toFixed(1)} GB de RAM física (detectado ${(ramTotal / 1024).toFixed(1)} GB).`,
        );
      }
      if (storageInsufficient && storageGb !== null) {
        parts.push(
          `Requer ${spec.requiredStorageGb.toFixed(1)} GB livres (disponível ${storageGb.toFixed(1)} GB).`,
        );
      }
      reason = parts.join(" ");
    } else if (availTight) {
      status = "tight_memory";
      statusLabel = "Memória justa (feche outros apps)";
      reason = `RAM física suficiente, mas RAM livre atual (${Math.round(ramAvail!)} MB) está abaixo do ideal (${spec.minAvailableRamMb} MB).`;
    } else if (spec.id === bestCandidateId) {
      status = "recommended";
      statusLabel = "Recomendado para este aparelho";
      reason = hasNpu
        ? "Melhor equilíbrio entre qualidade e velocidade com aceleração NPU Hexagon."
        : "Melhor equilíbrio entre qualidade e fluidez em CPU ARM64 neste dispositivo.";
    } else {
      status = "compatible";
      statusLabel = "Compatível";
      reason = "Dentro dos limites de RAM física e armazenamento do aparelho.";
    }

    const expectedPerformance = hasNpu
      ? spec.downloadSizeMb <= 700
        ? "Instantâneo (NPU HTP0)"
        : spec.downloadSizeMb <= 2500
          ? "Rápido (NPU HTP0)"
          : "Moderado a rápido (NPU HTP0 / híbrido)"
      : spec.downloadSizeMb <= 700
        ? "Rápido (CPU ARM64)"
        : spec.downloadSizeMb <= 2500
          ? "Moderado (CPU ARM64)"
          : "Lento em CPU (recomendado apenas 12 GB+ RAM)";

    return {
      spec,
      installed,
      status,
      statusLabel,
      reason,
      expectedPerformance,
    };
  });
}

export interface ModelDownloadState {
  readonly modelId: string;
  readonly phase: ModelDownloadPhase;
  readonly bytesDownloaded: number;
  readonly totalBytes: number;
  readonly progress01: number;
  readonly sha256Verified: boolean;
  readonly partialFilePresent: boolean;
  readonly errorMessage: string | null;
}

export function verifyModelSha256(
  computedHex: string,
  expectedHex: string,
): { readonly ok: boolean; readonly reason: string } {
  const a = computedHex.trim().toLowerCase();
  const b = expectedHex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(a) || !/^[0-9a-f]{64}$/.test(b)) {
    return { ok: false, reason: "Formato de hash SHA-256 inválido." };
  }
  if (a !== b) {
    return { ok: false, reason: "Integridade SHA-256 divergente — arquivo corrompido ou incompleto será descartado." };
  }
  return { ok: true, reason: "Integridade SHA-256 validada com sucesso." };
}

/**
 * Controlador de ciclo de vida de download/exclusão segura de modelos:
 * - Trata arquivos incompletos (`.part`), pausa, cancelamento, verificação SHA-256
 *   e exige confirmação explícita para excluir modelos instalados.
 */
export class NixModelDownloadManager {
  private readonly states = new Map<string, ModelDownloadState>();

  getState(modelId: string): ModelDownloadState {
    return (
      this.states.get(modelId) ?? {
        modelId,
        phase: "idle",
        bytesDownloaded: 0,
        totalBytes: 0,
        progress01: 0,
        sha256Verified: false,
        partialFilePresent: false,
        errorMessage: null,
      }
    );
  }

  start(modelId: string, totalBytes: number): ModelDownloadState {
    const next: ModelDownloadState = {
      modelId,
      phase: "downloading",
      bytesDownloaded: 0,
      totalBytes: Math.max(1, totalBytes),
      progress01: 0,
      sha256Verified: false,
      partialFilePresent: true,
      errorMessage: null,
    };
    this.states.set(modelId, next);
    return next;
  }

  updateProgress(modelId: string, bytesDownloaded: number): ModelDownloadState {
    const cur = this.getState(modelId);
    if (cur.phase !== "downloading") return cur;
    const clamped = Math.max(0, Math.min(cur.totalBytes, bytesDownloaded));
    const next: ModelDownloadState = {
      ...cur,
      bytesDownloaded: clamped,
      progress01: cur.totalBytes > 0 ? clamped / cur.totalBytes : 0,
    };
    this.states.set(modelId, next);
    return next;
  }

  pause(modelId: string): ModelDownloadState {
    const cur = this.getState(modelId);
    if (cur.phase !== "downloading") return cur;
    const next: ModelDownloadState = { ...cur, phase: "paused" };
    this.states.set(modelId, next);
    return next;
  }

  resume(modelId: string): ModelDownloadState {
    const cur = this.getState(modelId);
    if (cur.phase !== "paused") return cur;
    const next: ModelDownloadState = { ...cur, phase: "downloading" };
    this.states.set(modelId, next);
    return next;
  }

  cancel(modelId: string): ModelDownloadState {
    const cur = this.getState(modelId);
    // Descarta arquivo parcial (.part) ao cancelar
    const next: ModelDownloadState = {
      ...cur,
      phase: "cancelled",
      bytesDownloaded: 0,
      progress01: 0,
      partialFilePresent: false,
      sha256Verified: false,
      errorMessage: "Download cancelado; arquivo parcial descartado.",
    };
    this.states.set(modelId, next);
    return next;
  }

  finalizeWithSha256(
    modelId: string,
    computedHex: string,
    expectedHex: string,
  ): ModelDownloadState {
    const cur = this.getState(modelId);
    const check = verifyModelSha256(computedHex, expectedHex);
    const next: ModelDownloadState = check.ok
      ? {
          ...cur,
          phase: "installed",
          bytesDownloaded: cur.totalBytes,
          progress01: 1,
          sha256Verified: true,
          partialFilePresent: false,
          errorMessage: null,
        }
      : {
          ...cur,
          phase: "error",
          bytesDownloaded: 0,
          progress01: 0,
          sha256Verified: false,
          partialFilePresent: false,
          errorMessage: check.reason,
        };
    this.states.set(modelId, next);
    return next;
  }

  /** Exige confirmação explícita (`confirmed === true`) antes de apagar um modelo instalado. */
  deleteInstalledModel(
    modelId: string,
    confirmed: boolean,
  ): { readonly deleted: boolean; readonly message: string } {
    if (!confirmed) {
      return {
        deleted: false,
        message: "Confirmação explícita necessária para excluir este modelo.",
      };
    }
    this.states.delete(modelId);
    return {
      deleted: true,
      message: "Modelo removido com segurança.",
    };
  }
}
