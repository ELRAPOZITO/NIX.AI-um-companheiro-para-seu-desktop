const STORAGE_KEY = "nix-agenda-events";
export const nixEventTitleLimit = 120;

export interface NixAgendaEvent {
  id: number;
  day: string;
  title: string;
  googleEventId?: string;
  googleCalendarId?: string;
  googleSyncedAt?: number;
  googleSyncError?: string;
}

interface AgendaStorage {
  getItem(key: string): Promise<string | null | undefined>;
  setItem(key: string, value: string): Promise<unknown>;
}

export function isNixAgendaCommand(text: string): boolean {
  const normalized = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return /^(?:nix )?(?:marcar|marque|agendar)(?: (?:um )?evento)? na (?:minha )?agenda(?: por favor)?$/.test(normalized)
    || /^(?:nix )?agendar(?: (?:um )?evento)?$/.test(normalized);
}

export function nixDayKey(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0"))
    .join("-");
}

export function isNixDayKey(day: unknown): day is string {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const [year, month, date] = day.split("-").map(Number);
  return year >= 1000 && nixDayKey(new Date(year, month - 1, date, 12)) === day;
}

export function nixAgendaWeeks(month: Date): Array<Array<Date | null>> {
  const year = month.getFullYear();
  const index = month.getMonth();
  const offset = new Date(year, index, 1, 12).getDay();
  const days = new Date(year, index + 1, 0, 12).getDate();
  return Array.from({ length: Math.ceil((offset + days) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const day = week * 7 + weekday - offset + 1;
      return day < 1 || day > days ? null : new Date(year, index, day, 12);
    }));
}

function normalizeStoredEvent(raw: unknown): NixAgendaEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  if (
    !Number.isSafeInteger(item.id) ||
    (item.id as number) <= 0 ||
    !isNixDayKey(item.day) ||
    typeof item.title !== "string" ||
    !item.title.trim()
  ) {
    return null;
  }
  const event: NixAgendaEvent = {
    id: item.id as number,
    day: item.day,
    title: item.title,
  };
  if (typeof item.googleEventId === "string" && item.googleEventId.trim()) {
    event.googleEventId = item.googleEventId.trim();
  }
  if (typeof item.googleCalendarId === "string" && item.googleCalendarId.trim()) {
    event.googleCalendarId = item.googleCalendarId.trim();
  }
  if (typeof item.googleSyncedAt === "number" && Number.isFinite(item.googleSyncedAt) && item.googleSyncedAt > 0) {
    event.googleSyncedAt = Math.trunc(item.googleSyncedAt);
  }
  if (typeof item.googleSyncError === "string" && item.googleSyncError.trim()) {
    event.googleSyncError = item.googleSyncError.trim().slice(0, 240);
  }
  return event;
}

export function createNixAgenda(storage: AgendaStorage) {
  let snapshot: Promise<readonly NixAgendaEvent[]> | undefined;
  let writes = Promise.resolve();
  const load = () => snapshot ??= storage.getItem(STORAGE_KEY).then((stored) => {
    if (stored == null) return [];
    const data: unknown = JSON.parse(stored);
    if (!Array.isArray(data)) {
      throw new Error("Invalid NIX agenda data");
    }
    const parsed: NixAgendaEvent[] = [];
    for (const entry of data) {
      const normalized = normalizeStoredEvent(entry);
      if (!normalized) throw new Error("Invalid NIX agenda data");
      parsed.push(normalized);
    }
    return parsed;
  }).catch((error) => {
    snapshot = undefined;
    throw error;
  });

  function mutate(
    updater: (previous: readonly NixAgendaEvent[]) => readonly NixAgendaEvent[],
  ): Promise<readonly NixAgendaEvent[]> {
    const write = writes.then(async () => {
      const previous = await load();
      const next = updater(previous);
      await storage.setItem(STORAGE_KEY, JSON.stringify(next));
      snapshot = Promise.resolve(next);
      return next;
    });
    writes = write.then(() => {}, () => {});
    return write;
  }

  function add(day: string, title: string): Promise<readonly NixAgendaEvent[]> {
    const name = title.trim();
    if (!isNixDayKey(day) || !name || name.length > nixEventTitleLimit) {
      return Promise.reject(new Error("Invalid NIX agenda event"));
    }
    return mutate((previous) => {
      const id = previous.reduce((next, event) => Math.max(next, event.id + 1), Date.now());
      return [...previous, { id, day, title: name }];
    });
  }

  function remove(id: number): Promise<readonly NixAgendaEvent[]> {
    if (!Number.isSafeInteger(id) || id <= 0) {
      return Promise.reject(new Error("Invalid NIX agenda event id"));
    }
    return mutate((previous) => previous.filter((event) => event.id !== id));
  }

  function markGoogleSynced(
    id: number,
    sync: { readonly calendarId: string; readonly eventId: string; readonly syncedAt: number },
  ): Promise<readonly NixAgendaEvent[]> {
    const calendarId = sync.calendarId.trim();
    const eventId = sync.eventId.trim();
    if (!Number.isSafeInteger(id) || id <= 0 || !calendarId || !eventId || !Number.isFinite(sync.syncedAt)) {
      return Promise.reject(new Error("Invalid Google Calendar sync metadata"));
    }
    return mutate((previous) => previous.map((event) => {
      if (event.id !== id) return event;
      return {
        id: event.id,
        day: event.day,
        title: event.title,
        googleEventId: eventId,
        googleCalendarId: calendarId,
        googleSyncedAt: Math.trunc(sync.syncedAt),
      };
    }));
  }

  function markGoogleSyncError(id: number, error: string): Promise<readonly NixAgendaEvent[]> {
    const detail = error.trim().slice(0, 240);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return Promise.reject(new Error("Invalid NIX agenda event id"));
    }
    return mutate((previous) => previous.map((event) => {
      if (event.id !== id) return event;
      return {
        ...event,
        ...(detail ? { googleSyncError: detail } : {}),
      };
    }));
  }

  async function upcoming(fromDay: string, limit = 12): Promise<readonly NixAgendaEvent[]> {
    if (!isNixDayKey(fromDay)) return [];
    const items = await load();
    const safeLimit = Math.max(1, Math.min(50, Math.trunc(limit)));
    return [...items]
      .filter((event) => event.day >= fromDay)
      .sort((a, b) => a.day.localeCompare(b.day) || a.id - b.id)
      .slice(0, safeLimit);
  }

  return { load, add, remove, markGoogleSynced, markGoogleSyncError, upcoming };
}
