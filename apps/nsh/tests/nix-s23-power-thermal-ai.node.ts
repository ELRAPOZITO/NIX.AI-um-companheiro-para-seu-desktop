import test from "node:test";
import assert from "node:assert/strict";
import { NixPowerManager, estimateSocFromOcvMv } from "../nix-power-manager.ts";
import { evaluateThermalPolicy } from "../nix-thermal-manager.ts";
import {
  NixBrainOrchestrator,
  canExecuteActionAutomatically,
  isInitiativeAllowed,
  resolveModelHardwareProfile,
  S23_VALIDATED_MODEL_CATALOG,
  type HardwareCapabilities,
  type ModelDescriptor,
} from "../nix-ai-engine.ts";

test("NixPowerManager diagnostica telemetria real do SM-S918B (33% Android vs 4057 mV, NTC -20°C)", () => {
  const pm = new NixPowerManager();
  const est = pm.ingest({
    timestampMs: 1_700_000_000_000,
    androidPercent: 33,
    voltageMv: 4057,
    currentNowMa: -953,
    currentAvgMa: -707,
    chargeCounterMah: 1581,
    batteryTempC: -20.0,
    charging: false,
    plugged: "none",
    isAiInferenceActive: false,
  });

  assert.equal(est.thermistorValid, false);
  assert.ok(est.thermistorWarning?.includes("-20.0"));
  assert.equal(est.bmsMismatchDetected, true);
  assert.ok(est.nixEstimatedPercent !== null && est.nixEstimatedPercent > 80);
  assert.ok(est.uncertaintyPercent !== null && est.uncertaintyPercent >= 9);
  assert.ok(est.powerWatts !== null && est.powerWatts > 2.5 && est.powerWatts < 3.5);
  assert.ok(est.estimatedAutonomyHours !== null && est.estimatedAutonomyHours > 10);

  // Segunda amostra com inferência de IA ativa mede delta de potência em watts
  const estAi = pm.ingest({
    timestampMs: 1_700_000_060_000,
    androidPercent: 33,
    voltageMv: 3960,
    currentNowMa: -1650,
    currentAvgMa: -1500,
    chargeCounterMah: 1556,
    batteryTempC: -20.0,
    charging: false,
    plugged: "none",
    isAiInferenceActive: true,
  });

  assert.equal(estAi.estimationSource, "ocv+coulomb");
  assert.ok(estAi.inferenceDeltaWatts !== null && estAi.inferenceDeltaWatts > 2.0);
  assert.equal(pm.getHistory().length, 2);
});

test("estimateSocFromOcvMv respeita limites de 3,30 V a 4,20 V", () => {
  assert.equal(estimateSocFromOcvMv(3250), 0);
  assert.equal(estimateSocFromOcvMv(4210), 100);
  const mid = estimateSocFromOcvMv(3840);
  assert.ok(mid >= 48 && mid <= 52);
});

test("NixThermalManager detecta cold_sensor_fault e cold-throttling real do SM-S918B", () => {
  const decision = evaluateThermalPolicy({
    cpuTempC: 44.4,
    gpuTempC: 39.6,
    npuTempC: 38.6,
    ddrTempC: 40.2,
    batteryTempC: -20.0,
    batteryThermistorValid: false,
    androidThermalStatus: 0,
    cpuThrottleRatio: 2227200 / 3360000, // 0.663 medido no SM-S918B
    gpuMaxClockMhz: 348,                 // 348 / 719 MHz medido no SM-S918B
    gpuNominalPeakMhz: 719,
  });

  assert.equal(decision.state, "cold_sensor_fault");
  assert.equal(decision.coldSensorFaultActive, true);
  assert.equal(decision.throttlingActive, true);
  assert.equal(decision.pauseHeavyInference, false);
  assert.equal(decision.allowGpuOffload, false);
  assert.equal(decision.recommendedThreads, 4);
  assert.ok(decision.alerts.some((a) => a.includes("-20.0")));
  assert.ok(decision.alerts.some((a) => a.includes("Throttling")));
});

test("NixThermalManager pausa inferência pesada em condição crítica", () => {
  const decision = evaluateThermalPolicy({
    cpuTempC: 83.0,
    gpuTempC: 76.0,
    npuTempC: 70.0,
    ddrTempC: 65.0,
    batteryTempC: 47.0,
    batteryThermistorValid: true,
    androidThermalStatus: 3,
    cpuThrottleRatio: 0.5,
    gpuMaxClockMhz: 295,
  });

  assert.equal(decision.state, "critical");
  assert.equal(decision.pauseHeavyInference, true);
  assert.equal(decision.allowGpuOffload, false);
  assert.equal(decision.allowNpuOffload, false);
  assert.equal(decision.visualAlert, "critical");
});

test("NixBrainOrchestrator troca modelo/backend sem perder identidade nem memórias", () => {
  const brain = new NixBrainOrchestrator();
  brain.memory.upsert({
    id: "pref-maicon",
    category: "preference",
    content: "Maicon prefere respostas diretas em português do Brasil e operação offline no S23 Ultra.",
    tags: ["idioma", "offline", "s23"],
    nowMs: 1_700_000_000_000,
  });

  const qwen06: ModelDescriptor = {
    id: "qwen3-0.6b-q8",
    displayName: "Qwen3 0.6B Q8_0",
    family: "Qwen3",
    parametersB: 0.6,
    quantization: "Q8_0",
    estimatedRamMb: 900,
    supportsPtBr: true,
    supportsTools: true,
    supportsVision: false,
    engine: "llama.cpp",
    supportedBackends: ["cpu-arm64", "gpu-opencl-adreno", "hybrid-gpu-cpu"],
  };

  const gemma4E4B: ModelDescriptor = {
    id: "gemma4-e4b-htp",
    displayName: "Gemma 4 E4B INT4",
    family: "Gemma 4",
    parametersB: 4.5,
    quantization: "INT4_HTP",
    estimatedRamMb: 3400,
    supportsPtBr: true,
    supportsTools: true,
    supportsVision: true,
    engine: "qnn-genie",
    supportedBackends: ["npu-hexagon-qnn", "cpu-arm64"],
  };

  brain.registerModel(qwen06);
  brain.registerModel(gemma4E4B);

  const hwHealthy: HardwareCapabilities = {
    cpuIsa: { fp16: true, dotprod: true, i8mm: true, bf16: true },
    openClReady: true,
    vulkanReady: true,
    hexagonRpcReady: true,
    qnnHtpBundled: true,
    ramAvailMb: 4500,
    nixAnimationsActive: true,
  };

  const normalThermal = evaluateThermalPolicy({
    cpuTempC: 42,
    gpuTempC: 40,
    npuTempC: 39,
    ddrTempC: 40,
    batteryTempC: 31,
    batteryThermistorValid: true,
    androidThermalStatus: 0,
    cpuThrottleRatio: 1.0,
    gpuMaxClockMhz: 719,
  });

  // Modelo 1 seleciona modo híbrido GPU+CPU para conviver com animações do rosto
  const sel1 = brain.switchModel("qwen3-0.6b-q8", hwHealthy, normalThermal);
  assert.equal(sel1.backend, "hybrid-gpu-cpu");

  // Troca para Modelo 2 usa NPU Hexagon QNN sem perder memórias nem identidade
  const sel2 = brain.switchModel("gemma4-e4b-htp", hwHealthy, normalThermal);
  assert.equal(sel2.backend, "npu-hexagon-qnn");
  assert.equal(brain.identity.name, "NIX");
  const sysPrompt = brain.buildSystemPrompt("offline s23");
  assert.ok(sysPrompt.includes("Maicon prefere respostas diretas"));

  const diag = brain.buildDiagnostics(null, normalThermal, 11044, 4500, 269);
  assert.equal(diag.inference.activeModelId, "gemma4-e4b-htp");
  assert.equal(diag.inference.tokensPerSecond, null); // Nunca simula métrica ausente
});

test("NixPowerManager compensa queda de tensão real sob carga de IA (R_int ≈ 0,18 Ω medido no SM-S918B)", () => {
  const pm = new NixPowerManager();
  // Leituras reais coletadas durante benchmark CPU do SM-S918B:
  // Repouso: 4047 mV @ -571 mA -> Sob carga: 3692 mV @ -2488 mA
  const idle = pm.ingest({
    timestampMs: 1_700_000_000_000,
    androidPercent: 32,
    voltageMv: 4047,
    currentNowMa: -571,
    currentAvgMa: -571,
    chargeCounterMah: 1511,
    batteryTempC: -20.0,
    charging: false,
    plugged: "none",
    isAiInferenceActive: false,
  });
  const load = pm.ingest({
    timestampMs: 1_700_000_030_000,
    androidPercent: 32,
    voltageMv: 3692,
    currentNowMa: -2488,
    currentAvgMa: -2488,
    chargeCounterMah: 1509,
    batteryTempC: -20.0,
    charging: false,
    plugged: "none",
    isAiInferenceActive: true,
  });
  // Mesmo com queda de 355 mV sob carga pesada de 2,49 A, a estimativa OCV compensada não despenca falsamente
  assert.ok(idle.nixEstimatedPercent !== null && load.nixEstimatedPercent !== null);
  assert.ok(Math.abs(idle.nixEstimatedPercent! - load.nixEstimatedPercent!) < 5);
  assert.ok(load.compensatedOcvMv !== null && load.compensatedOcvMv > 4100);
  assert.ok(load.inferenceDeltaWatts !== null && load.inferenceDeltaWatts > 6.0);
});

test("NIX Actions e Initiative aplicam barreiras de confirmação e horário de silêncio", () => {
  const sensitiveAction = {
    id: "delete_file",
    description: "Remover arquivo local",
    riskLevel: "sensitive" as const,
    requiresConfirmation: true,
  };
  assert.equal(canExecuteActionAutomatically(sensitiveAction, false), false);
  assert.equal(canExecuteActionAutomatically(sensitiveAction, true), true);

  const policy = {
    enabled: true,
    minIntervalMs: 30 * 60_000,
    quietHoursStart: 23,
    quietHoursEnd: 7,
  };
  assert.equal(isInitiativeAllowed(policy, 100_000_000, null, 2).allowed, false);
  assert.equal(isInitiativeAllowed(policy, 100_000_000, 99_500_000, 14).allowed, false);
  assert.equal(isInitiativeAllowed(policy, 100_000_000, 95_000_000, 14).allowed, true);
});

test("Catálogo S23 inclui os 4 modelos validados e perfis respeitam IOVA Hexagon HTP v73", () => {
  const ids = S23_VALIDATED_MODEL_CATALOG.map((m) => m.id);
  assert.ok(ids.includes("Qwen3-0.6B-Q8_0.gguf"));
  assert.ok(ids.includes("Qwen3-4B-Instruct-2507-Q4_0.gguf"));
  assert.ok(ids.includes("gemma-4-E4B-it-Q4_0.gguf"));
  assert.ok(ids.includes("Qwen3-8B-Q4_0.gguf"));

  const p8b = resolveModelHardwareProfile("Qwen3-8B-Q4_0.gguf", 4_787_332_640);
  assert.deepEqual(p8b.htpNglLadder, [28, 24, 18]);
  assert.equal(p8b.useNoHost, true);
  assert.equal(p8b.htpKvTypeK, "f16");
  assert.equal(p8b.cpuKvTypeK, "q8_0");

  const pg4 = resolveModelHardwareProfile("gemma-4-E4B-it-Q4_0.gguf", 4_590_807_392);
  assert.deepEqual(pg4.htpNglLadder, [99, 32, 24]);
  assert.equal(pg4.htpKvTypeV, "q8_0");
  assert.equal(pg4.loadMode, "mmap");
});
