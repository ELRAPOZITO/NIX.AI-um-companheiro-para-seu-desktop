import assert from "node:assert/strict";
import { test } from "node:test";
import { createNixAgenda } from "../nix-agenda.js";
import {
  countPendingGoogleCalendarEvents,
  formatGoogleCalendarSyncSummary,
  needsGoogleCalendarSync,
  nixAgendaDayUtcRange,
  parseNixGoogleCalendarConfig,
  parseNixGoogleCalendars,
  sanitizeCalendarDetail,
  selectPreferredGoogleCalendar,
  syncNixAgendaEventsToGoogle,
  syncNixAgendaEventToGoogle,
} from "../nix-google-calendar.js";
import {
  formatNixGoogleHomeSummary,
  matchNixGoogleHomeDevice,
  normalizeNixGoogleHomeDevices,
} from "../nix-google-home.js";

function createMemoryStorage(initial?: string | null) {
  let value: string | null = initial ?? null;
  return {
    getItem: async () => value,
    setItem: async (_key: string, next: string) => {
      value = next;
    },
    readRaw: () => value,
  };
}

test("nixAgendaDayUtcRange converts civil dates to exact UTC midnight all-day boundaries", () => {
  const leap = nixAgendaDayUtcRange("2028-02-29");
  assert.equal(leap.startUtcMs, Date.UTC(2028, 1, 29, 0, 0, 0));
  assert.equal(leap.endUtcMs, Date.UTC(2028, 2, 1, 0, 0, 0));
  assert.equal(leap.endUtcMs - leap.startUtcMs, 86_400_000);

  const yearRoll = nixAgendaDayUtcRange("2026-12-31");
  assert.equal(yearRoll.startUtcMs, Date.UTC(2026, 11, 31, 0, 0, 0));
  assert.equal(yearRoll.endUtcMs, Date.UTC(2027, 0, 1, 0, 0, 0));

  assert.throws(() => nixAgendaDayUtcRange("2027-02-29"), /ERR_INVALID_DAY/);
});

test("parseNixGoogleCalendars and selectPreferredGoogleCalendar prioritize saved, matching Google email, and primary", () => {
  const raw = JSON.stringify([
    { id: "1", name: "Local", accountName: "phone", accountType: "LOCAL", isGoogle: false, isPrimary: true },
    { id: "2", name: "Trabalho", accountName: "work@gmail.com", accountType: "com.google", isGoogle: true, isPrimary: false },
    { id: "3", name: "Pessoal", accountName: "user@gmail.com", accountType: "com.google", isGoogle: true, isPrimary: true },
    { id: "3", name: "Duplicado", accountName: "user@gmail.com", accountType: "com.google", isGoogle: true, isPrimary: true },
  ]);
  const calendars = parseNixGoogleCalendars(raw);
  assert.equal(calendars.length, 3);
  assert.equal(calendars[0].id, "3");

  assert.equal(selectPreferredGoogleCalendar(calendars, "user@gmail.com")?.id, "3");
  assert.equal(selectPreferredGoogleCalendar(calendars, "work@gmail.com")?.id, "2");
  assert.equal(selectPreferredGoogleCalendar(calendars, "user@gmail.com", "2")?.id, "2");
  assert.equal(selectPreferredGoogleCalendar(calendars, "other@gmail.com")?.id, "3");
  assert.equal(selectPreferredGoogleCalendar([calendars[2]], "user@gmail.com"), null);
});

test("parseNixGoogleCalendarConfig requires calendarId to consider sync enabled", () => {
  assert.deepEqual(parseNixGoogleCalendarConfig(null), {
    enabled: false,
    calendarId: "",
    calendarName: "",
    accountName: "",
  });
  assert.equal(parseNixGoogleCalendarConfig(JSON.stringify({ enabled: true, calendarId: "" })).enabled, false);
  const valid = parseNixGoogleCalendarConfig(JSON.stringify({
    enabled: true,
    calendarId: "7",
    calendarName: "Agenda Principal",
    accountName: "user@gmail.com",
  }));
  assert.equal(valid.enabled, true);
  assert.equal(valid.calendarId, "7");
});

test("createNixAgenda preserves legacy events and syncs idempotently to Google Calendar without duplicates", async () => {
  const legacy = JSON.stringify([
    { id: 101, day: "2026-12-10", title: "Dentista" },
  ]);
  const storage = createMemoryStorage(legacy);
  const agenda = createNixAgenda(storage);

  const loaded = await agenda.load();
  assert.equal(loaded.length, 1);
  assert.equal(needsGoogleCalendarSync(loaded[0], "42"), true);

  await agenda.add("2026-12-12", "Reunião NIX");
  let nextEventId = 500;
  let failSecond = true;
  const calls: Array<{ title: string; calendarId: string; startUtcMs: number; endUtcMs: number }> = [];

  const bridge = {
    async upsertEvent(input: { calendarId: string; title: string; startUtcMs: number; endUtcMs: number; description: string }) {
      calls.push({ title: input.title, calendarId: input.calendarId, startUtcMs: input.startUtcMs, endUtcMs: input.endUtcMs });
      if (input.title === "Reunião NIX" && failSecond) {
        failSecond = false;
        return { ok: false, error: "Google Agenda [stage=android.calendar.write code=ERR_WRITE]: sem conexão" };
      }
      return { ok: true, eventId: String(++nextEventId) };
    },
  };

  const firstRun = await syncNixAgendaEventsToGoogle(agenda, { calendarId: "42", locale: "pt-BR", nowMs: () => 1_700_000_000_000 }, bridge);
  assert.equal(firstRun.synced, 1);
  assert.equal(firstRun.failed, 1);
  assert.equal(firstRun.skipped, 0);
  assert.equal(firstRun.events[0].googleEventId, "501");
  assert.equal(firstRun.events[0].googleCalendarId, "42");
  assert.ok(firstRun.events[1].googleSyncError?.includes("ERR_WRITE"));
  assert.equal(countPendingGoogleCalendarEvents(firstRun.events, "42"), 1);

  // Segunda rodada reenvia apenas o evento pendente e pula o já sincronizado
  const secondRun = await syncNixAgendaEventsToGoogle(agenda, { calendarId: "42", locale: "pt-BR", nowMs: () => 1_700_000_005_000 }, bridge);
  assert.equal(secondRun.synced, 1);
  assert.equal(secondRun.failed, 0);
  assert.equal(secondRun.skipped, 1);
  assert.equal(secondRun.events[1].googleEventId, "502");
  assert.equal(secondRun.events[1].googleSyncError, undefined);
  assert.equal(countPendingGoogleCalendarEvents(secondRun.events, "42"), 0);
  assert.equal(calls.length, 3);

  // Terceira rodada não cria duplicatas
  const thirdRun = await syncNixAgendaEventsToGoogle(agenda, { calendarId: "42", locale: "pt-BR" }, bridge);
  assert.equal(thirdRun.synced, 0);
  assert.equal(thirdRun.skipped, 2);
  assert.equal(calls.length, 3);
  assert.match(formatGoogleCalendarSyncSummary(thirdRun, "pt-BR"), /já estão sincronizados/);

  // Persistência sobrevive a recarga e remoção limpa corretamente
  const reloaded = await createNixAgenda(storage).load();
  assert.equal(reloaded[0].googleEventId, "501");
  assert.equal(reloaded[1].googleEventId, "502");
  const afterRemove = await agenda.remove(reloaded[0].id);
  assert.equal(afterRemove.length, 1);
  assert.equal(afterRemove[0].title, "Reunião NIX");
});

test("syncNixAgendaEventToGoogle rejects unconfirmed native responses and redacts credentials", async () => {
  const agenda = createNixAgenda(createMemoryStorage());
  const [event] = await agenda.add("2026-12-20", "Consulta");
  const outcome = await syncNixAgendaEventToGoogle(
    agenda,
    event,
    { calendarId: "9", locale: "pt-BR" },
    {
      async upsertEvent() {
        return { ok: true, eventId: "" };
      },
    },
  );
  assert.equal(outcome.ok, false);
  assert.match(outcome.error ?? "", /ERR_UNCONFIRMED/);
  assert.equal(outcome.events[0].googleEventId, undefined);
  assert.equal(
    sanitizeCalendarDetail("HTTP 401 Bearer secret.jwt.token ?access_token=abc123"),
    "HTTP 401 Bearer [redacted] ?access_token=[redacted]",
  );
});

test("normalizeNixGoogleHomeDevices, matchNixGoogleHomeDevice, and summary handle accents and ambiguity", () => {
  const devices = normalizeNixGoogleHomeDevices([
    { id: "l2", name: "Luminária", room: "Quarto", home: "Casa", kind: "light", canToggle: true, isOn: false },
    { id: "l1", name: "Abajur", room: "Sala", home: "Casa", kind: "light", canToggle: true, isOn: true },
    { id: "p1", name: "Luminária", room: "Escritório", home: "Casa", kind: "plug", canToggle: true, isOn: true },
    { id: "l1", name: "Duplicado", room: "Sala", home: "Casa", kind: "light", canToggle: false },
  ]);
  assert.equal(devices.length, 3);
  assert.equal(devices[0].id, "l1");

  const exact = matchNixGoogleHomeDevice(devices, "abajur");
  assert.equal(exact.kind, "matched");
  if (exact.kind === "matched") assert.equal(exact.device.id, "l1");

  const ambiguous = matchNixGoogleHomeDevice(devices, "luminaria");
  assert.equal(ambiguous.kind, "ambiguous");
  if (ambiguous.kind === "ambiguous") assert.equal(ambiguous.candidates.length, 2);

  const disambiguated = matchNixGoogleHomeDevice(devices, "luminaria", "escritorio");
  assert.equal(disambiguated.kind, "matched");
  if (disambiguated.kind === "matched") assert.equal(disambiguated.device.id, "p1");

  const missing = matchNixGoogleHomeDevice(devices, "ventilador");
  assert.equal(missing.kind, "not_found");

  const summary = formatNixGoogleHomeSummary(devices, "pt-BR");
  assert.match(summary, /3 dispositivos/);
  assert.match(summary, /Abajur \(Sala\) ligado/);
});
