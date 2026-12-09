/**
 * NIX Hearing & Voice — Pipeline Conversacional 100% Offline (Galaxy S23 Ultra / ARM64)
 *
 * Princípios fundamentais:
 * - Zero envio de áudio ou imagem para servidores externos (100% on-device).
 * - Wrapper JNI nativo (`libnix_sherpa_jni.so` -> `libsherpa-onnx-c-api.so` v1.12.26) conectando
 *   Silero VAD, Sherpa KWS, Whisper INT8, Piper VITS PT-BR e Kokoro-82M INT8.
 * - Identidade vocal 100% independente dos níveis de inteligência (Baixa / Média / Alta):
 *   a troca de modelo de linguagem NUNCA altera a voz escolhida pelo usuário.
 * - Gerenciamento de RAM por descarregamento sequencial de modelos auxiliares (STT/TTS sob demanda),
 *   priorizando NPU Hexagon para LLM, CPU/DSP para áudio e GPU Adreno 740 (0% IA) para animações.
 * - Proteção anti-eco em 5 camadas + interrupção natural (barge-in) preservando o contexto.
 */

import type { NixResolvedTier } from "./nix-intelligence-router";

export type OfflineSttEngineId =
  | "sherpa-whisper-int8"
  | "whisper-cpp-arm64"
  | "sherpa-zipformer-pt";

export type OfflineTtsEngineId =
  | "kokoro-82m-ptbr"
  | "piper-vits-ptbr"
  | "android-offline-tts";

export type NixVoiceStyle = "natural" | "calmo" | "expressivo" | "direto";

export type NixVoiceQuality = "economica" | "natural";

export type NixConversationMode =
  | "text"
  | "push_to_talk"
  | "wake_word"
  | "continuous"
  | "silent";

export type NixAudioPhase =
  | "off"
  | "standby_kws"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking";

export interface OfflineSttEngineSpec {
  readonly id: OfflineSttEngineId;
  readonly label: string;
  readonly runtime: "sherpa-onnx" | "whisper.cpp";
  readonly bundledInApk: boolean;
  readonly diskMb: number;
  readonly peakRamMb: number;
  readonly ptBrQuality: "alta" | "muito-alta" | "media";
  readonly typicalLatencyMs: number;
  readonly recommendedRole: string;
  readonly modelDirRelative: string;
}

export interface OfflineTtsEngineSpec {
  readonly id: OfflineTtsEngineId;
  readonly label: string;
  readonly runtime: "sherpa-onnx" | "android-tts";
  readonly bundledInApk: boolean;
  readonly diskMb: number;
  readonly peakRamMb: number;
  readonly naturalnessScore: number;
  readonly typicalFirstAudioMs: number;
  readonly defaultVoiceId: string;
  readonly availableVoices: readonly { id: string; label: string; tone: string }[];
  readonly recommendedRole: string;
  readonly modelDirRelative: string;
}

export interface NixVoiceProfile {
  engine: OfflineTtsEngineId;
  voiceId: string;
  speed: number; // 0.70 .. 1.40
  pitch: number; // 0.75 .. 1.30
  volume: number; // 0.0 .. 1.0
  style: NixVoiceStyle;
  quality: NixVoiceQuality;
  speakResponsesAutomatically: boolean;
}

export interface NixHearingConfig {
  sttEngine: OfflineSttEngineId;
  wakeWordEnabled: boolean;
  wakeWordPhrase: string;
  vadSpeechThreshold: number; // 0.30 .. 0.90
  vadSilenceEndMs: number; // 450 .. 1500 ms
  bargeInEnabled: boolean;
  bargeInMinSpeechMs: number; // 180 .. 600 ms
  hardwareAecPreferred: boolean;
}

export interface NixPrivacyControls {
  /** Microfone bloqueado por padrão até autorização explícita do usuário. */
  micAllowed: boolean;
  /** Câmera bloqueada por padrão até autorização explícita do usuário. */
  cameraAllowed: boolean;
  /** Conversação contínua só pode ser ativada após autorização explícita. */
  continuousModeAuthorized: boolean;
  /** Nunca envia áudio, transcrições ou imagens para serviços externos. */
  offlineOnlyLocked: true;
}

export interface NixAudioNativeStatus {
  micPermission: "granted" | "denied" | "undetermined" | "unavailable";
  micActive: boolean;
  listening: boolean;
  speaking: boolean;
  phase: NixAudioPhase;
  audioLevel: number;
  aecAvailable: boolean;
  aecActive: boolean;
  nsAvailable: boolean;
  nsActive: boolean;
  ttsReady: boolean;
  ttsEngineActive: OfflineTtsEngineId;
  ttsVoiceName: string | null;
  ttsFallbackReason: string | null;
  sherpaBundled: boolean;
  jniLoaded: boolean;
  jniAbiVersion: string | null;
  sileroVadActive: boolean;
  sherpaKwsActive: boolean;
  installedHearingModels: string[];
  installedVoiceModels: string[];
  lastTranscript: string | null;
  lastError: string | null;
}

export const CONVERSATION_MODE_CATALOG: readonly {
  id: NixConversationMode;
  label: string;
  shortLabel: string;
  description: string;
  requiresMic: boolean;
  requiresContinuousAuth: boolean;
  allowsSpeechOutput: boolean;
}[] = [
  {
    id: "text",
    label: "Conversação por texto",
    shortLabel: "Texto",
    description: "Interação por digitação, microfone desligado. Pode ler respostas se você ativar.",
    requiresMic: false,
    requiresContinuousAuth: false,
    allowsSpeechOutput: true,
  },
  {
    id: "push_to_talk",
    label: "Pressionar para falar",
    shortLabel: "Falar",
    description: "Captura voz apenas sob demanda ao acionar o botão, transcreve localmente e responde.",
    requiresMic: true,
    requiresContinuousAuth: false,
    allowsSpeechOutput: true,
  },
  {
    id: "wake_word",
    label: 'Ativação pela palavra "NIX"',
    shortLabel: 'Wake "NIX"',
    description: "Escuta ultra-leve (Sherpa KWS) aguardando a palavra NIX antes de gravar sua pergunta.",
    requiresMic: true,
    requiresContinuousAuth: false,
    allowsSpeechOutput: true,
  },
  {
    id: "continuous",
    label: "Conversação contínua",
    shortLabel: "Contínuo",
    description: "Fluxo mãos-livres (ouvir → responder → falar) com proteção anti-eco e barge-in, somente quando autorizado.",
    requiresMic: true,
    requiresContinuousAuth: true,
    allowsSpeechOutput: true,
  },
  {
    id: "silent",
    label: "Modo silencioso",
    shortLabel: "Silencioso",
    description: "Microfone desligado e nenhuma resposta falada em voz alta; apenas texto e expressões visuais.",
    requiresMic: false,
    requiresContinuousAuth: false,
    allowsSpeechOutput: false,
  },
];

export const VOICE_PREVIEW_SAMPLE_PTBR =
  "Oi! Aqui é o NIX. Minha voz roda totalmente offline no aparelho, com ritmo natural e sem depender da internet.";

export const OFFLINE_STT_CATALOG: readonly OfflineSttEngineSpec[] = [
  {
    id: "sherpa-whisper-int8",
    label: "Sherpa-ONNX Whisper INT8 (PT-BR)",
    runtime: "sherpa-onnx",
    bundledInApk: true,
    diskMb: 180,
    peakRamMb: 280,
    ptBrQuality: "muito-alta",
    typicalLatencyMs: 650,
    recommendedRole: "Padrão conectado via JNI (reaproveita libsherpa-onnx-c-api.so v1.12.26 + Silero VAD + KWS)",
    modelDirRelative: "models/hearing/whisper-int8",
  },
  {
    id: "whisper-cpp-arm64",
    label: "Whisper.cpp Small/Base Q5_1 (NEON)",
    runtime: "whisper.cpp",
    bundledInApk: false,
    diskMb: 190,
    peakRamMb: 340,
    ptBrQuality: "muito-alta",
    typicalLatencyMs: 520,
    recommendedRole: "Alternativa push-to-talk de alta precisão PT-BR em CPU Kryo NEON",
    modelDirRelative: "models/hearing/whisper-cpp",
  },
  {
    id: "sherpa-zipformer-pt",
    label: "Sherpa-ONNX Streaming Zipformer",
    runtime: "sherpa-onnx",
    bundledInApk: true,
    diskMb: 95,
    peakRamMb: 140,
    ptBrQuality: "media",
    typicalLatencyMs: 180,
    recommendedRole: "Modo ultra-leve de transcrição contínua com baixíssimo consumo energético",
    modelDirRelative: "models/hearing/zipformer-pt",
  },
];

export const OFFLINE_TTS_CATALOG: readonly OfflineTtsEngineSpec[] = [
  {
    id: "piper-vits-ptbr",
    label: "Piper VITS (PT-BR)",
    runtime: "sherpa-onnx",
    bundledInApk: true,
    diskMb: 64,
    peakRamMb: 125,
    naturalnessScore: 8.1,
    typicalFirstAudioMs: 140,
    defaultVoiceId: "pt_BR-faber-medium",
    availableVoices: [
      { id: "pt_BR-faber-medium", label: "Faber (PT-BR Natural)", tone: "limpa, equilibrada e ágil" },
      { id: "pt_BR-cadu-medium", label: "Cadu (PT-BR Conversacional)", tone: "descontraída e próxima" },
      { id: "pt_BR-edresson-low", label: "Edresson (PT-BR Econômica)", tone: "ultra-leve e instantânea" },
    ],
    recommendedRole: "Voz neural PT-BR econômica e responsiva (<150 MB RAM) conectada via JNI",
    modelDirRelative: "models/voice/vits-piper-pt_BR-faber-medium",
  },
  {
    id: "kokoro-82m-ptbr",
    label: "Kokoro-82M Multi-Lang INT8 (PT-BR)",
    runtime: "sherpa-onnx",
    bundledInApk: true,
    diskMb: 330,
    peakRamMb: 480,
    naturalnessScore: 9.2,
    typicalFirstAudioMs: 420,
    defaultVoiceId: "pf_dora",
    availableVoices: [
      { id: "pf_dora", label: "Dora (PT-BR Expressiva)", tone: "calorosa, natural e expressiva" },
      { id: "pm_alex", label: "Alex (PT-BR Masculina)", tone: "clara, firme e natural" },
      { id: "pm_santa", label: "Santa (PT-BR Grave)", tone: "profunda e calma" },
    ],
    recommendedRole: "Voz neural expressiva (StyleTTS2) conectada via JNI para máxima naturalidade",
    modelDirRelative: "models/voice/kokoro-int8-multi-lang",
  },
  {
    id: "android-offline-tts",
    label: "Android Offline TTS (Sistema Local)",
    runtime: "android-tts",
    bundledInApk: true,
    diskMb: 0,
    peakRamMb: 45,
    naturalnessScore: 6.8,
    typicalFirstAudioMs: 110,
    defaultVoiceId: "pt-BR-offline",
    availableVoices: [
      { id: "pt-BR-offline", label: "Voz Local PT-BR (Sistema)", tone: "sem download adicional, 100% offline" },
    ],
    recommendedRole: "Motor local imediato sem necessidade de pacotes neurais adicionais",
    modelDirRelative: "",
  },
];

export const DEFAULT_VOICE_PROFILE: NixVoiceProfile = {
  engine: "piper-vits-ptbr",
  voiceId: "pt_BR-faber-medium",
  speed: 1.02,
  pitch: 1.0,
  volume: 0.92,
  style: "natural",
  quality: "natural",
  speakResponsesAutomatically: false,
};

export const DEFAULT_HEARING_CONFIG: NixHearingConfig = {
  sttEngine: "sherpa-whisper-int8",
  wakeWordEnabled: false,
  wakeWordPhrase: "nix",
  vadSpeechThreshold: 0.52,
  vadSilenceEndMs: 750,
  bargeInEnabled: true,
  bargeInMinSpeechMs: 280,
  hardwareAecPreferred: true,
};

export const DEFAULT_PRIVACY_CONTROLS: NixPrivacyControls = {
  micAllowed: false,
  cameraAllowed: false,
  continuousModeAuthorized: false,
  offlineOnlyLocked: true,
};

export function clampVoiceProfile(patch: Partial<NixVoiceProfile>, base: NixVoiceProfile = DEFAULT_VOICE_PROFILE): NixVoiceProfile {
  const merged = { ...base, ...patch };
  const engineSpec = OFFLINE_TTS_CATALOG.find((e) => e.id === merged.engine) ?? OFFLINE_TTS_CATALOG[0];
  const validVoice = engineSpec.availableVoices.some((v) => v.id === merged.voiceId)
    ? merged.voiceId
    : engineSpec.defaultVoiceId;
  return {
    engine: engineSpec.id,
    voiceId: validVoice,
    speed: Math.round(Math.max(0.7, Math.min(1.4, merged.speed)) * 100) / 100,
    pitch: Math.round(Math.max(0.75, Math.min(1.3, merged.pitch)) * 100) / 100,
    volume: Math.round(Math.max(0.0, Math.min(1.0, merged.volume)) * 100) / 100,
    style: merged.style,
    quality: merged.quality === "economica" ? "economica" : "natural",
    speakResponsesAutomatically: Boolean(merged.speakResponsesAutomatically),
  };
}

export function sanitizeWakeWordPhrase(phrase: string): string {
  const cleaned = phrase
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 28) : "nix";
}

export function canActivateConversationMode(
  mode: NixConversationMode,
  privacy: NixPrivacyControls,
): { allowed: boolean; reason: string | null } {
  if (mode === "text" || mode === "silent") return { allowed: true, reason: null };
  if (!privacy.micAllowed) {
    return {
      allowed: false,
      reason: "Libere o microfone nos controles de privacidade antes de ativar este modo de voz.",
    };
  }
  if (mode === "continuous" && !privacy.continuousModeAuthorized) {
    return {
      allowed: false,
      reason: "A conversação contínua exige autorização explícita nas configurações de Voz do NIX.",
    };
  }
  return { allowed: true, reason: null };
}

export function shouldSpeakResponseInMode(mode: NixConversationMode, voice: NixVoiceProfile): boolean {
  if (mode === "silent") return false;
  if (mode === "push_to_talk" || mode === "wake_word" || mode === "continuous") return true;
  return voice.speakResponsesAutomatically;
}

// ---------------------------------------------------------------------------
// 1. Naturalidade & Streaming Sentence Chunker (LLM SSE -> fala PT-BR natural)
// ---------------------------------------------------------------------------

const PT_BR_ABBREVIATIONS = /(?:^|\s)(?:dr|dra|sr|sra|prof|profa|etc|ex|obs|tel|av|r|n|pag|cap|vs|min|seg|hrs?)\.$/i;

export interface PreparedSpeechSegment {
  text: string;
  pauseAfterMs: number;
  prosody: "neutral" | "question" | "expressive" | "calm";
}

/**
 * Remove código, símbolos Markdown, URLs, JSON de ferramentas e raciocínio interno,
 * deixando apenas fala natural em português brasileiro pronta para síntese vocal.
 */
export function cleanTextForSpeech(raw: string): string {
  return raw
    // Metadados expressivos internos do NIX Organic Personality Engine (nunca ler em voz alta)
    .replace(/\[\[\s*nix_expr\s*:[^\]]*\]\]/gi, " ")
    .replace(/<\s*nix_expr\b[^>]*\/?\s*>/gi, " ")
    .replace(/\[\s*EXPRESS[AÃ]O\s*:[^\]]*\]/gi, " ")
    // Blocos de raciocínio interno (<think>, <|thought|>, [thought])
    .replace(/<think>[\s\S]*?<\/think>/gi, " ")
    .replace(/<\|thought\|>[\s\S]*?<thought\|>/gi, " ")
    .replace(/\[thought\][\s\S]*?\[\/thought\]/gi, " ")
    // Blocos de código cercados (```...```) — nunca ler código em voz alta
    .replace(/```[\s\S]*?```/g, " ")
    // Blocos JSON de tool-calling / objetos estruturados ({ "tool": ... }, { "action": ... })
    .replace(/\{\s*"(?:tool|action|function|arguments|parameters|command|name|type|reaction|response_expression)"[\s\S]*?\}/gi, " ")
    .replace(/\[\s*\{\s*"[^"]+"\s*:[\s\S]*?\}\s*\]/g, " ")
    // Links markdown [texto](url) -> mantém apenas o texto legível
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|file:\/\/)[^)]+\)/gi, "$1")
    // URLs soltas
    .replace(/\bhttps?:\/\/\S+/gi, " ")
    // Código inline (`identificador`) -> remove crases e ignora caminhos técnicos longos
    .replace(/`([^`]+)`/g, (_m, inner: string) =>
      /[\\/{}=]/.test(inner) && inner.length > 18 ? " " : inner,
    )
    // Risadas escritas longas ("KKKKKKK!", "rsrsrsrs", "hahahahaha") — evita o sintetizador soletrar "ká ká ká"
    .replace(/(?:^|\s)[kK]{3,}[!?.…,]*(?=\s|$)/g, " ")
    .replace(/(?:^|\s)(?:rs){2,}[!?.…,]*(?=\s|$)/gi, " ")
    .replace(/(?:^|\s)(?:ha){3,}h*[!?.…,]*(?=\s|$)/gi, " haha, ")
    .replace(/(?:^|\s)(?:he){3,}h*[!?.…,]*(?=\s|$)/gi, " hehe, ")
    // Remove sequências de emojis (sintetizadores offline locais leem ou travam em blocos de emoji)
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]+/gu, " ")
    // Símbolos Markdown (negrito, itálico, títulos, citações, listas, tabelas)
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/^\s*\|.*\|\s*$/gm, " ")
    .replace(/^\s*[#>\-*•+]+\s+/gm, "")
    .replace(/[*_`~#<>|]/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/^[,;:]+\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Prepara uma frase limpa com pausa natural e dica de prosódia conforme o sentido. */
export function prepareSpeechSegment(raw: string): PreparedSpeechSegment | null {
  const text = cleanTextForSpeech(raw);
  if (!text) return null;
  if (text.endsWith("?")) {
    return { text, pauseAfterMs: 220, prosody: "question" };
  }
  if (text.endsWith("!")) {
    return { text, pauseAfterMs: 210, prosody: "expressive" };
  }
  if (text.endsWith("…") || text.endsWith("...")) {
    return { text, pauseAfterMs: 290, prosody: "calm" };
  }
  if (text.endsWith(".")) {
    return { text, pauseAfterMs: 180, prosody: "neutral" };
  }
  return { text, pauseAfterMs: 105, prosody: "neutral" };
}

export class StreamingSentenceBuffer {
  private buffer = "";
  private readonly minClauseChars: number;
  private readonly maxClauseChars: number;

  constructor(options?: { minClauseChars?: number; maxClauseChars?: number }) {
    this.minClauseChars = options?.minClauseChars ?? 22;
    this.maxClauseChars = options?.maxClauseChars ?? 160;
  }

  push(delta: string): string[] {
    if (!delta) return [];
    this.buffer += delta;
    return this.extractReady(false);
  }

  flush(): string[] {
    const ready = this.extractReady(true);
    const tail = cleanTextForSpeech(this.buffer);
    this.buffer = "";
    if (tail) ready.push(tail);
    return ready;
  }

  reset(): void {
    this.buffer = "";
  }

  private extractReady(forceEnd: boolean): string[] {
    const out: string[] = [];
    while (this.buffer.length > 0) {
      const paraIdx = this.buffer.indexOf("\n\n");
      if (paraIdx >= 0) {
        const candidate = cleanTextForSpeech(this.buffer.slice(0, paraIdx));
        this.buffer = this.buffer.slice(paraIdx + 2);
        if (candidate) out.push(candidate);
        continue;
      }

      const strongMatch = this.findStrongBoundary(forceEnd);
      if (strongMatch > 0) {
        const candidate = cleanTextForSpeech(this.buffer.slice(0, strongMatch));
        this.buffer = this.buffer.slice(strongMatch).replace(/^\s+/, "");
        if (candidate) out.push(candidate);
        continue;
      }

      if (this.buffer.length >= this.maxClauseChars) {
        const softIdx = this.findSoftBoundary();
        if (softIdx > 0) {
          const candidate = cleanTextForSpeech(this.buffer.slice(0, softIdx));
          this.buffer = this.buffer.slice(softIdx).replace(/^\s+/, "");
          if (candidate) out.push(candidate);
          continue;
        }
      }
      break;
    }
    return out;
  }

  private findStrongBoundary(forceEnd: boolean): number {
    for (let i = 0; i < this.buffer.length; i++) {
      const ch = this.buffer[i];
      if (ch !== "." && ch !== "!" && ch !== "?" && ch !== "…") continue;
      if (ch === "." && i > 0 && i + 1 < this.buffer.length && /\d/.test(this.buffer[i - 1]) && /\d/.test(this.buffer[i + 1])) {
        continue;
      }
      const nextCh = i + 1 < this.buffer.length ? this.buffer[i + 1] : "";
      const hasSeparator = nextCh === " " || nextCh === "\n" || nextCh === "\r" || nextCh === "\t" || (forceEnd && nextCh === "");
      if (!hasSeparator) continue;

      const slice = this.buffer.slice(0, i + 1).trim();
      if (slice.length < this.minClauseChars && !forceEnd && ch === ".") continue;
      if (ch === "." && PT_BR_ABBREVIATIONS.test(slice)) continue;
      return i + 1;
    }
    return -1;
  }

  private findSoftBoundary(): number {
    const window = this.buffer.slice(0, this.maxClauseChars);
    for (let i = window.length - 1; i >= this.minClauseChars; i--) {
      const ch = window[i];
      if ((ch === ";" || ch === ":" || ch === "," || ch === "—") && (i + 1 >= window.length || window[i + 1] === " ")) {
        return i + 1;
      }
    }
    const lastSpace = window.lastIndexOf(" ");
    return lastSpace >= this.minClauseChars ? lastSpace + 1 : -1;
  }
}

// ---------------------------------------------------------------------------
// 2. Proteção Anti-Eco e Interrupção Natural (Barge-In)
// ---------------------------------------------------------------------------

export interface EchoGuardConfig {
  postSpeechGuardMs: number;
  bargeInVadThreshold: number;
  bargeInMinRms: number;
  bargeInMinDurationMs: number;
  transcriptEchoSimilarityThreshold: number;
  recentUtteranceWindowMs: number;
}

export const DEFAULT_ECHO_GUARD_CONFIG: EchoGuardConfig = {
  postSpeechGuardMs: 450,
  bargeInVadThreshold: 0.78,
  bargeInMinRms: 0.24,
  bargeInMinDurationMs: 280,
  transcriptEchoSimilarityThreshold: 0.62,
  recentUtteranceWindowMs: 3500,
};

export interface FrameEvaluation {
  action: "ignore_echo" | "trigger_barge_in" | "accept_speech" | "silence";
  reason: string;
}

export interface TranscriptEvaluation {
  accepted: boolean;
  reason: string;
  echoSimilarity: number;
}

export class NixAudioEchoGuard {
  private readonly cfg: EchoGuardConfig;
  private speaking = false;
  private lastSpeechEndedAtMs = -10_000;
  private bargeInStartedAtMs: number | null = null;
  private recentSpoken: Array<{ text: string; tokens: Set<string>; atMs: number }> = [];

  constructor(config?: Partial<EchoGuardConfig>) {
    this.cfg = { ...DEFAULT_ECHO_GUARD_CONFIG, ...config };
  }

  onTtsStarted(spokenText: string, nowMs: number): void {
    this.speaking = true;
    this.bargeInStartedAtMs = null;
    this.recordUtterance(spokenText, nowMs);
  }

  onTtsEnded(nowMs: number): void {
    this.speaking = false;
    this.lastSpeechEndedAtMs = nowMs;
    this.bargeInStartedAtMs = null;
  }

  onBargeInAcknowledged(nowMs: number): void {
    this.speaking = false;
    this.lastSpeechEndedAtMs = nowMs - this.cfg.postSpeechGuardMs - 1;
    this.bargeInStartedAtMs = null;
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  evaluateAudioFrame(params: {
    nowMs: number;
    vadProbability: number;
    micRms: number;
    hardwareAecActive: boolean;
    normalVadThreshold?: number;
  }): FrameEvaluation {
    const normalThreshold = params.normalVadThreshold ?? 0.52;

    if (this.speaking) {
      const requiredVad = params.hardwareAecActive
        ? this.cfg.bargeInVadThreshold
        : Math.min(0.92, this.cfg.bargeInVadThreshold + 0.08);
      const requiredRms = params.hardwareAecActive
        ? this.cfg.bargeInMinRms
        : Math.min(0.55, this.cfg.bargeInMinRms + 0.12);

      if (params.vadProbability >= requiredVad && params.micRms >= requiredRms) {
        if (this.bargeInStartedAtMs === null) {
          this.bargeInStartedAtMs = params.nowMs;
        }
        const elapsed = params.nowMs - this.bargeInStartedAtMs;
        if (elapsed >= this.cfg.bargeInMinDurationMs) {
          return {
            action: "trigger_barge_in",
            reason: `Interrupção humana confirmada (${elapsed} ms, VAD ${params.vadProbability.toFixed(2)}).`,
          };
        }
        return {
          action: "ignore_echo",
          reason: `Validando possível interrupção (${elapsed}/${this.cfg.bargeInMinDurationMs} ms).`,
        };
      }
      this.bargeInStartedAtMs = null;
      return {
        action: "ignore_echo",
        reason: "NIX falando: sinal abaixo do limiar de barge-in tratado como eco.",
      };
    }

    const sinceEnd = params.nowMs - this.lastSpeechEndedAtMs;
    if (sinceEnd >= 0 && sinceEnd < this.cfg.postSpeechGuardMs) {
      return {
        action: "ignore_echo",
        reason: `Janela de decaimento acústico pós-fala (${sinceEnd}/${this.cfg.postSpeechGuardMs} ms).`,
      };
    }

    if (params.vadProbability >= normalThreshold) {
      return { action: "accept_speech", reason: "Voz humana detectada pelo VAD local." };
    }
    return { action: "silence", reason: "Silêncio ou ruído de fundo." };
  }

  evaluateTranscript(transcript: string, nowMs: number): TranscriptEvaluation {
    const cleaned = transcript.trim();
    if (!cleaned) {
      return { accepted: false, reason: "Transcrição vazia.", echoSimilarity: 0 };
    }
    const candidateTokens = tokenizeNormalized(cleaned);
    if (candidateTokens.size === 0) {
      return { accepted: false, reason: "Transcrição sem palavras válidas.", echoSimilarity: 0 };
    }

    this.pruneOldUtterances(nowMs);
    let maxSim = 0;

    for (const utt of this.recentSpoken) {
      if (utt.tokens.size === 0) continue;
      let intersection = 0;
      for (const tok of candidateTokens) {
        if (utt.tokens.has(tok)) intersection++;
      }
      const containment = intersection / candidateTokens.size;
      const union = new Set([...candidateTokens, ...utt.tokens]).size;
      const jaccard = union > 0 ? intersection / union : 0;
      const score = Math.max(jaccard, candidateTokens.size >= 2 ? containment * 0.92 : containment * 0.75);
      if (score > maxSim) maxSim = score;
    }

    if (maxSim >= this.cfg.transcriptEchoSimilarityThreshold) {
      return {
        accepted: false,
        reason: `Auto-eco descartado (similaridade ${(maxSim * 100).toFixed(0)}% com fala recente do NIX).`,
        echoSimilarity: maxSim,
      };
    }

    return {
      accepted: true,
      reason: "Transcrição validada como fala externa do usuário.",
      echoSimilarity: maxSim,
    };
  }

  private recordUtterance(text: string, nowMs: number): void {
    const tokens = tokenizeNormalized(text);
    if (tokens.size === 0) return;
    this.recentSpoken.push({ text, tokens, atMs: nowMs });
    if (this.recentSpoken.length > 8) this.recentSpoken.shift();
    this.pruneOldUtterances(nowMs);
  }

  private pruneOldUtterances(nowMs: number): void {
    this.recentSpoken = this.recentSpoken.filter((u) => nowMs - u.atMs <= this.cfg.recentUtteranceWindowMs);
  }
}

function tokenizeNormalized(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  return new Set(words);
}

// ---------------------------------------------------------------------------
// 3. Orquestrador de Recursos (NPU=LLM, CPU/DSP=Áudio, GPU=Animações)
//    PRESERVA SEMPRE A IDENTIDADE VOCAL DO USUÁRIO AO TROCAR DE NÍVEL!
// ---------------------------------------------------------------------------

export interface MultimodalBudgetInput {
  activeTier: NixResolvedTier;
  activeModel: string | null;
  ramAvailMb: number | null;
  visionActive: boolean;
  preferredTts: OfflineTtsEngineId;
  preferredStt: OfflineSttEngineId;
  micAllowed: boolean;
  wakeWordEnabled: boolean;
  cameraAllowed: boolean;
}

export interface MultimodalMemoryPlan {
  executionMode: "sequential_strict" | "warm_audio_coexistent";
  /** Sempre preserva o motor TTS escolhido pelo usuário (nunca troca identidade vocal ao mudar de nível). */
  selectedTtsEngine: OfflineTtsEngineId;
  /** Garante contratualmente que a identidade vocal escolhida não foi alterada pelo roteador de LLM. */
  voiceIdentityPreserved: true;
  selectedSttEngine: OfflineSttEngineId;
  unloadSttImmediately: boolean;
  unloadTtsWhenIdle: boolean;
  shouldUnloadAuxiliaryUnderPressure: boolean;
  allowStandbyKws: boolean;
  estimatedAudioOverheadMb: number;
  hardwareSplit: {
    llm: "Hexagon HTP0 NPU (--no-host)";
    visionEncoder: "CPU Kryo (-mmdev none, sob demanda)" | "desligado";
    hearingVadKws: "CPU Kryo A510 + DSP AEC (~30 MB)" | "desligado";
    hearingStt: "CPU Kryo (sob demanda)" | "desligado";
    voiceTts: "CPU Kryo (stream por frase)";
    animationsUi: "GPU Adreno 740 (0% carga de IA)";
  };
  notice: string;
}

export function planMultimodalMemoryBudget(input: MultimodalBudgetInput): MultimodalMemoryPlan {
  const modelLower = (input.activeModel ?? "").toLowerCase();
  const isHeavyLlm =
    input.activeTier === "alta" ||
    modelLower.includes("gemma-4") ||
    modelLower.includes("gemma4") ||
    modelLower.includes("8b");

  const ramAvail = input.ramAvailMb ?? (isHeavyLlm ? 1850 : 4800);
  const tightRam = isHeavyLlm || ramAvail < 3200;
  const criticalPressure = ramAvail < 1200;

  // Regra de ouro: NUNCA alterar a identidade vocal do usuário ao trocar de nível (Baixa/Média/Alta)!
  // A pressão de RAM é gerenciada descarregando modelos auxiliares (STT imediatamente após transcrever
  // e TTS após o fim da fala), sem substituir a voz do NIX.
  const selectedTts: OfflineTtsEngineId = input.preferredTts;
  const selectedStt: OfflineSttEngineId =
    criticalPressure ? "sherpa-zipformer-pt" : input.preferredStt;

  const allowStandbyKws = input.micAllowed && input.wakeWordEnabled && ramAvail >= 900;
  const unloadSttImmediately = tightRam || input.visionActive;
  const unloadTtsWhenIdle = tightRam || selectedTts === "kokoro-82m-ptbr";

  const standbyMb = allowStandbyKws ? 30 : 0;
  const ttsSpec = OFFLINE_TTS_CATALOG.find((e) => e.id === selectedTts) ?? OFFLINE_TTS_CATALOG[0];
  const sttSpec = OFFLINE_STT_CATALOG.find((e) => e.id === selectedStt) ?? OFFLINE_STT_CATALOG[0];

  const peakAudioMb = unloadSttImmediately
    ? standbyMb + Math.max(input.micAllowed ? sttSpec.peakRamMb : 0, ttsSpec.peakRamMb)
    : standbyMb + (input.micAllowed ? sttSpec.peakRamMb : 0) + ttsSpec.peakRamMb;

  const notice = tightRam
    ? `Voz preservada (${ttsSpec.label}). Modo sequencial sob demanda (${isHeavyLlm ? "LLM pesado na NPU" : `RAM livre ~${ramAvail} MB`}): STT e TTS auxiliares são descarregados quando ociosos.`
    : `Voz preservada (${ttsSpec.label}). RAM folgada (~${ramAvail} MB): NPU=LLM, CPU/DSP=Áudio, GPU Adreno 740 100% livre para animações.`;

  return {
    executionMode: unloadSttImmediately ? "sequential_strict" : "warm_audio_coexistent",
    selectedTtsEngine: selectedTts,
    voiceIdentityPreserved: true,
    selectedSttEngine: selectedStt,
    unloadSttImmediately,
    unloadTtsWhenIdle,
    shouldUnloadAuxiliaryUnderPressure: criticalPressure,
    allowStandbyKws,
    estimatedAudioOverheadMb: peakAudioMb,
    hardwareSplit: {
      llm: "Hexagon HTP0 NPU (--no-host)",
      visionEncoder: input.cameraAllowed || input.visionActive ? "CPU Kryo (-mmdev none, sob demanda)" : "desligado",
      hearingVadKws: allowStandbyKws ? "CPU Kryo A510 + DSP AEC (~30 MB)" : "desligado",
      hearingStt: input.micAllowed ? "CPU Kryo (sob demanda)" : "desligado",
      voiceTts: "CPU Kryo (stream por frase)",
      animationsUi: "GPU Adreno 740 (0% carga de IA)",
    },
    notice,
  };
}
