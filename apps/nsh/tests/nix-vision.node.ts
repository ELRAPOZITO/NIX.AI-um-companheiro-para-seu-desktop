import test from "node:test";
import assert from "node:assert/strict";
import {
  buildVisionSystemAddendum,
  isMultimodalModelName,
  planVisionExecution,
  STANDARD_VISION_BENCHMARK_SUITE,
} from "../nix-local-vision.ts";

test("planVisionExecution permite visão imediata quando Gemma 4 E4B + mmproj está ativo", () => {
  const plan = planVisionExecution({
    activeModel: "gemma-4-E4B-it-Q4_0.gguf",
    resident: true,
    visionSupported: true,
    visionActive: true,
    mmprojFile: "mmproj-gemma-4-E4B-it-Q8_0.gguf",
    visionAvailableModels: ["gemma-4-E4B-it-Q4_0.gguf"],
    availableModels: ["Qwen3-0.6B-Q8_0.gguf", "Qwen3-4B-Instruct-2507-Q4_0.gguf", "gemma-4-E4B-it-Q4_0.gguf"],
  });
  assert.equal(plan.canRunNow, true);
  assert.equal(plan.needsTemporarySwitch, false);
  assert.equal(plan.targetVisionModel, "gemma-4-E4B-it-Q4_0.gguf");
});

test("planVisionExecution oferece troca temporária quando modelo atual (Qwen3-4B) não possui visão", () => {
  const plan = planVisionExecution({
    activeModel: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
    resident: true,
    visionSupported: false,
    visionActive: false,
    mmprojFile: null,
    visionAvailableModels: ["gemma-4-E4B-it-Q4_0.gguf"],
    availableModels: ["Qwen3-0.6B-Q8_0.gguf", "Qwen3-4B-Instruct-2507-Q4_0.gguf", "gemma-4-E4B-it-Q4_0.gguf"],
  });
  assert.equal(plan.canRunNow, false);
  assert.equal(plan.needsTemporarySwitch, true);
  assert.equal(plan.targetVisionModel, "gemma-4-E4B-it-Q4_0.gguf");
  assert.ok(plan.userNotice?.includes("temporariamente"));
});

test("planVisionExecution avisa claramente quando falta o arquivo mmproj do Gemma 4 E4B", () => {
  const plan = planVisionExecution({
    activeModel: "gemma-4-E4B-it-Q4_0.gguf",
    resident: true,
    visionSupported: false,
    visionActive: false,
    mmprojFile: null,
    visionAvailableModels: [],
    availableModels: ["Qwen3-4B-Instruct-2507-Q4_0.gguf", "gemma-4-E4B-it-Q4_0.gguf"],
  });
  assert.equal(plan.canRunNow, false);
  assert.equal(plan.needsTemporarySwitch, false);
  assert.equal(plan.missingMmprojForModel, "gemma-4-E4B-it-Q4_0.gguf");
  assert.ok(plan.userNotice?.includes("mmproj"));
});

test("Suíte padronizada de visão cobre as 7 categorias e diretriz anti-alucinação", () => {
  assert.equal(STANDARD_VISION_BENCHMARK_SUITE.length, 7);
  const ids = STANDARD_VISION_BENCHMARK_SUITE.map((c) => c.id);
  assert.deepEqual(ids, [
    "object_recognition",
    "scene_description",
    "ocr_text_reading",
    "color_identification",
    "image_interpretation",
    "ptbr_visual_qa",
    "visual_uncertainty",
  ]);
  assert.equal(isMultimodalModelName("gemma-4-E4B-it-Q4_0.gguf"), true);
  assert.equal(isMultimodalModelName("Qwen3-4B-Instruct-2507-Q4_0.gguf"), false);
  assert.ok(buildVisionSystemAddendum().includes("incerteza"));
});
