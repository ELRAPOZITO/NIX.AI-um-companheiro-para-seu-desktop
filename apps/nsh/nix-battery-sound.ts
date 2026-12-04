import type { NixEyeGesture } from "./nix-eye-animation";
import type { NixPersonality, NixScene } from "./nix-interactions";
import type { MotionReaction } from "./nix-motion";

export type NixBatteryPlugged = "ac" | "usb" | "wireless" | "dock" | "none";

export interface NixBatterySample {
  readonly level: number;
  readonly charging: boolean;
  readonly full: boolean;
  readonly plugged: NixBatteryPlugged;
  readonly ms: number;
}

export type NixBatteryEvent =
  | "plugged_in"
  | "unplugged"
  | "full"
  | "low_battery"
  | "critical_battery";

export type NixLocalSoundCue =
  | "curious_chirp"
  | "happy_pop"
  | "playful_boing"
  | "charge_up"
  | "unplug"
  | "full_chime"
  | "sleepy_sigh"
  | "dizzy_wobble";

export interface NixBatteryReaction {
  readonly event: NixBatteryEvent;
  readonly scene: NixScene;
  readonly sound: NixLocalSoundCue;
  readonly level: number;
  readonly charging: boolean;
}

export const NIX_CUE_SAMPLE_RATE = 24_000;

type ToneSegment = {
  readonly startMs: number;
  readonly durationMs: number;
  readonly fromHz: number;
  readonly toHz: number;
  readonly gain: number;
  readonly harmonic?: number;
};

// Sinais sonoros procedurais próprios do NIX (24 kHz mono PCM16, timbre suave de mesa).
const cueRecipes: Record<NixLocalSoundCue, { readonly durationMs: number; readonly tones: readonly ToneSegment[] }> = {
  curious_chirp: {
    durationMs: 210,
    tones: [
      { startMs: 0, durationMs: 85, fromHz: 510, toHz: 690, gain: 0.22, harmonic: 0.14 },
      { startMs: 95, durationMs: 110, fromHz: 680, toHz: 860, gain: 0.24, harmonic: 0.12 },
    ],
  },
  happy_pop: {
    durationMs: 240,
    tones: [
      { startMs: 0, durationMs: 95, fromHz: 587, toHz: 659, gain: 0.24, harmonic: 0.15 },
      { startMs: 110, durationMs: 125, fromHz: 784, toHz: 880, gain: 0.25, harmonic: 0.15 },
    ],
  },
  playful_boing: {
    durationMs: 250,
    tones: [
      { startMs: 0, durationMs: 120, fromHz: 420, toHz: 640, gain: 0.22, harmonic: 0.18 },
      { startMs: 115, durationMs: 130, fromHz: 640, toHz: 490, gain: 0.20, harmonic: 0.14 },
    ],
  },
  charge_up: {
    durationMs: 360,
    tones: [
      { startMs: 0, durationMs: 110, fromHz: 440, toHz: 466, gain: 0.22, harmonic: 0.14 },
      { startMs: 105, durationMs: 115, fromHz: 554, toHz: 587, gain: 0.24, harmonic: 0.14 },
      { startMs: 215, durationMs: 145, fromHz: 659, toHz: 880, gain: 0.26, harmonic: 0.16 },
    ],
  },
  unplug: {
    durationMs: 260,
    tones: [
      { startMs: 0, durationMs: 115, fromHz: 620, toHz: 520, gain: 0.21, harmonic: 0.12 },
      { startMs: 120, durationMs: 135, fromHz: 480, toHz: 370, gain: 0.19, harmonic: 0.10 },
    ],
  },
  full_chime: {
    durationMs: 420,
    tones: [
      { startMs: 0, durationMs: 130, fromHz: 523, toHz: 523, gain: 0.22, harmonic: 0.16 },
      { startMs: 115, durationMs: 140, fromHz: 659, toHz: 659, gain: 0.23, harmonic: 0.16 },
      { startMs: 235, durationMs: 185, fromHz: 784, toHz: 1046, gain: 0.26, harmonic: 0.18 },
    ],
  },
  sleepy_sigh: {
    durationMs: 360,
    tones: [
      { startMs: 0, durationMs: 350, fromHz: 390, toHz: 255, gain: 0.19, harmonic: 0.08 },
    ],
  },
  dizzy_wobble: {
    durationMs: 340,
    tones: [
      { startMs: 0, durationMs: 110, fromHz: 520, toHz: 380, gain: 0.20, harmonic: 0.14 },
      { startMs: 110, durationMs: 110, fromHz: 380, toHz: 560, gain: 0.21, harmonic: 0.14 },
      { startMs: 220, durationMs: 115, fromHz: 560, toHz: 410, gain: 0.19, harmonic: 0.12 },
    ],
  },
};

const pcmCache = new Map<NixLocalSoundCue, Uint8Array>();

export function nixCueDurationMs(cue: NixLocalSoundCue): number {
  return cueRecipes[cue].durationMs;
}

/**
 * Sintetiza um som curto mono PCM16 (24 kHz) próprio do NIX em memória,
 * com envelope suave sem cliques e amplitude limitada para uso confortável na mesa.
 */
export function synthesizeNixCuePcm(cue: NixLocalSoundCue): Uint8Array {
  const cached = pcmCache.get(cue);
  if (cached) return cached;

  const recipe = cueRecipes[cue];
  const sampleCount = Math.max(1, Math.round((recipe.durationMs * NIX_CUE_SAMPLE_RATE) / 1000));
  const mix = new Float32Array(sampleCount);

  for (const tone of recipe.tones) {
    const startSample = Math.max(0, Math.round((tone.startMs * NIX_CUE_SAMPLE_RATE) / 1000));
    const lenSamples = Math.max(1, Math.round((tone.durationMs * NIX_CUE_SAMPLE_RATE) / 1000));
    const endSample = Math.min(sampleCount, startSample + lenSamples);
    const harmonic = tone.harmonic ?? 0.12;
    let phase = 0;

    for (let i = startSample; i < endSample; i++) {
      const local = (i - startSample) / lenSamples;
      // Envelope Hann suave com ataque curto e decaimento orgânico
      const attack = Math.min(1, local / 0.12);
      const release = Math.min(1, (1 - local) / 0.28);
      const env = Math.sin(attack * Math.PI * 0.5) * Math.sin(release * Math.PI * 0.5);
      const freq = tone.fromHz + (tone.toHz - tone.fromHz) * (local * local * (3 - 2 * local));
      phase += (2 * Math.PI * freq) / NIX_CUE_SAMPLE_RATE;
      const sample = (Math.sin(phase) + harmonic * Math.sin(phase * 2)) * tone.gain * env;
      mix[i] += sample;
    }
  }

  const pcm = new Uint8Array(sampleCount * 2);
  const view = new DataView(pcm.buffer);
  for (let i = 0; i < sampleCount; i++) {
    const clamped = Math.max(-0.92, Math.min(0.92, mix[i]));
    view.setInt16(i * 2, Math.round(clamped * 32767), true);
  }
  pcmCache.set(cue, pcm);
  return pcm;
}

export function selectNixSoundForGesture(gesture: NixEyeGesture): NixLocalSoundCue | undefined {
  switch (gesture) {
    case "orient":
    case "doubleTake":
      return "curious_chirp";
    case "acknowledge":
    case "winkSettle":
    case "brighten":
    case "realize":
      return "happy_pop";
    case "recoil":
    case "sideEye":
      return "playful_boing";
    case "drowsy":
      return "sleepy_sigh";
    default:
      return undefined;
  }
}

export function selectNixSoundForMotion(reaction: MotionReaction): NixLocalSoundCue {
  switch (reaction) {
    case "dizzy":
      return "dizzy_wobble";
    case "grumpy":
      return "playful_boing";
    case "surprised":
      return "curious_chirp";
    case "relieved":
      return "sleepy_sigh";
    case "waking":
      return "happy_pop";
  }
}

export function selectNixSoundForBattery(event: NixBatteryEvent): NixLocalSoundCue {
  switch (event) {
    case "plugged_in":
      return "charge_up";
    case "unplugged":
      return "unplug";
    case "full":
      return "full_chime";
    case "low_battery":
    case "critical_battery":
      return "sleepy_sigh";
  }
}

export function describeNixBatteryReaction(event: NixBatteryEvent, level: number, locale: string): string {
  const safeLevel = Math.max(0, Math.min(100, Math.round(level)));
  const isEn = locale.toLowerCase().startsWith("en");
  const isZh = locale.toLowerCase().startsWith("zh");
  switch (event) {
    case "plugged_in":
      return isEn ? `Charging · ${safeLevel}%` : isZh ? `正在充电 · ${safeLevel}%` : `Carregando · ${safeLevel}%`;
    case "unplugged":
      return isEn ? `On battery · ${safeLevel}%` : isZh ? `使用电池 · ${safeLevel}%` : `Na bateria · ${safeLevel}%`;
    case "full":
      return isEn ? "Battery full · 100%" : isZh ? "电量已充满 · 100%" : "Bateria cheia · 100%";
    case "low_battery":
      return isEn ? `Low battery · ${safeLevel}%` : isZh ? `电量偏低 · ${safeLevel}%` : `Bateria fraca · ${safeLevel}%`;
    case "critical_battery":
      return isEn ? `Critical battery · ${safeLevel}%` : isZh ? `电量极低 · ${safeLevel}%` : `Bateria crítica · ${safeLevel}%`;
  }
}

/**
 * Controla frequência dos sons locais de companheiro para evitar ruído excessivo
 * em toques consecutivos ou no perfil quieto.
 */
export function createNixLocalSoundGate(minGapMs = 1100) {
  let lastPlayedAt = -Infinity;
  return {
    shouldPlay(nowMs: number, options?: { personality?: NixPersonality; source?: "touch" | "motion" | "battery" | "camera" | "idle" }): boolean {
      if (!Number.isFinite(nowMs)) return false;
      const source = options?.source ?? "touch";
      if ((source === "idle" || source === "camera") && options?.personality === "quieto") return false;
      if (nowMs < lastPlayedAt) {
        lastPlayedAt = -Infinity;
      }
      const requiredGap = source === "battery" ? 450 : minGapMs;
      if (nowMs - lastPlayedAt < requiredGap) return false;
      lastPlayedAt = nowMs;
      return true;
    },
    reset() {
      lastPlayedAt = -Infinity;
    },
  };
}

/**
 * Máquina de estados para reações automáticas do NIX à bateria e ao carregamento.
 * Evita disparos repetidos por oscilação de leitura e aplica histerese para bateria fraca/cheia.
 */
export function createNixBatteryResponder(options?: {
  lowThreshold?: number;
  criticalThreshold?: number;
  rearmMargin?: number;
  lowCooldownMs?: number;
  fullCooldownMs?: number;
  plugCooldownMs?: number;
}) {
  const lowThreshold = options?.lowThreshold ?? 15;
  const criticalThreshold = options?.criticalThreshold ?? 7;
  const rearmMargin = Math.max(1, options?.rearmMargin ?? 3);
  const lowCooldownMs = options?.lowCooldownMs ?? 15 * 60_000;
  const fullCooldownMs = options?.fullCooldownMs ?? 20 * 60_000;
  const plugCooldownMs = options?.plugCooldownMs ?? 2500;

  let previous: NixBatterySample | undefined;
  let lastPlugAt = -Infinity;
  let lastFullAt = -Infinity;
  let lastLowAt = -Infinity;
  let lastCriticalAt = -Infinity;
  let fullNotified = false;
  let lowArmed = true;
  let criticalArmed = true;

  const makeReaction = (event: NixBatteryEvent, sample: NixBatterySample): NixBatteryReaction => {
    const scene: NixScene =
      event === "plugged_in" ? "eureka" :
      event === "unplugged" ? "curious_tilt" :
      event === "full" ? "cheer" :
      event === "critical_battery" ? "sleepy_jolt" :
      "heavy_lids";
    return {
      event,
      scene,
      sound: selectNixSoundForBattery(event),
      level: sample.level,
      charging: sample.charging,
    };
  };

  return {
    update(raw: NixBatterySample): NixBatteryReaction | undefined {
      if (!Number.isFinite(raw.level) || !Number.isFinite(raw.ms) || raw.ms < 0) return undefined;
      if (previous && raw.ms < previous.ms) return undefined;
      const sample: NixBatterySample = {
        level: Math.max(0, Math.min(100, Math.round(raw.level))),
        charging: Boolean(raw.charging),
        full: Boolean(raw.charging && (raw.full || raw.level >= 100)),
        plugged: raw.plugged ?? (raw.charging ? "usb" : "none"),
        ms: raw.ms,
      };
      const prev = previous;
      previous = sample;

      if (!prev) {
        fullNotified = sample.full;
        if (!sample.charging && sample.level <= criticalThreshold) {
          lastCriticalAt = sample.ms;
          lastLowAt = sample.ms;
          criticalArmed = false;
          lowArmed = false;
          return makeReaction("critical_battery", sample);
        }
        if (!sample.charging && sample.level <= lowThreshold) {
          lastLowAt = sample.ms;
          lowArmed = false;
          return makeReaction("low_battery", sample);
        }
        return undefined;
      }

      // Se a bateria saiu do estado cheio (ex.: caiu abaixo de 98% ou desconectou), libera futuro aviso
      if (!sample.charging || sample.level < 98) {
        fullNotified = false;
      }
      // Histerese de rearme para bateria fraca/crítica (evita spam por oscilação ±1% do sensor)
      if (sample.charging || sample.level >= lowThreshold + rearmMargin) {
        lowArmed = true;
      }
      if (sample.charging || sample.level >= criticalThreshold + rearmMargin) {
        criticalArmed = true;
      }

      // 1. Mudança de carregamento (prioridade máxima)
      if (!prev.charging && sample.charging) {
        if (sample.ms - lastPlugAt >= plugCooldownMs) {
          lastPlugAt = sample.ms;
          return makeReaction("plugged_in", sample);
        }
        return undefined;
      }
      if (prev.charging && !sample.charging) {
        if (sample.ms - lastPlugAt >= plugCooldownMs) {
          lastPlugAt = sample.ms;
          return makeReaction("unplugged", sample);
        }
        return undefined;
      }

      // 2. Carga completa atingida enquanto carregando
      if (sample.charging && sample.full && !fullNotified && sample.ms - lastFullAt >= fullCooldownMs) {
        fullNotified = true;
        lastFullAt = sample.ms;
        return makeReaction("full", sample);
      }

      // 3. Bateria crítica ou fraca na bateria
      if (!sample.charging) {
        if (sample.level <= criticalThreshold && (criticalArmed || sample.ms - lastCriticalAt >= lowCooldownMs)) {
          lastCriticalAt = sample.ms;
          lastLowAt = sample.ms;
          criticalArmed = false;
          lowArmed = false;
          return makeReaction("critical_battery", sample);
        }
        if (sample.level <= lowThreshold && (lowArmed || sample.ms - lastLowAt >= lowCooldownMs)) {
          lastLowAt = sample.ms;
          lowArmed = false;
          return makeReaction("low_battery", sample);
        }
      }

      return undefined;
    },
    reset() {
      previous = undefined;
      lastPlugAt = -Infinity;
      lastFullAt = -Infinity;
      lastLowAt = -Infinity;
      lastCriticalAt = -Infinity;
      fullNotified = false;
      lowArmed = true;
      criticalArmed = true;
    },
  };
}
