import assert from "node:assert/strict";
import { test } from "node:test";
import { createNixAgenda, isNixAgendaCommand, nixAgendaWeeks, nixDayKey } from "../nix-agenda.js";

test("accepts a complete agenda command with or without the wake word", () => {
  for (const phrase of ["NIX, marcar na agenda!", "marcar na agenda", "Nix, marque um evento na minha agenda por favor"]) {
    assert.equal(isNixAgendaCommand(phrase), true, phrase);
  }
  for (const phrase of ["Nix, como marcar na agenda?", "Não marque na agenda", "marca na agenda de alguém", "Nix"]) {
    assert.equal(isNixAgendaCommand(phrase), false, phrase);
  }
});

test("uses civil dates and renders all days in a leap month", () => {
  assert.equal(nixDayKey(new Date(2028, 1, 29, 23, 50)), "2028-02-29");
  const weeks = nixAgendaWeeks(new Date(2028, 1, 29, 12));
  assert.ok(weeks.every((row) => row.length === 7));
  assert.equal(weeks[0][0], null);
  assert.deepEqual(weeks.flat().flatMap((day) => day ? [day.getDate()] : []),
    Array.from({ length: 29 }, (_, index) => index + 1));
});

test("keeps events on their selected day across reload and retries a failed save", async () => {
  let stored: string | null = null;
  let failNextWrite = true;
  const storage = {
    getItem: async () => stored,
    setItem: async (_key: string, value: string) => {
      if (failNextWrite) { failNextWrite = false; throw new Error("write failed"); }
      stored = value;
    },
  };
  const agenda = createNixAgenda(storage);
  await assert.rejects(agenda.add("2028-02-29", "Reunião"), /write failed/);
  assert.deepEqual(await agenda.load(), []);
  const [first, final] = await Promise.all([
    agenda.add("2028-02-29", " Reunião "),
    agenda.add("2028-03-01", "Consulta"),
  ]);
  assert.equal(first.length, 1);
  assert.deepEqual(final.map(({ day, title }) => [day, title]), [
    ["2028-02-29", "Reunião"], ["2028-03-01", "Consulta"],
  ]);
  assert.notEqual(final[0].id, final[1].id);
  assert.deepEqual(await createNixAgenda(storage).load(), final);
  await assert.rejects(agenda.add("2027-02-29", "Dia inválido"));
  await assert.rejects(agenda.add("2028-02-29", "   "));
});
