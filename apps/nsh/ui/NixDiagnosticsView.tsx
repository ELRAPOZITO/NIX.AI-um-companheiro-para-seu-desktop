import { nativeComponent, platform, signal, Text, View } from "nsh";
import { localized } from "../i18n";
import { NixBrainOrchestrator, type NixDeveloperDiagnostics } from "../nix-ai-engine";
import {
  buildUniversalNixSystemPrompt,
  classifyModelTier,
  formatBackendShort,
  resolveModelForTier,
  STANDARD_INTELLIGENCE_BENCHMARK_PROMPTS,
  TIER_BUDGETS,
  type NixResolvedTier,
} from "../nix-intelligence-router";
import {
  comparisonSession,
  customTierOverrides,
  dispatchLocalAiControl,
  dispatchLocalAudioCommand,
  getLocalAiDirectRunner,
  localAiMetrics,
  localAiStatus,
  nixAudioStatus,
  nixConversationMode,
  nixHearingConfig,
  nixPrivacyControls,
  nixVoiceProfile,
  recordComparisonRating,
  resolvedIntelligenceTier,
  savedModelRatings,
  selectedIntelligenceLevel,
  setCustomTierOverride,
  setNixPrivacyControls,
  sharedTelemetrySummary,
  updateNixHearingConfig,
  updateNixVoiceProfile,
  type ComparisonResultEntry,
} from "../nix-local-ai-state";
import {
  evaluateNeuralComponents,
  summarizeNeuralDiagnostics,
} from "../nix-neural-diagnostics";
import { planMultimodalMemoryBudget } from "../nix-hearing-voice";
import { NixPowerManager, type BatteryTelemetryInput } from "../nix-power-manager";
import { updateAgentHardwareSnapshot } from "../nix-agent-runtime";
import { evaluateThermalPolicy } from "../nix-thermal-manager";
import firebase from "../generated/firebase-config";
import release from "../generated/nix-release";
import { evaluateGoogleAuthDiagnostics, type GoogleAuthPreflightProbe } from "../nix-google-auth";
import { GoogleCredential } from "./NixGoogleAccountSettings";
import { ActionButton, SwitchRow, TextField } from "./Controls";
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
              kind="quiet"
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
  const authProbe = signal<GoogleAuthPreflightProbe | null>(null);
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
    updateAgentHardwareSnapshot(snap);
    const power = powerManager.ingest({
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
    });
    lastPower.set(power);
    const thermal = evaluateThermalPolicy({
      cpuTempC: snap.cpuTempC ?? null,
      gpuTempC: snap.gpuTempC ?? null,
      npuTempC: snap.npuTempC ?? null,
      ddrTempC: snap.ddrTempC ?? null,
      batteryTempC: snap.batteryTempC ?? null,
      batteryThermistorValid: Boolean(snap.batteryThermistorValid),
      androidThermalStatus: snap.thermalStatus ?? null,
      cpuThrottleRatio: snap.cpuThrottleRatio ?? null,
      gpuMaxClockMhz: snap.gpuMaxClockMhz ?? null,
    });
    lastThermal.set(thermal);
    sharedTelemetrySummary.set({
      ramAvailMb: snap.ramAvailMb ?? null,
      thermalState: thermal.state,
      batteryPercent: power.nixEstimatedPercent ?? power.androidPercent,
      direct: {
        androidBatteryPercent: power.androidPercent,
        nixBatteryPercent: power.nixEstimatedPercent,
        batteryVoltageMv: power.voltageMv,
        batteryTempC: power.batteryTempC,
        cpuTempC: thermal.cpuTempC,
        npuTempC: thermal.npuTempC,
      },
    });
  };

  const compareDraft = signal(STANDARD_INTELLIGENCE_BENCHMARK_PROMPTS[0].prompt);

  const runSideBySideComparison = async () => {
    const runner = getLocalAiDirectRunner();
    const models = localAiStatus().availableModels;
    const promptText = compareDraft().trim();
    if (!runner || models.length === 0 || !promptText || comparisonSession().running) return;

    comparisonSession.set({
      running: true,
      currentModel: models[0],
      prompt: promptText,
      results: [],
    });

    const collected: ComparisonResultEntry[] = [];
    for (const model of models) {
      comparisonSession.update((prev) => ({ ...prev, currentModel: model }));
      const tier = classifyModelTier(model);
      const budget = TIER_BUDGETS[tier];
      const sysPrompt = buildUniversalNixSystemPrompt({
        nixName: "NIX",
        currentPrompt: promptText,
        tier,
      });
      try {
        const res = await runner({
          prompt: promptText,
          model,
          systemPrompt: sysPrompt,
          maxTokens: Math.min(220, budget.maxTokens),
          contextLimit: budget.contextLimit,
          temperature: 0.25,
        });
        collected.push({
          model,
          tier,
          backendLabel: formatBackendShort(res.backendLabel ?? res.backend),
          answer: res.answer,
          error: null,
          ttftMs: typeof res.ttftMs === "number" ? res.ttftMs : null,
          tokensPerSecond: typeof res.tokensPerSecond === "number" ? res.tokensPerSecond : null,
          latencyMs: typeof res.latencyMs === "number" ? res.latencyMs : null,
          swapMs: typeof res.swapMs === "number" ? res.swapMs : null,
          rating: null,
        });
      } catch (err) {
        collected.push({
          model,
          tier,
          backendLabel: "erro",
          answer: null,
          error: err instanceof Error ? err.message : String(err),
          ttftMs: null,
          tokensPerSecond: null,
          latencyMs: null,
          swapMs: null,
          rating: null,
        });
      }
      comparisonSession.update((prev) => ({ ...prev, results: [...collected] }));
    }

    comparisonSession.update((prev) => ({ ...prev, running: false, currentModel: null }));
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

  const cycleTierAssignment = (tier: NixResolvedTier) => {
    const models = localAiStatus().availableModels;
    if (models.length === 0) return;
    const currentOverride = customTierOverrides()[tier] ?? null;
    let nextModel: string | null;
    if (!currentOverride) {
      nextModel = models[0];
    } else {
      const idx = models.indexOf(currentOverride);
      nextModel = idx < 0 || idx + 1 >= models.length ? null : models[idx + 1];
    }
    setCustomTierOverride(tier, nextModel);

    // Se o nível alterado for o nível atualmente selecionado, já executa a troca real do modelo
    const sel = selectedIntelligenceLevel();
    const activeTier: NixResolvedTier = sel === "baixa" || sel === "alta" ? sel : "media";
    if (activeTier === tier) {
      const resolved = resolveModelForTier(tier, models, customTierOverrides());
      if (resolved.model) {
        dispatchLocalAiControl({
          action: "switchModel",
          model: resolved.model,
          contextLimit: TIER_BUDGETS[tier].contextLimit,
        });
      }
    }
  };

  const tierAssignmentLabel = (tier: NixResolvedTier) => {
    const overrides = customTierOverrides();
    const manual = overrides[tier];
    if (manual) return `${TIER_BUDGETS[tier].labelPt}: ${manual.replace(/\.gguf$/i, "")} (manual)`;
    const auto = resolveModelForTier(tier, localAiStatus().availableModels, overrides);
    return `${TIER_BUDGETS[tier].labelPt}: ${(auto.model ?? "nenhum").replace(/\.gguf$/i, "")} (auto)`;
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
            <Text testID="nix-diag-loaded-model" class="text-xs font-semibold text-foreground">
              {`Modelo em execução real: ${localAiStatus().resident && localAiStatus().activeModel ? localAiStatus().activeModel : "Nenhum (descarregado)"}`}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {`Nível ativo: ${selectedIntelligenceLevel().toUpperCase()} · Backend real: ${formatBackendShort(localAiStatus().activeBackendLabel ?? localAiStatus().activeBackend)}${localAiStatus().noHostActive ? " (--no-host)" : ""}${localAiStatus().offloadLayers !== null ? ` · ngl=${localAiStatus().offloadLayers}` : ""} · PID: ${localAiStatus().serverPid ?? "n/d"} · Ctx: ${localAiStatus().contextLimit ?? "n/d"}`}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {`Otimizações: FA=${localAiStatus().flashAttention ? "on" : "off"} · KV=${localAiStatus().kvCacheType ?? "f16"} · Load=${localAiStatus().loadMode ?? "mmap"} · Armaz.: ${localAiStatus().storageKind ?? "n/d"} (F2FS=${localAiStatus().internalModelsCount}, FUSE=${localAiStatus().externalModelsCount})`}
            </Text>
            <Text testID="nix-diag-vision-status" class="text-xs text-muted-foreground">
              {`NIX Vision (Offline): ${localAiStatus().visionActive ? `Ativo (${localAiStatus().mmprojFile ?? "mmproj"} em ${localAiStatus().visionDevice ?? "CPU Kryo"})` : localAiStatus().visionAvailableModels.length > 0 ? `Disponível via ${localAiStatus().visionAvailableModels.join(", ")}` : "Aguardando mmproj-gemma-4-E4B-it-Q8_0.gguf"}`}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {`Status: ${localAiStatus().switching ? `Trocando para ${localAiStatus().switchingTarget ?? "..."}` : localAiStatus().resident ? "Residente na memória/NPU" : "Aguardando carga"}${localAiStatus().lastSwapMs !== null ? ` · Última troca: ${Math.round(localAiStatus().lastSwapMs!)} ms` : ""}`}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {`Modelos GGUF (${localAiStatus().availableModels.length}): ${localAiStatus().availableModels.join(", ") || "nenhum"}`}
            </Text>
            <If when={Boolean(localAiStatus().lastError)}>
              <View class="gap-1.5 pt-1">
                <Text class="text-xs text-destructive">{localAiStatus().lastError}</Text>
                <If when={Boolean(localAiStatus().previousModel)}>
                  <ActionButton
                    testID="nix-diag-rollback"
                    compact={true}
                    kind="quiet"
                    label={`Voltar ao anterior (${localAiStatus().previousModel!.replace(/\.gguf$/i, "")})`}
                    onPress={() => dispatchLocalAiControl({ action: "rollbackPrevious" })}
                  />
                </If>
              </View>
            </If>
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
                kind="quiet"
                label={localAiStatus().preferredBackend === "CPU" ? "Usar NPU (auto)" : "Forçar CPU"}
                onPress={toggleBackend}
              />
              <If when={localAiStatus().availableModels.length > 1}>
                <ActionButton
                  testID="nix-local-switch-model"
                  compact={true}
                  kind="quiet"
                  label="Alternar modelo"
                  onPress={cycleModel}
                />
              </If>
              <ActionButton
                testID="nix-local-import-model"
                compact={true}
                kind="quiet"
                label="Importar GGUF / mmproj"
                onPress={() => dispatchLocalAiControl({ action: "importModel" })}
              />
              <If when={localAiStatus().externalModelsCount > 0}>
                <ActionButton
                  testID="nix-local-migrate-f2fs"
                  compact={true}
                  kind="quiet"
                  disabled={localAiStatus().migratingF2fs || localAiStatus().switching}
                  label={localAiStatus().migratingF2fs ? "Migrando p/ F2FS…" : `Migrar ${localAiStatus().externalModelsCount} p/ F2FS`}
                  onPress={() => dispatchLocalAiControl({ action: "migrateToF2fs" })}
                />
              </If>
            </View>
            <If when={localAiStatus().availableModels.length > 0}>
              <View class="gap-1.5 pt-2">
                <Text class="text-xs font-bold text-foreground">
                  Atribuição de Modelos por Nível (toque para alternar ou voltar ao auto)
                </Text>
                <View class="flex-row flex-wrap gap-1.5">
                  <Each of={["baixa", "media", "alta"] as NixResolvedTier[]} key={(t) => t}>{(tier) => (
                    <ActionButton
                      testID={`nix-assign-tier-${tier()}`}
                      compact={true}
                      kind={customTierOverrides()[tier()] ? "primary" : "quiet"}
                      label={tierAssignmentLabel(tier())}
                      onPress={() => cycleTierAssignment(tier())}
                    />
                  )}</Each>
                </View>
              </View>
            </If>
          </SettingsCard>
          <SettingsCard icon="sparkle" title="NIX Hearing & Voice (100% Offline · JNI Sherpa)">
            <Text class="text-xs font-semibold text-foreground">
              {`Privacidade & Modo: ${nixConversationMode()} · Mic ${nixPrivacyControls().micAllowed ? "LIBERADO" : "DESLIGADO"} · Câmera ${nixPrivacyControls().cameraAllowed ? "LIBERADA" : "DESLIGADA"} · 0 nuvem`}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {`JNI Sherpa: ${nixAudioStatus().jniLoaded ? (nixAudioStatus().jniAbiVersion ?? "carregado") : "pendente"} · Silero VAD: ${nixAudioStatus().sileroVadActive ? "ATIVO" : "standby"} · KWS: ${nixAudioStatus().sherpaKwsActive ? "ATIVO" : "standby"}`}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {`Pacotes locais detectados: audição ${nixAudioStatus().installedHearingModels.length} (${nixAudioStatus().installedHearingModels.join(", ") || "nenhum"}) · voz ${nixAudioStatus().installedVoiceModels.length} (${nixAudioStatus().installedVoiceModels.join(", ") || "nenhum"})`}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {`AEC / Supressão de ruído (DSP): AEC ${nixAudioStatus().aecAvailable ? (nixAudioStatus().aecActive ? "ATIVO" : "disponível") : "indisponível"} · NS ${nixAudioStatus().nsAvailable ? (nixAudioStatus().nsActive ? "ATIVO" : "disponível") : "indisponível"}`}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {`Identidade Vocal (fixa p/ todos os níveis): ${nixVoiceProfile().engine} · ${nixVoiceProfile().voiceId} · ${nixVoiceProfile().quality} · ${nixVoiceProfile().speed.toFixed(2)}x · tom ${nixVoiceProfile().pitch.toFixed(2)} · vol ${Math.round(nixVoiceProfile().volume * 100)}%`}
            </Text>
            <Text testID="nix-diag-audio-ram-plan" class="text-xs font-semibold text-foreground">
              {(() => {
                const plan = planMultimodalMemoryBudget({
                  activeTier: resolvedIntelligenceTier(),
                  activeModel: localAiStatus().activeModel,
                  ramAvailMb: sharedTelemetrySummary().ramAvailMb,
                  visionActive: localAiStatus().visionActive,
                  preferredTts: nixVoiceProfile().engine,
                  preferredStt: nixHearingConfig().sttEngine,
                  micAllowed: nixPrivacyControls().micAllowed,
                  wakeWordEnabled: nixHearingConfig().wakeWordEnabled,
                  cameraAllowed: nixPrivacyControls().cameraAllowed,
                });
                return `Recursos (NPU=LLM · CPU/DSP=Áudio · GPU=0% IA): ${plan.executionMode === "sequential_strict" ? "Sequencial" : "Coexistente"} · Voz preservada (${plan.selectedTtsEngine}) · ~${plan.estimatedAudioOverheadMb} MB`;
              })()}
            </Text>
            <View class="flex-row flex-wrap gap-2 pt-2">
              <ActionButton
                testID="nix-diag-mic-killswitch"
                compact={true}
                kind={nixPrivacyControls().micAllowed ? "danger" : "quiet"}
                label={nixPrivacyControls().micAllowed ? "Bloquear microfone" : "Liberar microfone"}
                onPress={() => setNixPrivacyControls({ micAllowed: !nixPrivacyControls().micAllowed })}
              />
              <ActionButton
                testID="nix-diag-cam-killswitch"
                compact={true}
                kind={nixPrivacyControls().cameraAllowed ? "danger" : "quiet"}
                label={nixPrivacyControls().cameraAllowed ? "Bloquear câmera" : "Liberar câmera"}
                onPress={() => setNixPrivacyControls({ cameraAllowed: !nixPrivacyControls().cameraAllowed })}
              />
              <ActionButton
                testID="nix-diag-voice-test"
                compact={true}
                kind="quiet"
                label="Testar TTS offline"
                onPress={() => dispatchLocalAudioCommand({
                  action: "speak",
                  queue: false,
                  text: "Diagnóstico de voz local do NIX funcionando totalmente offline.",
                })}
              />
              <ActionButton
                testID="nix-diag-voice-pitch"
                compact={true}
                kind="quiet"
                label={`Tom: ${nixVoiceProfile().pitch.toFixed(2)}`}
                onPress={() => {
                  const nextPitch = nixVoiceProfile().pitch >= 1.14 ? 0.90 : nixVoiceProfile().pitch + 0.08;
                  updateNixVoiceProfile({ pitch: nextPitch });
                }}
              />
              <ActionButton
                testID="nix-diag-bargein-toggle"
                compact={true}
                kind="quiet"
                label={`Barge-in: ${nixHearingConfig().bargeInEnabled ? "ON" : "OFF"}`}
                onPress={() => updateNixHearingConfig({ bargeInEnabled: !nixHearingConfig().bargeInEnabled })}
              />
            </View>
          </SettingsCard>
          <SettingsCard icon="sparkle" title="Comparação de Modelos (Lado a Lado · Notas 0 a 10)">
            <Text class="text-xs text-muted-foreground">
              Envia a mesma pergunta sequencialmente para cada modelo GGUF instalado (1 modelo por vez na RAM), exibe as respostas lado a lado e permite atribuir notas de 0 a 10.
            </Text>
            <TextField
              testID="nix-compare-prompt-input"
              compact={true}
              maxLength={400}
              label="Pergunta de comparação"
              placeholder="Digite a pergunta para testar todos os modelos..."
              value={compareDraft()}
              onChange={(value) => compareDraft.set(value)}
            />
            <View class="flex-row flex-wrap gap-1.5">
              <Each of={STANDARD_INTELLIGENCE_BENCHMARK_PROMPTS} key={(p) => p.id}>{(preset) => (
                <ActionButton
                  compact={true}
                  kind="quiet"
                  label={preset().category.split(" ")[0]}
                  disabled={comparisonSession().running}
                  onPress={() => compareDraft.set(preset().prompt)}
                />
              )}</Each>
            </View>
            <View class="pt-1">
              <ActionButton
                testID="nix-compare-run"
                compact={true}
                kind="primary"
                disabled={comparisonSession().running || localAiStatus().availableModels.length === 0}
                label={
                  comparisonSession().running
                    ? `Executando: ${comparisonSession().currentModel ?? "..."}`
                    : `Comparar ${localAiStatus().availableModels.length} modelo(s)`
                }
                onPress={() => void runSideBySideComparison()}
              />
            </View>
            <If when={comparisonSession().results.length > 0}>
              <View class="flex-row flex-wrap gap-2 pt-2">
                <Each of={comparisonSession().results} key={(r) => r.model}>{(entry) => {
                  const historyRatings = () => savedModelRatings()[entry().model] ?? [];
                  const avg = () =>
                    historyRatings().length > 0
                      ? (historyRatings().reduce((a, b) => a + b, 0) / historyRatings().length).toFixed(1)
                      : null;
                  return (
                    <View class="flex-1 min-w-[240px] rounded-xl border border-border p-2.5 gap-1.5">
                      <Text class="text-xs font-bold text-foreground">
                        {`${entry().model.replace(/\.gguf$/i, "")} (${TIER_BUDGETS[entry().tier].labelPt})`}
                      </Text>
                      <Text class="text-xs text-muted-foreground">
                        {`${entry().backendLabel} · ${entry().tokensPerSecond !== null ? `${entry().tokensPerSecond!.toFixed(1)} t/s` : "n/d"} · TTFT ${entry().ttftMs !== null ? `${Math.round(entry().ttftMs!)} ms` : "n/d"}${entry().swapMs ? ` · troca ${Math.round(entry().swapMs!)} ms` : ""}`}
                      </Text>
                      <If when={Boolean(entry().answer)}>
                        <Text class="text-xs text-foreground">{entry().answer}</Text>
                      </If>
                      <If when={Boolean(entry().error)}>
                        <Text class="text-xs text-destructive">{entry().error}</Text>
                      </If>
                      <View class="gap-1 pt-1">
                        <Text class="text-xs text-muted-foreground">
                          {`Nota (0–10): ${entry().rating !== null ? `${entry().rating}/10` : "sem nota"}${avg() ? ` · média ${avg()}/10 (${historyRatings().length})` : ""}`}
                        </Text>
                        <View class="flex-row flex-wrap gap-1">
                          <Each of={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]} key={(n) => String(n)}>{(score) => (
                            <ActionButton
                              compact={true}
                              kind={entry().rating === score() ? "primary" : "quiet"}
                              label={String(score())}
                              onPress={() => recordComparisonRating(entry().model, score())}
                            />
                          )}</Each>
                        </View>
                      </View>
                    </View>
                  );
                }}</Each>
              </View>
            </If>
          </SettingsCard>
          <SettingsCard
            icon="sparkle"
            title="Componentes Neurais (Audição, Voz e Visão)"
            description="Status real dos 10 componentes offline (Whisper Base INT8, Silero VAD v5, Sherpa KWS, Piper Faber/Cadu, Kokoro INT8 + vozes Dora/Alex/Santa e mmproj Gemma 4 E4B)."
          >
            {(() => {
              const items = () =>
                evaluateNeuralComponents({
                  installedHearingModels: nixAudioStatus().installedHearingModels,
                  installedVoiceModels: nixAudioStatus().installedVoiceModels,
                  mmprojFile: localAiStatus().mmprojFile,
                  visionSupported: localAiStatus().visionSupported,
                  sherpaJniAvailable: nixAudioStatus().sherpaBundled,
                  llamaBundled:
                    rawSnapshot()?.backendLlamaBundled !== false ||
                    Boolean(localAiStatus().enabled || localAiStatus().visionActive || localAiStatus().mmprojFile),
                  availableRamMb: rawSnapshot()?.ramAvailMb ?? null,
                });
              const summary = () => summarizeNeuralDiagnostics(items());
              return (
                <View class="gap-2">
                  <Text class="text-xs text-muted-foreground">
                    {`Instalados: ${summary().installed}/${summary().total} · Disponíveis p/ instalar: ${summary().availableForInstall} · Ausentes: ${summary().missing} · Incompatíveis: ${summary().incompatible}`}
                  </Text>
                  <Each of={items()} key={(c) => c.spec.id}>{(item) => (
                    <View class="rounded-lg border border-border p-2 gap-0.5">
                      <View class="flex-row items-center justify-between gap-2">
                        <Text class="text-xs font-semibold text-foreground">{item().spec.name}</Text>
                        <Text class="text-xs font-medium text-muted-foreground">{item().statusLabel}</Text>
                      </View>
                      <Text class="text-[11px] text-muted-foreground">{item().spec.role}</Text>
                      <Text class="text-[11px] text-muted-foreground">{item().detail}</Text>
                    </View>
                  )}</Each>
                </View>
              );
            })()}
          </SettingsCard>
          <SettingsCard
            icon="person"
            title="Autenticação Google (Credential Manager)"
            description="Estado técnico da configuração OAuth/Firebase e certificado de assinatura desta edição (sem exibir tokens ou segredos)."
          >
            {(() => {
              const report = () =>
                evaluateGoogleAuthDiagnostics(firebase, authProbe(), {
                  isAndroid: platform.os === "android",
                  fallbackPackageName: release.id,
                });
              return (
                <View class="gap-1">
                  <If when={platform.os === "android"}>
                    <GoogleCredential
                      action="probe"
                      style={{ width: 1, height: 1, opacity: 0 }}
                      onProbe={(p) => authProbe.set(p)}
                    />
                  </If>
                  <Text class="text-xs font-semibold text-foreground">{report().readinessLabelPt}</Text>
                  <Text class="text-[11px] text-muted-foreground">{`Pacote: ${report().packageName ?? "—"} · Firebase: ${report().projectId ?? "Não configurado"} · Web Client ID: ${report().webClientIdMasked ?? "Ausente"}`}</Text>
                  <Text class="text-[11px] text-muted-foreground">{`App Android no google-services.json: ${report().exactPackageRegistered ? "Registrado" : "Pendente"} · Play Services: ${report().gmsAvailable === true ? `Ativo (${report().gmsVersionName || "OK"})` : report().gmsAvailable === false ? "Indisponível" : "—"}`}</Text>
                  <If when={Boolean(report().signingCertSha1)}>
                    <Text class="text-[11px] text-muted-foreground">{`SHA-1: ${report().signingCertSha1} (${report().signingCertMatched === true ? "compatível" : "não registrado no OAuth"})`}</Text>
                  </If>
                  <If when={Boolean(report().signingCertSha256)}>
                    <Text class="text-[11px] text-muted-foreground">{`SHA-256: ${report().signingCertSha256}`}</Text>
                  </If>
                </View>
              );
            })()}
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
