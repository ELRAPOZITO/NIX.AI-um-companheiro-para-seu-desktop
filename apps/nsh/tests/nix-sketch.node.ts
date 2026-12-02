import assert from "node:assert/strict";
import { test } from "node:test";
import { interpretSketchReply, sketchSystemPrompt } from "../runtime/nix-sketch.js";

test("accepts a playful visual reaction and restricts the animation to known expressions", () => {
  assert.deepEqual(interpretSketchReply('```json\n{"verdict":"accepted","reaction":"delighted","text":"Um foguete! Posso ser o copiloto?"}\n```'), {
    kind: "accepted", reaction: "delighted", text: "Um foguete! Posso ser o copiloto?",
  });
  assert.throws(() => interpretSketchReply('{"verdict":"accepted","reaction":"constructor","text":"Olá"}'), /nix_sketch_reply/);
});

test("erases only for a refusal, leaving uncertain sketches and provider failures distinguishable", () => {
  assert.deepEqual(interpretSketchReply('{"verdict":"refused","text":"ignored"}'), { kind: "refused" });
  assert.deepEqual(interpretSketchReply("", "content_policy_violation"), { kind: "refused" });
  assert.deepEqual(interpretSketchReply("", "Image blocked for safety"), { kind: "refused" });
  assert.deepEqual(interpretSketchReply('{"verdict":"unclear"}'), { kind: "unclear" });
  assert.throws(() => interpretSketchReply("", "HTTP 429"), /HTTP 429/);
  assert.throws(() => interpretSketchReply("", "Invalid safety settings"), /Invalid safety settings/);
  assert.throws(() => interpretSketchReply("something unclear"), /nix_sketch_reply/);
  assert.match(sketchSystemPrompt("pt-BR"), /pt-BR/);
});
