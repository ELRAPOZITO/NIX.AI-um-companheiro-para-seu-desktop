import test from "node:test";
import assert from "node:assert/strict";
import {
  isPrivateLanUrl,
  routeFastPathIntent,
  sanitizeLocalWebhookRules,
  type NixLocalWebhookRule,
} from "../nix-fast-path";
import { NixTimerManager, parseDurationPtBr, formatTimerCountdown } from "../nix-timers";
import { routeIntelligenceRequest } from "../nix-intelligence-router";

const FIXED_DATE = new Date(2026, 11, 25, 14, 35, 0); // 25/12/2026 14:35 (sexta-feira)

test("Fast Path resolve horas e data em milissegundos com plano de Audio Stitching", () => {
  const timeRes = routeFastPathIntent("Oi Amber, que horas são?", { now: FIXED_DATE });
  assert.equal(timeRes.matched, true);
  assert.equal(timeRes.intent, "time");
  assert.equal(timeRes.replyText, "Agora são 14:35.");
  assert.deepEqual(timeRes.voicePlan, { kind: "time", hours: 14, minutes: 35 });
  assert.ok(timeRes.elapsedMs < 25);

  const dateRes = routeFastPathIntent("Ei NIX qual a data de hoje", { now: FIXED_DATE });
  assert.equal(dateRes.matched, true);
  assert.equal(dateRes.intent, "date");
  assert.match(dateRes.replyText, /25 de dezembro de 2026/i);
});

test("Fast Path interpreta alarmes, timers internos, mídia, lanterna, apps e agenda local", () => {
  const alarm = routeFastPathIntent("cria um alarme pras 7:30 da manhã para treinar");
  assert.equal(alarm.matched, true);
  assert.equal(alarm.action.kind, "set_alarm");
  if (alarm.action.kind === "set_alarm") {
    assert.equal(alarm.action.hour, 7);
    assert.equal(alarm.action.minute, 30);
  }

  const timer = routeFastPathIntent("coloca um timer de 5 minutos para o café");
  assert.equal(timer.matched, true);
  assert.equal(timer.action.kind, "set_timer");
  if (timer.action.kind === "set_timer") {
    assert.equal(timer.action.durationSeconds, 300);
    assert.equal(timer.action.label, "cafe");
  }
  assert.deepEqual(timer.voicePlan, { kind: "timer_set", durationSeconds: 300 });

  const mediaPause = routeFastPathIntent("pausa a música");
  assert.equal(mediaPause.matched, true);
  assert.deepEqual(mediaPause.action, { kind: "media_control", command: "pause" });

  const vol = routeFastPathIntent("coloca o volume em 65%");
  assert.equal(vol.matched, true);
  assert.deepEqual(vol.action, { kind: "media_control", command: "set_volume", percent: 65 });

  const torchOn = routeFastPathIntent("liga a lanterna por favor");
  assert.equal(torchOn.matched, true);
  assert.deepEqual(torchOn.action, { kind: "flashlight", enabled: true });

  const openSpotify = routeFastPathIntent("abre o Spotify");
  assert.equal(openSpotify.matched, true);
  assert.deepEqual(openSpotify.action, { kind: "open_app", appQuery: "spotify" });

  const agenda = routeFastPathIntent("o que eu tenho na agenda hoje?", {
    now: FIXED_DATE,
    agendaEvents: [
      { id: 1, day: "2026-12-25", title: "Almoço de Natal" },
      { id: 2, day: "2026-12-26", title: "Revisão do NIX" },
    ],
  });
  assert.equal(agenda.matched, true);
  assert.equal(agenda.intent, "agenda_query");
  assert.match(agenda.replyText, /Almoço de Natal/);
});

test("Fast Path valida webhooks estritamente em LAN privada (bloqueia internet pública)", () => {
  assert.equal(isPrivateLanUrl("http://192.168.1.50:8123/api/webhook/luz_sala"), true);
  assert.equal(isPrivateLanUrl("http://homeassistant.local:8123/api/services/light/toggle"), true);
  assert.equal(isPrivateLanUrl("http://10.0.0.15:8123/hook"), true);
  assert.equal(isPrivateLanUrl("http://127.0.0.1:8080/test"), true);
  assert.equal(isPrivateLanUrl("https://evil.example.com/exfil"), false);
  assert.equal(isPrivateLanUrl("http://8.8.8.8/hook"), false);

  const sanitized = sanitizeLocalWebhookRules([
    {
      id: "luz-sala",
      name: "Luz da Sala",
      triggers: ["acende a luz da sala", "ligar luz da sala"],
      url: "http://192.168.0.10:8123/api/webhook/luz_sala",
      method: "POST",
      confirmationText: "Luz da sala acionada.",
    },
    {
      id: "blocked-public",
      name: "Externo Proibido",
      triggers: ["vazamento"],
      url: "https://public.example.org/collect",
    },
  ]);
  assert.equal(sanitized.length, 1);

  const hit = routeFastPathIntent("Oi Amber, acende a luz da sala", { webhooks: sanitized as NixLocalWebhookRule[] });
  assert.equal(hit.matched, true);
  assert.equal(hit.intent, "local_webhook");
  assert.equal(hit.replyText, "Luz da sala acionada.");
});

test("Perguntas abertas não casam no Fast Path e acionam transição imediata thinking para o LLM", () => {
  const miss = routeFastPathIntent("Me explica como funciona computação quântica em termos simples");
  assert.equal(miss.matched, false);
  assert.deepEqual(miss.transition, { voiceCategory: "thinking", expression: "thinking" });

  // Integração com routeIntelligenceRequest: Fast Path intercepta antes do GGUF
  const routed = routeIntelligenceRequest(
    "media",
    "liga a lanterna",
    {
      availableModels: ["Qwen3-4B-Instruct-2507-Q4_0.gguf"],
      loadedModel: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
      loadedTier: "media",
      lastSwitchAtMs: null,
      nowMs: Date.now(),
      ramAvailMb: 4000,
      thermalState: "normal",
      batteryPercent: 80,
      preferredBackend: "auto",
    },
    { nowDate: FIXED_DATE },
    { now: FIXED_DATE },
  );
  assert.equal(routed.directAnswer, "Lanterna ligada.");
  assert.equal(routed.fastPathMatch?.action.kind, "flashlight");
});

test("NixTimerManager gerencia contagem regressiva, pausa e expiração determinística", () => {
  assert.equal(parseDurationPtBr("1 hora e meia"), 5400);
  assert.equal(parseDurationPtBr("2 minutos e 30 segundos"), 150);
  assert.equal(parseDurationPtBr("meia hora"), 1800);
  assert.equal(parseDurationPtBr("45s"), 45);
  assert.equal(formatTimerCountdown(125), "02:05");

  let fakeNow = 1_000_000;
  const mgr = new NixTimerManager(() => fakeNow);
  const created = mgr.create(90, "Chá");
  fakeNow += 30_000;
  const snaps = mgr.listSnapshots();
  assert.equal(snaps.length, 1);
  assert.equal(snaps[0].formattedRemaining, "01:00");

  assert.equal(mgr.pause(created.id), true);
  fakeNow += 60_000;
  assert.equal(mgr.listSnapshots()[0].remainingSeconds, 60);
  assert.equal(mgr.resume(created.id), true);
  fakeNow += 61_000;
  const expired = mgr.drainFinished();
  assert.equal(expired.length, 1);
  assert.equal(expired[0].label, "Chá");
  assert.equal(mgr.listSnapshots().length, 0);
});
