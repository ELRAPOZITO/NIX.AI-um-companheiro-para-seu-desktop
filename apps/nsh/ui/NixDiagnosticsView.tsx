import { nativeComponent, platform, signal, Text, View } from "nsh";
import { localized } from "../i18n";
import { NixBrainOrchestrator, type NixDeveloperDiagnostics } from "../nix-ai-engine";
import {
  dispatchLocalAiControl,
  localAiMetrics,
  localAiStatus,
} from "../nix-local-ai-state";
import { NixPowerManager, type BatteryTelemetryInput } from "../nix-power-manager";
import { evaluateThermalPolicy } from "../nix-thermal-manager";
import { ActionButton, SwitchRow } from "./Controls";
import { SettingsCard } from "./SettingsControls";

export interface NativeHardwareTelemetrySnapshot {
  timestampMs?: number;
  deviceModel?: string;
  androidBatteryPercent?: number | null;
  batteryVoltageMv?: number | null;
  batteryTempC?: number | null;
  batteryThermistorValid?: boolean;
  batteryCurrentNowRaw?: number | null;
  batteryCurrentAvgRaw?: number | null;
  batteryChargeCounterUah?: number | null;
  batteryCharging?: boolean;
  batteryPlugged?: string;
  thermalStatus?: number | null;
  cpuTempC?: number | null;
  gpuTempC?: number | null;
  npuTempC?: number | null;
  ddrTempC?: number | null;
  cpuThrottleRatio?: number | null;
  gpuMaxClockMhz?: number | null;
  gpuBusyPercent?: number | null;
  ramTotalMb?: number | null;
  ramAvailMb?: number | null;
  storageAvailGb?: number | null;
  backendOpenClAvailable?: boolean;
  backendVulkanAvailable?: boolean;
  backendHexagonRpcAvailable?: boolean;
  backendQnnHtpBundled?: boolean;
  backendLlamaBundled?: boolean;
}

const HardwareTelemetry = nativeComponent<
  { intervalMs: number; refresh: number },
  { snapshot: NativeHardwareTelemetrySnapshot }
>("nix.HardwareTelemetry", { props: ["intervalMs", "refresh"], events: ["snapshot"] });

function normalizeCurrentMa(raw: number | null | undefined): number | null {
  if (raw === null || raw === undefined || !Number.isFinite(raw)) return null;
  return Math.abs(raw) > 15000 ? Math.round(raw / 1000) : Math.round(raw);
}

function normalizePlugged(raw: string | undefined): BatteryTelemetryInput["plugged"] {
  if (raw === "ac" || raw === "usb" || raw === "wireless" || raw === "dock") return raw;
  return "none";
}

function fmt(value: number | null | undefined, unit: string, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return localized("不可用", "Unavailable", "Indisponível");
  }
  return `${value.toFixed(digits)}${unit}`;
}

function fmtInt(value: number | null | undefined, unit = ""): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return localized("不可用", "Unavailable", "Indisponível");
  }
  return `${Math.round(value)}${unit}`;
}

/**
 * Painel de diagnóstico do modo desenvolvedor do NIX.AI.
 * Exibe métricas reais em tempo real de energia (10.000 mAh / BMS 5.000 mAh),
 * temperatura (CPU/GPU/NPU/bateria), memória e motor de IA sem simular dados ausentes.
 */
export function NixDiagnosticsView(props: {
  diagnostics: NixDeveloperDiagnostics;
  rawSnapshot?: NativeHardwareTelemetrySnapshot | null;
  onRefresh?: () => void;
}) {
  const d = () => props.diagnostics;
  const p = () => d().power;
  const th = () => d().thermal;
  const inf = () => d().inference;
  const raw = () => props.rawSnapshot ?? null;
  const na = () => localized("不可用", "Unavailable", "Indisponível");

  const row = (label: string, value: string, warn = false) => (
    <View class="flex-row items-center justify-between gap-2 py-0.5">
      <Text class="text-xs text-muted-foreground">{label}</Text>
      <Text class={warn ? "text-xs font-semibold text-destructive" : "text-xs font-semibold text-foreground"}>
        {value}
      </Text>
    </View>
  );

  return (
    <View testID="nix-developer-diagnostics" class="gap-3">
      <SettingsCard icon="sparkle" title={localized("开发者诊断 · NIX.AI", "Developer diagnostics · NIX.AI", "Diagnóstico do desenvolvedor · NIX.AI")}>
        {row(localized("设备", "Device", "Aparelho"), raw()?.deviceModel ?? na())}
        {row(localized("活跃模型", "Active model", "Modelo de IA ativo"), inf().activeModelId ?? na())}
        {row(localized("计算后端", "Compute backend", "Backend utilizado"), inf().activeBackend ?? na())}
        {row(localized("生成速度", "Tokens/s", "Tokens por segundo"), fmt(inf().tokensPerSecond, " tok/s", 1))}
        {row(localized("首字延迟", "Time to first token", "Tempo até 1º token (TTFT)"), fmtInt(inf().ttftMs, " ms"))}
        {row(localized("响应延迟", "Response latency", "Latência da resposta"), fmtInt(inf().lastLatencyMs, " ms"))}
        {row(
          localized("上下文", "Context", "Tamanho do contexto"),
          inf().contextUsed !== null && inf().contextLimit !== null
            ? `${inf().contextUsed} / ${inf().contextLimit}`
            : na()
        )}
        {row(
          localized("内存", "RAM (used / free)", "RAM (usada / livre)"),
          d().ramUsedMb !== null && d().ramAvailMb !== null
            ? `${Math.round(d().ramUsedMb!)} MB / ${Math.round(d().ramAvailMb!)} MB`
            : na()
        )}
        {row(localized("可用存储", "Free storage", "Armazenamento disponível"), fmt(d().storageAvailGb, " GB", 1))}
        {row("GPU busy", fmtInt(raw()?.gpuBusyPercent, "%"))}
        {row(
          "Backends (OpenCL / Vulkan / Hexagon)",
          raw()
            ? `${raw()!.backendOpenClAvailable ? "OCL✓" : "OCL✗"} · ${raw()!.backendVulkanAvailable ? "VK✓" : "VK✗"} · ${raw()!.backendHexagonRpcAvailable ? "HTP✓" : "HTP✗"}`
            : na()
        )}
        <If when={Boolean(props.onRefresh)}>
          <View class="pt-1">
            <ActionButton
              testID="nix-diagnostics-refresh"
              compact={true}
              kind="secondary"
              label={localized("刷新遥测", "Refresh telemetry", "Atualizar telemetria")}
              onPress={() => props.onRefresh?.()}
            />
          </View>
        </If>
      </SettingsCard>

      <SettingsCard icon="clock" title="NIX Power Manager (10.000 mAh · 4,20 V)">
        {row(localized("Android 电量", "Android battery %", "Porcentagem original Android"), fmtInt(p()?.androidPercent, "%"))}
        {row(
          localized("NIX 估算电量", "NIX estimated %", "Porcentagem estimada NIX"),
          p()?.nixEstimatedPercent !== null && p()?.nixEstimatedPercent !== undefined
            ? `${p()!.nixEstimatedPercent!.toFixed(0)}% (±${p()!.uncertaintyPercent ?? "?"}%)`
            : na()
        )}
        {row(localized("电池电压", "Battery voltage", "Tensão da bateria"), fmtInt(p()?.voltageMv, " mV"))}
        {row(localized("电流", "Current", "Corrente elétrica"), fmtInt(p()?.currentMa, " mA"))}
        {row(localized("功率", "Power draw", "Consumo em watts"), fmt(p()?.powerWatts, " W", 2))}
        {row(localized("AI 增量功耗", "AI inference delta", "Consumo extra durante IA"), fmt(p()?.inferenceDeltaWatts, " W", 2))}
        {row(localized("预计续航", "Estimated autonomy", "Autonomia estimada"), fmt(p()?.estimatedAutonomyHours, " h", 1))}
        <If when={Boolean(p()?.thermistorWarning)}>
          <Text role="alert" class="text-xs text-destructive pt-1">{p()!.thermistorWarning}</Text>
        </If>
      </SettingsCard>

      <SettingsCard icon="cloud" title="NIX Thermal Manager (Snapdragon 8 Gen 2)">
        {row(
          localized("热状态", "Thermal state", "Estado térmico"),
          th()?.state ?? na(),
          th()?.state === "critical" || th()?.state === "cold_sensor_fault" || th()?.state === "throttled"
        )}
        {row("CPU (cpuss)", fmt(th()?.cpuTempC, " °C", 1))}
        {row("GPU (Adreno 740)", fmt(th()?.gpuTempC, " °C", 1))}
        {row("NPU (Hexagon nspss)", fmt(th()?.npuTempC, " °C", 1))}
        {row(
          localized("电池温度", "Battery temp", "Temperatura da bateria"),
          th()?.coldSensorFaultActive
            ? `${fmt(th()?.batteryTempC, " °C", 1)} (NTC inválido)`
            : fmt(th()?.batteryTempC, " °C", 1),
          Boolean(th()?.coldSensorFaultActive)
        )}
        {row(
          localized("降频检测", "Throttling active", "Thermal / cold throttling"),
          th() ? (th()!.throttlingActive ? "SIM" : "NÃO") : na(),
          Boolean(th()?.throttlingActive)
        )}
        <If when={Boolean(th()?.alerts.length)}>
          <View class="gap-0.5 pt-1">
            <Each of={th()!.alerts} key={(a) => a}>{(alert) => (
              <Text class="text-xs text-destructive">{alert()}</Text>
            )}</Each>
          </View>
        </If>
      </SettingsCard>

      <SettingsCard icon="folder" title={localized("内部服务与错误", "Services & errors", "Serviços internos e histórico de erros")}>
        <Each of={Object.entries(d().services)} key={([name]) => name}>{(entry) => (
          row(entry()[0], entry()[1], entry()[1] !== "ready")
        )}</Each>
        <If when={d().recentErrors.length === 0}>
          <Text class="text-xs text-muted-foreground pt-1">
            {localized("无最近错误", "No recent errors", "Nenhum erro recente registrado.")}
          </Text>
        </If>
        <If when={d().recentErrors.length > 0}>
          <View class="gap-0.5 pt-1">
            <Each of={d().recentErrors.slice(-5)} key={(err) => err}>{(err) => (
              <Text class="text-xs text-destructive">{err()}</Text>
            )}</Each>
          </View>
        </If>
      </SettingsCard>
    </View>
  );
}

/** Seção colapsável em Configurações → Avançado com coleta sob demanda no Android. */
export function NixDeveloperDiagnosticsSection() {
  const enabled = signal(false);
  const refreshTick = signal(0);
  const rawSnapshot = signal<NativeHardwareTelemetrySnapshot | null>(null);
  const powerManager = new NixPowerManager();
  const brain = new NixBrainOrchestrator();
  const lastPower = signal<ReturnType<NixPowerManager["ingest"]> | null>(null);
  const lastThermal = signal<ReturnType<typeof evaluateThermalPolicy> | null>(null);

  const diagnostics = (): NixDeveloperDiagnostics => {
    const snap = rawSnapshot();
    const st = localAiStatus();
    const met = localAiMetrics();
    const base = brain.buildDiagnostics(
      lastPower(),
      lastThermal(),
      snap?.ramTotalMb ?? null,
      snap?.ramAvailMb ?? null,
      snap?.storageAvailGb ?? null,
      {
        activeModelId: met.activeModelId ?? st.activeModel,
        activeBackend: met.activeBackend ?? st.activeBackend,
        tokensPerSecond: met.tokensPerSecond,
        ttftMs: met.ttftMs,
        lastLatencyMs: met.lastLatencyMs,
        contextUsed: met.contextUsed,
        contextLimit: met.contextLimit,
      }
    );
    return {
      ...base,
      recentErrors: st.fallbackReason ? [...base.recentErrors, st.fallbackReason] : base.recentErrors,
      services: {
        ...base.services,
        intelligenceEngine: st.resident ? "ready" : st.enabled ? "degraded" : "unavailable",
      },
    };
  };

  const handleSnapshot = (snap: NativeHardwareTelemetrySnapshot) => {
    rawSnapshot.set(snap);
    lastPower.set(powerManager.ingest({
      timestampMs: snap.timestampMs ?? Date.now(),
      androidPercent: snap.androidBatteryPercent ?? null,
      voltageMv: snap.batteryVoltageMv ?? null,
      currentNowMa: normalizeCurrentMa(snap.batteryCurrentNowRaw),
      currentAvgMa: normalizeCurrentMa(snap.batteryCurrentAvgRaw),
      chargeCounterMah:
        snap.batteryChargeCounterUah !== null && snap.batteryChargeCounterUah !== undefined
          ? Math.round(snap.batteryChargeCounterUah / 1000)
          : null,
      batteryTempC: snap.batteryTempC ?? null,
      charging: Boolean(snap.batteryCharging),
      plugged: normalizePlugged(snap.batteryPlugged),
    }));
    lastThermal.set(evaluateThermalPolicy({
      cpuTempC: snap.cpuTempC ?? null,
      gpuTempC: snap.gpuTempC ?? null,
      npuTempC: snap.npuTempC ?? null,
      ddrTempC: snap.ddrTempC ?? null,
      batteryTempC: snap.batteryTempC ?? null,
      batteryThermistorValid: Boolean(snap.batteryThermistorValid),
      androidThermalStatus: snap.thermalStatus ?? null,
      cpuThrottleRatio: snap.cpuThrottleRatio ?? null,
      gpuMaxClockMhz: snap.gpuMaxClockMhz ?? null,
    }));
  };

  const cycleModel = () => {
    const st = localAiStatus();
    if (st.availableModels.length < 2) return;
    const idx = st.activeModel ? st.availableModels.indexOf(st.activeModel) : -1;
    const next = st.availableModels[(idx + 1) % st.availableModels.length];
    dispatchLocalAiControl({ action: "switchModel", model: next });
  };

  const toggleBackend = () => {
    const st = localAiStatus();
    const next = st.preferredBackend === "CPU" ? "auto" : "CPU";
    dispatchLocalAiControl({ action: "switchModel", backend: next });
  };

  return (
    <View class="gap-2.5">
      <SwitchRow
        variant="flat"
        testID="nix-developer-diagnostics-toggle"
        label={localized("开发者诊断模式", "Developer diagnostics mode", "Modo desenvolvedor · Diagnóstico de hardware")}
        description={localized(
          "显示电池、温度、内存与本地 AI 实时遥测。",
          "Show real-time battery, thermal, memory and local AI telemetry.",
          "Mostra telemetria real de energia (10.000 mAh), temperatura, RAM e motor de IA."
        )}
        checked={enabled()}
        onChange={(value) => {
          enabled.set(value);
          if (value) dispatchLocalAiControl({ action: "status" });
        }}
      />
      <If when={enabled()}>
        <View class="gap-2">
          <If when={platform.os === "android"}>
            <HardwareTelemetry
              intervalMs={3000}
              refresh={refreshTick()}
              onSnapshot={handleSnapshot}
              class="w-0 h-0"
            />
          </If>
          <SettingsCard icon="sparkle" title="Motor Local Residente (Hexagon HTP0 / CPU)">
            <Text class="text-xs text-muted-foreground">
              {`Status: ${localAiStatus().resident ? "Residente na memória/NPU" : "Sob demanda"} · Preferência: ${localAiStatus().preferredBackend}`}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {`Modelos GGUF (${localAiStatus().availableModels.length}): ${localAiStatus().availableModels.join(", ") || "nenhum"}`}
            </Text>
            <View class="flex-row flex-wrap gap-2 pt-1">
              <ActionButton
                testID="nix-local-warmup"
                compact={true}
                kind="primary"
                label="Pré-aquecer NPU"
                onPress={() => dispatchLocalAiControl({ action: "warmup" })}
              />
              <ActionButton
                testID="nix-local-switch-backend"
                compact={true}
                kind="secondary"
                label={localAiStatus().preferredBackend === "CPU" ? "Usar NPU (auto)" : "Forçar CPU"}
                onPress={toggleBackend}
              />
              <If when={localAiStatus().availableModels.length > 1}>
                <ActionButton
                  testID="nix-local-switch-model"
                  compact={true}
                  kind="secondary"
                  label="Alternar modelo"
                  onPress={cycleModel}
                />
              </If>
              <ActionButton
                testID="nix-local-import-model"
                compact={true}
                kind="secondary"
                label="Importar GGUF"
                onPress={() => dispatchLocalAiControl({ action: "importModel" })}
              />
            </View>
          </SettingsCard>
          <NixDiagnosticsView
            diagnostics={diagnostics()}
            rawSnapshot={rawSnapshot()}
            onRefresh={() => {
              refreshTick.set(refreshTick() + 1);
              dispatchLocalAiControl({ action: "status" });
            }}
          />
        </View>
      </If>
    </View>
  );
}
