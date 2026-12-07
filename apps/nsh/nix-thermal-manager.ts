/**
 * NIX Thermal Manager — monitoramento térmico (CPU, GPU, NPU, bateria) e ajuste dinâmico de carga.
 *
 * Regras de segurança:
 * - Nunca desativa proteções térmicas nativas do Android/Samsung.
 * - Detecta thermal throttling, cold-throttling por termistor ausente e reduz carga automaticamente.
 */

export type ThermalState = "normal" | "warm" | "throttled" | "cold_sensor_fault" | "critical";

export interface ThermalTelemetryInput {
  cpuTempC: number | null;
  gpuTempC: number | null;
  npuTempC: number | null;
  ddrTempC: number | null;
  batteryTempC: number | null;
  batteryThermistorValid: boolean;
  /** Android PowerManager.THERMAL_STATUS_* (0=NONE .. 6=SHUTDOWN). */
  androidThermalStatus: number | null;
  /** Razão scaling_max_freq / cpuinfo_max_freq do núcleo Prime (0..1). */
  cpuThrottleRatio: number | null;
  /** Clock máximo atual da GPU (MHz) e pico nominal (MHz, ex.: 719 no Adreno 740). */
  gpuMaxClockMhz: number | null;
  gpuNominalPeakMhz?: number;
}

export interface ThermalPolicyDecision {
  state: ThermalState;
  cpuTempC: number | null;
  gpuTempC: number | null;
  npuTempC: number | null;
  batteryTempC: number | null;
  throttlingActive: boolean;
  coldSensorFaultActive: boolean;
  recommendedThreads: number;
  recommendedMaxContext: number;
  allowGpuOffload: boolean;
  allowNpuOffload: boolean;
  pauseHeavyInference: boolean;
  visualAlert: "none" | "caution" | "warning" | "critical";
  alerts: string[];
}

export function evaluateThermalPolicy(input: ThermalTelemetryInput): ThermalPolicyDecision {
  const alerts: string[] = [];
  const gpuPeak = input.gpuNominalPeakMhz ?? 719;
  const gpuRatio =
    input.gpuMaxClockMhz !== null && gpuPeak > 0 ? input.gpuMaxClockMhz / gpuPeak : null;

  const socTemps = [input.cpuTempC, input.gpuTempC, input.npuTempC].filter(
    (v): v is number => v !== null && Number.isFinite(v)
  );
  const maxSocTemp = socTemps.length > 0 ? Math.max(...socTemps) : null;

  const clockThrottled =
    (input.cpuThrottleRatio !== null && input.cpuThrottleRatio < 0.85) ||
    (gpuRatio !== null && gpuRatio < 0.75);

  const coldSensorFaultActive = !input.batteryThermistorValid;
  if (coldSensorFaultActive) {
    alerts.push(
      input.batteryTempC !== null
        ? `Termistor da bateria reportando ${input.batteryTempC.toFixed(1)} °C (falha de sensor NTC).`
        : "Termistor da bateria indisponível."
    );
  }
  if (clockThrottled) {
    const cpuPct = input.cpuThrottleRatio !== null ? Math.round((1 - input.cpuThrottleRatio) * 100) : null;
    const gpuPct = gpuRatio !== null ? Math.round((1 - gpuRatio) * 100) : null;
    alerts.push(
      `Throttling de clock ativo (CPU ${cpuPct !== null ? `-${cpuPct}%` : "n/d"}, GPU ${gpuPct !== null ? `-${gpuPct}%` : "n/d"}).`
    );
  }

  // Condição crítica: Android thermal status >= SEVERE (3) ou SoC >= 80 °C ou bateria válida >= 46 °C
  const isCritical =
    (input.androidThermalStatus !== null && input.androidThermalStatus >= 3) ||
    (maxSocTemp !== null && maxSocTemp >= 80) ||
    (input.batteryThermistorValid && input.batteryTempC !== null && input.batteryTempC >= 46);

  if (isCritical) {
    alerts.push("Temperatura crítica detectada. Pausando tarefas pesadas de IA para proteger o hardware.");
    return {
      state: "critical",
      cpuTempC: input.cpuTempC,
      gpuTempC: input.gpuTempC,
      npuTempC: input.npuTempC,
      batteryTempC: input.batteryTempC,
      throttlingActive: true,
      coldSensorFaultActive,
      recommendedThreads: 2,
      recommendedMaxContext: 1024,
      allowGpuOffload: false,
      allowNpuOffload: false,
      pauseHeavyInference: true,
      visualAlert: "critical",
      alerts,
    };
  }

  // Condição de aquecimento/throttling moderado: Android MODERATE (2) ou SoC >= 68 °C ou bateria válida >= 42 °C
  const isHotThrottled =
    (input.androidThermalStatus !== null && input.androidThermalStatus >= 2) ||
    (maxSocTemp !== null && maxSocTemp >= 68) ||
    (input.batteryThermistorValid && input.batteryTempC !== null && input.batteryTempC >= 42);

  if (isHotThrottled) {
    alerts.push("Aquecimento elevado. Reduzindo threads e contexto da IA para estabilizar temperatura.");
    return {
      state: "throttled",
      cpuTempC: input.cpuTempC,
      gpuTempC: input.gpuTempC,
      npuTempC: input.npuTempC,
      batteryTempC: input.batteryTempC,
      throttlingActive: true,
      coldSensorFaultActive,
      recommendedThreads: 4,
      recommendedMaxContext: 2048,
      allowGpuOffload: false,
      allowNpuOffload: true,
      pauseHeavyInference: false,
      visualAlert: "warning",
      alerts,
    };
  }

  // Falha de termistor (ex.: -20 °C) causando cold-throttling sem superaquecimento do SoC
  if (coldSensorFaultActive) {
    return {
      state: "cold_sensor_fault",
      cpuTempC: input.cpuTempC,
      gpuTempC: input.gpuTempC,
      npuTempC: input.npuTempC,
      batteryTempC: input.batteryTempC,
      throttlingActive: clockThrottled,
      coldSensorFaultActive: true,
      // Limita carga até o termistor NTC da célula de 10.000 mAh ser corrigido fisicamente
      recommendedThreads: 4,
      recommendedMaxContext: 2048,
      allowGpuOffload: !clockThrottled,
      allowNpuOffload: true,
      pauseHeavyInference: false,
      visualAlert: "caution",
      alerts,
    };
  }

  const isWarm =
    (input.androidThermalStatus !== null && input.androidThermalStatus === 1) ||
    (maxSocTemp !== null && maxSocTemp >= 55) ||
    (input.batteryThermistorValid && input.batteryTempC !== null && input.batteryTempC >= 38);

  if (isWarm) {
    return {
      state: "warm",
      cpuTempC: input.cpuTempC,
      gpuTempC: input.gpuTempC,
      npuTempC: input.npuTempC,
      batteryTempC: input.batteryTempC,
      throttlingActive: clockThrottled,
      coldSensorFaultActive: false,
      recommendedThreads: 5,
      recommendedMaxContext: 4096,
      allowGpuOffload: true,
      allowNpuOffload: true,
      pauseHeavyInference: false,
      visualAlert: "caution",
      alerts,
    };
  }

  return {
    state: "normal",
    cpuTempC: input.cpuTempC,
    gpuTempC: input.gpuTempC,
    npuTempC: input.npuTempC,
    batteryTempC: input.batteryTempC,
    throttlingActive: clockThrottled,
    coldSensorFaultActive: false,
    recommendedThreads: 6,
    recommendedMaxContext: 4096,
    allowGpuOffload: true,
    allowNpuOffload: true,
    pauseHeavyInference: false,
    visualAlert: "none",
    alerts,
  };
}
