/**
 * Configurações -> Sobre (NIX.AI Dual Edition)
 *
 * Exibe com total transparência a edição instalada (NIX.AI NPU ou NIX.AI Universal),
 * versão, build, commit, hardware detectado, compatibilidade real, RAM física (excluindo RAM Plus),
 * backend/modelo ativos, link do GitHub, licenças, créditos e verificação manual de compatibilidade.
 */
import { nativeComponent, openUrl, platform, signal, Text, View } from "nsh";
import release from "../generated/nix-release";
import {
  evaluateHardwareCompatibility,
  NIX_GITHUB_RELEASES_URL,
  NIX_GITHUB_REPO_URL,
  resolveEditionFromPackageId,
  type HardwareProbeInput,
} from "../nix-hardware-compatibility";
import { localAiStatus, sharedTelemetrySummary } from "../nix-local-ai-state";
import { ActionButton } from "./Controls";
import { SettingsCard } from "./SettingsControls";

const AboutHardwareProbe = nativeComponent<
  { intervalMs: number; refresh: number },
  { snapshot: HardwareProbeInput }
>("nix.HardwareTelemetry", { props: ["intervalMs", "refresh"], events: ["snapshot"] });

export function NixAboutSettings(props: {
  readonly onOpenDiagnostics?: () => void;
  readonly onOpenOnboarding?: () => void;
}) {
  const probeSnapshot = signal<HardwareProbeInput | null>(null);
  const refreshSeq = signal(1);
  const lastCheckLabel = signal<string | null>(null);

  const report = () => {
    const raw = probeSnapshot();
    const shared = sharedTelemetrySummary();
    const ai = localAiStatus();
    const edition = resolveEditionFromPackageId(release.id);
    return evaluateHardwareCompatibility({
      edition,
      packageName: raw?.packageName ?? release.id,
      deviceManufacturer: raw?.deviceManufacturer ?? null,
      deviceModel: raw?.deviceModel ?? null,
      deviceBoard: raw?.deviceBoard ?? null,
      deviceHardware: raw?.deviceHardware ?? null,
      socModel: raw?.socModel ?? null,
      socManufacturer: raw?.socManufacturer ?? null,
      primaryAbi: raw?.primaryAbi ?? (platform.os === "android" ? "arm64-v8a" : null),
      cpuArch: raw?.cpuArch ?? null,
      androidRelease: raw?.androidRelease ?? null,
      androidSdk: raw?.androidSdk ?? null,
      ramTotalMb: raw?.ramTotalMb ?? null,
      ramAvailMb: raw?.ramAvailMb ?? shared.ramAvailMb ?? null,
      storageTotalGb: raw?.storageTotalGb ?? null,
      storageAvailGb: raw?.storageAvailGb ?? null,
      gpuModel: raw?.gpuModel ?? null,
      backendOpenClAvailable: raw?.backendOpenClAvailable ?? null,
      backendVulkanAvailable: raw?.backendVulkanAvailable ?? null,
      backendCdspRpcLibPresent: raw?.backendCdspRpcLibPresent ?? null,
      backendHexagonRpcAvailable: raw?.backendHexagonRpcAvailable ?? null,
      backendHexagonBundled: raw?.backendHexagonBundled ?? (edition === "npu"),
      backendHexagonHtpV73Bundled: raw?.backendHexagonHtpV73Bundled ?? (edition === "npu"),
      backendOpenClBundled: raw?.backendOpenClBundled ?? (edition === "npu"),
      backendUniversalCpuBundled: raw?.backendUniversalCpuBundled ?? true,
      backendLlamaBundled: raw?.backendLlamaBundled ?? true,
      runtimeActiveBackend: ai.activeBackendLabel ?? ai.activeBackend ?? null,
      runtimeFallbackReason: ai.fallbackReason ?? null,
    });
  };

  const infoRow = (label: string, value: string) => (
    <View class="flex-row items-center justify-between gap-3 py-1 border-b border-manager-line">
      <Text class="text-xs text-muted-foreground">{label}</Text>
      <Text class="text-xs font-medium text-foreground shrink text-right">{value}</Text>
    </View>
  );

  const runManualCheck = () => {
    refreshSeq.set(refreshSeq() + 1);
    lastCheckLabel.set(`Verificação solicitada às ${new Date().toLocaleTimeString("pt-BR")}`);
  };

  return (
    <View class="gap-3">
      <If when={platform.os === "android"}>
        <AboutHardwareProbe
          intervalMs={0}
          refresh={refreshSeq()}
          onSnapshot={(snap) => {
            probeSnapshot.set(snap);
            lastCheckLabel.set(`Verificado às ${new Date().toLocaleTimeString("pt-BR")}`);
          }}
        />
      </If>

      <SettingsCard
        icon="sparkle"
        title={report().editionName}
        description={
          report().edition === "universal"
            ? "Edição Universal (CPU ARM64 + GPU opcional, independente de NPU Qualcomm Hexagon)."
            : "Edição NPU (aceleração Qualcomm Hexagon HTP v73 com fallback seguro em CPU ARM64)."
        }
      >
        <View class="gap-1">
          {infoRow("Edição instalada", report().editionName)}
          {infoRow("Pacote Android", report().packageId)}
          {infoRow("Versão", `${release.version} (build ${release.versionCode})`)}
          {infoRow("Commit", release.commit ?? "dev")}
          {infoRow("Dispositivo", [report().manufacturer, report().model].filter(Boolean).join(" ") || "Indisponível")}
          {infoRow("Chipset / SoC", report().chipset ?? "Indisponível")}
          {infoRow("Arquitetura / ABI", report().abi ?? report().cpuArch ?? "Indisponível")}
          {infoRow("Sistema", report().androidVersion ?? platform.os)}
          {infoRow(
            "RAM física (sem RAM Plus)",
            report().physicalRamMb !== null
              ? `${(report().physicalRamMb! / 1024).toFixed(1)} GB (${report().availableRamMb !== null ? `${Math.round(report().availableRamMb!)} MB livres` : "disponível n/d"})`
              : "Indisponível",
          )}
          {infoRow(
            "Armazenamento livre",
            report().storageAvailGb !== null ? `${report().storageAvailGb!.toFixed(1)} GB` : "Indisponível",
          )}
          {infoRow("Backend ativo", report().activeExecutionBackend)}
          {infoRow("Modelo de IA ativo", localAiStatus().activeModel ?? "Nenhum modelo carregado")}
          {infoRow("Compatibilidade", report().compatibilityLabel)}
        </View>

        <If when={report().shouldShowIncompatibleNotice}>
          <View class="mt-2 rounded-xl border border-warning p-2.5 gap-1.5 bg-muted">
            <Text class="text-xs font-semibold text-foreground">{report().incompatibleHeadline}</Text>
            <If when={Boolean(report().incompatibleReason)}>
              <Text class="text-xs text-muted-foreground">{report().incompatibleReason}</Text>
            </If>
            <View class="flex-row flex-wrap gap-2 pt-1">
              <ActionButton
                testID="nix-about-download-universal"
                compact={true}
                kind="primary"
                label="Baixar NIX.AI Universal ↗"
                onPress={() => void openUrl(NIX_GITHUB_RELEASES_URL).catch(() => {})}
              />
            </View>
          </View>
        </If>

        <View class="flex-row flex-wrap gap-2 pt-2">
          <ActionButton
            testID="nix-about-recheck-compat"
            compact={true}
            kind="primary"
            label="Verificar compatibilidade"
            onPress={runManualCheck}
          />
          <If when={Boolean(props.onOpenDiagnostics)}>
            <ActionButton
              testID="nix-about-open-diagnostics"
              compact={true}
              label="Diagnóstico técnico"
              onPress={() => props.onOpenDiagnostics?.()}
            />
          </If>
          <If when={Boolean(props.onOpenOnboarding)}>
            <ActionButton
              testID="nix-about-open-wizard"
              compact={true}
              label="Assistente inicial"
              onPress={() => props.onOpenOnboarding?.()}
            />
          </If>
        </View>
        <If when={Boolean(lastCheckLabel())}>
          <Text class="text-[11px] text-muted-foreground pt-1">{lastCheckLabel()}</Text>
        </If>
      </SettingsCard>

      <SettingsCard
        icon="folder"
        title="Código aberto, Licenças e Créditos"
        description="As edições NPU e Universal possuem armazenamentos e permissões Android totalmente independentes."
      >
        <View class="gap-1.5">
          <Text class="text-xs text-muted-foreground">
            NIX.AI (companheiro de IA local-first para Android e desktop) · Repositório oficial no GitHub.
          </Text>
          <Text class="text-xs text-muted-foreground">
            Licenças de terceiros: llama.cpp (MIT), sherpa-onnx (Apache-2.0), ONNX Runtime (MIT), Whisper (MIT), Silero VAD (MIT), Piper (MIT/CC-BY), Kokoro (Apache-2.0), Qwen3 (Apache-2.0), Gemma 4 (Gemma Terms of Use). Nenhum SDK proprietário restrito é redistribuído.
          </Text>
          <View class="flex-row flex-wrap gap-2 pt-1">
            <ActionButton
              testID="nix-about-open-github"
              compact={true}
              kind="primary"
              label="Abrir repositório no GitHub ↗"
              onPress={() => void openUrl(NIX_GITHUB_REPO_URL).catch(() => {})}
            />
            <ActionButton
              testID="nix-about-open-releases"
              compact={true}
              label="Página de Releases ↗"
              onPress={() => void openUrl(NIX_GITHUB_RELEASES_URL).catch(() => {})}
            />
          </View>
        </View>
      </SettingsCard>
    </View>
  );
}
