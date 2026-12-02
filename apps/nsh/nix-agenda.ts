const STORAGE_KEY = "nix-agenda-events";
export const nixEventTitleLimit = 120;

export interface NixAgendaEvent {
  id: number;
  day: string;
  title: string;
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

function isDayKey(day: unknown): day is string {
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

export function createNixAgenda(storage: AgendaStorage) {
  let snapshot: Promise<readonly NixAgendaEvent[]> | undefined;
  let writes = Promise.resolve();
  const load = () => snapshot ??= storage.getItem(STORAGE_KEY).then((stored) => {
    if (stored == null) return [];
    const data: unknown = JSON.parse(stored);
    if (!Array.isArray(data) || !data.every((event) =>
      event && Number.isSafeInteger(event.id) && event.id > 0 && isDayKey(event.day) &&
      typeof event.title === "string" && Boolean(event.title.trim()))) {
      throw new Error("Invalid NIX agenda data");
    }
    return data as NixAgendaEvent[];
  }).catch((error) => {
    snapshot = undefined;
    throw error;
  });

  function add(day: string, title: string): Promise<readonly NixAgendaEvent[]> {
    const name = title.trim();
    if (!isDayKey(day) || !name || name.length > nixEventTitleLimit) {
      return Promise.reject(new Error("Invalid NIX agenda event"));
    }
    const write = writes.then(async () => {
      const previous = await load();
      const id = previous.reduce((next, event) => Math.max(next, event.id + 1), Date.now());
      const next = [...previous, { id, day, title: name }];
      await storage.setItem(STORAGE_KEY, JSON.stringify(next));
      snapshot = Promise.resolve(next);
      return next;
    });
    writes = write.then(() => {}, () => {});
    return write;
  }

  return { load, add };
}
