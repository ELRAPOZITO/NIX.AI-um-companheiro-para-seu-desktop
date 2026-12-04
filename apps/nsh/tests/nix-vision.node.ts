import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildNixVisionPrompt,
  createNixContinuousVisionGate,
  createNixFaceTracker,
  createNixGestureGate,
  formatNixContinuousObservation,
  gestureToNixScene,
  inspectNixCameraView,
  parseNixContinuousVisionResponse,
  parseNixGestureResponse,
  recognizeNixGesture,
  sanitizeVisionMessage,
  scanNixContinuousVision,
} from "../nix-vision.js";
import { getNixSceneSpec } from "../nix-interactions.js";

test("tracks primary face smoothly offline with wide gaze amplitude, sticky multi-face lock, and recentering", () => {
  const tracker = createNixFaceTracker();

  const first = tracker.update(
    [
      { offsetX: -0.7, offsetY: 0.2, width: 0.1, height: 0.1 },
      { offsetX: 0.6, offsetY: -0.3, width: 0.35, height: 0.35 },
    ],
    1000,
  );
  assert.equal(first.present, true);
  assert.equal(first.arrived, true);
  assert.equal(first.side, 1);
  assert.ok(first.gaze.x > 0.25 && first.gaze.x < 0.7);
  assert.ok(first.gaze.y > 0.1 && first.gaze.y < 0.4);

  // Amplified desk-range tracking reaches wider gaze (> 0.85) over consecutive frames
  let wide = first;
  for (let i = 1; i <= 8; i++) {
    wide = tracker.update([{ offsetX: 0.65, offsetY: -0.5, width: 0.35, height: 0.35 }], 1000 + i * 220);
  }
  assert.equal(wide.arrived, false);
  assert.ok(wide.gaze.x > 0.88 && wide.gaze.x <= 1.0, `wide.gaze.x=${wide.gaze.x}`);
  assert.ok(wide.gaze.y > 0.6 && wide.gaze.y <= 0.86, `wide.gaze.y=${wide.gaze.y}`);

  // Sticky multi-face lock avoids jumping to a slightly larger second face (< 25% area margin)
  const locked = tracker.update(
    [
      { offsetX: 0.64, offsetY: -0.49, width: 0.35, height: 0.35 },
      { offsetX: -0.6, offsetY: 0.1, width: 0.37, height: 0.37 },
    ],
    3000,
  );
  assert.equal(locked.side, 1);

  // A clearly dominant face (> 25% larger area) takes focus
  const switched = tracker.update(
    [
      { offsetX: 0.64, offsetY: -0.49, width: 0.35, height: 0.35 },
      { offsetX: -0.6, offsetY: 0.1, width: 0.5, height: 0.5 },
    ],
    3220,
  );
  assert.equal(switched.side, -1);

  const briefMiss = tracker.update([], 3600);
  assert.equal(briefMiss.present, false);
  assert.deepEqual(briefMiss.gaze, switched.gaze);

  let settled = tracker.update([], 5000);
  for (let i = 1; i <= 18; i++) settled = tracker.update([], 5000 + i * 220);
  assert.deepEqual(settled.gaze, { x: 0, y: 0 });

  const returned = tracker.update([{ offsetX: -0.5, offsetY: 0.1 }], 12000);
  assert.equal(returned.arrived, true);
  assert.equal(returned.side, -1);

  // Sticky multi-face lock still holds when width/height are missing or zero
  const areaLessTracker = createNixFaceTracker({
    gainX: Number.NaN,
    gainY: -2,
    maxX: -1,
    smoothing: 5,
    switchAreaMargin: 0.2,
  });
  const firstNoArea = areaLessTracker.update([{ offsetX: 0.4, offsetY: 0 }], 1000);
  assert.ok(Number.isFinite(firstNoArea.gaze.x) && firstNoArea.gaze.x > 0);
  const keptNoArea = areaLessTracker.update(
    [
      { offsetX: -0.5, offsetY: 0 },
      { offsetX: 0.42, offsetY: 0 },
    ],
    1220,
  );
  assert.equal(keptNoArea.side, 1);
});

test("parses expanded hand gestures, maps all to valid NIX scenes, and deduplicates holds", () => {
  assert.equal(parseNixGestureResponse("WAVE"), "wave");
  assert.equal(parseNixGestureResponse(" heart \n"), "heart");
  assert.equal(parseNixGestureResponse("CHEER."), "cheer");
  assert.equal(parseNixGestureResponse("PEACE"), "photo");
  assert.equal(parseNixGestureResponse("VICTORY"), "photo");
  assert.equal(parseNixGestureResponse("SHUSH"), "drowsy");
  assert.equal(parseNixGestureResponse("NONE"), undefined);
  assert.equal(parseNixGestureResponse(""), undefined);

  for (const gesture of ["wave", "heart", "cheer", "photo", "drowsy"] as const) {
    const scene = gestureToNixScene(gesture);
    assert.ok(getNixSceneSpec(scene).ms > 0, `${gesture} -> ${scene}`);
  }

  const gate = createNixGestureGate(9000);
  assert.equal(gate.accept("wave", 1000), "wave");
  assert.equal(gate.accept("wave", 4000), undefined);
  assert.equal(gate.accept("photo", 4500), "photo");
  assert.equal(gate.accept(undefined, 5000), undefined);
  assert.equal(gate.accept("photo", 5500), "photo");
});

test("parses continuous object/text responses, slows on static scenes, suppresses static repeats, and distinguishes numeric texts", async () => {
  assert.deepEqual(parseNixContinuousVisionResponse("TEXT: Reunião às 15h"), {
    kind: "text",
    summary: "Reunião às 15h",
  });
  assert.deepEqual(parseNixContinuousVisionResponse("- **OBJECT:** \"Uma caneca azul na mesa\""), {
    kind: "object",
    summary: "Uma caneca azul na mesa",
  });
  assert.deepEqual(parseNixContinuousVisionResponse("**TEXT**: <Aviso importante>"), {
    kind: "text",
    summary: "Aviso importante",
  });
  assert.deepEqual(parseNixContinuousVisionResponse("`OBJECT - Caderno aberto`"), {
    kind: "object",
    summary: "Caderno aberto",
  });
  // Multi-line fallback skips NONE line and accepts valid second line
  assert.deepEqual(parseNixContinuousVisionResponse("TEXT: NONE.\nOBJECT: Caneca azul na mesa"), {
    kind: "object",
    summary: "Caneca azul na mesa",
  });
  assert.equal(parseNixContinuousVisionResponse("Text-only screen without separator"), undefined);
  assert.equal(parseNixContinuousVisionResponse("NONE"), undefined);
  assert.equal(parseNixContinuousVisionResponse("TEXT: NONE."), undefined);

  assert.equal(formatNixContinuousObservation({ kind: "text", summary: "Olá" }, "pt-BR"), "Texto: Olá");
  assert.equal(formatNixContinuousObservation({ kind: "object", summary: "Blue mug" }, "en-US"), "Seen: Blue mug");
  assert.equal(formatNixContinuousObservation({ kind: "text", summary: "你好" }, "zh-CN"), "文字：你好");

  const gate = createNixContinuousVisionGate({
    minIntervalMs: 11_000,
    fastIntervalMs: 6_500,
    maxIntervalMs: 28_000,
    sizeDeltaThreshold: 0.11,
    repeatCooldownMs: 45_000,
  });

  // First scan allowed immediately; invalid frame or NaN rejected
  assert.equal(gate.shouldScan(Number.NaN, { jpegBytes: 12000, facePresent: true }), false);
  assert.equal(gate.shouldScan(1_000, { jpegBytes: 0, facePresent: true }), false);
  assert.equal(gate.shouldScan(1_000, { jpegBytes: 12_000, facePresent: true }), true);

  // Unchanged scene waits minIntervalMs (11s) and slows progressively on consecutive steady scans
  assert.equal(gate.shouldScan(8_000, { jpegBytes: 12_300, facePresent: true }), false);
  assert.equal(gate.shouldScan(12_500, { jpegBytes: 12_300, facePresent: true }), true);
  assert.equal(gate.shouldScan(24_000, { jpegBytes: 12_300, facePresent: true }), false);
  // Large JPEG complexity shift (>= 11%) triggers faster scan at 6.5s+
  assert.equal(gate.shouldScan(24_000, { jpegBytes: 16_000, facePresent: true }), true);

  // Backoff suppresses scans until deadline, and recovers on backward clock jump
  gate.backoff(24_000, 18_000);
  assert.equal(gate.shouldScan(35_000, { jpegBytes: 22_000, facePresent: false }), false);
  assert.equal(gate.shouldScan(20_000, { jpegBytes: 22_000, facePresent: false }), true);

  // Static scene sliding suppression never re-announces the same unchanged desk object after 45s
  const firstObj = gate.accept({ kind: "object", summary: "Caneca branca na mesa" }, 20_000);
  assert.ok(firstObj);
  assert.equal(gate.accept({ kind: "object", summary: "caneca branca na mesa!" }, 45_000), undefined);
  assert.equal(gate.accept({ kind: "object", summary: "Caneca branca na mesa" }, 75_000), undefined);

  // Distinct numeric/single-letter texts are NOT collapsed as duplicates
  const page1 = gate.accept({ kind: "text", summary: "Página 1" }, 76_000);
  assert.deepEqual(page1, { kind: "text", summary: "Página 1" });
  const page2 = gate.accept({ kind: "text", summary: "Página 2" }, 80_000);
  assert.deepEqual(page2, { kind: "text", summary: "Página 2" });
  // Switching back to the same still-visible object stays suppressed (no TEXT <-> OBJECT oscillation spam)
  assert.equal(gate.accept({ kind: "object", summary: "Caneca branca na mesa" }, 82_000), undefined);

  // End-to-end scanNixContinuousVision API contract, trimmed key header, and error redaction
  const sampleFrame = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const scanned = await scanNixContinuousVision("  secret-cont-key  ", sampleFrame, {
    locale: "pt-BR",
    fetchImpl: async (_url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      assert.equal(headers["x-goog-api-key"], "secret-cont-key");
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      assert.deepEqual((body.generationConfig as Record<string, unknown>).thinkingConfig, { thinkingBudget: 0 });
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            candidates: [{
              content: {
                parts: [
                  { thought: true, text: "Inspecting notebook" },
                  { text: "TEXT: Lista de tarefas" },
                ],
              },
            }],
          };
        },
      };
    },
  });
  assert.deepEqual(scanned, { kind: "text", summary: "Lista de tarefas" });

  await assert.rejects(
    () => scanNixContinuousVision(" ", sampleFrame),
    /stage=continuous_vision code=ERR_MISSING_KEY/,
  );
  await assert.rejects(
    () => scanNixContinuousVision("secret-cont-key", new Uint8Array()),
    /stage=continuous_vision code=ERR_EMPTY_FRAME/,
  );
  await assert.rejects(
    () => scanNixContinuousVision("AIzaSyContinuousSecret1234", sampleFrame, {
      fetchImpl: async () => ({
        ok: false,
        status: 429,
        async json() {
          return { error: { status: "RESOURCE_EXHAUSTED", message: "limit for AIzaSyContinuousSecret1234" } };
        },
      }),
    }),
    (error: unknown) => {
      const msg = error instanceof Error ? error.message : String(error);
      assert.ok(msg.includes("stage=continuous_vision code=ERR_GEMINI_HTTP status=429"));
      assert.ok(!msg.includes("AIzaSyContinuousSecret1234"));
      return true;
    },
  );
});

test("ignores thought parts, joins multi-part Gemini replies, disables thinking budget, and localizes prompts", async () => {
  const sampleFrame = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const controller = new AbortController();
  const requests: Array<Record<string, unknown>> = [];

  const multiPartFetch = async (_url: string, init?: RequestInit) => {
    requests.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
    const isGesture = requests.length === 1;
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [{
            content: {
              parts: isGesture
                ? [{ thought: true, text: "The user shows two fingers." }, { text: "PEACE" }]
                : [{ thought: true, text: "Internal note" }, { text: "Uma caneca branca" }, { text: "e um caderno." }],
            },
          }],
        };
      },
    };
  };

  const gesture = await recognizeNixGesture("secret-key-123", [sampleFrame, sampleFrame], controller.signal, multiPartFetch);
  assert.equal(gesture, "photo");
  assert.deepEqual(
    (requests[0].generationConfig as Record<string, unknown>).thinkingConfig,
    { thinkingBudget: 0 },
  );

  const summary = await inspectNixCameraView("secret-key-123", sampleFrame, {
    mode: "describe",
    locale: "pt-BR",
    fetchImpl: multiPartFetch,
  });
  assert.equal(summary, "Uma caneca branca e um caderno.");
  assert.ok(buildNixVisionPrompt("read_text", "pt-BR").includes("Brazilian Portuguese"));
  assert.ok(buildNixVisionPrompt("describe", "zh-CN").includes("Simplified Chinese"));
  assert.ok(buildNixVisionPrompt("question", "en", "What color is the mug?").includes("What color is the mug?"));
});

test("preserves stage, code, and cause on missing key, empty frame, HTTP, network, and blocked responses without leaking secrets", async () => {
  const sampleFrame = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  const controller = new AbortController();

  await assert.rejects(
    () => recognizeNixGesture(" ", [sampleFrame], controller.signal),
    /stage=gesture code=ERR_MISSING_KEY/,
  );
  await assert.rejects(
    () => inspectNixCameraView("", sampleFrame),
    /stage=vision code=ERR_MISSING_KEY/,
  );
  await assert.rejects(
    () => inspectNixCameraView("key", new Uint8Array()),
    /stage=vision code=ERR_EMPTY_FRAME/,
  );

  const httpFail = async () => ({
    ok: false,
    status: 429,
    async json() {
      return { error: { status: "RESOURCE_EXHAUSTED", message: "Quota exceeded for super-secret-api-key" } };
    },
  });
  await assert.rejects(
    () => inspectNixCameraView("super-secret-api-key", sampleFrame, { fetchImpl: httpFail }),
    (error: unknown) => {
      const msg = error instanceof Error ? error.message : String(error);
      assert.ok(msg.includes("stage=vision code=ERR_GEMINI_HTTP status=429"));
      assert.ok(msg.includes("RESOURCE_EXHAUSTED"));
      assert.ok(!msg.includes("super-secret-api-key"));
      return true;
    },
  );
  await assert.rejects(
    () => recognizeNixGesture("AIzaSySecretTokenExample1234", [sampleFrame], controller.signal, httpFail),
    (error: unknown) => {
      const msg = error instanceof Error ? error.message : String(error);
      assert.ok(msg.includes("stage=gesture code=ERR_GEMINI_HTTP status=429"));
      assert.ok(!msg.includes("AIzaSySecretTokenExample1234"));
      return true;
    },
  );

  const networkFail = async () => {
    throw new Error("socket hang up with AIzaSyLeakCandidate999999");
  };
  await assert.rejects(
    () => inspectNixCameraView("my-secret", sampleFrame, { fetchImpl: networkFail }),
    (error: unknown) => {
      const msg = error instanceof Error ? error.message : String(error);
      assert.ok(msg.includes("stage=vision code=ERR_NETWORK"));
      assert.ok(!msg.includes("AIzaSyLeakCandidate999999"));
      return true;
    },
  );

  const blockedEmpty = async () => ({
    ok: true,
    status: 200,
    async json() {
      return { promptFeedback: { blockReason: "SAFETY" }, candidates: [] };
    },
  });
  await assert.rejects(
    () => inspectNixCameraView("my-secret", sampleFrame, { fetchImpl: blockedEmpty }),
    /stage=vision code=ERR_EMPTY_RESPONSE.*SAFETY/,
  );

  assert.equal(sanitizeVisionMessage("bad key AIzaSy1234567890abcd", "tok-1"), "bad key [redacted]");
});
