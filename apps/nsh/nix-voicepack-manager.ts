/**
 * Módulo 2 — VoicePackManager + Audio Stitching (crossfade 20 ms) + Lip-Sync JSON (40 ms)
 *
 * Gerencia pacotes de voz pré-gerados em `.ogg` (Opus) organizados por personagem
 * (`assets/voicepacks/amber/` e `assets/voicepacks/nix/`) guiados por `voice_manifest.json`:
 * - Sorteio inteligente por categoria sem repetir o último clipe tocado;
 * - Audio Stitching determinístico para falar horas e durações de timer 100% offline
 *   (prefixo + números 0-59 + conectores) com crossfade suave de ~20 ms;
 * - Amostragem de `lipSync` a cada 40 ms sincronizada diretamente ao estado `talking`
 *   de `AmberExpressionPlayer` e `NixOrganicFaceEngine`, preservando/restaurando a `expression`.
 *
 * Licença: GNU GPL-3.0-only (100% local-first, zero telemetria).
 */

import {
  isAmberExpressionId,
  isVoicePackFx,
  type AmberExpressionId,
  type VoicePackFx,
} from "./amber-face-engine";
import type { MicroReactionId } from "./nix-micro-ai";

export type { VoicePackFx };
export type VoicePackCharacter = "amber" | "nix";

export interface VoicePackClip {
  readonly id: string;
  readonly category: string;
  readonly file: string;
  readonly expression: AmberExpressionId;
  readonly fx?: VoicePackFx;
  readonly durationMs: number;
  readonly lipSync: readonly number[];
}

export interface VoicePackManifest {
  readonly version: number;
  readonly character: VoicePackCharacter;
  readonly frameMs: number;
  readonly sampleRate: number;
  readonly clips: readonly VoicePackClip[];
}

export interface StitchedPlaybackPlan {
  readonly character: VoicePackCharacter;
  readonly clipIds: readonly string[];
  readonly files: readonly string[];
  readonly expression: AmberExpressionId;
  readonly fx?: VoicePackFx;
  readonly crossfadeMs: number;
  readonly frameMs: number;
  readonly totalDurationMs: number;
  readonly lipSync: readonly number[];
}

export interface LipSyncFaceTarget {
  setVoicePackLipSync(
    active: boolean,
    amplitude01: number,
    clipExpression?: AmberExpressionId | null,
    restoreOnEnd?: boolean,
    fx?: VoicePackFx | null,
  ): void;
}

export const MICRO_REACTION_VOICE_CATEGORY: Readonly<Partial<Record<MicroReactionId, string>>> = {
  bug_dizzy: "react_bug",
  scared_horror: "react_horror",
  affection_kawaii: "react_affection",
  idea_spark: "react_idea",
  celebrate_win: "react_idea",
  scared_heavy: "react_heavy",
  amused_laugh: "react_laugh",
  night_sleepy: "sleep",
};

export const DEFAULT_CROSSFADE_MS = 20;
export const DEFAULT_LIPSYNC_FRAME_MS = 40;

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

/** Valida e sanitiza um `voice_manifest.json` carregado de assets ou armazenamento local. */
export function parseVoicePackManifest(raw: unknown): VoicePackManifest | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const character: VoicePackCharacter = obj.character === "nix" ? "nix" : "amber";
  const frameMs =
    typeof obj.frameMs === "number" && Number.isFinite(obj.frameMs)
      ? Math.max(10, Math.min(100, Math.round(obj.frameMs)))
      : DEFAULT_LIPSYNC_FRAME_MS;
  const sampleRate =
    typeof obj.sampleRate === "number" && Number.isFinite(obj.sampleRate)
      ? Math.round(obj.sampleRate)
      : 24000;
  if (!Array.isArray(obj.clips)) return null;

  const clips: VoicePackClip[] = [];
  for (const item of obj.clips) {
    if (!item || typeof item !== "object") continue;
    const c = item as Record<string, unknown>;
    const id = typeof c.id === "string" ? c.id.trim() : "";
    const category = typeof c.category === "string" ? c.category.trim().toLowerCase() : "";
    const file = typeof c.file === "string" ? c.file.trim().replace(/^\/+/, "") : "";
    if (!id || !category || !file || file.includes("..")) continue;
    const expression: AmberExpressionId = isAmberExpressionId(c.expression) ? c.expression : "original";
    const fx: VoicePackFx | undefined = isVoicePackFx(c.fx) ? c.fx : undefined;
    const durationMs =
      typeof c.durationMs === "number" && Number.isFinite(c.durationMs) && c.durationMs > 0
        ? Math.round(c.durationMs)
        : frameMs;
    const lipSync = Array.isArray(c.lipSync)
      ? c.lipSync.map((n) => clamp01(typeof n === "number" ? n : 0))
      : [0];
    clips.push({
      id,
      category,
      file,
      expression,
      ...(fx ? { fx } : {}),
      durationMs,
      lipSync: lipSync.length > 0 ? lipSync : [0],
    });
  }

  return {
    version: typeof obj.version === "number" ? obj.version : 1,
    character,
    frameMs,
    sampleRate,
    clips,
  };
}

/**
 * Concatena segmentos PCM16LE mono aplicando crossfade suave (equal-power/cosseno)
 * de ~20 ms entre segmentos adjacentes para eliminar estalos no Audio Stitching.
 */
export function stitchPcm16WithCrossfade(
  segments: readonly Int16Array[],
  sampleRate = 24000,
  crossfadeMs = DEFAULT_CROSSFADE_MS,
): Int16Array {
  const nonEmpty = segments.filter((s) => s.length > 0);
  if (nonEmpty.length === 0) return new Int16Array(0);
  if (nonEmpty.length === 1) return Int16Array.from(nonEmpty[0]);

  const fadeTarget = Math.max(0, Math.round((sampleRate * crossfadeMs) / 1000));
  const overlaps: number[] = [];
  let totalSamples = nonEmpty[0].length;
  for (let i = 1; i < nonEmpty.length; i++) {
    const ov = Math.min(fadeTarget, Math.floor(nonEmpty[i - 1].length / 2), Math.floor(nonEmpty[i].length / 2));
    overlaps.push(ov);
    totalSamples += nonEmpty[i].length - ov;
  }

  const out = new Int16Array(totalSamples);
  out.set(nonEmpty[0], 0);
  let cursor = nonEmpty[0].length;

  for (let i = 1; i < nonEmpty.length; i++) {
    const seg = nonEmpty[i];
    const ov = overlaps[i - 1];
    const joinStart = cursor - ov;
    for (let k = 0; k < ov; k++) {
      const t = ov > 1 ? k / (ov - 1) : 0.5;
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      const mixed = Math.round(out[joinStart + k] * fadeOut + seg[k] * fadeIn);
      out[joinStart + k] = Math.max(-32768, Math.min(32767, mixed));
    }
    if (seg.length > ov) {
      out.set(seg.subarray(ov), cursor);
    }
    cursor += seg.length - ov;
  }

  return out;
}

/** Amostra o envelope `lipSync` (40 ms) com interpolação linear leve na posição real em ms. */
export function sampleLipSyncAtMs(
  lipSync: readonly number[],
  positionMs: number,
  frameMs = DEFAULT_LIPSYNC_FRAME_MS,
): number {
  if (lipSync.length === 0 || positionMs < 0) return 0;
  const exact = positionMs / Math.max(1, frameMs);
  const idx = Math.floor(exact);
  if (idx >= lipSync.length) return 0;
  const nextIdx = Math.min(lipSync.length - 1, idx + 1);
  const frac = exact - idx;
  return clamp01(lipSync[idx] * (1 - frac) + lipSync[nextIdx] * frac);
}

/** Combina os arrays `lipSync` de múltiplos clipes costurados compensando o overlap de crossfade. */
export function stitchLipSyncEnvelopes(
  clips: readonly VoicePackClip[],
  frameMs = DEFAULT_LIPSYNC_FRAME_MS,
  crossfadeMs = DEFAULT_CROSSFADE_MS,
): { readonly totalDurationMs: number; readonly lipSync: readonly number[] } {
  if (clips.length === 0) return { totalDurationMs: 0, lipSync: [] };
  if (clips.length === 1) {
    return { totalDurationMs: clips[0].durationMs, lipSync: [...clips[0].lipSync] };
  }

  const starts: number[] = [0];
  let totalDurationMs = clips[0].durationMs;
  for (let i = 1; i < clips.length; i++) {
    const overlap = Math.min(crossfadeMs, Math.floor(clips[i - 1].durationMs / 2), Math.floor(clips[i].durationMs / 2));
    const startMs = Math.max(0, totalDurationMs - overlap);
    starts.push(startMs);
    totalDurationMs = startMs + clips[i].durationMs;
  }

  const totalFrames = Math.max(1, Math.ceil(totalDurationMs / frameMs));
  const merged = new Array<number>(totalFrames).fill(0);
  for (let cIdx = 0; cIdx < clips.length; cIdx++) {
    const clip = clips[cIdx];
    const startMs = starts[cIdx];
    for (let f = 0; f < clip.lipSync.length; f++) {
      const targetFrame = Math.min(totalFrames - 1, Math.floor((startMs + f * frameMs) / frameMs));
      merged[targetFrame] = Math.max(merged[targetFrame], clamp01(clip.lipSync[f]));
    }
  }

  return { totalDurationMs, lipSync: merged };
}

export class VoicePackManager {
  private readonly manifests = new Map<VoicePackCharacter, VoicePackManifest>();
  private readonly byId = new Map<VoicePackCharacter, Map<string, VoicePackClip>>();
  private readonly byCategory = new Map<VoicePackCharacter, Map<string, VoicePackClip[]>>();
  private readonly lastPlayedByKey = new Map<string, string>();
  private activeCharacter: VoicePackCharacter = "amber";
  private readonly rng: () => number;

  constructor(rng: () => number = () => Math.random()) {
    this.rng = rng;
  }

  loadManifest(rawManifest: unknown): VoicePackManifest | null {
    const parsed = parseVoicePackManifest(rawManifest);
    if (!parsed) return null;
    this.manifests.set(parsed.character, parsed);

    const idMap = new Map<string, VoicePackClip>();
    const catMap = new Map<string, VoicePackClip[]>();
    for (const clip of parsed.clips) {
      idMap.set(clip.id, clip);
      const list = catMap.get(clip.category) ?? [];
      list.push(clip);
      catMap.set(clip.category, list);
    }
    this.byId.set(parsed.character, idMap);
    this.byCategory.set(parsed.character, catMap);
    return parsed;
  }

  setActiveCharacter(character: VoicePackCharacter): void {
    this.activeCharacter = character;
  }

  getActiveCharacter(): VoicePackCharacter {
    return this.activeCharacter;
  }

  getManifest(character: VoicePackCharacter = this.activeCharacter): VoicePackManifest | null {
    return this.manifests.get(character) ?? null;
  }

  getClip(clipId: string, character: VoicePackCharacter = this.activeCharacter): VoicePackClip | null {
    return this.byId.get(character)?.get(clipId) ?? null;
  }

  /**
   * Sorteia um clipe dentro da categoria sem repetir o último tocado
   * (quando houver 2 ou mais variações disponíveis).
   */
  pickByCategory(
    category: string,
    character: VoicePackCharacter = this.activeCharacter,
  ): VoicePackClip | null {
    const list = this.byCategory.get(character)?.get(category.toLowerCase());
    if (!list || list.length === 0) return null;
    if (list.length === 1) {
      this.lastPlayedByKey.set(`${character}:${category.toLowerCase()}`, list[0].id);
      return list[0];
    }

    const key = `${character}:${category.toLowerCase()}`;
    const lastId = this.lastPlayedByKey.get(key);
    const candidates = lastId ? list.filter((c) => c.id !== lastId) : list;
    const pool = candidates.length > 0 ? candidates : list;
    const idx = Math.floor(clamp01(this.rng()) * pool.length) % pool.length;
    const chosen = pool[idx];
    this.lastPlayedByKey.set(key, chosen.id);
    return chosen;
  }

  /** Seleciona um clipe de voz correspondente a uma reação detectada pela Micro-IA. */
  pickByMicroReaction(
    reactionId: MicroReactionId,
    character: VoicePackCharacter = this.activeCharacter,
  ): VoicePackClip | null {
    const category = MICRO_REACTION_VOICE_CATEGORY[reactionId];
    if (!category) return null;
    return this.pickByCategory(category, character);
  }

  /** Cria um plano de reprodução para um único clipe (preservando expressão + fx + lipSync). */
  buildSingleClipPlan(
    clip: VoicePackClip,
    character: VoicePackCharacter = this.activeCharacter,
  ): StitchedPlaybackPlan {
    const manifest = this.manifests.get(character);
    const frameMs = manifest?.frameMs ?? DEFAULT_LIPSYNC_FRAME_MS;
    return {
      character,
      clipIds: [clip.id],
      files: [`assets/voicepacks/${character}/${clip.file}`],
      expression: clip.expression,
      ...(clip.fx ? { fx: clip.fx } : {}),
      crossfadeMs: 0,
      frameMs,
      totalDurationMs: clip.durationMs,
      lipSync: clip.lipSync,
    };
  }

  /**
   * Monta uma sequência de Audio Stitching (crossfade ~20 ms) para falar as horas 100% offline:
   * - Usa `meio-dia` (12h) e `meia-noite` (0h) quando disponíveis no manifest;
   * - Usa `uma` (1h) e `duas` (2h) no feminino quando disponíveis (`num_01_fem`, `num_02_fem`);
   * - Emenda `e` + minutos (1-59) + `minuto(s)` ou `em ponto` quando m == 0.
   */
  buildTimeStitchPlan(
    hours: number,
    minutes: number,
    character: VoicePackCharacter = this.activeCharacter,
    crossfadeMs = DEFAULT_CROSSFADE_MS,
  ): StitchedPlaybackPlan | null {
    const h = Math.max(0, Math.min(23, Math.trunc(hours)));
    const m = Math.max(0, Math.min(59, Math.trunc(minutes)));
    const numId = (n: number) => `num_${String(n).padStart(2, "0")}`;

    let seqIds: string[];
    if (h === 12 && this.getClip("hour_noon", character)) {
      seqIds = ["prefix_now_singular", "hour_noon"];
    } else if (h === 0 && this.getClip("hour_midnight", character)) {
      seqIds = ["prefix_now_singular", "hour_midnight"];
    } else {
      const singularHour = h === 1 || h === 0;
      const hourClip =
        h === 1 && this.getClip("num_01_fem", character)
          ? "num_01_fem"
          : h === 2 && this.getClip("num_02_fem", character)
            ? "num_02_fem"
            : numId(h);
      seqIds = [
        singularHour ? "prefix_now_singular" : "prefix_now_plural",
        hourClip,
        singularHour ? "unit_hour" : "unit_hours",
      ];
    }

    if (m === 0) {
      if (this.getClip("exact_sharp", character)) {
        seqIds.push("exact_sharp");
      }
    } else {
      seqIds.push("conn_e", numId(m), m === 1 ? "unit_minute" : "unit_minutes");
    }

    return this.assembleStitchPlan(seqIds, character, "happy", crossfadeMs);
  }

  /**
   * Monta uma sequência de Audio Stitching (crossfade ~20 ms) para anunciar timers offline:
   * prefixo + horas/minutos/segundos (0-59) + conectores.
   */
  buildDurationStitchPlan(
    totalSeconds: number,
    kind: "timer_set" | "timer_remaining" = "timer_set",
    character: VoicePackCharacter = this.activeCharacter,
    crossfadeMs = DEFAULT_CROSSFADE_MS,
  ): StitchedPlaybackPlan | null {
    const safe = Math.max(1, Math.min(86399, Math.round(totalSeconds)));
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const seconds = safe % 60;
    const numId = (n: number) => `num_${String(n).padStart(2, "0")}`;

    const seqIds: string[] = [];
    const prefixId = kind === "timer_set" ? "prefix_timer_set" : "prefix_timer_remaining";
    if (this.getClip(prefixId, character)) {
      seqIds.push(prefixId);
    } else if (this.getClip("prefix_timer_set", character)) {
      seqIds.push("prefix_timer_set");
    }

    const parts: string[][] = [];
    if (hours > 0 && hours <= 59) {
      const hourClip =
        hours === 1 && this.getClip("num_01_fem", character)
          ? "num_01_fem"
          : hours === 2 && this.getClip("num_02_fem", character)
            ? "num_02_fem"
            : numId(hours);
      parts.push([hourClip, hours === 1 ? "unit_hour" : "unit_hours"]);
    }
    if (minutes > 0) {
      parts.push([numId(minutes), minutes === 1 ? "unit_minute" : "unit_minutes"]);
    }
    if (seconds > 0 || parts.length === 0) {
      parts.push([numId(seconds), seconds === 1 ? "unit_second" : "unit_seconds"]);
    }

    for (let i = 0; i < parts.length; i++) {
      if (i > 0) seqIds.push("conn_e");
      seqIds.push(...parts[i]);
    }

    return this.assembleStitchPlan(seqIds, character, kind === "timer_set" ? "wink" : "happy", crossfadeMs);
  }

  private assembleStitchPlan(
    clipIds: readonly string[],
    character: VoicePackCharacter,
    expression: AmberExpressionId,
    crossfadeMs: number,
  ): StitchedPlaybackPlan | null {
    const manifest = this.manifests.get(character);
    if (!manifest) return null;
    const clips: VoicePackClip[] = [];
    for (const id of clipIds) {
      const found = this.getClip(id, character);
      if (!found) return null;
      clips.push(found);
    }
    const { totalDurationMs, lipSync } = stitchLipSyncEnvelopes(clips, manifest.frameMs, crossfadeMs);
    return {
      character,
      clipIds: clips.map((c) => c.id),
      files: clips.map((c) => `assets/voicepacks/${character}/${c.file}`),
      expression,
      crossfadeMs,
      frameMs: manifest.frameMs,
      totalDurationMs,
      lipSync,
    };
  }
}

/**
 * Controlador leve de sincronização de `lipSync` (40 ms) conectado diretamente aos motores faciais.
 * Atualiza a abertura da boca conforme a posição real do áudio e restaura a expressão ao finalizar.
 */
export class VoicePackLipSyncDriver {
  private activePlan: StitchedPlaybackPlan | null = null;
  private restoreOnEnd = true;

  begin(plan: StitchedPlaybackPlan, target: LipSyncFaceTarget, restoreOnEnd = true): void {
    this.activePlan = plan;
    this.restoreOnEnd = restoreOnEnd;
    const initialLevel = sampleLipSyncAtMs(plan.lipSync, 0, plan.frameMs);
    target.setVoicePackLipSync(true, initialLevel, plan.expression, restoreOnEnd, plan.fx ?? null);
  }

  updatePosition(positionMs: number, target: LipSyncFaceTarget): boolean {
    if (!this.activePlan) return false;
    if (positionMs >= this.activePlan.totalDurationMs) {
      this.end(target);
      return false;
    }
    const level = sampleLipSyncAtMs(this.activePlan.lipSync, positionMs, this.activePlan.frameMs);
    target.setVoicePackLipSync(
      true,
      level,
      this.activePlan.expression,
      this.restoreOnEnd,
      this.activePlan.fx ?? null,
    );
    return true;
  }

  end(target: LipSyncFaceTarget): void {
    if (!this.activePlan) return;
    const expr = this.activePlan.expression;
    const restore = this.restoreOnEnd;
    this.activePlan = null;
    target.setVoicePackLipSync(false, 0, expr, restore, null);
  }

  isActive(): boolean {
    return this.activePlan !== null;
  }
}
