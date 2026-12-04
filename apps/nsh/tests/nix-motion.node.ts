import assert from "node:assert/strict";
import { test } from "node:test";
import { centeredNixGaze, followNixGaze, NixMotion, type MotionReaction } from "../nix-motion.js";
import { nixOpeningDuration, sampleNixOpening } from "../nix-eye-style.js";
import {
  blendNixEyeMotion,
  conversationPhasePacing,
  createNixEyePerformer,
  isNixConversationEyeIntent,
  neutralNixBlendedEyeMotion,
  nextNixBlinkDelay,
  nixStandbyAnimations,
  planNixIdleStep,
} from "../nix-eye-animation.js";
import { createCatalogRotation, nixCatalog } from "../nix-catalog-animations.js";
import { getNixSceneSpec, nixScenes, pickNixIdleScene, sampleNixScene, type NixScene } from "../nix-interactions.js";

test("varies touch gestures and mirrors the side hit without changing their rhythm", () => {
  const perform = createNixEyePerformer(() => 0);
  const orient = perform("touch");
  const recoil = perform("touch");
  assert.notEqual(orient.gesture, recoil.gesture);
  const right = sampleNixScene("thinking", orient.duration * .20, false, orient);
  const left = sampleNixScene("thinking", orient.duration * .20, true, orient);
  assert.ok(right.gaze.x > .5);
  assert.equal(left.gaze.x, -right.gaze.x);
  assert.equal(left.gaze.y, right.gaze.y);
  assert.equal(left.eyes?.openness[0], right.eyes?.openness[1]);
  assert.ok(sampleNixScene("thinking", recoil.duration * .11, false, recoil).gaze.x < -.4);
  assert.equal(sampleNixScene("thinking", orient.duration, false, orient).weight, 0);
});

test("distinguishes slow rest from discovery and avoids replaying the last conversational gesture", () => {
  const rest = createNixEyePerformer(() => .55)("idle");
  const perform = createNixEyePerformer(() => .9);
  const discovery = perform("discovery");
  const joy = perform("joy");
  assert.ok(rest.duration > discovery.duration);
  assert.equal(rest.conversation, false);
  assert.equal(discovery.conversation, true);
  assert.notEqual(discovery.gesture, joy.gesture);
  assert.ok(sampleNixScene("thinking", rest.duration * .62, false, rest).eyes!.openness[0] < .6);
  assert.equal(isNixConversationEyeIntent("discovery"), true);
  assert.equal(isNixConversationEyeIntent("idle"), false);
});

test("holds calm eyes during the pre-reaction pause before moving and settling", () => {
  const perform = createNixEyePerformer(() => .25);
  for (const situation of ["idle", "touch", "listening", "speaking"] as const) {
    const performance = perform(situation);
    assert.ok(performance.pauseMs >= 65, `${situation}: pauseMs=${performance.pauseMs}`);
    assert.ok(performance.duration > performance.pauseMs + 300, situation);
    const duringPause = sampleNixScene("thinking", Math.floor(performance.pauseMs * .6), false, performance);
    assert.equal(duringPause.weight, 0, situation);
    assert.deepEqual(duringPause.gaze, { x: 0, y: 0 }, situation);
    assert.deepEqual(duringPause.eyes, { openness: [1, 1], tilt: 0 }, situation);
    const middle = sampleNixScene("thinking", performance.pauseMs + (performance.duration - performance.pauseMs) * .45, false, performance);
    assert.ok(middle.weight > .8, situation);
    const ended = sampleNixScene("thinking", performance.duration, false, performance);
    assert.equal(ended.weight, 0, situation);
    assert.deepEqual(ended.eyes, { openness: [1, 1], tilt: 0 }, situation);
  }
});

test("same interaction yields distinct reactions across consecutive attempts in idle, touch, listening and speaking", () => {
  const perform = createNixEyePerformer(() => 0);
  for (const situation of ["idle", "touch", "listening", "speaking"] as const) {
    const attempts = Array.from({ length: 4 }, () => perform(situation));
    assert.equal(new Set(attempts.map((a) => a.gesture)).size, 4, `${situation}: ${attempts.map((a) => a.gesture).join(",")}`);
    for (const attempt of attempts) {
      assert.equal(attempt.situation, situation);
      assert.equal(attempt.conversation, situation === "listening" || situation === "speaking");
      let minOpenness = Infinity;
      for (let step = 0; step <= 40; step++) {
        const frame = sampleNixScene("thinking", (attempt.duration * step) / 40, step % 2 === 1, attempt);
        assert.ok(frame.eyes, attempt.gesture);
        for (const aperture of frame.eyes.openness) {
          assert.ok(aperture > 0.05 && aperture <= 1.18, `${attempt.gesture}: ${aperture}`);
          minOpenness = Math.min(minOpenness, aperture);
        }
        assert.ok(Math.abs(frame.gaze.x) <= 1 && Math.abs(frame.gaze.y) <= 1, attempt.gesture);
      }
      if (attempt.blinkPattern !== "none") {
        assert.ok(minOpenness < 0.25, `${attempt.gesture} (${attempt.blinkPattern}) should visibly blink, min=${minOpenness}`);
      }
    }
  }
});

test("handles boundary random values, negative elapsed time, pauseMs >= duration, and cycle wrap-around without immediate repeat", () => {
  const highRandom = createNixEyePerformer(() => 1);
  const lowRandom = createNixEyePerformer(() => -0.5);
  for (const situation of ["idle", "touch", "listening", "speaking"] as const) {
    let previous = "";
    for (let attempt = 0; attempt < 9; attempt++) {
      const perf = highRandom(situation);
      assert.notEqual(perf.gesture, previous, `${situation} repeated ${perf.gesture} on attempt ${attempt + 1}`);
      previous = perf.gesture;
    }
    const low = lowRandom(situation);
    assert.ok(low.pauseMs > 0 && low.duration > low.pauseMs);
    const beforeStart = sampleNixScene("thinking", -50, false, low);
    assert.equal(beforeStart.weight, 0);
    assert.deepEqual(beforeStart.gaze, { x: 0, y: 0 });
  }
  const base = highRandom("touch");
  const stalled = { ...base, pauseMs: base.duration };
  const nearEnd = sampleNixScene("thinking", stalled.duration - 0.5, false, stalled);
  assert.equal(nearEnd.weight, 0);
  assert.deepEqual(nearEnd.eyes, { openness: [1, 1], tilt: 0 });
  const zeroDur = { ...base, duration: 0, pauseMs: 0 };
  assert.equal(sampleNixScene("thinking", 0.5, false, zeroDur).weight, 0);
});

function rig() {
  const motion = new NixMotion();
  const reactions: MotionReaction[] = [];
  let ms = 0;
  function advance(duration: number, x = 0, y = 9.8, z = 0) {
    let state: ReturnType<NixMotion["update"]>;
    for (let elapsed = 0; elapsed < duration; elapsed += 40) {
      state = motion.update({ ms: ms += 40, x, y, z });
      if (state?.reaction) reactions.push(state.reaction);
    }
    return state;
  }
  advance(240);
  return { advance, reactions };
}

test("ignores small motions and tracks a sustained tilt both ways", () => {
  const { advance, reactions } = rig();
  for (let index = 0; index < 12; index++) advance(200, index % 2 ? -2 : 2);
  for (let i = 1; i <= 5; i++) advance(120, -i * 0.8, 9);
  assert.ok(advance(720, -4, 9)!.gaze.x > 0.45);
  for (let i = -4; i <= 5; i++) advance(100, i * 0.8, 9);
  assert.ok(advance(720, 4, 9)!.gaze.x < -0.45);
  assert.deepEqual(reactions, []);
});

test("an impact does not snap the gaze to center on accelerometer-only devices", () => {
  const { advance } = rig();
  const held = advance(800, -5.7, 8)!.gaze;
  assert.ok(held.x > 0.7);
  assert.equal(advance(40, 6, 8)!.gaze.x, held.x);
  assert.ok(advance(40, -5.7, 8)!.gaze.x > 0.4);
});

test("gravity tracks pitch independently of an acceleration spike", () => {
  const motion = new NixMotion();
  const gravity = { x: 0, y: 9.8, z: 0 };
  motion.update({ ...gravity, gravity, ms: 20 });
  assert.equal(motion.update({ ...gravity, gravity, ms: 40 })!.gaze.y, 0);
  const tilted = { x: -3, y: 8, z: -4 };
  const moved = motion.update({ x: 15, y: 8, z: -4, gravity: tilted, ms: 60 })!;
  assert.ok(moved.gaze.x > .45);
  assert.ok(moved.gaze.y > .3);
});

test("the visible gaze settles on two axes without an immediate jump", () => {
  const target = { x: .82, y: -.52 };
  let shown = followNixGaze(centeredNixGaze, target, 16);
  assert.ok(shown.x > 0 && shown.x < target.x);
  assert.ok(shown.y < 0 && shown.y > target.y);
  for (let frame = 0; frame < 36; frame++) shown = followNixGaze(shown, target, 16);
  assert.deepEqual(shown, target);
});

test("opening brings together, separates and blinks before handing off to the face", () => {
  const gathered = sampleNixOpening(220);
  assert.ok(gathered.opacity > .8 && gathered.spacing < .35 && gathered.scale < .5);
  assert.deepEqual(sampleNixOpening(1000), { spacing: 1, scale: 1, opacity: 1, blink: 0 });
  assert.equal(sampleNixOpening(1145).blink, 1);
  assert.deepEqual(sampleNixOpening(nixOpeningDuration), { spacing: 1, scale: 1, opacity: 1, blink: 0 });
});

test("dizziness, frustration and relief follow repeated alternating movement", () => {
  const { advance, reactions } = rig();
  const shake = () => {
    for (const x of [7.4, -7.4, 7.4]) advance(200, x);
  };
  shake();
  assert.deepEqual(reactions, ["dizzy"]);
  advance(1320);
  shake();
  assert.deepEqual(reactions, ["dizzy", "grumpy"]);
  advance(5200);
  assert.deepEqual(reactions, ["dizzy", "grumpy", "relieved"]);
});

test("distinguishes a single jolt from a shake", () => {
  const { advance, reactions } = rig();
  advance(40, 0, 9.8, 11);
  advance(1300);
  assert.deepEqual(reactions, ["surprised"]);
});

test("does not combine widely separated taps into a shake", () => {
  const { advance, reactions } = rig();
  for (const x of [7.5, -7.5, 7.5]) {
    advance(40, x);
    advance(920);
  }
  assert.deepEqual(reactions, []);
});

test("rests face down and reacts once when turned back up", () => {
  const { advance, reactions } = rig();
  advance(600, 0, 6.0, -7.8);
  assert.equal(advance(2200, 0, 0, -9.8)!.resting, true);
  assert.equal(advance(1500, 0, 9.8, 0)!.resting, false);
  assert.deepEqual(reactions, ["waking"]);
});

test("does not count shaking while the screen faces down", () => {
  const { advance, reactions } = rig();
  advance(600, 0, 6.0, -7.8);
  assert.equal(advance(2200, 0, 0, -9.8)!.resting, true);
  for (const x of [7.4, -7.4, 7.4]) advance(200, x, 0, -9.8);
  assert.deepEqual(reactions, []);
  advance(1500);
  for (const x of [7.4, -7.4, 7.4]) advance(200, x);
  assert.deepEqual(reactions, ["waking", "dizzy"]);
});

test("a wink follows the side of the tap", () => {
  const time = nixScenes.wink.ms * .30;
  const right = sampleNixScene("wink", time);
  const left = sampleNixScene("wink", time, true);
  assert.ok(right.eyes && left.eyes);
  assert.ok(right.eyes.openness[1] < .2 && right.eyes.openness[0] > .9);
  assert.deepEqual(left.eyes.openness, [...right.eyes.openness].reverse());
  assert.equal(left.gaze.x, -right.gaze.x);
  assert.equal(left.gaze.y, right.gaze.y);
  assert.equal(left.eyes.tilt, -right.eyes.tilt);
});

test("eye choreography has a visible middle and settles before playback ends", () => {
  for (const kind of Object.keys(nixScenes) as NixScene[]) {
    const { ms } = getNixSceneSpec(kind);
    const first = sampleNixScene(kind, 0);
    const middle = sampleNixScene(kind, ms / 2);
    const last = sampleNixScene(kind, ms);
    assert.equal(first.weight, 0, kind);
    assert.equal(middle.weight, 1, kind);
    assert.equal(last.weight, 0, kind);
    if (last.eyes) {
      assert.deepEqual(last.eyes, { openness: [1, 1], tilt: 0 }, kind);
      assert.deepEqual(last.gaze, { x: 0, y: 0 }, kind);
    }
  }
});

test("new standby animations share the random repertoire without consecutive repeats", () => {
  for (const previous of nixStandbyAnimations) {
    for (let repeat = 0; repeat < 10; repeat++) {
      assert.notEqual(pickNixIdleScene(previous), previous);
    }
  }
});

test("all 627 catalog references play and generate bounded poses", () => {
  assert.equal(new Set(nixCatalog.map(({ ref }) => ref)).size, 627);
  assert.equal(nixCatalog.filter(({ authored }) => !authored).length, 607);
  for (const entry of nixCatalog) {
    for (let step = 0; step <= 20; step++) {
      const frame = sampleNixScene(entry.id, step * entry.ms / 20, step % 2 === 0);
      assert.ok(frame.eyes, entry.ref);
      for (const aperture of frame.eyes.openness)
        assert.ok(aperture > 0 && aperture <= 1.17, entry.ref);
      assert.ok(Math.abs(frame.gaze.x) <= 1 && Math.abs(frame.gaze.y) <= 1, entry.ref);
    }
  }
});

test("a standby pass visits every catalog entry before reshuffling", () => {
  const next = createCatalogRotation();
  const cycle = Array.from({ length: nixCatalog.length }, () => next().id);
  assert.equal(new Set(cycle).size, nixCatalog.length);
  assert.notEqual(next().id, cycle.at(-1));
});

test("continuous shake coalesces into one reaction, loses intensity gradually, and settles back to center", () => {
  const { advance, reactions } = rig();
  // Inclinação leve: classifica como tilt e não dispara reação de sacudida
  const gentle = advance(600, -2.5, 9.4)!;
  assert.equal(gentle.kind, "tilt");
  assert.equal(gentle.continuousShake, false);
  assert.deepEqual(reactions, []);
  advance(800, 0, 9.8);

  // Sacudida contínua prolongada (~2.4s sem pausa) deve gerar apenas UMA reação (dizzy)
  let peakIntensity = 0;
  let sawContinuous = false;
  for (let cycle = 0; cycle < 4; cycle++) {
    for (const x of [7.8, -7.8]) {
      for (let step = 0; step < 5; step++) {
        const state = advance(40, x)!;
        peakIntensity = Math.max(peakIntensity, state.intensity ?? 0);
        if (state.continuousShake) sawContinuous = true;
      }
    }
  }
  assert.deepEqual(reactions, ["dizzy"]);
  assert.equal(sawContinuous, true);
  assert.ok(peakIntensity > 0.85, `peakIntensity=${peakIntensity}`);

  // Ao parar de sacudir, a intensidade decai gradualmente até retornar ao centro
  const settling = advance(400, 0, 9.8)!;
  const calmed = advance(1600, 0, 9.8)!;
  assert.ok((calmed.intensity ?? 0) < (settling.intensity ?? 1));
  assert.ok(Math.abs(calmed.gaze.x) < 0.08);
});

test("touch repertoire includes look, wink, surprise, and delayed peek with distinct consecutive attempts", () => {
  const perform = createNixEyePerformer(() => 0);
  const eight = Array.from({ length: 8 }, () => perform("touch"));
  const names = new Set(eight.map((item) => item.gesture));
  assert.equal(names.size, 8);
  assert.ok(names.has("orient"));
  assert.ok(names.has("winkSettle"));
  assert.ok(names.has("surprisedPop"));
  assert.ok(names.has("delayedPeek"));
  const delayed = eight.find((item) => item.gesture === "delayedPeek")!;
  const surprised = eight.find((item) => item.gesture === "surprisedPop")!;
  assert.ok(delayed.pauseMs > surprised.pauseMs + 120);
});

test("idle planner includes quiet stillness stretches and blinks vary irregularly across phases", () => {
  const quiet = planNixIdleStep(43_000, 0, () => 0.1);
  assert.equal(quiet.mode, "stillness");
  assert.ok(quiet.delayMs >= 5_000 && quiet.delayMs <= 18_000);
  // Depois de 2 ciclos quietos seguidos, volta a fazer olhar curto ou cena
  const afterQuiet = planNixIdleStep(43_000, 2, () => 0.1);
  assert.notEqual(afterQuiet.mode, "stillness");

  const doubleBlink = nextNixBlinkDelay("idle", false, () => 0.05);
  assert.equal(doubleBlink.isDouble, true);
  assert.ok(doubleBlink.delayMs < 600);
  const noBackToBackDouble = nextNixBlinkDelay("idle", true, () => 0.05);
  assert.equal(noBackToBackDouble.isDouble, false);

  const listeningPace = conversationPhasePacing("listening");
  const thinkingPace = conversationPhasePacing("thinking");
  const speakingPace = conversationPhasePacing("speaking");
  assert.ok(listeningPace.restGapMinMs > speakingPace.restGapMinMs);
  assert.ok(thinkingPace.initialDelayMs > speakingPace.initialDelayMs);
});

test("eye motion blending transitions smoothly between phases without single-frame snaps", () => {
  const target = {
    focus: { x: 0.65, y: 0.25 },
    weight: 1,
    blink: 0,
    lift: 3,
    openness: [1.08, 0.72] as [number, number],
    tilt: 0.12,
    eyesWeight: 1,
  };
  let shown = blendNixEyeMotion(neutralNixBlendedEyeMotion, target, 16);
  assert.ok(shown.focus.x > 0 && shown.focus.x < target.focus.x);
  assert.ok(shown.openness[1] < 1 && shown.openness[1] > target.openness[1]);
  for (let i = 0; i < 60; i++) shown = blendNixEyeMotion(shown, target, 16);
  assert.ok(Math.abs(shown.focus.x - target.focus.x) < 0.01);
  assert.ok(Math.abs(shown.openness[1] - target.openness[1]) < 0.01);
});
