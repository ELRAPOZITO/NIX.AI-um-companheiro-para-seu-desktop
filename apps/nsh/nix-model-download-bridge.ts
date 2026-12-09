/**
 * Ponte reativa entre a interface do NIX.AI e o componente nativo `nix.ModelDownloader`
 * (NixModelDownloader.java) para download direto no aparelho de modelos GGUF e pacotes
 * offline de audição, voz e visão — sem computador nem ADB.
 */
import { signal } from "nsh";
import {
  dispatchLocalAiControl,
  dispatchLocalAudioCommand,
  type LocalAiEngineStatus,
} from "./nix-local-ai-state";
import type { NixAudioNativeStatus } from "./nix-hearing-voice";

export type NativeDownloadPhase =
  | "idle"
  | "downloading"
  | "verifying"
  | "installed"
  | "cancelled"
  | "deleted"
  | "error";

export interface NativeDownloadProgressEvent {
  readonly itemId: string;
  readonly phase: NativeDownloadPhase;
  readonly bytesDownloaded: number;
  readonly totalBytes: number;
  readonly progress01: number;
  readonly message: string;
  readonly sha256?: string;
}

export interface MultimodalPackSpec {
  readonly id: string;
  readonly displayName: string;
  readonly category: "hearing" | "voice" | "vision";
  readonly sizeLabel: string;
  readonly licenseName: string;
  readonly rolePt: string;
}

export const NIX_MULTIMODAL_PACK_CATALOG: readonly MultimodalPackSpec[] = [
  {
    id: "silero-vad-v5",
    displayName: "Silero VAD v5",
    category: "hearing",
    sizeLabel: "2,2 MB",
    licenseName: "MIT",
    rolePt: "Detecção de início/fim de fala (indispensável para microfone offline).",
  },
  {
    id: "whisper-base-int8",
    displayName: "Whisper Base INT8 (PT-BR)",
    category: "hearing",
    sizeLabel: "~160 MB",
    licenseName: "MIT",
    rolePt: "Reconhecimento de fala offline em português brasileiro.",
  },
  {
    id: "sherpa-kws-nix",
    displayName: "Sherpa ONNX KWS (“NIX”)",
    category: "hearing",
    sizeLabel: "~5,5 MB",
    licenseName: "Apache-2.0",
    rolePt: "Detecção local da palavra de ativação “NIX”.",
  },
  {
    id: "piper-faber-ptbr",
    displayName: "Piper Faber (Voz PT-BR)",
    category: "voice",
    sizeLabel: "~63 MB",
    licenseName: "MIT / Piper",
    rolePt: "Síntese de voz neural masculina em português brasileiro (leve).",
  },
  {
    id: "piper-cadu-ptbr",
    displayName: "Piper Cadu (Voz PT-BR)",
    category: "voice",
    sizeLabel: "~63 MB",
    licenseName: "MIT / Piper",
    rolePt: "Síntese de voz neural alternativa em português brasileiro (leve).",
  },
  {
    id: "kokoro-int8-multilang",
    displayName: "Kokoro INT8 (Dora, Alex e Santa)",
    category: "voice",
    sizeLabel: "~115 MB",
    licenseName: "Apache-2.0",
    rolePt: "Motor TTS neural multilíngue com vozes Dora, Alex e Santa.",
  },
  {
    id: "mmproj-gemma-4-e4b",
    displayName: "Projetor Visual mmproj (Gemma 4 E4B)",
    category: "vision",
    sizeLabel: "~534 MB",
    licenseName: "Apache-2.0 / Gemma",
    rolePt: "Habilita visão offline para o modelo Gemma 4 E4B IT.",
  },
];

let seq = 0;

export const nativeDownloadCommand = signal("");
export const nativeDownloadState = signal<NativeDownloadProgressEvent>({
  itemId: "",
  phase: "idle",
  bytesDownloaded: 0,
  totalBytes: 0,
  progress01: 0,
  message: "",
});

export function startNativeDownload(itemId: string): void {
  const trimmed = itemId.trim();
  if (!trimmed) return;
  seq += 1;
  nativeDownloadState.set({
    itemId: trimmed,
    phase: "downloading",
    bytesDownloaded: 0,
    totalBytes: 0,
    progress01: 0,
    message: "Iniciando download…",
  });
  nativeDownloadCommand.set(`${seq}:download:${trimmed}`);
}

export function cancelNativeDownload(): void {
  seq += 1;
  nativeDownloadCommand.set(`${seq}:cancel:${nativeDownloadState().itemId}`);
}

export function deleteNativeModelOrPack(itemId: string): void {
  const trimmed = itemId.trim();
  if (!trimmed) return;
  seq += 1;
  nativeDownloadCommand.set(`${seq}:delete:${trimmed}`);
}

export function handleNativeDownloadProgress(ev: NativeDownloadProgressEvent): void {
  nativeDownloadState.set(ev);
  if (ev.phase === "installed" || ev.phase === "deleted") {
    // Atualiza imediatamente o inventário local de LLMs, mmproj, audição e voz!
    dispatchLocalAiControl({ action: "status" });
    dispatchLocalAudioCommand({ action: "status" });
  }
}

export function formatDownloadProgressLine(ev: NativeDownloadProgressEvent): string {
  if (ev.phase === "downloading") {
    const mb = (ev.bytesDownloaded / (1024 * 1024)).toFixed(1);
    if (ev.totalBytes > 0) {
      const tot = (ev.totalBytes / (1024 * 1024)).toFixed(1);
      const pct = Math.round(ev.progress01 * 100);
      return `Baixando: ${mb} / ${tot} MB (${pct}%)`;
    }
    return `Baixando: ${mb} MB…`;
  }
  return ev.message || "";
}

export function isMultimodalPackInstalled(
  packId: string,
  audioStatus: NixAudioNativeStatus,
  aiStatus: LocalAiEngineStatus,
): boolean {
  const hearing = (audioStatus.installedHearingModels ?? []).map((s) => s.toLowerCase());
  const voice = (audioStatus.installedVoiceModels ?? []).map((s) => s.toLowerCase());
  switch (packId) {
    case "silero-vad-v5":
      return hearing.some((h) => h.includes("silero") || h.includes("vad"));
    case "whisper-base-int8":
      return hearing.some((h) => h.includes("whisper"));
    case "sherpa-kws-nix":
      return hearing.some((h) => h.includes("kws"));
    case "piper-faber-ptbr":
      return voice.some((v) => v.includes("faber"));
    case "piper-cadu-ptbr":
      return voice.some((v) => v.includes("cadu"));
    case "kokoro-int8-multilang":
      return voice.some((v) => v.includes("kokoro"));
    case "mmproj-gemma-4-e4b":
      return Boolean(aiStatus.mmprojFile && aiStatus.mmprojFile.toLowerCase().includes("mmproj"));
    default:
      return false;
  }
}
