import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  VoicePackLipSyncDriver,
  VoicePackManager,
  sampleLipSyncAtMs,
  stitchPcm16WithCrossfade,
  type LipSyncFaceTarget,
  type VoicePackManifest,
} from "../nix-voicepack-manager";
import {
  createAmberExpressionPlayer,
  type AmberExpressionId,
  type VoicePackFx,
} from "../amber-face-engine";
import { NixOrganicFaceEngine } from "../nix-organic-face-physics";

function makeFixtureManifest(character: "amber" | "nix"): VoicePackManifest {
  const mk = (
    id: string,
    category: string,
    expression: AmberExpressionId,
    durationMs = 420,
    fx?: VoicePackFx,
  ) => ({
    id,
    category,
    file: `${category}/${id}.ogg`,
    expression,
    ...(fx ? { fx } : {}),
    durationMs,
    lipSync: [0.1, 0.55, 0.85, 0.65, 0.4, 0.72, 0.35, 0.05],
  });

  const clips = [
    mk("thinking_01", "thinking", "thinking", 560),
    mk("thinking_02", "thinking", "thinking", 640),
    mk("wake_01", "wake", "wink", 440),
    mk("wake_02", "wake", "happy", 480),
    mk("confirm_01", "confirm", "happy", 400),
    mk("error_01", "error", "shy", 520, "sweat_drop"),
    mk("react_bug_01", "react_bug", "surprised", 560, "sweat_drop"),
    mk("react_idea_01", "react_idea", "happy", 520, "sparkles"),
    mk("prefix_now_plural", "stitch", "happy", 320),
    mk("prefix_now_singular", "stitch", "happy", 280),
    mk("prefix_timer_set", "stitch", "wink", 360),
    mk("conn_e", "stitch", "neutral", 160),
    mk("unit_hour", "stitch", "neutral", 240),
    mk("unit_hours", "stitch", "neutral", 260),
    mk("unit_minute", "stitch", "neutral", 260),
    mk("unit_minutes", "stitch", "neutral", 280),
    mk("unit_second", "stitch", "neutral", 260),
    mk("unit_seconds", "stitch", "neutral", 280),
    mk("exact_sharp", "stitch", "happy", 320),
    mk("hour_noon", "stitch", "happy", 320),
    mk("hour_midnight", "stitch", "sleepy", 340),
    mk("num_01_fem", "stitch", "neutral", 240),
    mk("num_02_fem", "stitch", "neutral", 240),
  ];
  for (let n = 0; n <= 59; n++) {
    clips.push(mk(`num_${String(n).padStart(2, "0")}`, "number", "neutral", 240));
  }
  return {
    version: 1,
    character,
    frameMs: 40,
    sampleRate: 24000,
    clips,
  };
}

function loadManifestOrFixture(character: "amber" | "nix") {
  const path = resolve(import.meta.dirname, `../assets/voicepacks/${character}/voice_manifest.json`);
  if (existsSync(path)) {
    return JSON.parse(readFileSync(path, "utf8"));
  }
  return makeFixtureManifest(character);
}

test("VoicePackManager carrega manifestos de Amber e NIX e sorteia categoria sem repetir o último clipe", () => {
  const mgr = new VoicePackManager(() => 0);
  const amber = mgr.loadManifest(loadManifestOrFixture("amber"));
  const nix = mgr.loadManifest(loadManifestOrFixture("nix"));
  assert.ok(amber && amber.clips.length > 10);
  assert.ok(nix && nix.clips.length > 10);

  const first = mgr.pickByCategory("thinking", "amber");
  const second = mgr.pickByCategory("thinking", "amber");
  const third = mgr.pickByCategory("thinking", "amber");
  assert.ok(first && second && third);
  assert.notEqual(first.id, second.id, "Não pode repetir imediatamente o mesmo clipe");
  assert.notEqual(second.id, third.id, "Deve alternar evitando repetição consecutiva");
});

test("Audio Stitching monta horas (incl. meio-dia, meia-noite, uma/duas) e durações com crossfade 20 ms", () => {
  const mgr = new VoicePackManager();
  mgr.loadManifest(makeFixtureManifest("amber"));

  const timePlan = mgr.buildTimeStitchPlan(14, 35, "amber", 20);
  assert.ok(timePlan);
  assert.deepEqual(timePlan.clipIds, [
    "prefix_now_plural",
    "num_14",
    "unit_hours",
    "conn_e",
    "num_35",
    "unit_minutes",
  ]);
  assert.equal(timePlan.crossfadeMs, 20);
  assert.ok(timePlan.lipSync.length >= 10);
  assert.ok(timePlan.totalDurationMs > 800);

  const noonPlan = mgr.buildTimeStitchPlan(12, 0, "amber", 20);
  assert.ok(noonPlan);
  assert.deepEqual(noonPlan.clipIds, ["prefix_now_singular", "hour_noon", "exact_sharp"]);

  const midnightPlan = mgr.buildTimeStitchPlan(0, 15, "amber", 20);
  assert.ok(midnightPlan);
  assert.deepEqual(midnightPlan.clipIds, [
    "prefix_now_singular",
    "hour_midnight",
    "conn_e",
    "num_15",
    "unit_minutes",
  ]);

  const twoHoursPlan = mgr.buildTimeStitchPlan(2, 0, "amber", 20);
  assert.ok(twoHoursPlan);
  assert.deepEqual(twoHoursPlan.clipIds, ["prefix_now_plural", "num_02_fem", "unit_hours", "exact_sharp"]);

  const timerPlan = mgr.buildDurationStitchPlan(5 * 60 + 30, "timer_set", "amber", 20);
  assert.ok(timerPlan);
  assert.deepEqual(timerPlan.clipIds, [
    "prefix_timer_set",
    "num_05",
    "unit_minutes",
    "conn_e",
    "num_30",
    "unit_seconds",
  ]);

  // Crossfade PCM de 20 ms (480 amostras @ 24 kHz)
  const segA = new Int16Array(2400).fill(10000);
  const segB = new Int16Array(2400).fill(10000);
  const stitched = stitchPcm16WithCrossfade([segA, segB], 24000, 20);
  assert.equal(stitched.length, 2400 + 2400 - 480);
  assert.ok(stitched[2400 - 240] > 10000);
});

test("VoicePackLipSyncDriver sincroniza lipSync 40ms e campo fx (sweat_drop/sparkles) nos motores faciais", () => {
  const mgr = new VoicePackManager();
  mgr.loadManifest(makeFixtureManifest("amber"));

  const bugClip = mgr.pickByMicroReaction("bug_dizzy", "amber");
  assert.ok(bugClip);
  assert.equal(bugClip.fx, "sweat_drop");

  const ideaClip = mgr.pickByMicroReaction("idea_spark", "amber");
  assert.ok(ideaClip);
  assert.equal(ideaClip.fx, "sparkles");

  const plan = mgr.buildSingleClipPlan(bugClip, "amber");
  assert.equal(plan.fx, "sweat_drop");

  const amber = createAmberExpressionPlayer();
  amber.setExpression("neutral");
  const nix = new NixOrganicFaceEngine();
  const driver = new VoicePackLipSyncDriver();

  const dualTarget: LipSyncFaceTarget = {
    setVoicePackLipSync(active, amp, expr, restore, fx) {
      amber.setTalkingLipSync(active, amp, {
        clipExpression: expr as AmberExpressionId,
        restoreOnEnd: restore,
        fx: fx ?? null,
      });
      nix.setExternalLipSync(active, amp, expr, fx ?? null);
    },
  };

  driver.begin(plan, dualTarget, true);
  const midMs = Math.floor(plan.totalDurationMs * 0.35);
  driver.updatePosition(midMs, dualTarget);
  const expectedAmp = sampleLipSyncAtMs(plan.lipSync, midMs, plan.frameMs);
  assert.ok(expectedAmp > 0.1);

  const amberFrameMid = amber.advance(0.05, true);
  assert.equal(amberFrameMid.talkingActive, true);
  assert.equal(amberFrameMid.id, plan.expression);
  assert.equal(amberFrameMid.fx, "sweat_drop");
  assert.ok(amberFrameMid.mouth.h > 7);

  const nixFrameMid = nix.step(0.05);
  assert.equal(nix.getSnapshot().speaking, true);
  assert.equal(nixFrameMid.activeFx, "sweat_drop");

  // Ao finalizar, fecha boca e restaura expressão original ("neutral")
  driver.end(dualTarget);
  const amberFrameEnd = amber.advance(0.05, true);
  assert.equal(amberFrameEnd.talkingActive, false);
  assert.equal(amberFrameEnd.id, "neutral");
  assert.equal(nix.getSnapshot().speaking, false);
});
