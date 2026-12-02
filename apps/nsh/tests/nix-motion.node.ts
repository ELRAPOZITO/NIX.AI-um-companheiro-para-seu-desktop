import assert from "node:assert/strict";
import { test } from "node:test";
import { centeredNixGaze, followNixGaze, NixMotion, type MotionReaction } from "../nix-motion.js";
import { nixOpeningDuration, sampleNixOpening } from "../nix-eye-style.js";
import { createNixEyePerformer, isNixConversationEyeIntent, nixStandbyAnimations } from "../nix-eye-animation.js";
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
