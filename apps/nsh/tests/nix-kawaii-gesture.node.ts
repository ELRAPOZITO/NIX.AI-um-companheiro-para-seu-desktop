import assert from "node:assert/strict";
import test from "node:test";
import { createKawaiiGestureFrame, KAWAII_DURATION_MS, KAWAII_GESTURES, sampleKawaiiGesture } from "../nix-kawaii-gesture";
import { nixLookFrom } from "../nix-look";
import { NixOrganicFaceEngine } from "../nix-organic-face-physics";

test("gestures enter, articulate, hold and return with finite coordinates", () => {
  const frame = createKawaiiGestureFrame();
  for (const gesture of KAWAII_GESTURES) {
    assert.equal(sampleKawaiiGesture(frame, gesture, 100, 1, false).lift, 0);
    assert.ok(sampleKawaiiGesture(frame, gesture, 415, 1, false).lift > 0);
    assert.ok(frame.fingers < 1);
    assert.equal(sampleKawaiiGesture(frame, gesture, 1100, 1, false).fingers, 1);
    assert.ok(sampleKawaiiGesture(frame, gesture, 1850, 1, false).lift < 0.5);
    assert.equal(sampleKawaiiGesture(frame, gesture, KAWAII_DURATION_MS, 1, false).kind, null);
    for (let ms = 0; ms <= KAWAII_DURATION_MS; ms += 9) {
      sampleKawaiiGesture(frame, gesture, ms, 0.8, false);
      assert.ok(Object.values(frame).filter(value => typeof value === "number").every(Number.isFinite));
    }
  }
});

test("Kawaii Studio uses the gesture timeline and real speech clears the mouth override", () => {
  const engine = new NixOrganicFaceEngine();
  engine.poseKawaii("cool");
  assert.ok(engine.step(0).gesture.expression > 0);
  engine.setSpeakingAudio(true, 0.6);
  const speaking = engine.step(0.04);
  assert.equal(speaking.gesture.expression, 0);
  for (let frame = 0; frame < 12; frame++) engine.step(0.04);
  assert.equal(engine.step(0).gesture.kind, null);
});

test("settings keep the old illumination value and sanitize new controls", () => {
  const look = nixLookFrom({ face: { glowIntensity: 1.1, glowSpread: Infinity, glowAccessories: false,
    kawaii: { speed: 9, hands: false, frequency: -2 } } });
  assert.equal(look.face.glowIntensity, 1.1);
  assert.equal(look.face.glowSpread, 0.55);
  assert.equal(look.face.glowAccessories, false);
  assert.equal(look.face.kawaii.speed, 1.6);
  assert.equal(look.face.kawaii.hands, false);
  assert.equal(look.face.kawaii.frequency, 0);
  const pose = sampleKawaiiGesture(createKawaiiGestureFrame(), "wave", 400, 1, true);
  assert.equal(pose.rotation, 0);
  assert.equal(pose.lift, 1);
});

test("a mão do Cool Charm articula os dedos, mantém a pose e sai por movimento", () => {
  const engine = new NixOrganicFaceEngine();
  engine.playKawaii("cool", true);

  let approachesFolded = false;
  let fingersMoveIndividually = false;
  for (let i = 0; i < 56; i++) {
    const { coolHand } = engine.step(0.016).gesture;
    if (coolHand.arrival > 0.4 && coolHand.firstFinger === 0) approachesFolded = true;
    if (coolHand.firstFinger > coolHand.secondFinger + 0.01) fingersMoveIndividually = true;
  }
  assert.ok(approachesFolded);
  assert.ok(fingersMoveIndividually);

  const beforePause = { ...engine.step(0).gesture.coolHand };
  engine.pauseKawaii();
  assert.deepEqual(engine.step(0.04).gesture.coolHand, beforePause);
  engine.poseKawaii("cool");
  assert.deepEqual(engine.step(0).gesture.coolHand,
    { arrival: 1, placement: 1, firstFinger: 1, secondFinger: 1, exit: 0 });

  engine.setSpeakingAudio(true, 0.6);
  const earlyReturn = { ...engine.step(0.04).gesture.coolHand };
  assert.ok(earlyReturn.exit > 0 && earlyReturn.exit < 1);
  assert.ok(earlyReturn.firstFinger < 1);
  assert.equal(engine.step(0).gesture.kind, "cool");

  // Uma fala curta não faz a mão reaparecer a meio caminho da saída.
  engine.setSpeakingAudio(false, 0);
  for (let i = 0; i < 25; i++) engine.step(0.02);
  assert.equal(engine.step(0).gesture.kind, null);
});
