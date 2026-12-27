import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSherpaKeywordsText,
  computeOledPixelShift,
  DEFAULT_SMART_DISPLAY_CONFIG,
  isNightModeWindow,
  resolveWakeWordCharacter,
  selectNextAgendaEvent,
  shouldRunContinuousWakeWord,
} from "../nix-smart-display";

test("Economia de bateria ativa Wake Word no carregador/dock e pausa fora da tomada salvo opção manual", () => {
  const cfg = { ...DEFAULT_SMART_DISPLAY_CONFIG, alexaModeEnabled: true, wakeWordOnlyWhileCharging: true, allowWakeWordOnBattery: false };

  const onCharger = shouldRunContinuousWakeWord(cfg, { charging: true, plugged: "ac", level: 45 });
  assert.equal(onCharger.active, true);

  const onDock = shouldRunContinuousWakeWord(cfg, { charging: false, plugged: "dock", level: 100 });
  assert.equal(onDock.active, true);

  const onBattery = shouldRunContinuousWakeWord(cfg, { charging: false, plugged: "none", level: 80 });
  assert.equal(onBattery.active, false);

  // Opção manual fora da tomada funciona acima de 12%, mas protege abaixo de 12%
  const manualOnBattery = shouldRunContinuousWakeWord(
    { ...cfg, allowWakeWordOnBattery: true },
    { charging: false, plugged: "none", level: 55 },
  );
  assert.equal(manualOnBattery.active, true);

  const criticalBattery = shouldRunContinuousWakeWord(
    { ...cfg, allowWakeWordOnBattery: true },
    { charging: false, plugged: "none", level: 10 },
  );
  assert.equal(criticalBattery.active, false);
});

test("Modo noturno OLED lida com virada da meia-noite e pixel-shift permanece suave dentro do raio", () => {
  assert.equal(isNightModeWindow(new Date(2026, 11, 25, 23, 15), 22, 6), true);
  assert.equal(isNightModeWindow(new Date(2026, 11, 25, 3, 40), 22, 6), true);
  assert.equal(isNightModeWindow(new Date(2026, 11, 25, 14, 0), 22, 6), false);

  const s0 = computeOledPixelShift(0, 60, 6);
  const s1 = computeOledPixelShift(60_000, 60, 6);
  const s2 = computeOledPixelShift(120_000, 60, 6);
  for (const s of [s0, s1, s2]) {
    assert.ok(Math.abs(s.x) <= 6);
    assert.ok(Math.abs(s.y) <= 6);
  }
  assert.notDeepEqual(s0, s1, "Pixel-shift deve alterar posição periodicamente para evitar burn-in OLED");
});

test("Wake Word Sherpa-ONNX reconhece Oi Amber e Ei NIX e seleciona personagem correto", () => {
  const kw = buildSherpaKeywordsText(["Oi Amber", "Ei NIX"]);
  assert.match(kw, /:1\.8 #0\.20 @Oi_Amber/);
  assert.match(kw, /:1\.8 #0\.20 @Ei_NIX/);
  assert.doesNotMatch(kw, /@Oi_Amber :/);

  assert.equal(resolveWakeWordCharacter("Oi Amber"), "amber");
  assert.equal(resolveWakeWordCharacter("Oi_Amber"), "amber");
  assert.equal(resolveWakeWordCharacter("Ei NIX"), "nix");
  assert.equal(resolveWakeWordCharacter("Nix"), "nix");
  assert.equal(resolveWakeWordCharacter("outra coisa"), null);
});

test("selectNextAgendaEvent destaca próximo compromisso hoje ou futuro para o Modo Dock", () => {
  const now = new Date(2026, 11, 25, 10, 0);
  const next = selectNextAgendaEvent(
    [
      { id: 1, day: "2026-12-24", title: "Evento passado" },
      { id: 2, day: "2026-12-26", title: "Estudar Rust" },
      { id: 3, day: "2026-12-25", title: "Almoço em família" },
    ],
    now,
  );
  assert.ok(next);
  assert.equal(next.title, "Almoço em família");
  assert.equal(next.dayLabel, "Hoje");
  assert.equal(next.isToday, true);
});
