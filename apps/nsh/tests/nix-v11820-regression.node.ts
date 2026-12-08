import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { nixLookFrom } from "../nix-look";
import { evaluateNeuralComponents, summarizeNeuralDiagnostics } from "../nix-neural-diagnostics";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

const repoAppRoot = path.resolve(import.meta.dirname, "..");

console.log("NIX.AI v1.18.20 Regression Suite (Decoupling, True Fullscreen, Compact Unified Quick Menu):");

test("1. nixLookFrom defaults immersiveFullscreen to true and persists false/true", () => {
  const def = nixLookFrom({});
  assert.equal(def.immersiveFullscreen, true);
  assert.equal(nixLookFrom({ immersiveFullscreen: false }).immersiveFullscreen, false);
  assert.equal(nixLookFrom({ immersiveFullscreen: true }).immersiveFullscreen, true);
});

test("2. MorphableStage removes artificial outer rounded-3xl and nixStageOutline frame", () => {
  const src = fs.readFileSync(path.join(repoAppRoot, "ui/stage/MorphableStage.tsx"), "utf8");
  assert.equal(src.includes("floatingChrome() ? \"rounded-3xl\""), false, "Outer rounded-3xl stage frame must be removed");
  assert.equal(src.includes("borderColor: nixStageOutline"), false, "Outer nixStageOutline border overlay must be removed");
});

test("3. Zero NIX_POWER_MODULE_VALIDATED references remain in app TypeScript/TSX runtime", () => {
  const dirs = [repoAppRoot, path.join(repoAppRoot, "ui")];
  for (const dir of dirs) {
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith(".ts") && !entry.endsWith(".tsx")) continue;
      const content = fs.readFileSync(path.join(dir, entry), "utf8");
      assert.equal(
        content.includes("NIX_POWER_MODULE_VALIDATED"),
        false,
        `Found NIX_POWER_MODULE_VALIDATED in ${entry}`,
      );
    }
  }
});

test("4. Compact Unified Quick Menu adopts Settings dark palette and compact floating layout", () => {
  const glowSrc = fs.readFileSync(path.join(repoAppRoot, "ui/NixSoftGlow.tsx"), "utf8");
  const menuSrc = fs.readFileSync(path.join(repoAppRoot, "ui/NixQuickMenu.tsx"), "utf8");
  assert.ok(glowSrc.includes("#1f1a2d"), "Must use Settings sidebar surface #1f1a2d");
  assert.ok(glowSrc.includes("#3d344f"), "Must use Settings border #3d344f");
  assert.ok(glowSrc.includes("#3c2c53"), "Must use Settings selected fill #3c2c53");
  assert.ok(menuSrc.includes("const desired = isSub ? 268 : 214"), "Must preserve compact floating width");
  assert.ok(menuSrc.includes('if (lvl === "deny") return "OFF"'), "Internet OFF badge must be uppercase OFF");
  assert.ok(menuSrc.includes('if (lvl === "allow_all") return "Automático"'), "Internet auto badge must be Automático");
  assert.ok(menuSrc.includes("placeholder:text-stage-pill-muted"), "City input placeholder must be legible");
  assert.equal(menuSrc.includes("height: maxPanelHeight()"), false, "Submenus must use maxHeight instead of fixed height");
});

test("5. Neural diagnostics evaluates all 10 components purely by technical state (no power lock)", () => {
  const items = evaluateNeuralComponents({
    installedHearingModels: ["whisper-int8", "silero_vad.onnx", "kws"],
    installedVoiceModels: ["vits-piper-pt_BR-faber-medium", "vits-piper-pt_BR-cadu-medium", "kokoro-int8-multi-lang-v1_0"],
    mmprojFile: "mmproj-gemma-4-E4B-it-Q8_0.gguf",
    visionSupported: true,
    sherpaJniAvailable: true,
    llamaBundled: true,
    availableRamMb: 5200,
  });
  const summary = summarizeNeuralDiagnostics(items);
  assert.equal(summary.installed, 10);
  assert.equal(summary.total, 10);
  assert.equal(summary.incompatible, 0);
  assert.equal(summary.missing, 0);
  for (const item of items) {
    assert.equal(item.detail.includes("elétrica"), false);
    assert.equal(item.detail.includes("NIX_POWER_MODULE_VALIDATED"), false);
  }
});

console.log(`ALL ${passed}/${passed} v1.18.20 regression tests PASSED.`);
