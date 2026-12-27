/**
 * NIX Timers — Gerenciador determinístico de timers internos exibidos na tela
 * (Modo Mesa / Smart Display e Fast Path offline).
 * Licença: GNU GPL-3.0-only (100% local, zero telemetria).
 */

export interface NixActiveTimer {
  readonly id: number;
  readonly label: string;
  readonly durationSeconds: number;
  readonly createdAtMs: number;
  readonly endsAtMs: number;
  readonly paused: boolean;
  readonly remainingMsWhenPaused: number;
}

export interface NixTimerSnapshot {
  readonly id: number;
  readonly label: string;
  readonly durationSeconds: number;
  readonly remainingSeconds: number;
  readonly formattedRemaining: string;
  readonly paused: boolean;
  readonly finished: boolean;
}

const PT_NUMBER_WORDS: Readonly<Record<string, number>> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  quatorze: 14,
  catorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezessete: 17,
  dezoito: 18,
  dezenove: 19,
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  meia: 30,
  meio: 30,
};

function normalizePt(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function parseSmallNumber(token: string): number | null {
  const clean = token.trim();
  if (/^\d+$/.test(clean)) return Number.parseInt(clean, 10);
  return PT_NUMBER_WORDS[clean] ?? null;
}

/**
 * Converte expressões naturais em PT-BR para segundos (ex.: "5 minutos", "1 hora e meia",
 * "1 minuto e 30 segundos", "2h15", "45s", "dez minutos", "meia hora").
 */
export function parseDurationPtBr(raw: string): number | null {
  const norm = normalizePt(raw);
  if (!norm) return null;

  if (/\bmeia\s+hora\b/.test(norm)) {
    return 1800;
  }

  let totalSeconds = 0;
  let matchedAny = false;

  // Formato compacto: "1h30", "2h", "1h15m", "3m20s"
  const compactHm = /\b(\d+)\s*h(?:oras?)?\s*(?:e\s*)?(\d{1,2})\b(?:\s*m(?:in(?:utos?)?)?)?/i.exec(norm);
  if (compactHm) {
    totalSeconds += Number(compactHm[1]) * 3600 + Number(compactHm[2]) * 60;
    return totalSeconds > 0 && totalSeconds <= 86400 ? totalSeconds : null;
  }

  // "X hora(s) e meia" / "X minuto(s) e meio"
  const hoursAndHalf = /\b(\d+|um|uma|dois|duas|tres|quatro|cinco|seis)\s*horas?\s+e\s+mei[ao]\b/.exec(norm);
  if (hoursAndHalf) {
    const h = parseSmallNumber(hoursAndHalf[1]);
    if (h && h > 0) {
      totalSeconds += h * 3600 + 1800;
      matchedAny = true;
    }
  }
  const minsAndHalf = /\b(\d+|um|uma|dois|duas|tres|quatro|cinco|dez|quinze|vinte|trinta)\s*minutos?\s+e\s+mei[ao]\b/.exec(norm);
  if (minsAndHalf) {
    const m = parseSmallNumber(minsAndHalf[1]);
    if (m && m > 0) {
      totalSeconds += m * 60 + 30;
      matchedAny = true;
    }
  }

  if (!matchedAny) {
    const unitRx = /\b(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta)\s*(horas?|hrs?|h|minutos?|mins?|min|m|segundos?|segs?|seg|s)\b/g;
    for (const match of norm.matchAll(unitRx)) {
      const value = parseSmallNumber(match[1]);
      if (value === null || value <= 0) continue;
      const unit = match[2];
      if (unit.startsWith("h")) totalSeconds += value * 3600;
      else if (unit.startsWith("m")) totalSeconds += value * 60;
      else if (unit.startsWith("s")) totalSeconds += value;
      matchedAny = true;
    }
  }

  if (!matchedAny || totalSeconds <= 0 || totalSeconds > 86400) return null;
  return totalSeconds;
}

export function formatTimerCountdown(remainingSeconds: number): string {
  const safe = Math.max(0, Math.ceil(remainingSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export function describeDurationPtBr(totalSeconds: number): string {
  const safe = Math.max(1, Math.round(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? "hora" : "horas"}`);
  if (minutes > 0) parts.push(`${minutes} ${minutes === 1 ? "minuto" : "minutos"}`);
  if (seconds > 0) parts.push(`${seconds} ${seconds === 1 ? "segundo" : "segundos"}`);
  if (parts.length <= 1) return parts[0] ?? "1 segundo";
  if (parts.length === 2) return `${parts[0]} e ${parts[1]}`;
  return `${parts[0]}, ${parts[1]} e ${parts[2]}`;
}

export class NixTimerManager {
  private readonly timers = new Map<number, NixActiveTimer>();
  private readonly finishHandles = new Map<number, ReturnType<typeof setTimeout>>();
  private nextId = 1;
  private readonly nowFn: () => number;

  constructor(nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
  }

  create(durationSeconds: number, label = "Timer"): NixActiveTimer {
    const safeDuration = Math.max(1, Math.min(86400, Math.round(durationSeconds)));
    const now = this.nowFn();
    const id = this.nextId++;
    const cleanLabel = label.trim().slice(0, 48) || "Timer";
    const entry: NixActiveTimer = {
      id,
      label: cleanLabel,
      durationSeconds: safeDuration,
      createdAtMs: now,
      endsAtMs: now + safeDuration * 1000,
      paused: false,
      remainingMsWhenPaused: safeDuration * 1000,
    };
    this.timers.set(id, entry);
    return entry;
  }

  createTimer(
    durationSeconds: number,
    label = "Timer",
    onFinished?: (done: NixActiveTimer) => void,
  ): NixActiveTimer {
    const entry = this.create(durationSeconds, label);
    if (onFinished) {
      const handle = setTimeout(() => {
        this.finishHandles.delete(entry.id);
        const existing = this.timers.get(entry.id);
        if (!existing || existing.paused) return;
        this.timers.delete(entry.id);
        onFinished(existing);
      }, entry.durationSeconds * 1000);
      this.finishHandles.set(entry.id, handle);
    }
    return entry;
  }

  cancel(id?: number): number {
    if (id !== undefined) {
      const h = this.finishHandles.get(id);
      if (h !== undefined) {
        clearTimeout(h);
        this.finishHandles.delete(id);
      }
      return this.timers.delete(id) ? 1 : 0;
    }
    for (const h of this.finishHandles.values()) clearTimeout(h);
    this.finishHandles.clear();
    const count = this.timers.size;
    this.timers.clear();
    return count;
  }

  cancelTimer(id: number): number {
    return this.cancel(id);
  }

  cancelAll(): number {
    return this.cancel();
  }

  pause(id: number): boolean {
    const timer = this.timers.get(id);
    if (!timer || timer.paused) return false;
    const rem = Math.max(0, timer.endsAtMs - this.nowFn());
    this.timers.set(id, { ...timer, paused: true, remainingMsWhenPaused: rem });
    return true;
  }

  resume(id: number): boolean {
    const timer = this.timers.get(id);
    if (!timer || !timer.paused) return false;
    const now = this.nowFn();
    this.timers.set(id, {
      ...timer,
      paused: false,
      endsAtMs: now + timer.remainingMsWhenPaused,
    });
    return true;
  }

  /** Retorna snapshots ordenados pelo menor tempo restante e remove expirados opcionalmente. */
  listSnapshots(): readonly NixTimerSnapshot[] {
    const now = this.nowFn();
    const out: NixTimerSnapshot[] = [];
    for (const timer of this.timers.values()) {
      const remMs = timer.paused ? timer.remainingMsWhenPaused : Math.max(0, timer.endsAtMs - now);
      const remSec = Math.ceil(remMs / 1000);
      out.push({
        id: timer.id,
        label: timer.label,
        durationSeconds: timer.durationSeconds,
        remainingSeconds: remSec,
        formattedRemaining: formatTimerCountdown(remSec),
        paused: timer.paused,
        finished: !timer.paused && remMs <= 0,
      });
    }
    return out.sort((a, b) => a.remainingSeconds - b.remainingSeconds);
  }

  /** Consome timers expirados (para tocar alerta sonoro uma única vez). */
  drainFinished(): readonly NixActiveTimer[] {
    const now = this.nowFn();
    const expired: NixActiveTimer[] = [];
    for (const [id, timer] of this.timers.entries()) {
      if (!timer.paused && now >= timer.endsAtMs) {
        expired.push(timer);
        this.timers.delete(id);
      }
    }
    return expired;
  }
}
