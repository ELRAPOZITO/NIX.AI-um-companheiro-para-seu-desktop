/**
 * Módulo 1 — Fast Path (Roteador de Intenções Determinístico antes do LLM)
 *
 * Intercepta transcrições de voz ou texto ANTES de acordar o modelo GGUF (llama.cpp),
 * resolvendo comandos cotidianos em < 1 ms:
 * - Horas e data atual;
 * - Alarme nativo Android (AlarmClock) e timer interno em tela;
 * - Controle de mídia (pausar, continuar, próxima/anterior faixa, volume) e lanterna;
 * - Abertura de aplicativos instalados e consulta à miniagenda local;
 * - Disparo de webhooks HTTP locais opcionais (Home Assistant / automação residencial em LAN privada).
 *
 * Se nenhuma intenção casar, devolve `matched: false` com plano imediato de transição
 * (`thinking` + expressão `thinking`) para encaminhar ao LLM (local GGUF ou Satélite/provedor).
 *
 * Licença: GNU GPL-3.0-only (100% local-first, zero telemetria).
 */

import type { AmberExpressionId } from "./amber-face-engine";
import { isNixAgendaCommand, nixDayKey, type NixAgendaEvent } from "./nix-agenda";
import { describeDurationPtBr, parseDurationPtBr, type NixTimerSnapshot } from "./nix-timers";

export interface NixLocalWebhookRule {
  readonly id: string;
  readonly name: string;
  readonly triggers: readonly string[];
  readonly url: string;
  readonly method?: "POST" | "GET" | "PUT";
  readonly headers?: Readonly<Record<string, string>>;
  readonly bodyJson?: string;
  readonly confirmationText?: string;
}

export type FastPathVoiceStitch =
  | { readonly kind: "time"; readonly hours: number; readonly minutes: number }
  | { readonly kind: "timer_set"; readonly durationSeconds: number }
  | { readonly kind: "timer_remaining"; readonly remainingSeconds: number }
  | { readonly kind: "category"; readonly category: string };

export type FastPathDeviceAction =
  | { readonly kind: "none" }
  | { readonly kind: "set_alarm"; readonly hour: number; readonly minute: number; readonly message: string }
  | { readonly kind: "set_timer"; readonly durationSeconds: number; readonly label: string }
  | { readonly kind: "query_timers" }
  | { readonly kind: "cancel_timers" }
  | {
      readonly kind: "media_control";
      readonly command: "pause" | "play" | "next" | "previous" | "volume_up" | "volume_down" | "mute" | "set_volume";
      readonly percent?: number;
    }
  | { readonly kind: "flashlight"; readonly enabled: boolean }
  | { readonly kind: "open_app"; readonly appQuery: string }
  | { readonly kind: "open_agenda" }
  | {
      readonly kind: "local_webhook";
      readonly ruleId: string;
      readonly name: string;
      readonly url: string;
      readonly method: "POST" | "GET" | "PUT";
      readonly headers?: Readonly<Record<string, string>>;
      readonly bodyJson?: string;
    };

export interface FastPathContext {
  readonly now?: Date;
  readonly agendaEvents?: readonly NixAgendaEvent[];
  readonly activeTimers?: readonly NixTimerSnapshot[];
  readonly webhooks?: readonly NixLocalWebhookRule[];
}

export interface FastPathMatchedResult {
  readonly matched: true;
  readonly intent:
    | "time"
    | "date"
    | "set_alarm"
    | "set_timer"
    | "query_timers"
    | "cancel_timers"
    | "media"
    | "flashlight"
    | "open_app"
    | "agenda_query"
    | "agenda_open"
    | "local_webhook";
  readonly replyText: string;
  readonly expression: AmberExpressionId;
  readonly action: FastPathDeviceAction;
  readonly voicePlan: FastPathVoiceStitch;
  readonly elapsedMs: number;
}

export interface FastPathMissResult {
  readonly matched: false;
  readonly transition: {
    readonly voiceCategory: "thinking";
    readonly expression: "thinking";
  };
  readonly elapsedMs: number;
}

export type FastPathResult = FastPathMatchedResult | FastPathMissResult;

const PT_WEEKDAYS = [
  "domingo",
  "segunda-feira",
  "terça-feira",
  "quarta-feira",
  "quinta-feira",
  "sexta-feira",
  "sábado",
] as const;

const PT_MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

function nowHighResMs(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function normalizeCommand(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\w\s:./%-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripWakePrefix(norm: string): string {
  return norm
    .replace(/^(?:(?:oi|ola|ei|hey|ok)\s+)?(?:amber|nix)\s+/, "")
    .replace(/^(?:por\s+favor\s+)/, "")
    .replace(/\s+por\s+favor$/, "")
    .trim();
}

/**
 * Valida que uma URL HTTP/WS aponta EXCLUSIVAMENTE para rede local privada
 * (loopback, RFC1918 10/8, 172.16/12, 192.168/16 ou mDNS `.local`).
 * Protege contra vazamento/telemetria acidental para a internet pública.
 */
export function isPrivateLanUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }
  if (!["http:", "https:", "ws:", "wss:"].includes(parsed.protocol)) {
    return false;
  }
  if (parsed.username || parsed.password) {
    return false;
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return false;
  if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".local")) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!ipv4) return false;
  const [a, b, c, d] = ipv4.slice(1).map(Number);
  if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

export function sanitizeLocalWebhookRules(raw: unknown): NixLocalWebhookRule[] {
  if (!Array.isArray(raw)) return [];
  const out: NixLocalWebhookRule[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim().slice(0, 48) : `hook-${out.length + 1}`;
    const name = typeof obj.name === "string" && obj.name.trim() ? obj.name.trim().slice(0, 64) : id;
    const url = typeof obj.url === "string" ? obj.url.trim() : "";
    if (!url || !isPrivateLanUrl(url)) continue;
    const triggers = Array.isArray(obj.triggers)
      ? obj.triggers
          .filter((t): t is string => typeof t === "string" && t.trim().length >= 3)
          .map((t) => t.trim().slice(0, 80))
      : [];
    if (triggers.length === 0) continue;
    const method = obj.method === "GET" || obj.method === "PUT" ? obj.method : "POST";
    const headers: Record<string, string> = {};
    if (obj.headers && typeof obj.headers === "object" && !Array.isArray(obj.headers)) {
      for (const [k, v] of Object.entries(obj.headers as Record<string, unknown>)) {
        if (typeof v === "string" && k.trim()) headers[k.trim().slice(0, 64)] = v.slice(0, 256);
      }
    }
    out.push({
      id,
      name,
      triggers,
      url,
      method,
      ...(Object.keys(headers).length ? { headers } : {}),
      ...(typeof obj.bodyJson === "string" && obj.bodyJson.trim() ? { bodyJson: obj.bodyJson.trim() } : {}),
      ...(typeof obj.confirmationText === "string" && obj.confirmationText.trim()
        ? { confirmationText: obj.confirmationText.trim().slice(0, 140) }
        : {}),
    });
  }
  return out;
}

function parseClockTimePtBr(cmd: string): { hour: number; minute: number } | null {
  // Ex.: "7:30", "07:15", "7h30", "19h", "às 8 horas e 20", "pras 6 da manhã", "8 da noite"
  const colonOrH = /\b(?:as|às|pras|para\s+as|para)?\s*(\d{1,2})\s*(?::|h(?:oras?)?)\s*(\d{1,2})?\b/i.exec(cmd);
  let hour: number | null = null;
  let minute = 0;

  if (colonOrH) {
    hour = Number(colonOrH[1]);
    minute = colonOrH[2] !== undefined ? Number(colonOrH[2]) : 0;
  } else {
    const plain = /\b(?:as|pras|para\s+as|para)\s+(\d{1,2})(?:\s+e\s+(\d{1,2}|meia))?\b/.exec(cmd);
    if (plain) {
      hour = Number(plain[1]);
      minute = plain[2] === "meia" ? 30 : plain[2] ? Number(plain[2]) : 0;
    }
  }

  if (hour === null || !Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  if (/\b(?:da\s+tarde|da\s+noite|pm)\b/.test(cmd) && hour >= 1 && hour <= 11) {
    hour += 12;
  } else if (/\b(?:da\s+madrugada|da\s+manha|am)\b/.test(cmd) && hour === 12) {
    hour = 0;
  }
  if (/\be\s+meia\b/.test(cmd) && minute === 0) minute = 30;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

function formatAgendaSummary(events: readonly NixAgendaEvent[], now: Date): string {
  const today = nixDayKey(now);
  const todayEvents = events.filter((e) => e.day === today);
  if (todayEvents.length > 0) {
    const titles = todayEvents.slice(0, 4).map((e) => e.title).join(", ");
    return todayEvents.length === 1
      ? `Hoje na sua agenda você tem: ${titles}.`
      : `Hoje você tem ${todayEvents.length} eventos na agenda: ${titles}.`;
  }
  const upcoming = [...events]
    .filter((e) => e.day > today)
    .sort((a, b) => a.day.localeCompare(b.day) || a.id - b.id);
  if (upcoming.length > 0) {
    const next = upcoming[0];
    const [y, m, d] = next.day.split("-");
    return `Hoje a agenda está livre. O próximo evento é "${next.title}" em ${d}/${m}/${y}.`;
  }
  return "Sua miniagenda local está livre — nenhum evento marcado.";
}

/**
 * Avalia uma transcrição de voz ou texto no Fast Path antes do LLM.
 * Execução síncrona, determinística e livre de I/O (< 1 ms).
 */
export function routeFastPathIntent(rawInput: string, context: FastPathContext = {}): FastPathResult {
  const started = nowHighResMs();
  const normFull = normalizeCommand(rawInput);
  const cmd = stripWakePrefix(normFull);
  const now = context.now ?? new Date();
  const doneMs = () => Number((nowHighResMs() - started).toFixed(3));

  if (!cmd || cmd.length > 140) {
    return {
      matched: false,
      transition: { voiceCategory: "thinking", expression: "thinking" },
      elapsedMs: doneMs(),
    };
  }

  // 1. Horas atuais (suporta Audio Stitching offline!)
  if (
    /^(?:me\s+(?:diz|diga|fala|fale|informa)\s+)?(?:que\s+horas?\s+(?:sao|e|tem)|qual\s+(?:e\s+)?a\s+hora|horas?\s+agora|horario\s+atual|que\s+horario\s+e)$/.test(
      cmd,
    )
  ) {
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const hh = String(hours).padStart(2, "0");
    const mm = String(minutes).padStart(2, "0");
    return {
      matched: true,
      intent: "time",
      replyText: `Agora são ${hh}:${mm}.`,
      expression: "happy",
      action: { kind: "none" },
      voicePlan: { kind: "time", hours, minutes },
      elapsedMs: doneMs(),
    };
  }

  // 2. Data atual
  if (
    /^(?:me\s+(?:diz|diga|fala|fale)\s+)?(?:que\s+dia\s+(?:e\s+)?hoje|qual\s+(?:e\s+)?a\s+data(?:\s+de\s+hoje)?|data\s+de\s+hoje|qual\s+(?:o\s+)?dia\s+da\s+semana(?:\s+hoje)?)$/.test(
      cmd,
    )
  ) {
    const weekday = PT_WEEKDAYS[now.getDay()];
    const day = now.getDate();
    const month = PT_MONTHS[now.getMonth()];
    const year = now.getFullYear();
    return {
      matched: true,
      intent: "date",
      replyText: `Hoje é ${weekday}, ${day} de ${month} de ${year}.`,
      expression: "happy",
      action: { kind: "none" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }

  // 3. Criar alarme (AlarmClock Intent)
  if (
    /\b(?:alarme|despertador|me\s+acorda|me\s+acorde|acordar)\b/.test(cmd) &&
    !/\b(?:cancelar|apagar|remover)\b/.test(cmd)
  ) {
    const parsedTime = parseClockTimePtBr(cmd);
    if (parsedTime) {
      const hh = String(parsedTime.hour).padStart(2, "0");
      const mm = String(parsedTime.minute).padStart(2, "0");
      const labelMatch = /\b(?:para|pra|chamado|com\s+nome|sobre)\s+([a-z0-9\s]{2,40})$/.exec(cmd);
      const message =
        labelMatch && !/^\d/.test(labelMatch[1]) ? labelMatch[1].trim() : "Alarme NIX & Amber";
      return {
        matched: true,
        intent: "set_alarm",
        replyText: `Alarme definido para ${hh}:${mm}.`,
        expression: "wink",
        action: { kind: "set_alarm", hour: parsedTime.hour, minute: parsedTime.minute, message },
        voicePlan: { kind: "time", hours: parsedTime.hour, minutes: parsedTime.minute },
        elapsedMs: doneMs(),
      };
    }
  }

  // 4. Timers (criar, consultar, cancelar)
  if (/\b(?:cancelar|cancela|parar|para|apagar|apaga|limpar)\s+(?:o\s+|os\s+)?(?:timer|temporizador|cronometro)s?\b/.test(cmd)) {
    return {
      matched: true,
      intent: "cancel_timers",
      replyText: "Pronto, cancelei os timers ativos.",
      expression: "neutral",
      action: { kind: "cancel_timers" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }

  if (/\b(?:quanto(?:\s+tempo)?\s+falta|status|ver|mostrar)\b.*\b(?:timer|temporizador)\b/.test(cmd)) {
    const active = (context.activeTimers ?? []).filter((t) => !t.finished);
    if (active.length === 0) {
      return {
        matched: true,
        intent: "query_timers",
        replyText: "Não há nenhum timer ativo no momento.",
        expression: "neutral",
        action: { kind: "query_timers" },
        voicePlan: { kind: "category", category: "confirm" },
        elapsedMs: doneMs(),
      };
    }
    const next = active[0];
    return {
      matched: true,
      intent: "query_timers",
      replyText: `Faltam ${describeDurationPtBr(next.remainingSeconds)} no timer "${next.label}" (${next.formattedRemaining}).`,
      expression: "happy",
      action: { kind: "query_timers" },
      voicePlan: { kind: "timer_remaining", remainingSeconds: next.remainingSeconds },
      elapsedMs: doneMs(),
    };
  }

  if (/\b(?:timer|temporizador|contagem\s+regressiva|me\s+avisa\s+em|me\s+avise\s+em)\b/.test(cmd)) {
    const durationSeconds = parseDurationPtBr(cmd);
    if (durationSeconds !== null) {
      const labelMatch = /\b(?:para\s+o?|pra\s+o?|de\s+nome)\s+([a-z][a-z0-9\s]{1,32})$/.exec(cmd);
      const label = labelMatch ? labelMatch[1].trim() : "Timer";
      return {
        matched: true,
        intent: "set_timer",
        replyText: `Timer de ${describeDurationPtBr(durationSeconds)} iniciado.`,
        expression: "wink",
        action: { kind: "set_timer", durationSeconds, label },
        voicePlan: { kind: "timer_set", durationSeconds },
        elapsedMs: doneMs(),
      };
    }
  }

  // 5. Lanterna
  if (/\blanterna\b|\bflash\b/.test(cmd)) {
    if (/\b(?:desliga|desligar|apaga|apagar|desativa|desativar|off)\b/.test(cmd)) {
      return {
        matched: true,
        intent: "flashlight",
        replyText: "Lanterna desligada.",
        expression: "neutral",
        action: { kind: "flashlight", enabled: false },
        voicePlan: { kind: "category", category: "confirm" },
        elapsedMs: doneMs(),
      };
    }
    if (/\b(?:liga|ligar|acende|acender|ativa|ativar|on)\b/.test(cmd)) {
      return {
        matched: true,
        intent: "flashlight",
        replyText: "Lanterna ligada.",
        expression: "happy",
        action: { kind: "flashlight", enabled: true },
        voicePlan: { kind: "category", category: "confirm" },
        elapsedMs: doneMs(),
      };
    }
  }

  // 6. Controle básico de mídia e volume
  if (/^(?:pausa|pausar|pause)(?:\s+(?:a\s+)?(?:musica|midia|som|reproducao|video))?$/.test(cmd)) {
    return {
      matched: true,
      intent: "media",
      replyText: "Mídia pausada.",
      expression: "neutral",
      action: { kind: "media_control", command: "pause" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }
  if (/^(?:continua|continuar|retoma|retomar|toca|tocar|play|despausa|despausar)(?:\s+(?:a\s+)?(?:musica|midia|som|reproducao|video))?$/.test(cmd)) {
    return {
      matched: true,
      intent: "media",
      replyText: "Continuando a reprodução.",
      expression: "happy",
      action: { kind: "media_control", command: "play" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }
  if (/\b(?:proxima\s+(?:faixa|musica)|pula(?:r)?\s+(?:a\s+)?(?:faixa|musica)|avanca(?:r)?\s+musica|next\s+track)\b/.test(cmd)) {
    return {
      matched: true,
      intent: "media",
      replyText: "Avançando para a próxima faixa.",
      expression: "happy",
      action: { kind: "media_control", command: "next" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }
  if (/\b(?:faixa\s+anterior|musica\s+anterior|volta(?:r)?\s+(?:a\s+)?musica)\b/.test(cmd)) {
    return {
      matched: true,
      intent: "media",
      replyText: "Voltando para a faixa anterior.",
      expression: "happy",
      action: { kind: "media_control", command: "previous" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }
  const volumeSetMatch = /\bvolume\s+(?:em|para|no|a)?\s*(\d{1,3})\s*%?\b/.exec(cmd);
  if (volumeSetMatch) {
    const percent = Math.max(0, Math.min(100, Number(volumeSetMatch[1])));
    return {
      matched: true,
      intent: "media",
      replyText: `Volume ajustado para ${percent}%.`,
      expression: "neutral",
      action: { kind: "media_control", command: "set_volume", percent },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }
  if (/\b(?:aumenta|aumentar|sobe|subir|mais)\s+(?:o\s+)?(?:volume|som)\b/.test(cmd)) {
    return {
      matched: true,
      intent: "media",
      replyText: "Aumentando o volume.",
      expression: "neutral",
      action: { kind: "media_control", command: "volume_up" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }
  if (/\b(?:diminui|diminuir|abaixa|abaixar|baixa|baixar|menos)\s+(?:o\s+)?(?:volume|som)\b/.test(cmd)) {
    return {
      matched: true,
      intent: "media",
      replyText: "Diminuindo o volume.",
      expression: "neutral",
      action: { kind: "media_control", command: "volume_down" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }
  if (/\b(?:silencia|silenciar|muta|mutar|tira(?:r)?\s+o\s+som)\b/.test(cmd)) {
    return {
      matched: true,
      intent: "media",
      replyText: "Áudio silenciado.",
      expression: "neutral",
      action: { kind: "media_control", command: "mute" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }

  // 7. Miniagenda local (abrir para agendar ou consultar compromissos)
  if (isNixAgendaCommand(rawInput)) {
    return {
      matched: true,
      intent: "agenda_open",
      replyText: "Abrindo sua miniagenda local.",
      expression: "happy",
      action: { kind: "open_agenda" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }
  if (
    /\b(?:agenda|compromissos?|eventos?)\b/.test(cmd) &&
    /\b(?:hoje|proximo|proximos|ver|mostrar|quais|tenho|minha|consultar|ler)\b/.test(cmd)
  ) {
    return {
      matched: true,
      intent: "agenda_query",
      replyText: formatAgendaSummary(context.agendaEvents ?? [], now),
      expression: "happy",
      action: { kind: "none" },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }

  // 8. Webhooks HTTP locais configuráveis (Home Assistant / automação residencial)
  const webhooks = context.webhooks ?? [];
  for (const rule of webhooks) {
    if (!isPrivateLanUrl(rule.url)) continue;
    const hit = rule.triggers.some((trig) => {
      const tNorm = normalizeCommand(trig);
      return tNorm.length >= 3 && (cmd === tNorm || cmd.includes(tNorm));
    });
    if (hit) {
      return {
        matched: true,
        intent: "local_webhook",
        replyText: rule.confirmationText || `Executando automação local "${rule.name}".`,
        expression: "wink",
        action: {
          kind: "local_webhook",
          ruleId: rule.id,
          name: rule.name,
          url: rule.url,
          method: rule.method ?? "POST",
          headers: rule.headers,
          bodyJson: rule.bodyJson,
        },
        voicePlan: { kind: "category", category: "confirm" },
        elapsedMs: doneMs(),
      };
    }
  }

  // 9. Abrir aplicativos instalados
  const openAppMatch = /^(?:abre|abrir|abra|inicia|iniciar|executa|executar)\s+(?:o\s+|a\s+)?(?:app\s+|aplicativo\s+)?([a-z0-9][a-z0-9\s._+-]{1,40})$/.exec(
    cmd,
  );
  if (openAppMatch) {
    const query = openAppMatch[1].trim();
    if (query === "agenda" || query === "minha agenda" || query === "miniagenda") {
      return {
        matched: true,
        intent: "agenda_open",
        replyText: "Abrindo sua miniagenda local.",
        expression: "happy",
        action: { kind: "open_agenda" },
        voicePlan: { kind: "category", category: "confirm" },
        elapsedMs: doneMs(),
      };
    }
    return {
      matched: true,
      intent: "open_app",
      replyText: `Abrindo ${query}.`,
      expression: "happy",
      action: { kind: "open_app", appQuery: query },
      voicePlan: { kind: "category", category: "confirm" },
      elapsedMs: doneMs(),
    };
  }

  // Sem correspondência no Fast Path -> acionar transição `thinking` e encaminhar ao LLM
  return {
    matched: false,
    transition: { voiceCategory: "thinking", expression: "thinking" },
    elapsedMs: doneMs(),
  };
}
