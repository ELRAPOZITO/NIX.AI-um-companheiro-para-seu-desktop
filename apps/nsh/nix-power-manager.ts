/**
 * NIX Power Manager — módulo experimental de monitoramento e estimativa independente
 * de autonomia para célula adaptada de 10.000 mAh acoplada à BMS original de 5.000 mAh.
 *
 * Regras de segurança:
 * - Somente leitura e estimativa por software; nunca altera limites elétricos ou térmicos.
 * - Informa sempre margem de incerteza explícita e sinaliza falhas de termistor (ex.: -20 °C).
 */

export interface BatteryTelemetryInput {
  timestampMs: number;
  androidPercent: number | null;
  voltageMv: number | null;
  currentNowMa: number | null;
  currentAvgMa: number | null;
  chargeCounterMah: number | null;
  batteryTempC: number | null;
  charging: boolean;
  plugged: "none" | "ac" | "usb" | "wireless" | "dock";
  isAiInferenceActive?: boolean;
}

export interface PowerManagerConfig {
  /** Capacidade nominal da célula física adaptada (mAh). */
  physicalCapacityMah: number;
  /** Capacidade assumida pela BMS original Samsung (mAh). */
  bmsNominalCapacityMah: number;
  /** Tensão máxima da célula adaptada (mV). Padrão 4200 mV (confirmar quimicamente). */
  maxCellVoltageMv: number;
  /** Tensão mínima segura operacional considerada 0% pela estimativa (mV). */
  minCellVoltageMv: number;
  /** Resistência interna estimada da célula + trilhas + switch (Ohms) para compensação de queda sob carga. */
  internalResistanceOhm: number;
  /** Se a tensão máxima da célula (4,20 V vs 4,35 V / 4,40 V) já foi confirmada fisicamente. */
  maxVoltageConfirmed: boolean;
}

export interface PowerEstimate {
  timestampMs: number;
  androidPercent: number | null;
  nixEstimatedPercent: number | null;
  uncertaintyPercent: number | null;
  estimationSource: "ocv+coulomb" | "ocv_only" | "insufficient_data";
  voltageMv: number | null;
  compensatedOcvMv: number | null;
  currentMa: number | null;
  powerWatts: number | null;
  batteryTempC: number | null;
  thermistorValid: boolean;
  thermistorWarning: string | null;
  estimatedAutonomyHours: number | null;
  inferenceDeltaWatts: number | null;
  bmsMismatchDetected: boolean;
  warnings: string[];
}

export interface PowerSampleRecord {
  timestampMs: number;
  androidPercent: number | null;
  nixPercent: number | null;
  voltageMv: number | null;
  currentMa: number | null;
  powerWatts: number | null;
  isAiInferenceActive: boolean;
}

export const DEFAULT_S23_ADAPTED_POWER_CONFIG: PowerManagerConfig = {
  physicalCapacityMah: 10000,
  bmsNominalCapacityMah: 5000,
  maxCellVoltageMv: 4200,
  minCellVoltageMv: 3300,
  // Resistência interna real medida no SM-S918B (célula 10 Ah + BMS + switch + fiação):
  // (4,047 V - 3,692 V) / (2,488 A - 0,571 A) ≈ 0,185 Ω
  internalResistanceOhm: 0.18,
  maxVoltageConfirmed: true,
};

// Curva OCV -> SoC de célula Li-ion 4,20 V sob repouso (tensão em mV, SoC em %)
const LIION_4200_OCV_CURVE: ReadonlyArray<readonly [number, number]> = [
  [3300, 0],
  [3450, 5],
  [3550, 10],
  [3630, 15],
  [3680, 20],
  [3740, 30],
  [3790, 40],
  [3840, 50],
  [3900, 60],
  [3960, 70],
  [4030, 80],
  [4110, 90],
  [4160, 95],
  [4200, 100],
];

/** Normaliza a tensão OCV para a curva padrão de 4,20 V caso o usuário configure 4,35 V / 4,40 V. */
export function estimateSocFromOcvMv(ocvMv: number, config: PowerManagerConfig = DEFAULT_S23_ADAPTED_POWER_CONFIG): number {
  const span = Math.max(100, config.maxCellVoltageMv - config.minCellVoltageMv);
  const normalizedMv = 3300 + ((ocvMv - config.minCellVoltageMv) / span) * (4200 - 3300);

  if (normalizedMv <= LIION_4200_OCV_CURVE[0][0]) return 0;
  const last = LIION_4200_OCV_CURVE[LIION_4200_OCV_CURVE.length - 1];
  if (normalizedMv >= last[0]) return 100;

  for (let i = 1; i < LIION_4200_OCV_CURVE.length; i++) {
    const [v0, s0] = LIION_4200_OCV_CURVE[i - 1];
    const [v1, s1] = LIION_4200_OCV_CURVE[i];
    if (normalizedMv <= v1) {
      const ratio = (normalizedMv - v0) / Math.max(1, v1 - v0);
      return Math.round((s0 + ratio * (s1 - s0)) * 10) / 10;
    }
  }
  return 100;
}

export function isThermistorReadingValid(tempC: number | null): boolean {
  return tempC !== null && Number.isFinite(tempC) && tempC > -10 && tempC < 95;
}

export class NixPowerManager {
  private readonly config: PowerManagerConfig;
  private readonly history: PowerSampleRecord[] = [];
  private readonly maxHistory: number;
  private filteredSoc: number | null = null;
  private lastTimestampMs: number | null = null;
  private baselineIdleWatts: number | null = null;
  private lastInferenceWatts: number | null = null;

  constructor(config: Partial<PowerManagerConfig> = {}, maxHistory = 240) {
    this.config = { ...DEFAULT_S23_ADAPTED_POWER_CONFIG, ...config };
    this.maxHistory = Math.max(10, maxHistory);
  }

  getConfig(): PowerManagerConfig {
    return { ...this.config };
  }

  getHistory(): readonly PowerSampleRecord[] {
    return this.history;
  }

  ingest(sample: BatteryTelemetryInput): PowerEstimate {
    const warnings: string[] = [];
    const thermistorValid = isThermistorReadingValid(sample.batteryTempC);
    let thermistorWarning: string | null = null;

    if (!thermistorValid) {
      thermistorWarning =
        sample.batteryTempC !== null
          ? `Termistor da bateria com leitura inválida (${sample.batteryTempC.toFixed(1)} °C). Proteção térmica da célula indisponível no Android e possível throttling por frio ativo.`
          : "Temperatura da bateria indisponível.";
      warnings.push(thermistorWarning);
    }

    if (!this.config.maxVoltageConfirmed) {
      warnings.push(
        `Tensão máxima da célula assumida em ${(this.config.maxCellVoltageMv / 1000).toFixed(2)} V (pendente confirmação física).`
      );
    }

    const currentMa = sample.currentAvgMa ?? sample.currentNowMa;
    const dischargeMa = currentMa !== null ? Math.abs(currentMa) : null;
    const powerWatts =
      sample.voltageMv !== null && dischargeMa !== null
        ? Math.round((sample.voltageMv / 1000) * (dischargeMa / 1000) * 100) / 100
        : null;

    if (powerWatts !== null && !sample.charging) {
      if (sample.isAiInferenceActive) {
        this.lastInferenceWatts = powerWatts;
      } else {
        this.baselineIdleWatts =
          this.baselineIdleWatts === null ? powerWatts : this.baselineIdleWatts * 0.8 + powerWatts * 0.2;
      }
    }

    const inferenceDeltaWatts =
      this.lastInferenceWatts !== null && this.baselineIdleWatts !== null
        ? Math.round(Math.max(0, this.lastInferenceWatts - this.baselineIdleWatts) * 100) / 100
        : null;

    let compensatedOcvMv: number | null = null;
    let nixEstimatedPercent: number | null = null;
    let uncertaintyPercent: number | null = null;
    let estimationSource: PowerEstimate["estimationSource"] = "insufficient_data";

    if (sample.voltageMv !== null && sample.voltageMv > 2500) {
      // Compensação de queda de tensão interna (V_ocv ≈ V_med + I_descarga * R_int)
      const irCompMv =
        dischargeMa !== null && !sample.charging
          ? dischargeMa * this.config.internalResistanceOhm
          : 0;
      compensatedOcvMv = Math.round(sample.voltageMv + irCompMv);
      const ocvSoc = estimateSocFromOcvMv(compensatedOcvMv, this.config);

      if (this.filteredSoc === null || this.lastTimestampMs === null || sample.timestampMs <= this.lastTimestampMs) {
        this.filteredSoc = ocvSoc;
        estimationSource = "ocv_only";
      } else {
        const dtHours = Math.min(2, (sample.timestampMs - this.lastTimestampMs) / 3_600_000);
        const signedCurrentMa = currentMa ?? 0;
        const deltaMah = signedCurrentMa * dtHours;
        const deltaSoc = (deltaMah / this.config.physicalCapacityMah) * 100;
        const predictedSoc = Math.max(0, Math.min(100, this.filteredSoc + deltaSoc));
        // Fusão conservadora: acompanha coulomb no curto prazo e corrige deriva lentamente com OCV
        this.filteredSoc = Math.round((predictedSoc * 0.85 + ocvSoc * 0.15) * 10) / 10;
        estimationSource = "ocv+coulomb";
      }

      nixEstimatedPercent = Math.max(0, Math.min(100, Math.round(this.filteredSoc * 10) / 10));

      // Margem de incerteza explícita e honesta
      let unc = estimationSource === "ocv+coulomb" ? 6 : 9;
      if (!this.config.maxVoltageConfirmed) unc += 3;
      if (dischargeMa !== null && dischargeMa > 1500) unc += 3;
      if (sample.charging) unc += 4;
      uncertaintyPercent = Math.min(20, unc);
    }

    const bmsMismatchDetected =
      sample.androidPercent !== null &&
      nixEstimatedPercent !== null &&
      Math.abs(nixEstimatedPercent - sample.androidPercent) >= 15;

    if (bmsMismatchDetected && sample.androidPercent !== null && nixEstimatedPercent !== null) {
      warnings.push(
        `Divergência esperada da BMS 5.000 mAh: Android relata ${sample.androidPercent}%, enquanto a tensão OCV sugere ~${nixEstimatedPercent.toFixed(0)}% (±${uncertaintyPercent}%).`
      );
    }

    let estimatedAutonomyHours: number | null = null;
    if (nixEstimatedPercent !== null && dischargeMa !== null && dischargeMa >= 30 && !sample.charging) {
      const remainingMah = (nixEstimatedPercent / 100) * this.config.physicalCapacityMah;
      estimatedAutonomyHours = Math.round((remainingMah / dischargeMa) * 10) / 10;
    }

    this.lastTimestampMs = sample.timestampMs;
    this.history.push({
      timestampMs: sample.timestampMs,
      androidPercent: sample.androidPercent,
      nixPercent: nixEstimatedPercent,
      voltageMv: sample.voltageMv,
      currentMa,
      powerWatts,
      isAiInferenceActive: Boolean(sample.isAiInferenceActive),
    });
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }

    return {
      timestampMs: sample.timestampMs,
      androidPercent: sample.androidPercent,
      nixEstimatedPercent,
      uncertaintyPercent,
      estimationSource,
      voltageMv: sample.voltageMv,
      compensatedOcvMv,
      currentMa,
      powerWatts,
      batteryTempC: sample.batteryTempC,
      thermistorValid,
      thermistorWarning,
      estimatedAutonomyHours,
      inferenceDeltaWatts,
      bmsMismatchDetected,
      warnings,
    };
  }
}
