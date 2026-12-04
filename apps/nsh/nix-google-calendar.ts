import { isNixDayKey, type createNixAgenda, type NixAgendaEvent } from "./nix-agenda.js";

export type NixCalendarPermissionState = "granted" | "denied" | "undetermined" | "unavailable";

export interface NixGoogleCalendarAccount {
  readonly id: string;
  readonly name: string;
  readonly accountName: string;
  readonly accountType: string;
  readonly isGoogle: boolean;
  readonly isPrimary: boolean;
}

export interface NixGoogleCalendarConfig {
  readonly enabled: boolean;
  readonly calendarId: string;
  readonly calendarName: string;
  readonly accountName: string;
}

export const defaultNixGoogleCalendarConfig: NixGoogleCalendarConfig = {
  enabled: false,
  calendarId: "",
  calendarName: "",
  accountName: "",
};

export interface NixGoogleCalendarUpsertInput {
  readonly calendarId: string;
  readonly title: string;
  readonly startUtcMs: number;
  readonly endUtcMs: number;
  readonly description: string;
  readonly existingEventId?: string;
}

export interface NixGoogleCalendarUpsertResult {
  readonly ok: boolean;
  readonly eventId?: string;
  readonly error?: string;
}

export interface NixGoogleCalendarSyncBridge {
  upsertEvent(input: NixGoogleCalendarUpsertInput): Promise<NixGoogleCalendarUpsertResult>;
}

export interface NixGoogleCalendarSyncReport {
  readonly synced: number;
  readonly failed: number;
  readonly skipped: number;
  readonly lastError: string;
  readonly events: readonly NixAgendaEvent[];
}

export function sanitizeCalendarDetail(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/([?&](?:key|token|access_token|refresh_token)=)[^&\s]+/gi, "$1[redacted]")
    .trim()
    .slice(0, 240);
}

/**
 * Converte uma data civil `YYYY-MM-DD` para o intervalo UTC de evento de dia inteiro
 * exigido pelo `CalendarContract.Events` (`ALL_DAY = 1`, `EVENT_TIMEZONE = "UTC"`),
 * evitando deslocamento de 1 dia em fusos negativos como o Brasil (UTC-3).
 */
export function nixAgendaDayUtcRange(day: string): { startUtcMs: number; endUtcMs: number } {
  if (!isNixDayKey(day)) {
    throw new Error("Google Agenda [stage=calendar.date code=ERR_INVALID_DAY]: data inválida.");
  }
  const [year, month, date] = day.split("-").map(Number);
  const startUtcMs = Date.UTC(year, month - 1, date, 0, 0, 0, 0);
  const endUtcMs = Date.UTC(year, month - 1, date + 1, 0, 0, 0, 0);
  return { startUtcMs, endUtcMs };
}

export function parseNixGoogleCalendarConfig(raw: string | null | undefined): NixGoogleCalendarConfig {
  if (!raw || !raw.trim()) return defaultNixGoogleCalendarConfig;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return defaultNixGoogleCalendarConfig;
    const calendarId = typeof parsed.calendarId === "string" ? parsed.calendarId.trim().slice(0, 64) : "";
    const calendarName = typeof parsed.calendarName === "string" ? parsed.calendarName.trim().slice(0, 120) : "";
    const accountName = typeof parsed.accountName === "string" ? parsed.accountName.trim().slice(0, 160) : "";
    const enabled = parsed.enabled === true && Boolean(calendarId);
    return { enabled, calendarId, calendarName, accountName };
  } catch {
    return defaultNixGoogleCalendarConfig;
  }
}

export function parseNixGoogleCalendars(raw: string | null | undefined): NixGoogleCalendarAccount[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const list: NixGoogleCalendarAccount[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Record<string, unknown>;
      const id = String(item.id ?? "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const accountName = typeof item.accountName === "string" ? item.accountName.trim() : "";
      const accountType = typeof item.accountType === "string" ? item.accountType.trim() : "";
      const name = typeof item.name === "string" && item.name.trim()
        ? item.name.trim()
        : accountName || `Calendário ${id}`;
      const isGoogle = item.isGoogle === true || accountType === "com.google";
      const isPrimary = item.isPrimary === true;
      list.push({ id, name, accountName, accountType, isGoogle, isPrimary });
    }
    return list.sort((a, b) => {
      if (a.isGoogle !== b.isGoogle) return a.isGoogle ? -1 : 1;
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  } catch {
    return [];
  }
}

/**
 * Seleciona o calendário preferencial para sincronização:
 * 1) calendário já salvo (se ainda existir no aparelho);
 * 2) calendário Google primário da conta logada no NIX;
 * 3) qualquer calendário Google da conta logada;
 * 4) primeiro calendário Google primário;
 * 5) primeiro calendário Google gravável.
 */
export function selectPreferredGoogleCalendar(
  calendars: readonly NixGoogleCalendarAccount[],
  preferredEmail?: string | null,
  savedCalendarId?: string | null,
): NixGoogleCalendarAccount | null {
  if (calendars.length === 0) return null;
  if (savedCalendarId) {
    const existing = calendars.find((item) => item.id === savedCalendarId);
    if (existing) return existing;
  }
  const email = (preferredEmail ?? "").trim().toLowerCase();
  const googleCalendars = calendars.filter((item) => item.isGoogle);
  if (email) {
    const exactPrimary = googleCalendars.find(
      (item) => item.isPrimary && item.accountName.toLowerCase() === email,
    );
    if (exactPrimary) return exactPrimary;
    const exactAny = googleCalendars.find(
      (item) => item.accountName.toLowerCase() === email,
    );
    if (exactAny) return exactAny;
  }
  return googleCalendars.find((item) => item.isPrimary) ?? googleCalendars[0] ?? null;
}

export function needsGoogleCalendarSync(event: NixAgendaEvent, linkedCalendarId: string): boolean {
  const targetId = linkedCalendarId.trim();
  if (!targetId) return false;
  return !(event.googleEventId && event.googleCalendarId === targetId);
}

export function countPendingGoogleCalendarEvents(
  events: readonly NixAgendaEvent[],
  linkedCalendarId: string,
): number {
  return events.filter((event) => needsGoogleCalendarSync(event, linkedCalendarId)).length;
}

export function formatCalendarOptionLabel(calendar: NixGoogleCalendarAccount): string {
  const base = calendar.name.trim();
  const account = calendar.accountName.trim();
  if (account && account.toLowerCase() !== base.toLowerCase()) {
    return `${base} (${account})`;
  }
  return base || account || calendar.id;
}

export function nixGoogleEventDescription(locale: string): string {
  if (locale === "en-US") return "Scheduled by NIX.AI";
  if (locale === "zh-CN") return "由 NIX.AI 添加的日程";
  return "Marcado pelo NIX.AI";
}

export async function syncNixAgendaEventToGoogle(
  agenda: ReturnType<typeof createNixAgenda>,
  event: NixAgendaEvent,
  target: { readonly calendarId: string; readonly locale?: string; readonly nowMs?: () => number },
  bridge: NixGoogleCalendarSyncBridge,
): Promise<{ ok: boolean; eventId?: string; error?: string; events: readonly NixAgendaEvent[] }> {
  const calendarId = target.calendarId.trim();
  if (!calendarId) {
    const error = "Google Agenda [stage=calendar.config code=ERR_NO_CALENDAR]: nenhum calendário Google vinculado.";
    const events = await agenda.markGoogleSyncError(event.id, error);
    return { ok: false, error, events };
  }
  const { startUtcMs, endUtcMs } = nixAgendaDayUtcRange(event.day);
  const existingEventId = event.googleCalendarId === calendarId ? event.googleEventId : undefined;
  const response = await bridge.upsertEvent({
    calendarId,
    title: event.title,
    startUtcMs,
    endUtcMs,
    description: nixGoogleEventDescription(target.locale ?? "pt-BR"),
    ...(existingEventId ? { existingEventId } : {}),
  });
  const confirmedId = response.eventId?.trim();
  if (response.ok && confirmedId) {
    const syncedAt = (target.nowMs ?? Date.now)();
    const events = await agenda.markGoogleSynced(event.id, {
      calendarId,
      eventId: confirmedId,
      syncedAt,
    });
    return { ok: true, eventId: confirmedId, events };
  }
  const error = sanitizeCalendarDetail(
    response.error || "Google Agenda [stage=calendar.sync code=ERR_UNCONFIRMED]: o Android não confirmou o evento criado.",
  );
  const events = await agenda.markGoogleSyncError(event.id, error);
  return { ok: false, error, events };
}

export async function syncNixAgendaEventsToGoogle(
  agenda: ReturnType<typeof createNixAgenda>,
  target: { readonly calendarId: string; readonly locale?: string; readonly nowMs?: () => number },
  bridge: NixGoogleCalendarSyncBridge,
): Promise<NixGoogleCalendarSyncReport> {
  const calendarId = target.calendarId.trim();
  let events = await agenda.load();
  if (!calendarId) {
    return {
      synced: 0,
      failed: 0,
      skipped: events.length,
      lastError: "Google Agenda [stage=calendar.config code=ERR_NO_CALENDAR]: selecione um calendário Google antes de sincronizar.",
      events,
    };
  }
  let synced = 0;
  let failed = 0;
  let skipped = 0;
  let lastError = "";
  const snapshot = [...events];
  for (const event of snapshot) {
    if (!needsGoogleCalendarSync(event, calendarId)) {
      skipped++;
      continue;
    }
    try {
      const outcome = await syncNixAgendaEventToGoogle(agenda, event, target, bridge);
      events = outcome.events;
      if (outcome.ok) {
        synced++;
      } else {
        failed++;
        if (outcome.error) lastError = outcome.error;
      }
    } catch (error) {
      failed++;
      const message = sanitizeCalendarDetail(error instanceof Error ? error.message : String(error));
      lastError = message || "Google Agenda [stage=calendar.sync code=ERR_FAILED]: falha ao sincronizar evento.";
      events = await agenda.markGoogleSyncError(event.id, lastError).catch(() => events);
    }
  }
  return { synced, failed, skipped, lastError, events };
}

export function formatGoogleCalendarSyncSummary(
  report: Pick<NixGoogleCalendarSyncReport, "synced" | "failed" | "skipped">,
  locale: string,
): string {
  if (locale === "en-US") {
    if (report.synced === 0 && report.failed === 0) return "All agenda events are already synced with Google Calendar.";
    if (report.failed === 0) return `${report.synced} event${report.synced === 1 ? "" : "s"} synced with Google Calendar.`;
    return `${report.synced} synced, ${report.failed} failed to sync with Google Calendar.`;
  }
  if (locale === "zh-CN") {
    if (report.synced === 0 && report.failed === 0) return "所有日程均已同步至 Google 日历。";
    if (report.failed === 0) return `已同步 ${report.synced} 条日程到 Google 日历。`;
    return `已同步 ${report.synced} 条，${report.failed} 条同步失败。`;
  }
  if (report.synced === 0 && report.failed === 0) return "Todos os eventos da agenda já estão sincronizados com o Google Agenda.";
  if (report.failed === 0) return `${report.synced} ${report.synced === 1 ? "evento sincronizado" : "eventos sincronizados"} com o Google Agenda.`;
  return `${report.synced} sincronizado(s) e ${report.failed} com falha no Google Agenda.`;
}
