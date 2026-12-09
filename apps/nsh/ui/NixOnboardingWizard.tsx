/**
 * Assistente Inicial de 8 Etapas (NIX.AI Dual Edition — Novos Usuários)
 *
 * - Compacto, opcional, sem obrigar conta nem API paga, sem downloads grandes sem autorização.
 * - Na Edição NPU em hardware incompatível, apresenta aviso diagnóstico claro com link oficial
 *   da edição Universal e opção de fallback seguro em CPU (sem loop de erro).
 * - Nunca reabre automaticamente para usuários existentes atualizando o app.
 */
import { nativeComponent, openUrl, platform, Scroll, signal, Text, View } from "nsh";
import { Button, Input } from "nsh/base";
import release from "../generated/nix-release";
import {
  evaluateHardwareCompatibility,
  NIX_GITHUB_RELEASES_URL,
  resolveEditionFromPackageId,
  type HardwareProbeInput,
} from "../nix-hardware-compatibility";
import { recommendModelsForHardware } from "../nix-model-manager";
import { NIX_ONBOARDING_STEPS } from "../nix-onboarding";
import { localAiStatus, nixAudioStatus, sharedTelemetrySummary } from "../nix-local-ai-state";
import {
  cancelNativeDownload,
  formatDownloadProgressLine,
  isMultimodalPackInstalled,
  nativeDownloadState,
  NIX_MULTIMODAL_PACK_CATALOG,
  startNativeDownload,
} from "../nix-model-download-bridge";
import { nixPermissionPolicy, setUserPermissionLevel } from "../nix-agent-runtime";
import { nixEyeColors, type NixEyeColor } from "../nix-eye-style";
import type { PermissionAccessLevel } from "../nix-permission-manager";
import { ActionButton } from "./Controls";

const WizardHardwareProbe = nativeComponent<
  { intervalMs: number; refresh: number },
  { snapshot: HardwareProbeInput }
>("nix.HardwareTelemetry", { props: ["intervalMs", "refresh"], events: ["snapshot"] });

export interface NixOnboardingWizardProps {
  readonly open: boolean;
  readonly initialName: string;
  readonly initialEyeColor: NixEyeColor;
  readonly onApplyPersonalization: (name: string, eyeColor: NixEyeColor) => void;
  readonly onSelectCpuFallback: () => void;
  readonly onComplete: () => void;
}

export function NixOnboardingWizard(props: NixOnboardingWizardProps) {
  const stepIndex = signal(0); // 0..7 -> Etapas 1..8
  const probe = signal<HardwareProbeInput | null>(null);
  const selectedModelId = signal<string | null>(null);
  const authorizedDownloadNotice = signal<string | null>(null);
  const nameDraft = signal(props.initialName || "NIX");
  const eyeDraft = signal<NixEyeColor>(props.initialEyeColor || "original");

  const report = () => {
    const raw = probe();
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

  const recommendations = () =>
    recommendModelsForHardware(report(), localAiStatus().availableModels);

  const curStep = () => NIX_ONBOARDING_STEPS[stepIndex()] ?? NIX_ONBOARDING_STEPS[0];

  const finishWizard = () => {
    props.onApplyPersonalization(nameDraft().trim() || "NIX", eyeDraft());
    props.onComplete();
  };

  return (
    <If when={props.open}>
      <View
        testID="nix-onboarding-wizard"
        class="absolute inset-0 items-center justify-center p-4"
        style={{ zIndex: 90, backgroundColor: "rgba(10, 8, 18, 0.88)", pointerEvents: "auto" }}
      >
        <If when={platform.os === "android"}>
          <WizardHardwareProbe intervalMs={0} refresh={1} onSnapshot={(s) => probe.set(s)} />
        </If>

        <View
          class="w-full rounded-2xl border p-4 gap-3"
          style={{
            maxWidth: 520,
            maxHeight: 540,
            backgroundColor: "#1f1a2d",
            borderColor: "#3d344f",
          }}
        >
          {/* Cabeçalho compacto com progresso 1..8 */}
          <View class="flex-row items-center justify-between gap-2">
            <View class="gap-0.5 shrink">
              <Text class="text-[11px] font-semibold" style={{ color: "#72f5dc" }}>
                {`${report().editionName} · Etapa ${curStep().id} de ${NIX_ONBOARDING_STEPS.length}`}
              </Text>
              <Text class="text-base font-bold text-foreground">{curStep().title}</Text>
            </View>
            <Button
              testID="nix-onboarding-skip-all"
              onPress={props.onComplete}
              class="rounded-xl border border-manager-line px-2.5 py-1.5 active:opacity-75"
            >
              <Text class="text-xs text-muted-foreground">Pular</Text>
            </Button>
          </View>

          <Scroll class="w-full" style={{ maxHeight: 340 }} contentClass="gap-2.5 py-1">
            {/* Etapa 1: Boas-vindas */}
            <If when={stepIndex() === 0}>
              <Text class="text-sm text-foreground">
                Bem-vindo ao NIX.AI — seu companheiro de inteligência artificial local-first para Android.
              </Text>
              <Text class="text-xs text-muted-foreground">
                • Funciona prioritariamente no próprio aparelho, sem exigir conta nem API paga.
              </Text>
              <Text class="text-xs text-muted-foreground">
                • Permissões de internet, microfone, câmera e arquivos ficam sempre sob seu controle.
              </Text>
              <Text class="text-xs text-muted-foreground">
                • Você pode pular qualquer componente opcional e ajustar tudo depois em Configurações.
              </Text>
            </If>

            {/* Etapa 2: Verificação de compatibilidade */}
            <If when={stepIndex() === 1}>
              <View class="rounded-xl border border-manager-line bg-card p-3 gap-1">
                <Text class="text-xs font-semibold text-foreground">{report().compatibilityLabel}</Text>
                <Text class="text-xs text-muted-foreground">
                  {`Aparelho: ${[report().manufacturer, report().model].filter(Boolean).join(" ") || "Android"} · SoC: ${report().chipset ?? "não informado"}`}
                </Text>
                <Text class="text-xs text-muted-foreground">
                  {`RAM física: ${report().physicalRamMb !== null ? `${(report().physicalRamMb! / 1024).toFixed(1)} GB` : "n/d"} · Livre: ${report().storageAvailGb !== null ? `${report().storageAvailGb!.toFixed(1)} GB` : "n/d"}`}
                </Text>
              </View>
              <If when={report().shouldShowIncompatibleNotice}>
                <View class="rounded-xl border border-warning bg-muted p-3 gap-2">
                  <Text class="text-xs font-semibold text-foreground">{report().incompatibleHeadline}</Text>
                  <If when={Boolean(report().incompatibleReason)}>
                    <Text class="text-xs text-muted-foreground">{report().incompatibleReason}</Text>
                  </If>
                  <View class="flex-row flex-wrap gap-2">
                    <ActionButton
                      testID="nix-wizard-download-universal"
                      compact={true}
                      kind="primary"
                      label="Baixar edição Universal ↗"
                      onPress={() => void openUrl(NIX_GITHUB_RELEASES_URL).catch(() => {})}
                    />
                    <If when={report().cpuFallbackAvailable}>
                      <ActionButton
                        testID="nix-wizard-continue-cpu"
                        compact={true}
                        label="Continuar usando CPU"
                        onPress={() => {
                          props.onSelectCpuFallback();
                          stepIndex.set(2);
                        }}
                      />
                    </If>
                  </View>
                </View>
              </If>
            </If>

            {/* Etapa 3: Backend disponível */}
            <If when={stepIndex() === 2}>
              <View class="rounded-xl border border-manager-line bg-card p-3 gap-1.5">
                <Text class="text-xs font-semibold text-foreground">
                  {`Backend ativo: ${report().activeExecutionBackend}`}
                </Text>
                <Text class="text-xs text-muted-foreground">
                  {`APIs detectadas: ${report().availableApis.join(" · ") || "ARM64 CPU"}`}
                </Text>
                <Text class="text-xs text-muted-foreground">
                  {`NPU: ${report().detectedNpuBackend}`}
                </Text>
              </View>
            </If>

            {/* Etapa 4: Recomendação de modelo de IA */}
            <If when={stepIndex() === 3}>
              <Text class="text-xs text-muted-foreground">
                Recomendações calculadas exclusivamente pela RAM física real e espaço livre do seu aparelho:
              </Text>
              <Each of={recommendations()} key={(r) => r.spec.id}>{(entry) => (
                <Button
                  testID={`nix-wizard-model-${entry().spec.id}`}
                  disabled={entry().status === "incompatible"}
                  onPress={() => selectedModelId.set(entry().spec.id)}
                  class="rounded-xl border p-2.5 gap-0.5 active:opacity-80 disabled:opacity-45"
                  style={{
                    backgroundColor: selectedModelId() === entry().spec.id ? "#3c2c53" : "#242032",
                    borderColor: selectedModelId() === entry().spec.id ? "#9b76c6" : "#3d344f",
                  }}
                >
                  <View class="flex-row items-center justify-between gap-2">
                    <Text class="text-xs font-semibold text-foreground">{entry().spec.displayName}</Text>
                    <Text class="text-[11px]" style={{ color: entry().status === "recommended" ? "#72f5dc" : "#c5b8d6" }}>
                      {entry().installed ? "Instalado" : `${entry().spec.downloadSizeMb} MB`}
                    </Text>
                  </View>
                  <Text class="text-[11px] text-muted-foreground">{`${entry().statusLabel} · ${entry().expectedPerformance}`}</Text>
                  <Text class="text-[11px] text-muted-foreground">{entry().reason}</Text>
                </Button>
              )}</Each>
            </If>

            {/* Etapa 5: Instalação direta pelo celular com autorização explícita */}
            <If when={stepIndex() === 4}>
              <Text class="text-xs text-muted-foreground">
                Baixe um modelo de inteligência artificial diretamente no seu aparelho (sem computador nem ADB). Nenhum download começa sem seu toque.
              </Text>
              <If when={Boolean(nativeDownloadState().itemId && nativeDownloadState().phase !== "idle")}>
                <View class="rounded-xl border border-manager-line bg-card p-2.5 gap-1">
                  <View class="flex-row items-center justify-between gap-2">
                    <Text class="text-xs font-semibold text-foreground">{nativeDownloadState().itemId}</Text>
                    <If when={nativeDownloadState().phase === "downloading" || nativeDownloadState().phase === "verifying"}>
                      <ActionButton compact={true} label="Cancelar" onPress={() => cancelNativeDownload()} />
                    </If>
                  </View>
                  <Text class="text-[11px]" style={{ color: "#72f5dc" }}>
                    {formatDownloadProgressLine(nativeDownloadState())}
                  </Text>
                </View>
              </If>
              <View class="gap-2">
                <Each of={recommendations().filter((r) => r.status !== "incompatible")} key={(r) => r.spec.id}>{(entry) => (
                  <View class="rounded-xl border border-manager-line bg-card p-2.5 flex-row items-center justify-between gap-2">
                    <View class="flex-1 min-w-0">
                      <Text class="text-xs font-semibold text-foreground">{entry().spec.displayName}</Text>
                      <Text class="text-[11px] text-muted-foreground">
                        {`${entry().spec.downloadSizeMb} MB · ${entry().installed ? "Instalado ✓" : entry().statusLabel}`}
                      </Text>
                    </View>
                    <If when={!entry().installed && platform.os === "android"}>
                      <ActionButton
                        testID={`nix-wizard-download-${entry().spec.id}`}
                        compact={true}
                        kind={selectedModelId() === entry().spec.id || entry().status === "recommended" ? "primary" : "quiet"}
                        disabled={nativeDownloadState().phase === "downloading" || nativeDownloadState().phase === "verifying"}
                        label="Baixar"
                        onPress={() => {
                          authorizedDownloadNotice.set(`Download autorizado para ${entry().spec.displayName}.`);
                          startNativeDownload(entry().spec.id);
                        }}
                      />
                    </If>
                  </View>
                )}</Each>
                <If when={Boolean(authorizedDownloadNotice())}>
                  <Text class="text-[11px]" style={{ color: "#72f5dc" }}>{authorizedDownloadNotice()}</Text>
                </If>
              </View>
            </If>

            {/* Etapa 6: Audição, voz e visão (opcional — download direto no app) */}
            <If when={stepIndex() === 5}>
              <Text class="text-xs text-muted-foreground">
                Baixe os pacotes opcionais de audição (Whisper PT-BR, Silero VAD, KWS), voz offline (Piper, Kokoro) e visão (mmproj) diretamente aqui, ou pule e baixe depois em Configurações → Inteligência Artificial.
              </Text>
              <If when={Boolean(nativeDownloadState().itemId && nativeDownloadState().phase !== "idle")}>
                <View class="rounded-xl border border-manager-line bg-card p-2 gap-1">
                  <View class="flex-row items-center justify-between gap-2">
                    <Text class="text-xs font-semibold text-foreground">{nativeDownloadState().itemId}</Text>
                    <If when={nativeDownloadState().phase === "downloading" || nativeDownloadState().phase === "verifying"}>
                      <ActionButton compact={true} label="Cancelar" onPress={() => cancelNativeDownload()} />
                    </If>
                  </View>
                  <Text class="text-[11px]" style={{ color: "#72f5dc" }}>
                    {formatDownloadProgressLine(nativeDownloadState())}
                  </Text>
                </View>
              </If>
              <View class="gap-1.5">
                <Each of={NIX_MULTIMODAL_PACK_CATALOG} key={(p) => p.id}>{(pack) => {
                  const installed = () => isMultimodalPackInstalled(pack().id, nixAudioStatus(), localAiStatus());
                  return (
                    <View class="rounded-xl border border-manager-line bg-card p-2 flex-row items-center justify-between gap-2">
                      <View class="flex-1 min-w-0">
                        <Text class="text-xs font-semibold text-foreground">{pack().displayName}</Text>
                        <Text class="text-[11px] text-muted-foreground">
                          {`${pack().sizeLabel} · ${installed() ? "Instalado ✓" : pack().rolePt}`}
                        </Text>
                      </View>
                      <If when={!installed() && platform.os === "android"}>
                        <ActionButton
                          testID={`nix-wizard-dl-pack-${pack().id}`}
                          compact={true}
                          kind="primary"
                          disabled={nativeDownloadState().phase === "downloading" || nativeDownloadState().phase === "verifying"}
                          label="Baixar"
                          onPress={() => startNativeDownload(pack().id)}
                        />
                      </If>
                    </View>
                  );
                }}</Each>
              </View>
            </If>

            {/* Etapa 7: Permissões de internet e dispositivo */}
            <If when={stepIndex() === 6}>
              <Text class="text-xs text-muted-foreground">
                Defina como o NIX pode acessar a internet (padrão seguro: Perguntar sempre):
              </Text>
              <View class="flex-row flex-wrap gap-1.5">
                {(
                  [
                    { id: "deny", label: "Não acessar" },
                    { id: "ask", label: "Perguntar sempre" },
                    { id: "allow_all", label: "Acesso a tudo" },
                  ] as const satisfies readonly { id: PermissionAccessLevel; label: string }[]
                ).map((opt) => (
                  <ActionButton
                    testID={`nix-wizard-internet-${opt.id}`}
                    compact={true}
                    kind={nixPermissionPolicy().internet === opt.id ? "primary" : "quiet"}
                    label={opt.label}
                    onPress={() => setUserPermissionLevel("internet", opt.id)}
                  />
                ))}
              </View>
              <Text class="text-xs text-muted-foreground pt-1">
                Acesso às informações do dispositivo (bateria, armazenamento, hardware):
              </Text>
              <View class="flex-row flex-wrap gap-1.5">
                {(
                  [
                    { id: "deny", label: "Não acessar" },
                    { id: "ask", label: "Perguntar sempre" },
                    { id: "allow_all", label: "Acesso a tudo" },
                  ] as const satisfies readonly { id: PermissionAccessLevel; label: string }[]
                ).map((opt) => (
                  <ActionButton
                    testID={`nix-wizard-device-${opt.id}`}
                    compact={true}
                    kind={nixPermissionPolicy().device === opt.id ? "primary" : "quiet"}
                    label={opt.label}
                    onPress={() => setUserPermissionLevel("device", opt.id)}
                  />
                ))}
              </View>
            </If>

            {/* Etapa 8: Personalização */}
            <If when={stepIndex() === 7}>
              <Text class="text-xs text-muted-foreground">Nome exibido do companheiro:</Text>
              <Input
                testID="nix-wizard-name-input"
                value={nameDraft()}
                maxLength={28}
                placeholder="NIX"
                onChange={(ev) => nameDraft.set(ev.value)}
                class="h-10 rounded-xl border border-input bg-muted px-3 text-sm text-foreground placeholder:text-muted-foreground"
              />
              <Text class="text-xs text-muted-foreground pt-1">Cor facial (olhos, boca e língua):</Text>
              <View class="flex-row flex-wrap gap-1.5">
                {nixEyeColors.map((c) => (
                  <ActionButton
                    testID={`nix-wizard-color-${c}`}
                    compact={true}
                    kind={eyeDraft() === c ? "primary" : "quiet"}
                    label={c === "original" ? "Original" : c === "blue" ? "Azul" : c === "green" ? "Verde" : "Vermelho"}
                    onPress={() => eyeDraft.set(c)}
                  />
                ))}
              </View>
            </If>
          </Scroll>

          {/* Rodapé de navegação */}
          <View class="flex-row items-center justify-between gap-2 pt-1 border-t border-manager-line">
            <ActionButton
              testID="nix-onboarding-prev"
              compact={true}
              disabled={stepIndex() === 0}
              label="Voltar"
              onPress={() => stepIndex.set(Math.max(0, stepIndex() - 1))}
            />
            <If
              when={stepIndex() < NIX_ONBOARDING_STEPS.length - 1}
              else={
                <ActionButton
                  testID="nix-onboarding-finish"
                  compact={true}
                  kind="primary"
                  label="Concluir"
                  onPress={finishWizard}
                />
              }
            >
              <ActionButton
                testID="nix-onboarding-next"
                compact={true}
                kind="primary"
                label="Próximo"
                onPress={() => stepIndex.set(Math.min(NIX_ONBOARDING_STEPS.length - 1, stepIndex() + 1))}
              />
            </If>
          </View>
        </View>
      </View>
    </If>
  );
}
