/**
 * NIX Hearing & Voice — Arquitetura Preparatória 100% Offline (Galaxy S23 Ultra / ARM64)
 *
 * Princípios fundamentais:
 * - Zero envio de áudio ou imagem para servidores externos (100% on-device).
 * - Reaproveita o runtime nativo `libsherpa-onnx-c-api.so` (v1.12.26) + `libonnxruntime.so`
 *   já empacotados e alinhados em 16 KB no APK, evitando duplicar runtimes pesados (ex.: TFLite).
 * - Coexistência segura em RAM com `Gemma 4 E4B` (~5.5 GiB) no S23 Ultra (12 GB RAM física):
 *   execução sequencial, descarregamento sob demanda e escolha automática entre Piper VITS (~120 MB)
 *   e Kokoro-82M INT8 (~450 MB) conforme `MemAvailable` e nível de inteligência ativo.
 * - GPU Adreno 740 mantida em 0% para áudio/visão/LLM, 100% reservada às animações do NIX.
 * - Proteção anti-eco em 5 camadas (AEC de hardware + janela pós-fala + escalonamento de barge-in
 *   + filtro lexical de auto-eco + kill switches de privacidade desligados por padrão).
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
  readonly naturalnessScore: number; // 0-10 estimativa técnica de naturalidade PT-BR
  readonly typicalFirstAudioMs: number;
  readonly defaultVoiceId: string;
  readonly availableVoices: readonly { id: string; label: string; tone: string }[];
  readonly recommendedRole: string;
  readonly modelDirRelative: string;
}

export interface NixVoiceProfile {
  engine: OfflineTtsEngineId;
  voiceId: string;
  speed: number; // 0.70 .. 1.40 (1.0 = padrão natural)
  pitch: number; // 0.75 .. 1.30 (1.0 = neutro)
  volume: number; // 0.0 .. 1.0
  style: NixVoiceStyle;
  speakResponsesAutomatically: boolean;
}

export interface NixHearingConfig {
  sttEngine: OfflineSttEngineId;
  wakeWordEnabled: boolean;
  wakeWordPhrase: string;
  vadSpeechThreshold: number; // 0.30 .. 0.90 (padrão 0.52)
  vadSilenceEndMs: number; // 450 .. 1500 ms (padrão 750 ms)
  bargeInEnabled: boolean;
  bargeInMinSpeechMs: number; // 180 .. 600 ms (padrão 280 ms)
  hardwareAecPreferred: boolean;
}

export interface NixPrivacyControls {
  /** Microfone bloqueado por padrão até autorização explícita do usuário. */
  micAllowed: boolean;
  /** Câmera bloqueada por padrão até autorização explícita do usuário. */
  cameraAllowed: boolean;
  /** Nunca envia áudio, transcrições ou imagens para serviços externos. */
  offlineOnlyLocked: true;
}

export interface NixAudioNativeStatus {
  micPermission: "granted" | "denied" | "undetermined" | "unavailable";
  micActive: boolean;
  listening: boolean;
  speaking: boolean;
  phase: NixAudioPhase;
  audioLevel: number; // 0..1 para sincronização suave com olhos/rosto
  aecAvailable: boolean;
  aecActive: boolean;
  nsAvailable: boolean;
  nsActive: boolean;
  ttsReady: boolean;
  ttsEngineActive: OfflineTtsEngineId;
  ttsVoiceName: string | null;
  sherpaBundled: boolean;
  installedHearingModels: string[];
  installedVoiceModels: string[];
  lastTranscript: string | null;
  lastError: string | null;
}

/** Catálogo técnico avaliado de motores STT offline para PT-BR em ARM64 Android. */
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
    recommendedRole: "Padrão recomendado (reaproveita libsherpa-onnx-c-api.so v1.12.26 + Silero VAD + KWS)",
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
    recommendedRole: "Alternativa push-to-talk de altíssima precisão PT-BR em CPU Kryo NEON",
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

/** Catálogo técnico avaliado de motores TTS offline para PT-BR em ARM64 Android. */
export const OFFLINE_TTS_CATALOG: readonly OfflineTtsEngineSpec[] = [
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
      { id: "pf_dora", label: "Dora (PT-BR Expressiva)", tone: "calorosa e natural" },
      { id: "pm_alex", label: "Alex (PT-BR Masculina)", tone: "clara e equilibrada" },
      { id: "pm_santa", label: "Santa (PT-BR Grave)", tone: "profunda e calma" },
    ],
    recommendedRole: "Voz principal expressiva quando MemAvailable >= 3.2 GiB (Baixa/Média ou modo dedicado)",
    modelDirRelative: "models/voice/kokoro-int8-multi-lang",
  },
  {
    id: "piper-vits-ptbr",
    label: "Piper VITS (PT-BR)",
    runtime: "sherpa-onnx",
    bundledInApk: true,
    diskMb: 64,
    peakRamMb: 125,
    naturalnessScore: 7.9,
    typicalFirstAudioMs: 140,
    defaultVoiceId: "pt_BR-faber-medium",
    availableVoices: [
      { id: "pt_BR-faber-medium", label: "Faber (PT-BR Medium)", tone: "limpa e natural" },
      { id: "pt_BR-cadu-medium", label: "Cadu (PT-BR Medium)", tone: "ágil e conversacional" },
      { id: "pt_BR-edresson-low", label: "Edresson (PT-BR Ultra-leve)", tone: "baixíssima latência" },
    ],
    recommendedRole: "Voz ultra-eficiente (<150 MB RAM) ideal para coexistir com Gemma 4 E4B residente",
    modelDirRelative: "models/voice/vits-piper-pt_BR",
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
      { id: "pt-BR-offline", label: "Voz Local PT-BR (Offline)", tone: "sem download adicional" },
    ],
    recommendedRole: "Fallback local imediato sem download de pacotes neurais (filtra vozes de rede)",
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
  offlineOnlyLocked: true,
};

export function clampVoiceProfile(patch: Partial<NixVoiceProfile>, base: NixVoiceProfile = DEFAULT_VOICE_PROFILE): NixVoiceProfile {
  const merged = { ...base, ...patch };
  return {
    engine: merged.engine,
    voiceId: merged.voiceId.trim() || base.voiceId,
    speed: Math.round(Math.max(0.7, Math.min(1.4, merged.speed)) * 100) / 100,
    pitch: Math.round(Math.max(0.75, Math.min(1.3, merged.pitch)) * 100) / 100,
    volume: Math.round(Math.max(0.0, Math.min(1.0, merged.volume)) * 100) / 100,
    style: merged.style,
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

// ---------------------------------------------------------------------------
// 1. Streaming Sentence Chunker (LLM SSE -> frases naturais PT-BR para TTS)
// ---------------------------------------------------------------------------

const PT_BR_ABBREVIATIONS = /(?:^|\s)(?:dr|dra|sr|sra|prof|profa|etc|ex|obs|tel|av|r|n|pag|cap|vs|min|seg|hrs?)\.$/i;

/**
 * Acumula deltas de tokens do LLM em streaming e emite cláusulas/frases prontas
 * para síntese de voz (TTS) com mínima latência (TTFA), evitando cortar abreviações
 * comuns do português brasileiro ou gerar fragmentos curtos artificiais.
 */
export class StreamingSentenceBuffer {
  private buffer = "";
  private readonly minClauseChars: number;
  private readonly maxClauseChars: number;

  constructor(options?: { minClauseChars?: number; maxClauseChars?: number }) {
    this.minClauseChars = options?.minClauseChars ?? 22;
    this.maxClauseChars = options?.maxClauseChars ?? 160;
  }

  /** Alimenta um novo fragmento de texto e retorna zero ou mais frases prontas para falar. */
  push(delta: string): string[] {
    if (!delta) return [];
    this.buffer += delta;
    return this.extractReady(false);
  }

  /** Esvazia qualquer texto restante ao término do stream do LLM. */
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
      // 1. Quebra de parágrafo dupla
      const paraIdx = this.buffer.indexOf("\n\n");
      if (paraIdx >= 0) {
        const candidate = cleanTextForSpeech(this.buffer.slice(0, paraIdx));
        this.buffer = this.buffer.slice(paraIdx + 2);
        if (candidate) out.push(candidate);
        continue;
      }

      // 2. Pontuação forte de fim de frase (. ! ? …) seguida de espaço/quebra ou fim forçado
      const strongMatch = this.findStrongBoundary(forceEnd);
      if (strongMatch > 0) {
        const candidate = cleanTextForSpeech(this.buffer.slice(0, strongMatch));
        this.buffer = this.buffer.slice(strongMatch).replace(/^\s+/, "");
        if (candidate) out.push(candidate);
        continue;
      }

      // 3. Frase muito longa sem ponto final: quebra em vírgula, ponto-e-vírgula ou dois-pontos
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
      // Números decimais (ex.: 3.14 ou 1.18) não encerram frase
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

/** Remove marcações markdown/blocos internos para leitura natural em PT-BR. */
export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, " ")
    .replace(/<\|thought\|>[\s\S]*?<thought\|>/gi, " ")
    .replace(/```[\s\S]*?```/g, " código omitido ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^[#>\-*•]+\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------------------------------------------------------------------------
// 2. Proteção Anti-Eco e Detecção de Interrupção Natural (Barge-In)
// ---------------------------------------------------------------------------

export interface EchoGuardConfig {
  /** Janela pós-TTS (ms) onde a reverberação do ambiente ainda pode retornar ao microfone. */
  postSpeechGuardMs: number;
  /** Limiar VAD elevado durante fala do NIX para diferenciar voz humana real de eco. */
  bargeInVadThreshold: number;
  /** RMS mínimo (0..1) acima do piso acústico para acionar interrupção durante fala do NIX. */
  bargeInMinRms: number;
  /** Duração contínua mínima de fala humana (ms) para confirmar barge-in e não um ruído/eco curto. */
  bargeInMinDurationMs: number;
  /** Similaridade lexical (Jaccard 0..1) acima da qual uma transcrição é descartada como auto-eco. */
  transcriptEchoSimilarityThreshold: number;
  /** Janela de memória das últimas falas do NIX para comparação anti-eco (ms). */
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

/**
 * Guardião determinístico anti-eco e anti-autoacionamento:
 * - Impede que o NIX escute a própria voz sintetizada como novo comando.
 * - Permite que o usuário interrompa o NIX naturalmente (barge-in) quando falar de forma sustentada.
 */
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

  /** Avalia um frame de áudio/VAD vindo do microfone local. */
  evaluateAudioFrame(params: {
    nowMs: number;
    vadProbability: number;
    micRms: number;
    hardwareAecActive: boolean;
    normalVadThreshold?: number;
  }): FrameEvaluation {
    const normalThreshold = params.normalVadThreshold ?? 0.52;

    if (this.speaking) {
      // Se AEC de hardware está ativo, permite barge-in um pouco mais responsivo; sem AEC, exige margem maior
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
        reason: "NIX falando: sinal abaixo do limiar de barge-in tratado como eco do alto-falante.",
      };
    }

    // Janela pós-fala (reverberação do ambiente)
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

  /** Filtro lexical de segurança: rejeita transcrições que correspondam à própria fala recente do NIX. */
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
      // Cobertura do candidato (pega casos em que o microfone captou só um trecho do que o NIX disse)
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
// 3. Orquestrador de Memória e Hardware (LLM + Visão + Audição + Voz no S23 Ultra)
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
  /** Execução sequencial estrita: nunca mantém STT + TTS pesado + Visão + Gemma 4 simultâneos. */
  executionMode: "sequential_strict" | "warm_audio_coexistent";
  /** Motor TTS selecionado com segurança para a RAM disponível atual. */
  selectedTtsEngine: OfflineTtsEngineId;
  /** Motor STT selecionado para captura sob demanda. */
  selectedSttEngine: OfflineSttEngineId;
  /** Se o STT deve ser descarregado imediatamente após transcrever cada turno. */
  unloadSttImmediately: boolean;
  /** Se o TTS deve ser descarregado após o período de inatividade da fala. */
  unloadTtsWhenIdle: boolean;
  /** Se Silero VAD + KWS ultra-leves (~30 MB) podem ficar em standby na CPU efficiency (A510). */
  allowStandbyKws: boolean;
  /** Orçamento estimado em MB (sem contar o LLM residente). */
  estimatedAudioOverheadMb: number;
  /** Distribuição garantida de aceleradores. */
  hardwareSplit: {
    llm: "Hexagon HTP0 NPU (--no-host)";
    visionEncoder: "CPU Kryo (-mmdev none, sob demanda)" | "desligado";
    hearingVadKws: "CPU Kryo A510 (~30 MB)" | "desligado";
    hearingStt: "CPU Kryo (sob demanda)" | "desligado";
    voiceTts: "CPU Kryo (stream por frase)";
    animationsUi: "GPU Adreno 740 (0% carga de IA)";
  };
  notice: string;
}

/**
 * Calcula o plano seguro de alocação de RAM e hardware no S23 Ultra (12 GB físicos + RAM Plus),
 * garantindo coexistência estável com Gemma 4 E4B (~5.5 GiB) e preservando GPU Adreno 740 livre.
 */
export function planMultimodalMemoryBudget(input: MultimodalBudgetInput): MultimodalMemoryPlan {
  const modelLower = (input.activeModel ?? "").toLowerCase();
  const isHeavyLlm =
    input.activeTier === "alta" ||
    modelLower.includes("gemma-4") ||
    modelLower.includes("gemma4") ||
    modelLower.includes("8b");

  const ramAvail = input.ramAvailMb ?? (isHeavyLlm ? 1850 : 4800);
  const tightRam = isHeavyLlm || ramAvail < 3200;

  // Em RAM apertada (ex.: Gemma 4 E4B residente), nunca promove Kokoro-82M (~480 MB) em paralelo com visão+STT;
  // prefere Piper VITS (~125 MB) ou Android Offline TTS (~45 MB), mantendo o LLM 100% residente sem swap!
  let selectedTts: OfflineTtsEngineId = input.preferredTts;
  if (tightRam && selectedTts === "kokoro-82m-ptbr") {
    selectedTts = ramAvail < 1200 ? "android-offline-tts" : "piper-vits-ptbr";
  }

  // STT: em RAM apertada, prefere Sherpa Whisper INT8 ou Zipformer com descarregamento imediato após o turno
  const selectedStt: OfflineSttEngineId =
    ramAvail < 1100 ? "sherpa-zipformer-pt" : input.preferredStt;

  const allowStandbyKws = input.micAllowed && input.wakeWordEnabled && ramAvail >= 900;
  const unloadSttImmediately = tightRam || input.visionActive;
  const unloadTtsWhenIdle = tightRam || selectedTts === "kokoro-82m-ptbr";

  const standbyMb = allowStandbyKws ? 30 : 0;
  const ttsSpec = OFFLINE_TTS_CATALOG.find((e) => e.id === selectedTts) ?? OFFLINE_TTS_CATALOG[1];
  const sttSpec = OFFLINE_STT_CATALOG.find((e) => e.id === selectedStt) ?? OFFLINE_STT_CATALOG[0];

  // Em modo sequencial estrito, STT e TTS nunca coexistem no pico: pico = standby + max(STT, TTS)
  const peakAudioMb = unloadSttImmediately
    ? standbyMb + Math.max(input.micAllowed ? sttSpec.peakRamMb : 0, ttsSpec.peakRamMb)
    : standbyMb + (input.micAllowed ? sttSpec.peakRamMb : 0) + ttsSpec.peakRamMb;

  const notice = tightRam
    ? `Modo sequencial seguro (${isHeavyLlm ? "LLM pesado residente" : `RAM livre ~${ramAvail} MB`}): TTS em ${ttsSpec.label} (~${ttsSpec.peakRamMb} MB) e STT sob demanda com descarregamento imediato.`
    : `RAM folgada (~${ramAvail} MB): ${ttsSpec.label} e ${sttSpec.label} liberados na CPU Kryo mantendo Adreno 740 livre.`;

  return {
    executionMode: unloadSttImmediately ? "sequential_strict" : "warm_audio_coexistent",
    selectedTtsEngine: selectedTts,
    selectedSttEngine: selectedStt,
    unloadSttImmediately,
    unloadTtsWhenIdle,
    allowStandbyKws,
    estimatedAudioOverheadMb: peakAudioMb,
    hardwareSplit: {
      llm: "Hexagon HTP0 NPU (--no-host)",
      visionEncoder: input.cameraAllowed || input.visionActive ? "CPU Kryo (-mmdev none, sob demanda)" : "desligado",
      hearingVadKws: allowStandbyKws ? "CPU Kryo A510 (~30 MB)" : "desligado",
      hearingStt: input.micAllowed ? "CPU Kryo (sob demanda)" : "desligado",
      voiceTts: "CPU Kryo (stream por frase)",
      animationsUi: "GPU Adreno 740 (0% carga de IA)",
    },
    notice,
  };
}
