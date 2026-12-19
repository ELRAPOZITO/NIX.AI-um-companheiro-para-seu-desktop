import { duoThemeContext } from "./duo-theme";
/**
 * Gerenciador de Downloads Offline (Modelos GGUF + Audição, Voz e Visão) diretamente no aparelho.
 * Sem precisar de computador, cabo USB ou ADB.
 */
import { platform, signal, Text, View } from "nsh";
import release from "../generated/nix-release";
import {
  evaluateHardwareCompatibility,
  resolveEditionFromPackageId,
} from "../nix-hardware-compatibility";
import { localAiStatus, nixAudioStatus, sharedTelemetrySummary } from "../nix-local-ai-state";
import { recommendModelsForHardware } from "../nix-model-manager";
import {
  cancelNativeDownload,
  deleteNativeModelOrPack,
  formatDownloadProgressLine,
  isMultimodalPackInstalled,
  nativeDownloadState,
  NIX_MULTIMODAL_PACK_CATALOG,
  startNativeDownload,
} from "../nix-model-download-bridge";
import { ActionButton } from "./Controls";
import { SettingsCard } from "./SettingsControls";

export function NixOfflineDownloadsCard() {
  const confirmDeleteId = signal<string | null>(null);

  const hardware = () => {
    const shared = sharedTelemetrySummary();
    const edition = resolveEditionFromPackageId(release.id);
    return evaluateHardwareCompatibility({
      edition,
      packageName: release.id,
      ramTotalMb: null,
      ramAvailMb: shared.ramAvailMb ?? null,
      storageAvailGb: null,
      backendHexagonBundled: edition === "npu",
      backendHexagonHtpV73Bundled: edition === "npu",
      backendUniversalCpuBundled: true,
      backendLlamaBundled: true,
    });
  };

  const models = () =>
    recommendModelsForHardware(hardware(), localAiStatus().availableModels);

  const dl = () => nativeDownloadState();
  const isBusy = () => dl().phase === "downloading" || dl().phase === "verifying";

  return (
    <SettingsCard
      icon="sparkle"
      title="Downloads offline"
      description="Baixe modelos locais e pacotes de voz diretamente pelo celular — sem computador nem ADB. Nenhum download inicia sem seu toque."
    >
      <If when={Boolean(dl().itemId && dl().phase !== "idle")}>
        <View class="rounded-xl border border-manager-line bg-card p-2.5 gap-1">
          <View class="flex-row items-center justify-between gap-2">
            <Text class="text-sm font-semibold text-foreground">{dl().itemId}</Text>
            <If when={isBusy()}>
              <ActionButton
                testID="nix-dl-cancel-active"
                compact={true}
                label="Cancelar"
                onPress={() => cancelNativeDownload()}
              />
            </If>
          </View>
          <Text class="text-[11px] text-muted-foreground">{formatDownloadProgressLine(dl())}</Text>
        </View>
      </If>

      <Text class="text-sm font-semibold text-foreground pt-1">Modelos de Inteligência Artificial (GGUF)</Text>
      <View class="gap-2">
        <Each of={models()} key={(m) => m.spec.id}>{(entry) => {
          const itemId = () => entry().spec.id;
          const activeHere = () => isBusy() && dl().itemId === itemId();
          return (
            <View class="rounded-[17px] border border-manager-line p-3 gap-2" style={duoThemeContext() ? {backgroundColor:duoThemeContext()!.surfaceInset,borderColor:duoThemeContext()!.border}:undefined}>
              <View class="flex-row items-center justify-between gap-2">
                <View class="flex-1 min-w-0">
                  <Text class="text-sm font-semibold text-foreground">{entry().spec.displayName}</Text>
                  <Text class="text-[11px] text-muted-foreground">
                    {`${entry().spec.downloadSizeMb} MB · Licença ${entry().spec.licenseName} · ${entry().installed ? "Instalado ✓" : entry().statusLabel}`}
                  </Text>
                </View>
                <View class="flex-row items-center gap-1.5">
                  <If when={!entry().installed && platform.os === "android"}>
                    <ActionButton
                      testID={`nix-dl-model-${itemId()}`}
                      compact={true}
                      kind={entry().status === "recommended" ? "primary" : "quiet"}
                      disabled={isBusy()}
                      label={activeHere() ? "Baixando…" : "Baixar"}
                      onPress={() => {
                        confirmDeleteId.set(null);
                        startNativeDownload(itemId());
                      }}
                    />
                  </If>
                  <If when={entry().installed && platform.os === "android"}>
                    <If when={confirmDeleteId() === itemId()} else={
                      <ActionButton
                        testID={`nix-del-model-${itemId()}`}
                        compact={true}
                        kind="quiet"
                        disabled={isBusy()}
                        label="Remover"
                        onPress={() => confirmDeleteId.set(itemId())}
                      />
                    }>
                      <ActionButton
                        testID={`nix-del-confirm-${itemId()}`}
                        compact={true}
                        label="Confirmar exclusão"
                        onPress={() => {
                          confirmDeleteId.set(null);
                          deleteNativeModelOrPack(itemId());
                        }}
                      />
                    </If>
                  </If>
                </View>
              </View>
              <Text class="text-[11px] text-muted-foreground">{entry().spec.descriptionPt}</Text>
            </View>
          );
        }}</Each>
      </View>

      <Text class="text-sm font-semibold text-foreground pt-2">Pacotes Offline de Audição, Voz e Visão</Text>
      <View class="gap-2">
        <Each of={NIX_MULTIMODAL_PACK_CATALOG} key={(p) => p.id}>{(pack) => {
          const installed = () => isMultimodalPackInstalled(pack().id, nixAudioStatus(), localAiStatus());
          const activeHere = () => isBusy() && dl().itemId === pack().id;
          return (
            <View class="rounded-[17px] border border-manager-line p-3 gap-2" style={duoThemeContext() ? {backgroundColor:duoThemeContext()!.surfaceInset,borderColor:duoThemeContext()!.border}:undefined}>
              <View class="flex-row items-center justify-between gap-2">
                <View class="flex-1 min-w-0">
                  <Text class="text-sm font-semibold text-foreground">{pack().displayName}</Text>
                  <Text class="text-[11px] text-muted-foreground">
                    {`${pack().sizeLabel} · ${pack().licenseName} · ${installed() ? "Instalado ✓" : "Disponível para baixar"}`}
                  </Text>
                </View>
                <If when={!installed() && platform.os === "android"}>
                  <ActionButton
                    testID={`nix-dl-pack-${pack().id}`}
                    compact={true}
                    kind="primary"
                    disabled={isBusy()}
                    label={activeHere() ? "Baixando…" : "Baixar"}
                    onPress={() => startNativeDownload(pack().id)}
                  />
                </If>
              </View>
              <Text class="text-[11px] text-muted-foreground">{pack().rolePt}</Text>
            </View>
          );
        }}</Each>
      </View>
    </SettingsCard>
  );
}
