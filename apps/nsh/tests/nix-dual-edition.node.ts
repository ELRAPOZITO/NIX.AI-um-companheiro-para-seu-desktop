import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  evaluateHardwareCompatibility,
  editionDisplayName,
  resolveEditionFromPackageId,
  NIX_NPU_PACKAGE_ID,
  NIX_UNIVERSAL_PACKAGE_ID,
  NIX_GITHUB_RELEASES_URL,
} from "../nix-hardware-compatibility.ts";
import {
  NIX_PUBLIC_MODEL_CATALOG,
  recommendModelsForHardware,
  verifyModelSha256,
  NixModelDownloadManager,
} from "../nix-model-manager.ts";
import {
  NIX_ONBOARDING_STEPS,
  shouldShowOnboardingWizard,
  registerOnboardingOpener,
  openOnboardingWizard,
} from "../nix-onboarding.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log("Running nix-dual-edition.node.ts...");

// 1. Edition resolution & independent package IDs
test("resolveEditionFromPackageId distinguishes NPU and Universal packages", () => {
  assert.equal(NIX_NPU_PACKAGE_ID, "com.nixdesk.app.nora");
  assert.equal(NIX_UNIVERSAL_PACKAGE_ID, "com.nixdesk.app.nora.universal");
  assert.notEqual(NIX_NPU_PACKAGE_ID, NIX_UNIVERSAL_PACKAGE_ID);
  assert.equal(resolveEditionFromPackageId(NIX_NPU_PACKAGE_ID), "npu");
  assert.equal(resolveEditionFromPackageId(NIX_UNIVERSAL_PACKAGE_ID), "universal");
  assert.equal(editionDisplayName("npu"), "NIX.AI NPU");
  assert.equal(editionDisplayName("universal"), "NIX.AI Universal");
});

test("NIX & Amber usa o mesmo pacote com ou sem Hexagon v73", () => {
  const device = {
    packageName: "com.nixdesk.app.duo.universal",
    primaryAbi: "arm64-v8a",
    socModel: "SM8550",
    backendHexagonBundled: true,
    backendHexagonHtpV73Bundled: true,
    backendCdspRpcLibPresent: true,
    backendUniversalCpuBundled: true,
  };
  const htp = evaluateHardwareCompatibility(device);
  assert.equal(htp.editionName, "NIX & Amber");
  assert.equal(htp.npuCompatible, true);
  assert.ok(htp.selectableBackends.includes("HTP0"));
  for (const overrides of [
    { socModel: "Tensor" }, { socModel: "SM6375" },
    { backendCdspRpcLibPresent: false }, { backendHexagonHtpV73Bundled: false },
    { runtimeFallbackReason: "Falha do driver" },
  ]) {
    const cpu = evaluateHardwareCompatibility({ ...device, ...overrides });
    assert.equal(cpu.npuCompatible, false);
    assert.equal(cpu.shouldShowIncompatibleNotice, false);
    assert.deepEqual(cpu.selectableBackends, ["auto", "CPU"]);
  }
});

// 2. Hardware Compatibility Detector
test("Galaxy S23 Ultra (SM-S918B / SM8550 / HTP v73 + FastRPC) is tested_compatible", () => {
  const r = evaluateHardwareCompatibility({
    packageName: NIX_NPU_PACKAGE_ID,
    deviceManufacturer: "samsung",
    deviceModel: "SM-S918B",
    socModel: "SM8550",
    socManufacturer: "QTI",
    primaryAbi: "arm64-v8a",
    cpuArch: "aarch64",
    androidRelease: "16",
    androidSdk: 36,
    ramTotalMb: 11380,
    ramAvailMb: 5400,
    storageAvailGb: 180,
    gpuModel: "Adreno 740",
    backendHexagonBundled: true,
    backendHexagonHtpV73Bundled: true,
    backendCdspRpcLibPresent: true,
    backendHexagonRpcAvailable: true,
    backendOpenClAvailable: true,
    backendVulkanAvailable: true,
    backendLlamaBundled: true,
  });
  assert.equal(r.edition, "npu");
  assert.equal(r.compatibilityLevel, "tested_compatible");
  assert.equal(r.npuCompatible, true);
  assert.equal(r.shouldShowIncompatibleNotice, false);
  assert.equal(r.incompatibleHeadline, null);
  assert.equal(r.meetsMinimumRequirements, true);
  assert.ok(r.selectableBackends.includes("HTP0"));
  assert.equal(r.physicalRamMb, 11380);
});

test("Newer unvalidated Snapdragon (SM8650 / 8 Gen 3) is theoretical_compatible, never tested_compatible", () => {
  const r = evaluateHardwareCompatibility({
    packageName: NIX_NPU_PACKAGE_ID,
    deviceManufacturer: "samsung",
    deviceModel: "SM-S928B",
    socModel: "SM8650",
    socManufacturer: "QTI",
    primaryAbi: "arm64-v8a",
    androidRelease: "15",
    androidSdk: 35,
    ramTotalMb: 12000,
    ramAvailMb: 5000,
    storageAvailGb: 120,
    backendHexagonBundled: true,
    backendHexagonHtpV73Bundled: true,
    backendCdspRpcLibPresent: true,
    backendLlamaBundled: true,
  });
  assert.equal(r.compatibilityLevel, "theoretical_compatible");
  assert.equal(r.npuCompatible, true);
  assert.match(r.compatibilityLabel, /teórica/i);
});

test("Exynos / MediaTek / Google Tensor on NPU Edition trigger clean incompatible diagnostic + CPU fallback", () => {
  for (const soc of ["Exynos 2400", "MT6989 Dimensity 9300", "Google Tensor G4"]) {
    const r = evaluateHardwareCompatibility({
      packageName: NIX_NPU_PACKAGE_ID,
      deviceManufacturer: "Generic",
      deviceModel: "Phone-X",
      socModel: soc,
      primaryAbi: "arm64-v8a",
      androidRelease: "14",
      androidSdk: 34,
      ramTotalMb: 8192,
      ramAvailMb: 3800,
      storageAvailGb: 50,
      backendHexagonBundled: true,
      backendHexagonHtpV73Bundled: true,
      backendCdspRpcLibPresent: false,
      backendHexagonRpcAvailable: false,
      backendLlamaBundled: true,
      backendUniversalCpuBundled: true,
    });
    assert.equal(r.compatibilityLevel, "incompatible", `Expected incompatible for ${soc}`);
    assert.equal(r.npuCompatible, false);
    assert.equal(r.shouldShowIncompatibleNotice, true);
    assert.equal(
      r.incompatibleHeadline,
      "Este dispositivo não possui aceleração neural compatível com esta edição do NIX.AI. Recomendamos utilizar a edição Universal.",
    );
    assert.equal(r.recommendedDownloadsUrl, NIX_GITHUB_RELEASES_URL);
    assert.equal(r.cpuFallbackAvailable, true);
    assert.deepEqual(r.selectableBackends, ["CPU"]);
  }
});

test("Runtime HTP0 init failure latches incompatible notice without retry loop", () => {
  const r = evaluateHardwareCompatibility({
    packageName: NIX_NPU_PACKAGE_ID,
    socModel: "SM8650",
    primaryAbi: "arm64-v8a",
    androidSdk: 35,
    ramTotalMb: 12000,
    backendHexagonBundled: true,
    backendHexagonHtpV73Bundled: true,
    backendCdspRpcLibPresent: true,
    runtimeFallbackReason: "HTP0 indisponível neste dispositivo (cDSP v75)",
  });
  assert.equal(r.compatibilityLevel, "incompatible");
  assert.equal(r.shouldShowIncompatibleNotice, true);
  assert.ok(r.incompatibleReason?.includes("falhou"));
});

test("Universal Edition starts cleanly without Hexagon/OpenCL and never shows incompatible NPU notice", () => {
  const r = evaluateHardwareCompatibility({
    packageName: NIX_UNIVERSAL_PACKAGE_ID,
    deviceManufacturer: "Google",
    deviceModel: "Pixel 8",
    socModel: "Tensor G3",
    primaryAbi: "arm64-v8a",
    androidRelease: "15",
    androidSdk: 35,
    ramTotalMb: 8192,
    ramAvailMb: 4100,
    storageAvailGb: 64,
    backendHexagonBundled: false,
    backendHexagonHtpV73Bundled: false,
    backendOpenClBundled: false,
    backendCdspRpcLibPresent: false,
    backendUniversalCpuBundled: true,
    backendLlamaBundled: true,
  });
  assert.equal(r.edition, "universal");
  assert.equal(r.editionName, "NIX.AI Universal");
  assert.equal(r.compatibilityLevel, "universal_ready");
  assert.equal(r.shouldShowIncompatibleNotice, false);
  assert.equal(r.meetsMinimumRequirements, true);
  assert.deepEqual(r.selectableBackends, ["auto", "CPU"]);
});

test("Minimum requirements reject 32-bit ABI, old Android API, and <4 GB physical RAM", () => {
  const r = evaluateHardwareCompatibility({
    packageName: NIX_UNIVERSAL_PACKAGE_ID,
    primaryAbi: "armeabi-v7a",
    androidSdk: 24,
    ramTotalMb: 2800,
  });
  assert.equal(r.meetsMinimumRequirements, false);
  assert.equal(r.minimumRequirementIssues.length, 3);
  assert.equal(r.compatibilityLevel, "incompatible");
});

// 3. Model Recommendation Engine & Safe Download Manager
test("Model recommendations strictly respect physical RAM, storage, and backend", () => {
  assert.equal(NIX_PUBLIC_MODEL_CATALOG.length, 4);

  // 4 GB RAM Universal phone -> only Qwen3 0.6B recommended; 4B/Gemma/8B incompatible
  const lowRam = recommendModelsForHardware({
    edition: "universal",
    npuCompatible: false,
    physicalRamMb: 4096,
    availableRamMb: 1800,
    storageAvailGb: 20,
  });
  assert.equal(lowRam.find((m) => m.spec.id === "qwen3-0.6b-q8_0")?.status, "recommended");
  assert.equal(lowRam.find((m) => m.spec.id === "qwen3-4b-q4_0")?.status, "incompatible");
  assert.equal(lowRam.find((m) => m.spec.id === "gemma-4-e4b-q4_0")?.status, "incompatible");
  assert.equal(lowRam.find((m) => m.spec.id === "qwen3-8b-q4_0")?.status, "incompatible");

  // 8 GB RAM Universal phone -> recommends Qwen3 4B; 8B incompatible
  const midRam = recommendModelsForHardware({
    edition: "universal",
    npuCompatible: false,
    physicalRamMb: 8192,
    availableRamMb: 4200,
    storageAvailGb: 40,
  });
  assert.equal(midRam.find((m) => m.spec.id === "qwen3-4b-q4_0")?.status, "recommended");
  assert.equal(midRam.find((m) => m.spec.id === "qwen3-8b-q4_0")?.status, "incompatible");

  // 12 GB RAM S23 Ultra NPU -> recommends Gemma 4 E4B; all 4 compatible/recommended
  const highNpu = recommendModelsForHardware({
    edition: "npu",
    npuCompatible: true,
    physicalRamMb: 11380,
    availableRamMb: 6000,
    storageAvailGb: 100,
  });
  assert.equal(highNpu.find((m) => m.spec.id === "gemma-4-e4b-q4_0")?.status, "recommended");
  assert.equal(highNpu.find((m) => m.spec.id === "qwen3-8b-q4_0")?.status, "compatible");

  // Tight available RAM triggers tight_memory, not recommended
  const tight = recommendModelsForHardware({
    edition: "npu",
    npuCompatible: true,
    physicalRamMb: 11380,
    availableRamMb: 2000,
    storageAvailGb: 100,
  });
  assert.equal(tight.find((m) => m.spec.id === "gemma-4-e4b-q4_0")?.status, "tight_memory");

  // Low storage blocks uninstalled large models
  const lowStorage = recommendModelsForHardware({
    edition: "npu",
    npuCompatible: true,
    physicalRamMb: 11380,
    availableRamMb: 6000,
    storageAvailGb: 2.0,
  });
  assert.equal(lowStorage.find((m) => m.spec.id === "gemma-4-e4b-q4_0")?.status, "incompatible");
  assert.equal(lowStorage.find((m) => m.spec.id === "qwen3-0.6b-q8_0")?.status, "compatible");
});

test("NixModelDownloadManager supports pause/resume/cancel partial cleanup, SHA-256 check, and confirmed deletion", () => {
  const mgr = new NixModelDownloadManager();
  const validHash = "a".repeat(64);
  const badHash = "b".repeat(64);

  assert.equal(verifyModelSha256(validHash, validHash).ok, true);
  assert.equal(verifyModelSha256(validHash, badHash).ok, false);
  assert.equal(verifyModelSha256("not-a-sha", validHash).ok, false);

  mgr.start("qwen3-0.6b-q8_0", 1000);
  let st = mgr.updateProgress("qwen3-0.6b-q8_0", 400);
  assert.equal(st.phase, "downloading");
  assert.equal(st.progress01, 0.4);
  assert.equal(st.partialFilePresent, true);

  st = mgr.pause("qwen3-0.6b-q8_0");
  assert.equal(st.phase, "paused");
  st = mgr.resume("qwen3-0.6b-q8_0");
  assert.equal(st.phase, "downloading");

  // Cancel discards partial file
  st = mgr.cancel("qwen3-0.6b-q8_0");
  assert.equal(st.phase, "cancelled");
  assert.equal(st.partialFilePresent, false);

  // Hash mismatch fails and discards partial
  mgr.start("qwen3-0.6b-q8_0", 1000);
  st = mgr.finalizeWithSha256("qwen3-0.6b-q8_0", validHash, badHash);
  assert.equal(st.phase, "error");
  assert.equal(st.sha256Verified, false);
  assert.equal(st.partialFilePresent, false);

  // Hash match marks installed
  mgr.start("qwen3-0.6b-q8_0", 1000);
  st = mgr.finalizeWithSha256("qwen3-0.6b-q8_0", validHash, validHash);
  assert.equal(st.phase, "installed");
  assert.equal(st.sha256Verified, true);

  // Deletion requires explicit confirmation
  assert.equal(mgr.deleteInstalledModel("qwen3-0.6b-q8_0", false).deleted, false);
  assert.equal(mgr.deleteInstalledModel("qwen3-0.6b-q8_0", true).deleted, true);
  assert.equal(mgr.getState("qwen3-0.6b-q8_0").phase, "idle");
});

// 4. First-Run 8-Step Onboarding Wizard
test("Onboarding wizard has 8 steps, opens for fresh users, and auto-skips for existing upgrades", () => {
  assert.equal(NIX_ONBOARDING_STEPS.length, 8);
  assert.equal(
    shouldShowOnboardingWizard({
      completedFlagStored: false,
      hasInstalledModels: false,
      hasExistingConversations: false,
      hasCustomLookNameOrPrefs: false,
    }),
    true,
  );
  assert.equal(
    shouldShowOnboardingWizard({
      completedFlagStored: true,
      hasInstalledModels: false,
      hasExistingConversations: false,
      hasCustomLookNameOrPrefs: false,
    }),
    false,
  );
  assert.equal(
    shouldShowOnboardingWizard({
      completedFlagStored: false,
      hasInstalledModels: true,
      hasExistingConversations: false,
      hasCustomLookNameOrPrefs: false,
    }),
    false,
  );
  assert.equal(
    shouldShowOnboardingWizard({
      completedFlagStored: false,
      hasInstalledModels: false,
      hasExistingConversations: true,
      hasCustomLookNameOrPrefs: false,
    }),
    false,
  );
  assert.equal(
    shouldShowOnboardingWizard({
      completedFlagStored: false,
      hasInstalledModels: false,
      hasExistingConversations: false,
      hasCustomLookNameOrPrefs: true,
    }),
    false,
  );
  assert.equal(
    shouldShowOnboardingWizard({
      completedFlagStored: true,
      hasInstalledModels: true,
      hasExistingConversations: true,
      hasCustomLookNameOrPrefs: true,
      forceOpenManually: true,
    }),
    true,
  );

  let opened = 0;
  registerOnboardingOpener(() => {
    opened += 1;
  });
  assert.equal(openOnboardingWizard(), true);
  assert.equal(opened, 1);
  registerOnboardingOpener(null);
  assert.equal(openOnboardingWizard(), false);
});

// 5. Single-Codebase Dual Edition Build System & Native Guard Integrity
test("Single-codebase Dual Edition build scripts and native Universal guards are in place", () => {
  const requiredScripts = [
    "scripts/release/build-edition.sh",
    "scripts/release/build-npu.sh",
    "scripts/release/build-universal.sh",
    "scripts/release/build-all-editions.sh",
  ];
  for (const rel of requiredScripts) {
    const p = path.join(repoRoot, rel);
    assert.ok(fs.existsSync(p), `Missing script: ${rel}`);
  }
  const pluginsSrc = fs.readFileSync(
    path.join(repoRoot, "apps/nsh/scripts/native-plugins.mjs"),
    "utf8",
  );
  assert.ok(pluginsSrc.includes("com.nixdesk.app.nora"));
  assert.ok(pluginsSrc.includes("com.nixdesk.app.nora.universal"));

  const nixNoraSrc = fs.readFileSync(
    path.join(repoRoot, "apps/nsh/native/android/com/superlooi/nsh/NixNora.java"),
    "utf8",
  );
  assert.ok(nixNoraSrc.includes("htpIncompatibleLatched"));
  assert.ok(nixNoraSrc.includes(".universal"));

  const dlJava = fs.readFileSync(
    path.join(repoRoot, "apps/nsh/native/android/com/superlooi/nsh/NixModelDownloader.java"),
    "utf8",
  );
  for (const id of [
    "qwen3-0.6b-q8_0",
    "qwen3-4b-q4_0",
    "gemma-4-e4b-q4_0",
    "qwen3-8b-q4_0",
    "mmproj-gemma-4-e4b",
    "silero-vad-v5",
    "whisper-base-int8",
    "sherpa-kws-nix",
    "piper-faber-ptbr",
    "piper-cadu-ptbr",
    "kokoro-int8-multilang",
  ]) {
    assert.ok(dlJava.includes(`"${id}"`), `Missing allowlisted download id: ${id}`);
  }
  assert.ok(dlJava.includes("verifyGgufHeader"));
  assert.ok(dlJava.includes("stagingCanon"));
});

// 6. Public Documentation Completeness & Privacy Audit
test("Public GitHub documentation & clean screenshots exist with zero private leaks", () => {
  const publicDocs = [
    "README.md",
    "README.en.md",
    "COMPATIBILITY.md",
    "INSTALLATION.md",
    "CHANGELOG.md",
    "THIRD_PARTY_NOTICES.md",
    "PRIVACY.md",
    "RELEASE_NOTES.md",
  ];
  const forbiddenPatterns = [
    /192\.168\.\d+\.\d+/,
    /\/home\/nixdev/,
    /C:\\Users\\/i,
    /foxne/i,
    /Embu das Artes/i,
    /RQCW102F76D/,
    /\bsk-[A-Za-z0-9]{16,}\b/,
    /\bAIza[A-Za-z0-9_-]{16,}\b/,
    /\btvly-[A-Za-z0-9]{12,}\b/,
  ];

  for (const doc of publicDocs) {
    const full = path.join(repoRoot, doc);
    assert.ok(fs.existsSync(full), `Missing public doc: ${doc}`);
    const content = fs.readFileSync(full, "utf8");
    assert.ok(content.length > 200, `Public doc too short: ${doc}`);
    for (const pat of forbiddenPatterns) {
      assert.equal(
        pat.test(content),
        false,
        `Privacy leak pattern ${pat} matched in ${doc}`,
      );
    }
  }

  // README must contain the NPU tutorial section
  const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
  assert.ok(readme.includes("Meu celular tem uma NPU compatível?"));
  assert.ok(readme.includes("NIX.AI NPU"));
  assert.ok(readme.includes("NIX.AI Universal"));

  const screenshots = [
    "docs/screenshots/nix-awake-fullscreen.png",
    "docs/screenshots/nix-compact-side-chat.png",
    "docs/screenshots/nix-quick-menu.png",
    "docs/screenshots/nix-sleeping-mode.png",
  ];
  for (const shot of screenshots) {
    const full = path.join(repoRoot, shot);
    assert.ok(fs.existsSync(full), `Missing screenshot: ${shot}`);
    assert.ok(fs.statSync(full).size > 50_000, `Screenshot unexpectedly small: ${shot}`);
  }
});

console.log(`ALL ${passed} DUAL EDITION TESTS PASSED.`);
