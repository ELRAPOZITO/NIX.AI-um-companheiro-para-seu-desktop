import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { test } from "node:test";

const output = resolve(process.argv[2]);
const physics = await import(pathToFileURL(join(output, "android/nix-organic-face-physics.mjs")));
const geometry = await import(pathToFileURL(join(output, "android/nix-unified-face-identity.mjs")));
const renderer = await import(pathToFileURL(join(output, "android/ui/NixOrganicFace.mjs")));
const { createActivityFace } = await import(pathToFileURL(join(output, "activity-face.mjs")));

test("geometria e paletas batem com Android, com verde de execução interpolado", () => {
  const original = physics.resolveOrganicFacePalette();
  const online = physics.resolveOnlineAwarenessPalette();
  const execution = physics.resolveOnlineAwarenessPalette("#E0FFE8", "#8DE8A7");
  assert.equal(geometry.UNIFIED_FACE_GEOMETRY.eyeWidth, 58);
  assert.equal(geometry.UNIFIED_FACE_GEOMETRY.eyeHeight, 90);
  assert.equal(geometry.UNIFIED_FACE_GEOMETRY.eyeCenterDistance, 102);
  assert.equal(original.gradStart, "#FFF8DB");
  assert.equal(online.gradEnd.toUpperCase(), "#97D3FF");
  assert.equal(physics.blendOrganicFacePalettes(original, execution, 1).gradEnd.toUpperCase(), "#8DE8A7");
  assert.notEqual(physics.blendOrganicFacePalettes(original, execution, 0.5).gradEnd, original.gradEnd);
});

test("motor reaproveitado produz três pontos, linguinha, sono e espera", () => {
  let now = 0;
  const face = new physics.NixOrganicFaceEngine({ sleepAfterMinutes: 1 }, 1337, () => now);
  const advance = (seconds) => {
    for (let step = 0; step < Math.ceil(seconds * 60); step++) {
      now += 1000 / 60;
      face.step(1 / 60);
    }
    return face.step(0);
  };
  face.setAgentState("local_thinking");
  let frame = advance(2);
  assert.ok(frame.tongue.out > 0.4);
  assert.equal(frame.onlineBlend, 0);
  const calls = new Map();
  const context = new Proxy({}, {
    get(_, method) {
      if (method === "createRadialGradient" || method === "createLinearGradient")
        return () => ({ addColorStop() {} });
      return () => calls.set(method, (calls.get(method) ?? 0) + 1);
    },
    set() { return true; },
  });
  renderer.drawOrganicFaceFrame(context, { width: 720, height: 260 }, frame,
    physics.resolveOrganicFacePalette(), face.getConfig(), undefined, { fitToContainer: true });
  assert.ok(frame.dotsOpacity > 0.9);
  assert.equal(frame.dots.length, 3);
  assert.ok((calls.get("arc") ?? 0) >= 2);
  assert.ok((calls.get("fill") ?? 0) >= 5);
  face.setAgentState("internet_research");
  frame = advance(1.4);
  assert.ok(frame.onlineBlend > 0.9);
  face.setAgentState("awaiting_permission");
  frame = advance(1.4);
  assert.equal(frame.onlineBlend, 0);
  assert.ok(frame.tongue.out < 0.05);
  face.setAgentState("idle");
  advance(68);
  assert.equal(face.getSnapshot().sleepPhase, "sleeping");
  face.setAgentState("device_query");
  advance(1.3);
  assert.equal(face.getSnapshot().sleepPhase, "awake");
});

test("alternar a atividade preserva a mesma fase, a mola e a onda dos pontos", () => {
  const engine = new physics.NixOrganicFaceEngine();
  const events = [];
  const setState = engine.setAgentState.bind(engine);
  engine.setAgentState = (state, data) => { events.push(state); return setState(state, data); };
  const face = createActivityFace(engine);
  const normal = physics.resolveOrganicFacePalette();
  const blue = physics.resolveOnlineAwarenessPalette();
  const green = physics.resolveOnlineAwarenessPalette("#E0FFE8", "#8DE8A7");
  face.present("thinking");
  for (let i = 0; i < 85; i++) engine.step(1 / 60);
  let previous = normal;
  for (const [stage, expected] of [["online", blue], ["executing", green], ["thinking", normal]]) {
    face.present(stage);
    assert.equal(engine.step(0).phase, "thinking");
    assert.ok(engine.getSnapshot().tongueOut > .9);
    assert.ok(engine.getSnapshot().dotsOpacity > .9);
    assert.equal(face.palette(0, normal, blue, green, false).gradEnd.toUpperCase(), previous.gradEnd.toUpperCase());
    const originalDots = engine.step(0).dots.map(dot => dot.offsetY);
    const nextDots = engine.step(0.1).dots.map(dot => dot.offsetY);
    assert.notDeepEqual(originalDots, nextDots);
    assert.equal(face.palette(0.9, normal, blue, green, false).gradEnd.toUpperCase(), expected.gradEnd.toUpperCase());
    previous = expected;
  }
  assert.deepEqual(events, ["local_thinking"]);
  face.present("approval");
  for (let i = 0; i < 60; i++) engine.step(1/60);
  assert.equal(engine.getSnapshot().phase, "rest");
  assert.ok(engine.getSnapshot().tongueOut < .06);
  assert.ok(engine.getSnapshot().dotsOpacity < .06);
  for (const stage of ["error", "cancelled", "idle"]) {
    face.present(stage);
    assert.equal(engine.step(0).phase, "rest");
  }
});

test("Canvas desenha língua e três círculos no lugar original também numa janela estreita", () => {
  const engine = new physics.NixOrganicFaceEngine();
  const face = createActivityFace(engine);
  face.present("thinking");
  for (let i = 0; i < 70; i++) engine.step(1/60);
  const frame = engine.step(0);
  const arcs = [];
  let corners = 0;
  const controls = new Proxy({}, {
    get(_, method) {
      if (method === "createRadialGradient" || method === "createLinearGradient")
        return () => ({ addColorStop() {} });
      if (method === "arc") return (x, y, r) => arcs.push({ x, y, r });
      if (method === "quadraticCurveTo") return () => { corners++; };
      return () => {};
    },
    set() { return true; },
  });
  renderer.drawOrganicFaceFrame(controls, { width: 320, height: 176 }, frame,
    physics.resolveOrganicFacePalette(), engine.getConfig(), undefined, { fitToContainer: true });
  assert.equal(arcs.length, 3);
  const spacing = arcs[1].x - arcs[0].x;
  assert.ok(spacing > 9);
  assert.ok(Math.abs(arcs[2].x - arcs[1].x - spacing) < .01);
  assert.ok(arcs.every(dot => dot.y + dot.r < 176 && dot.r > 1));
  assert.ok(corners > 8 && frame.tongue.out > .9);
});
