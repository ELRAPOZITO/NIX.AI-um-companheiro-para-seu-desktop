import assert from "node:assert/strict";
import { test } from "node:test";
import {
  describeWmoWeather,
  fetchNixWeather,
  formatNixWeatherBadge,
  formatNixWeatherVoiceSummary,
  isNixWeatherFresh,
  parseNixWeatherCache,
  weatherMatchesCity,
} from "../nix-weather.js";
import {
  createNixReminders,
  duePendingReminders,
  formatNixReminderBanner,
  nixReminderLimit,
  resolveReminderDueAt,
} from "../nix-reminders.js";
import {
  createNixNotificationFilter,
  formatNixNotification,
  isSensitiveNotification,
} from "../nix-notifications.js";
import { getNixSceneSpec } from "../nix-interactions.js";

test("fetches, formats, caches, and validates Open-Meteo weather with stage/code errors", async () => {
  const calls: string[] = [];
  const snapshot = await fetchNixWeather("Sao Paulo", {
    locale: "pt-BR",
    nowMs: 100_000,
    fetchImpl: async (url) => {
      calls.push(url);
      if (url.includes("geocoding-api.open-meteo.com")) {
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              results: [{
                name: "São Paulo",
                admin1: "São Paulo",
                country: "Brasil",
                latitude: -23.5505,
                longitude: -46.6333,
              }],
            };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            current: {
              temperature_2m: 24.4,
              apparent_temperature: 25.1,
              weather_code: 2,
              wind_speed_10m: 11.2,
              is_day: 1,
            },
            daily: {
              temperature_2m_max: [27.6],
              temperature_2m_min: [18.2],
              precipitation_probability_max: [20],
            },
          };
        },
      };
    },
  });

  assert.equal(calls.length, 2);
  assert.equal(snapshot.city, "São Paulo");
  assert.equal(weatherMatchesCity(snapshot, "São Paulo"), true);
  assert.equal(weatherMatchesCity(snapshot, "sao paulo"), true);
  assert.equal(weatherMatchesCity(snapshot, "a"), false);
  assert.equal(weatherMatchesCity(snapshot, "Rio de Janeiro"), false);
  assert.equal(Math.round(snapshot.temperatureC), 24);
  assert.equal(formatNixWeatherBadge(snapshot, "pt-BR"), "⛅ 24°C · São Paulo");
  assert.equal(formatNixWeatherBadge(snapshot, "pt-BR", true), "⛅ 24°C");
  const voiceSummary = formatNixWeatherVoiceSummary(snapshot, "pt-BR");
  assert.ok(voiceSummary.includes("24°C") && voiceSummary.includes("parcialmente nublado") && voiceSummary.includes("20%"));

  for (const code of [0, 1, 3, 45, 61, 71, 95]) {
    const view = describeWmoWeather(code, true, "pt-BR");
    assert.ok(getNixSceneSpec(view.scene).ms > 0, `code=${code}`);
  }

  const parsed = parseNixWeatherCache(JSON.stringify(snapshot));
  assert.deepEqual(parsed, snapshot);
  assert.equal(parseNixWeatherCache("{invalid"), null);
  assert.equal(isNixWeatherFresh(parsed, 150_000, 100_000), true);
  assert.equal(isNixWeatherFresh(parsed, 250_000, 100_000), false);
  assert.equal(isNixWeatherFresh(parsed, 50_000, 100_000), false);

  await assert.rejects(() => fetchNixWeather("  "), /stage=weather\.input code=ERR_EMPTY_CITY/);
  await assert.rejects(
    () => fetchNixWeather("Atlantis", {
      fetchImpl: async () => ({ ok: true, status: 200, async json() { return { results: [] }; } }),
    }),
    /stage=weather\.geocode code=ERR_CITY_NOT_FOUND/,
  );
  await assert.rejects(
    () => fetchNixWeather("São Paulo", {
      fetchImpl: async () => ({ ok: false, status: 503, async json() { return {}; } }),
    }),
    /stage=weather\.geocode code=ERR_HTTP status=503/,
  );
});

test("persists, sorts, delivers once (changed flag), removes, and enforces reminder limit", async () => {
  const map = new Map<string, string>();
  const storage = {
    getItem: async (key: string) => map.get(key) ?? null,
    setItem: async (key: string, value: string) => { map.set(key, value); },
  };
  const reminders = createNixReminders(storage);
  const now = 1_750_000_000_000;

  const due15 = resolveReminderDueAt({ delayMinutes: 15 }, now);
  assert.equal(due15, now + 15 * 60_000);
  const dueIso = resolveReminderDueAt({ isoTime: new Date(now + 120_000).toISOString() }, now);
  assert.equal(dueIso, now + 120_000);

  assert.throws(() => resolveReminderDueAt({ delayMinutes: 0.1 }, now), /code=ERR_INVALID_DELAY/);
  assert.throws(() => resolveReminderDueAt({ isoTime: new Date(now - 5_000).toISOString() }, now), /code=ERR_INVALID_TIME/);
  assert.throws(() => resolveReminderDueAt({}, now), /code=ERR_MISSING_TIME/);

  const added1 = await reminders.add({ title: "Tomar água", dueAt: due15, nowMs: now });
  const added2 = await reminders.add({ title: "Desligar forno", dueAt: dueIso, nowMs: now + 1 });
  assert.equal(added2.items.length, 2);
  assert.equal(added2.items[0].title, "Desligar forno");
  assert.ok(added1.reminder.id > 0 && added1.reminder.id <= 2_000_000_000);
  assert.notEqual(added1.reminder.id, added2.reminder.id);

  assert.equal(duePendingReminders(added2.items, now + 60_000).length, 0);
  const due = duePendingReminders(added2.items, now + 130_000);
  assert.equal(due.length, 1);
  assert.equal(due[0].id, added2.reminder.id);

  // Reentrant markDelivered returns changed=true only once
  const [firstDeliver, secondDeliver] = await Promise.all([
    reminders.markDelivered(added2.reminder.id),
    reminders.markDelivered(added2.reminder.id),
  ]);
  assert.equal(firstDeliver.changed, true);
  assert.equal(secondDeliver.changed, false);
  assert.equal(duePendingReminders(firstDeliver.items, now + 130_000).length, 0);

  const afterRemove = await reminders.remove(added1.reminder.id);
  assert.equal(afterRemove.length, 1);
  assert.equal(formatNixReminderBanner("Tomar água", "pt-BR"), "Lembrete: Tomar água");
  assert.equal(formatNixReminderBanner("Drink water", "en-US"), "Reminder: Drink water");

  // Pending limit enforced cleanly
  for (let i = 0; i < nixReminderLimit; i++) {
    await reminders.add({ title: `Item ${i}`, dueAt: now + 60_000 * (i + 2), nowMs: now + i + 10 });
  }
  await assert.rejects(
    () => reminders.add({ title: "Extra", dueAt: now + 999_999, nowMs: now + 1000 }),
    /code=ERR_LIMIT_REACHED/,
  );
});

test("filters opt-in notifications, redacts Latin/CJK/hyphen/long OTPs and VISIBILITY_SECRET, and prevents spam", () => {
  assert.equal(isSensitiveNotification("Banco", "Seu código de verificação é 482910"), true);
  assert.equal(isSensitiveNotification("Auth", "Your verification code: 123456"), true);
  assert.equal(isSensitiveNotification("Bank", "您的验证码是 123456"), true);
  assert.equal(isSensitiveNotification("SMS", "校验码883920请勿泄露"), true);
  assert.equal(isSensitiveNotification("Login", "Use 482-910 para confirmar"), true);
  assert.equal(isSensitiveNotification("Private", "Olá", true), true);
  assert.equal(isSensitiveNotification("WhatsApp", "Oi, vamos almoçar às 12h?"), false);

  // Keyword appearing after 120 chars is still caught before truncation
  const longOtpText = `987654 ${"a".repeat(130)} código de verificação`;
  const longOtpSummary = formatNixNotification({
    key: "k-long",
    packageName: "com.bank.app",
    appName: "Banco",
    title: "Alerta",
    text: longOtpText,
    postedAt: 1000,
  }, "pt-BR");
  assert.equal(longOtpSummary.sensitive, true);
  assert.ok(!longOtpSummary.display.includes("987654"));
  assert.ok(!longOtpSummary.spoken.includes("987654"));
  assert.equal(longOtpSummary.display, "Nova notificação de Banco");

  const secretSummary = formatNixNotification({
    key: "k-secret",
    packageName: "com.chat.app",
    appName: "Signal",
    title: "Mensagem privada",
    text: "Conteúdo oculto",
    postedAt: 1000,
    secret: true,
  }, "pt-BR");
  assert.equal(secretSummary.sensitive, true);
  assert.equal(secretSummary.display, "Nova notificação de Signal");

  const filter = createNixNotificationFilter({ minGapMs: 4_000, dedupeWindowMs: 25_000 });
  const msg1 = filter.accept({
    key: "w1",
    packageName: "com.whatsapp",
    appName: "WhatsApp",
    title: "Ana",
    text: "Cheguei em casa",
    postedAt: 10_000,
  }, 10_000, "pt-BR");
  assert.ok(msg1);
  assert.equal(msg1.sensitive, false);
  assert.ok(msg1.display.includes("WhatsApp") && msg1.display.includes("Ana: Cheguei em casa"));

  // Duplicate key or fingerprint within 25s is dropped
  assert.equal(filter.accept({
    key: "w1",
    packageName: "com.whatsapp",
    appName: "WhatsApp",
    title: "Ana",
    text: "Cheguei em casa",
    postedAt: 16_000,
  }, 16_000, "pt-BR"), undefined);

  // Burst within minGapMs (4s) is dropped
  assert.equal(filter.accept({
    key: "w2",
    packageName: "com.whatsapp",
    appName: "WhatsApp",
    title: "Ana",
    text: "Outra mensagem",
    postedAt: 12_000,
  }, 12_000, "pt-BR"), undefined);

  // Distinct message after minGapMs is accepted
  const msg2 = filter.accept({
    key: "w3",
    packageName: "com.whatsapp",
    appName: "WhatsApp",
    title: "Ana",
    text: "Vamos sair?",
    postedAt: 15_000,
  }, 15_000, "pt-BR");
  assert.ok(msg2);

  // Backward clock jump resets gate instead of silencing forever
  const recovered = filter.accept({
    key: "w4",
    packageName: "com.whatsapp",
    appName: "WhatsApp",
    title: "Ana",
    text: "Depois do ajuste de relógio",
    postedAt: 2_000,
  }, 2_000, "pt-BR");
  assert.ok(recovered);
});
