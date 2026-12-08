import { signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import { planVisionExecution, type NixCameraFacing } from "../nix-local-vision";
import {
  attachedVisionImage,
  localAiStatus,
  nixPrivacyControls,
  setNixPrivacyControls,
  visionCameraBusy,
  visionCameraFacing,
  visionNotice,
  visionPendingSwitchReturnTier,
} from "../nix-local-ai-state";
import { nixStageAccent, nixStageInk, nixStageMuted, nixStageOutline, nixStagePill } from "./NixStageChrome";

export interface NixVisionBarProps {
  readonly busy: boolean;
  readonly onCapturePhoto: (facing: NixCameraFacing) => void;
  readonly onPickGalleryImage: () => void;
  readonly onAskVision: () => void;
  readonly onClearImage: () => void;
  readonly onSwitchToMultimodalTemp: (modelName: string) => void;
  readonly onRestorePreviousTier: () => void;
}

/**
 * Controle discreto e recolhível "Visão" (100% offline, sob demanda) abaixo do seletor "Nível do NIX".
 * - Câmera permanece DESLIGADA por padrão; só ativa no instante da captura solicitada pelo usuário.
 * - Exibe indicador discreto enquanto a câmera estiver sendo usada ou quando houver imagem anexada.
 * - Preserva integralmente o rosto, os olhos e todas as animações na GPU Adreno 740.
 */
export function NixVisionBar(props: NixVisionBarProps) {
  const expanded = signal(false);

  const st = () => localAiStatus();
  const img = () => attachedVisionImage();
  const camBusy = () => visionCameraBusy();
  const facing = () => visionCameraFacing();
  const plan = () =>
    planVisionExecution({
      activeModel: st().activeModel,
      resident: st().resident,
      visionSupported: st().visionSupported,
      visionActive: st().visionActive,
      mmprojFile: st().mmprojFile,
      visionAvailableModels: st().visionAvailableModels,
      availableModels: st().availableModels,
    });

  const pillText = () => {
    if (camBusy()) return "Câmera ativa…";
    if (img()) return "Visão · Imagem pronta";
    return "Visão";
  };

  const dotColor = () => {
    if (camBusy()) return "#ff6b6b";
    if (img()) return "#63e6be";
    if (st().visionActive) return nixStageAccent;
    return nixStageMuted;
  };

  return (
    <View testID="nix-vision-selector" class="items-start gap-1.5" style={{ pointerEvents: "box-none" }}>
      <Button
        testID="nix-vision-toggle"
        accessibilityLabel="Visão offline do NIX"
        onPress={() => expanded.set(!expanded())}
        class="min-h-9 px-3 rounded-full border flex-row items-center gap-2 active:opacity-75 focus:border-ring"
        style={{ ...nixStagePill, pointerEvents: "auto" }}
      >
        <View
          class="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: dotColor() }}
        />
        <Text class="text-xs font-semibold" style={{ color: nixStageInk, numberOfLines: 1 }}>
          {pillText()}
        </Text>
        <Text class="text-xs" style={{ color: nixStageMuted }}>
          {expanded() ? "▴" : "▾"}
        </Text>
      </Button>

      <If when={expanded()}>
        <View
          testID="nix-vision-panel"
          class="rounded-2xl border p-2.5 gap-2"
          style={{
            backgroundColor: "rgba(38, 22, 60, 0.94)",
            borderColor: nixStageOutline,
            width: 248,
            pointerEvents: "auto",
          }}
        >
          <View class="flex-row items-center justify-between">
            <Text class="text-xs font-bold" style={{ color: nixStageInk }}>
              NIX Vision (Offline)
            </Text>
            <Text class="text-xs" style={{ color: camBusy() ? "#ff8787" : nixStageMuted }}>
              {camBusy() ? "câmera ativa" : "câmera off"}
            </Text>
          </View>

          {/* Seletor de lente: Traseira / Frontal */}
          <View class="flex-row gap-1.5">
            <Button
              testID="nix-vision-lens-back"
              disabled={camBusy()}
              onPress={() => visionCameraFacing.set("back")}
              class="flex-1 min-h-8 px-2 rounded-xl border items-center justify-center active:opacity-75"
              style={{
                backgroundColor: facing() === "back" ? "rgba(214, 180, 255, 0.22)" : "rgba(255, 255, 255, 0.05)",
                borderColor: facing() === "back" ? nixStageAccent : "transparent",
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: facing() === "back" ? nixStageAccent : nixStageInk }}>
                Traseira
              </Text>
            </Button>
            <Button
              testID="nix-vision-lens-front"
              disabled={camBusy()}
              onPress={() => visionCameraFacing.set("front")}
              class="flex-1 min-h-8 px-2 rounded-xl border items-center justify-center active:opacity-75"
              style={{
                backgroundColor: facing() === "front" ? "rgba(214, 180, 255, 0.22)" : "rgba(255, 255, 255, 0.05)",
                borderColor: facing() === "front" ? nixStageAccent : "transparent",
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: facing() === "front" ? nixStageAccent : nixStageInk }}>
                Frontal
              </Text>
            </Button>
          </View>

          {/* Ações sob demanda: Capturar foto / Galeria */}
          <If when={!nixPrivacyControls().cameraAllowed}>
            <View class="rounded-xl border p-2 gap-1.5" style={{ borderColor: nixStageOutline, backgroundColor: "rgba(255, 255, 255, 0.04)" }}>
              <Text class="text-xs" style={{ color: nixStageMuted }}>
                Câmera bloqueada pela privacidade (padrão desligada).
              </Text>
              <Button
                testID="nix-vision-allow-camera"
                onPress={() => setNixPrivacyControls({ cameraAllowed: true })}
                class="min-h-8 px-2.5 rounded-lg border items-center justify-center active:opacity-75"
                style={{ backgroundColor: "rgba(255, 169, 77, 0.16)", borderColor: "#ffa94d" }}
              >
                <Text class="text-xs font-semibold" style={{ color: "#ffd8a8" }}>
                  Autorizar câmera (100% offline)
                </Text>
              </Button>
            </View>
          </If>
          <View class="flex-row gap-1.5">
            <Button
              testID="nix-vision-capture"
              disabled={props.busy || camBusy() || st().switching || !nixPrivacyControls().cameraAllowed}
              onPress={() => props.onCapturePhoto(facing())}
              class="flex-1 min-h-9 px-2.5 rounded-xl border items-center justify-center active:opacity-75 disabled:opacity-50"
              style={{
                backgroundColor: "rgba(214, 180, 255, 0.16)",
                borderColor: nixStageOutline,
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: nixStageInk }}>
                Capturar foto
              </Text>
            </Button>
            <Button
              testID="nix-vision-gallery"
              disabled={props.busy || camBusy() || st().switching}
              onPress={() => props.onPickGalleryImage()}
              class="flex-1 min-h-9 px-2.5 rounded-xl border items-center justify-center active:opacity-75 disabled:opacity-50"
              style={{
                backgroundColor: "rgba(255, 255, 255, 0.06)",
                borderColor: nixStageOutline,
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: nixStageInk }}>
                Galeria
              </Text>
            </Button>
          </View>

          <If when={Boolean(img())}>
            <View class="rounded-xl border p-2 gap-1.5" style={{ borderColor: nixStageAccent, backgroundColor: "rgba(99, 230, 190, 0.10)" }}>
              <Text testID="nix-vision-attached-label" class="text-xs font-semibold" style={{ color: "#96f2d7", numberOfLines: 1 }}>
                {`Anexada: ${img()!.label}`}
              </Text>
              <Text class="text-xs" style={{ color: nixStageMuted }}>
                Digite sua pergunta na barra abaixo ou toque em perguntar agora:
              </Text>
              <View class="flex-row gap-1.5">
                <Button
                  testID="nix-vision-ask-now"
                  disabled={props.busy || st().switching || !plan().canRunNow}
                  onPress={() => {
                    props.onAskVision();
                    expanded.set(false);
                  }}
                  class="flex-1 min-h-8 px-2 rounded-lg border items-center justify-center active:opacity-75 disabled:opacity-50"
                  style={{ backgroundColor: "rgba(214, 180, 255, 0.24)", borderColor: nixStageAccent }}
                >
                  <Text class="text-xs font-semibold" style={{ color: nixStageInk }}>
                    O que você vê?
                  </Text>
                </Button>
                <Button
                  testID="nix-vision-clear"
                  onPress={() => props.onClearImage()}
                  class="min-h-8 px-2.5 rounded-lg border items-center justify-center active:opacity-75"
                  style={{ backgroundColor: "rgba(255, 255, 255, 0.05)", borderColor: nixStageOutline }}
                >
                  <Text class="text-xs" style={{ color: nixStageMuted }}>Limpar</Text>
                </Button>
              </View>
            </View>
          </If>

          {/* Aviso de troca temporária quando o modelo ativo não possui visão */}
          <If when={plan().needsTemporarySwitch && Boolean(plan().targetVisionModel)}>
            <View class="gap-1.5 pt-1 border-t" style={{ borderColor: nixStageOutline }}>
              <Text class="text-xs" style={{ color: "#f7c948" }}>
                {plan().userNotice}
              </Text>
              <Button
                testID="nix-vision-temp-switch"
                disabled={props.busy || st().switching}
                onPress={() => props.onSwitchToMultimodalTemp(plan().targetVisionModel!)}
                class="min-h-8 px-2.5 rounded-lg border items-center justify-center active:opacity-75 disabled:opacity-50"
                style={{ backgroundColor: "rgba(247, 201, 72, 0.16)", borderColor: "#f7c948" }}
              >
                <Text class="text-xs font-semibold" style={{ color: "#ffe082" }}>
                  Usar Gemma 4 E4B temporariamente
                </Text>
              </Button>
            </View>
          </If>

          <If when={Boolean(visionPendingSwitchReturnTier())}>
            <Button
              testID="nix-vision-restore-tier"
              disabled={props.busy || st().switching}
              onPress={() => {
                props.onRestorePreviousTier();
                expanded.set(false);
              }}
              class="min-h-8 px-2.5 rounded-lg border items-center justify-center active:opacity-75"
              style={{ backgroundColor: "rgba(255, 255, 255, 0.06)", borderColor: nixStageOutline }}
            >
              <Text class="text-xs font-semibold" style={{ color: nixStageInk }}>
                {`Voltar ao nível ${visionPendingSwitchReturnTier()!.toUpperCase()}`}
              </Text>
            </Button>
          </If>

          <If when={!plan().needsTemporarySwitch && Boolean(plan().userNotice)}>
            <Text class="text-xs" style={{ color: nixStageMuted }}>
              {plan().userNotice}
            </Text>
          </If>

          <If when={Boolean(visionNotice())}>
            <Text class="text-xs" style={{ color: nixStageAccent }}>
              {visionNotice()}
            </Text>
          </If>

          <View class="pt-1 border-t" style={{ borderColor: nixStageOutline }}>
            <Text class="text-xs" style={{ color: nixStageMuted, numberOfLines: 1 }}>
              {`100% offline · ${st().visionActive ? "CPU (visão) + NPU (texto)" : "aguardando mmproj"}`}
            </Text>
          </View>
        </View>
      </If>
    </View>
  );
}
