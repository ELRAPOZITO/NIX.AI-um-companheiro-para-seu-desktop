const STORAGE_KEY = "nix-reminders-v1";
export const nixReminderLimit = 40;
export const nixReminderTitleLimit = 120;

export interface NixReminder {
  readonly id: number;
  readonly title: string;
  readonly dueAt: number;
  readonly createdAt: number;
  readonly delivered: boolean;
}

interface ReminderStorage {
  getItem(key: string): Promise<string | null | undefined>;
  setItem(key: string, value: string): Promise<unknown>;
}

function isValidReminder(value: unknown): value is NixReminder {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "number" &&
    Number.isSafeInteger(item.id) &&
    item.id > 0 &&
    typeof item.title === "string" &&
    Boolean(item.title.trim()) &&
    item.title.trim().length <= nixReminderTitleLimit &&
    typeof item.dueAt === "number" &&
    Number.isFinite(item.dueAt) &&
    item.dueAt > 0 &&
    typeof item.createdAt === "number" &&
    Number.isFinite(item.createdAt) &&
    typeof item.delivered === "boolean"
  );
}

export function resolveReminderDueAt(
  input: { readonly delayMinutes?: number; readonly isoTime?: string },
  nowMs = Date.now(),
): number {
  if (!Number.isFinite(nowMs)) {
    throw new Error("Lembrete do NIX [stage=reminder.time code=ERR_INVALID_TIME]: relógio indisponível.");
  }
  if (typeof input.delayMinutes === "number") {
    if (!Number.isFinite(input.delayMinutes) || input.delayMinutes < 0.5 || input.delayMinutes > 43_200) {
      throw new Error("Lembrete do NIX [stage=reminder.time code=ERR_INVALID_DELAY]: informe entre 0,5 minuto e 30 dias.");
    }
    return Math.round(nowMs + input.delayMinutes * 60_000);
  }
  if (typeof input.isoTime === "string" && input.isoTime.trim()) {
    const parsed = Date.parse(input.isoTime.trim());
    if (!Number.isFinite(parsed) || parsed <= nowMs + 10_000 || parsed > nowMs + 30 * 86_400_000) {
      throw new Error("Lembrete do NIX [stage=reminder.time code=ERR_INVALID_TIME]: informe uma data/hora futura dentro de 30 dias.");
    }
    return parsed;
  }
  throw new Error("Lembrete do NIX [stage=reminder.time code=ERR_MISSING_TIME]: informe em quantos minutos ou a data/hora do lembrete.");
}

export function duePendingReminders(reminders: readonly NixReminder[], nowMs: number): NixReminder[] {
  if (!Number.isFinite(nowMs)) return [];
  return reminders.filter((item) => !item.delivered && item.dueAt <= nowMs);
}

export function formatNixReminderClock(dueAt: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(new Date(dueAt));
  } catch {
    const date = new Date(dueAt);
    return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  }
}

export function formatNixReminderBanner(title: string, locale: string): string {
  const lower = locale.toLowerCase();
  if (lower.startsWith("en")) return `Reminder: ${title}`;
  if (lower.startsWith("zh")) return `提醒：${title}`;
  return `Lembrete: ${title}`;
}

export function createNixReminders(storage: ReminderStorage) {
  let snapshot: Promise<readonly NixReminder[]> | undefined;
  let writes = Promise.resolve();

  const sortReminders = (list: readonly NixReminder[]) =>
    [...list].sort((a, b) => a.dueAt - b.dueAt || a.id - b.id);

  const load = (): Promise<readonly NixReminder[]> =>
    snapshot ??= storage.getItem(STORAGE_KEY).then((stored) => {
      if (stored == null || !stored.trim()) return [];
      const parsed: unknown = JSON.parse(stored);
      if (!Array.isArray(parsed)) {
        throw new Error("Lembretes do NIX [stage=reminder.storage code=ERR_CORRUPT_DATA]: lista de lembretes inválida.");
      }
      const valid = parsed.filter(isValidReminder).map((item) => ({
        ...item,
        title: item.title.trim(),
      }));
      return sortReminders(valid);
    }).catch((error) => {
      snapshot = undefined;
      throw error;
    });

  const enqueueWrite = <T>(work: () => Promise<T>): Promise<T> => {
    const result = writes.then(work);
    writes = result.then(() => {}, () => {});
    return result;
  };

  function add(input: { readonly title: string; readonly dueAt: number; readonly nowMs?: number }): Promise<{
    readonly reminder: NixReminder;
    readonly items: readonly NixReminder[];
  }> {
    const title = input.title.trim();
    const nowMs = input.nowMs ?? Date.now();
    if (!title || title.length > nixReminderTitleLimit) {
      return Promise.reject(new Error("Lembrete do NIX [stage=reminder.input code=ERR_INVALID_TITLE]: informe um título curto (até 120 caracteres)."));
    }
    if (!Number.isFinite(input.dueAt) || input.dueAt <= nowMs - 5_000) {
      return Promise.reject(new Error("Lembrete do NIX [stage=reminder.input code=ERR_INVALID_TIME]: o horário do lembrete precisa estar no futuro."));
    }
    return enqueueWrite(async () => {
      const previous = await load();
      const pending = previous.filter((item) => !item.delivered);
      if (pending.length >= nixReminderLimit) {
        throw new Error(`Lembrete do NIX [stage=reminder.storage code=ERR_LIMIT_REACHED]: limite de ${nixReminderLimit} lembretes pendentes atingido.`);
      }
      // Mantém um ID positivo de 31 bits para compatibilidade direta com requestCode/notificationId do Android
      const used = new Set(previous.map((item) => item.id));
      let id = Math.max(1, (Math.floor(nowMs) % 2_000_000_000));
      while (used.has(id)) {
        id = id >= 2_000_000_000 ? 1 : id + 1;
      }
      const reminder: NixReminder = {
        id,
        title,
        dueAt: Math.round(input.dueAt),
        createdAt: Math.round(nowMs),
        delivered: false,
      };
      // Remove entregues antigos quando ultrapassar o limite total de armazenamento
      const delivered = previous.filter((item) => item.delivered).slice(-Math.max(0, nixReminderLimit - pending.length - 1));
      const next = sortReminders([...pending, ...delivered, reminder]);
      await storage.setItem(STORAGE_KEY, JSON.stringify(next));
      snapshot = Promise.resolve(next);
      return { reminder, items: next };
    });
  }

  function remove(id: number): Promise<readonly NixReminder[]> {
    return enqueueWrite(async () => {
      const previous = await load();
      const next = previous.filter((item) => item.id !== id);
      if (next.length === previous.length) return previous;
      await storage.setItem(STORAGE_KEY, JSON.stringify(next));
      snapshot = Promise.resolve(next);
      return next;
    });
  }

  function markDelivered(id: number): Promise<{ readonly changed: boolean; readonly items: readonly NixReminder[] }> {
    return enqueueWrite(async () => {
      const previous = await load();
      let changed = false;
      const next = previous.map((item) => {
        if (item.id === id && !item.delivered) {
          changed = true;
          return { ...item, delivered: true };
        }
        return item;
      });
      if (!changed) return { changed: false, items: previous };
      await storage.setItem(STORAGE_KEY, JSON.stringify(next));
      snapshot = Promise.resolve(next);
      return { changed: true, items: next };
    });
  }

  return { load, add, remove, markDelivered };
}
