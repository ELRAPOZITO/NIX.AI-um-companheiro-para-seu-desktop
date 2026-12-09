import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  computeProportionalFaceMetrics,
  createPresentationFaceEngine,
  DEFAULT_FACE_GRADIENT_END,
  DEFAULT_FACE_GRADIENT_START,
  ORGANIC_EYE_REF,
  resolveUnifiedFacePalette,
  UNIFIED_FACE_GEOMETRY,
} from "../nix-unified-face-identity.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log("Running nix-unified-face-identity.node.ts...");

test("UNIFIED_FACE_GEOMETRY preserves exact approved eye, pill mouth, and cream palette constants", () => {
  assert.equal(UNIFIED_FACE_GEOMETRY.eyeWidth, 58);
  assert.equal(UNIFIED_FACE_GEOMETRY.eyeHeight, 90);
  assert.equal(UNIFIED_FACE_GEOMETRY.eyeRadius, 19);
  assert.equal(UNIFIED_FACE_GEOMETRY.eyeCenterDistance, 102);
  assert.equal(UNIFIED_FACE_GEOMETRY.eyeGap, 44);
  assert.equal(UNIFIED_FACE_GEOMETRY.mouthWidth, 26);
  assert.equal(UNIFIED_FACE_GEOMETRY.mouthThickness, 5.2);
  assert.equal(UNIFIED_FACE_GEOMETRY.mouthOffsetBelowEyes, 24);
  assert.equal(UNIFIED_FACE_GEOMETRY.eyeWidth, ORGANIC_EYE_REF.width);
  assert.equal(UNIFIED_FACE_GEOMETRY.eyeHeight, ORGANIC_EYE_REF.height);
  assert.equal(UNIFIED_FACE_GEOMETRY.defaultPalette.gradStart, "#FFF8DB");
  assert.equal(UNIFIED_FACE_GEOMETRY.defaultPalette.gradEnd, "#FFF0B1");
  assert.equal(DEFAULT_FACE_GRADIENT_START, "#FFF8DB");
  assert.equal(DEFAULT_FACE_GRADIENT_END, "#FFF0B1");
});

test("Proportional face scaling preserves exact 58:90 eye ratio, 19:58 corner ratio, and 26:5.2 pill mouth across all sizes", () => {
  const sizes: Array<[number, number, string]> = [
    [43, 43, "settings-header-badge"],
    [96, 62, "settings-companion-card"],
    [320, 220, "welcome-panel-portrait"],
    [520, 340, "welcome-panel-landscape"],
    [1080, 2316, "s23-portrait"],
    [2316, 1080, "s23-landscape"],
  ];

  const expectedAspect = 58 / 90;
  const expectedRadiusRatio = 19 / 58;
  const expectedSpacingRatio = 102 / 90;
  const expectedMouthRatio = 26 / 5.2;

  for (const [w, h, label] of sizes) {
    const m = computeProportionalFaceMetrics(w, h, { includeMouth: true });
    assert.ok(m.unit > 0, `${label}: unit must be > 0`);
    assert.ok(Math.abs(m.eyeAspectRatio - expectedAspect) < 1e-6, `${label}: eye aspect drifted`);
    assert.ok(Math.abs(m.eyeRadius / m.eyeWidth - expectedRadiusRatio) < 1e-6, `${label}: radius ratio drifted`);
    assert.ok(Math.abs(m.eyeCenterDistance / m.eyeHeight - expectedSpacingRatio) < 1e-6, `${label}: spacing drifted`);
    assert.ok(Math.abs(m.mouthWidth / m.mouthHeight - expectedMouthRatio) < 1e-6, `${label}: pill mouth ratio drifted`);
    assert.ok(m.eyeAspectRatio < 0.75, `${label}: eyes must NEVER be circular (aspect=${m.eyeAspectRatio})`);
    assert.ok(m.totalWidth <= w + 1e-6, `${label}: totalWidth must fit container`);
    assert.ok(m.totalHeight <= h + 1e-6, `${label}: totalHeight must fit container`);
  }
});

test("Unified face palette shares official cream gradient and respects user custom colors", () => {
  const original = resolveUnifiedFacePalette("original");
  assert.equal(original.gradStart, "#FFF8DB");
  assert.equal(original.gradEnd, "#FFF0B1");

  const custom = resolveUnifiedFacePalette(undefined, "#72F5DC");
  assert.notEqual(custom.gradStart, original.gradStart);
  assert.match(custom.gradStart, /^#[0-9A-F]{6}$/i);
  assert.match(custom.gradEnd, /^#[0-9A-F]{6}$/i);
});

test("Presentation face engine uses official organic physics, blinks naturally, reacts gently, and returns to rest geometry", () => {
  const engine = createPresentationFaceEngine();
  const initial = engine.step(0.016);
  assert.equal(initial.sleepPhase, "awake");
  assert.ok(Math.abs(initial.leftEye.scaleX - 1) < 0.05);
  assert.ok(Math.abs(initial.leftEye.scaleY - 1) < 0.05);
  assert.ok(initial.mouth.openness < 0.05);

  // Trigger natural blink and step through
  engine.triggerBlinkNow();
  let sawBlinkCompression = false;
  for (let i = 0; i < 40; i++) {
    const f = engine.step(0.016);
    if (f.leftEye.scaleY < 0.5) sawBlinkCompression = true;
  }
  assert.equal(sawBlinkCompression, true, "Presentation engine must perform natural blink");

  // Trigger subtle welcome reaction and settle back to exact rest geometry
  engine.triggerTouchReaction(1);
  for (let i = 0; i < 180; i++) {
    engine.step(0.016);
  }
  const settled = engine.step(0.016);
  assert.ok(Math.abs(settled.leftEye.scaleX - 1) < 0.03, "Left eye scaleX must return to rest");
  assert.ok(Math.abs(settled.leftEye.scaleY - 1) < 0.03, "Left eye scaleY must return to rest");
  assert.ok(Math.abs(settled.rightEye.scaleX - 1) < 0.03, "Right eye scaleX must return to rest");
  assert.ok(Math.abs(settled.rightEye.scaleY - 1) < 0.03, "Right eye scaleY must return to rest");
  assert.ok(settled.mouth.openness < 0.05, "Pill mouth must return to closed neutral rest");
  assert.equal(settled.sleepPhase, "awake", "Presentation engine must not fall asleep during welcome");
});

test("Regression guard: Welcome screen and Settings previews MUST NOT revert to old circular eyes", () => {
  const welcomeSrc = fs.readFileSync(
    path.join(repoRoot, "apps/nsh/ui/NixWelcomeView.tsx"),
    "utf8",
  );
  assert.ok(welcomeSrc.includes("<NixOrganicFace"), "NixWelcomeView must reuse NixOrganicFace");
  assert.ok(welcomeSrc.includes("createPresentationFaceEngine"), "NixWelcomeView must use createPresentationFaceEngine");
  assert.ok(welcomeSrc.includes('testID="nix-welcome-organic-face"'));
  assert.equal(
    welcomeSrc.includes("nixFaceEyeDiameter"),
    false,
    "Regression: NixWelcomeView must NOT import or use legacy circular nixFaceEyeDiameter",
  );
  assert.equal(
    welcomeSrc.includes("borderRadius: mix(eye() / 2"),
    false,
    "Regression: NixWelcomeView must NOT draw circular orb eyes",
  );

  const settingsControlsSrc = fs.readFileSync(
    path.join(repoRoot, "apps/nsh/ui/SettingsControls.tsx"),
    "utf8",
  );
  assert.ok(
    settingsControlsSrc.includes("computeProportionalFaceMetrics"),
    "NixSettingsEyes must compute proportional face geometry from NIX Unified Face Identity",
  );
  const fnStart = settingsControlsSrc.indexOf("export function NixSettingsEyes");
  const fnEnd = settingsControlsSrc.indexOf("export function SettingsCompanionCard");
  assert.ok(fnStart > 0 && fnEnd > fnStart);
  const settingsEyesFn = settingsControlsSrc.slice(fnStart, fnEnd);
  assert.equal(
    settingsEyesFn.includes("rounded-full"),
    false,
    "Regression: NixSettingsEyes must NOT render legacy circular rounded-full dots",
  );

  const organicFaceSrc = fs.readFileSync(
    path.join(repoRoot, "apps/nsh/ui/NixOrganicFace.tsx"),
    "utf8",
  );
  assert.ok(
    organicFaceSrc.includes("UNIFIED_FACE_GEOMETRY"),
    "NixOrganicFace must read canonical geometry tokens from UNIFIED_FACE_GEOMETRY",
  );
});

console.log(`ALL ${passed} UNIFIED FACE IDENTITY TESTS PASSED.`);
