import { signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import {
  CONVERSATION_MODE_CATALOG,
  planMultimodalMemoryBudget,
  VOICE_PREVIEW_SAMPLE_PTBR,
  type NixConversationMode,
} from "../nix-hearing-voice";
import {
  dispatchLocalAudioCommand,
  localAiStatus,
  nixAudioNotice,
  nixAudioStatus,
  nixConversationMode,
  nixHearingConfig,
  nixPrivacyControls,
  nixVoiceProfile,
  resolvedIntelligenceTier,
  setNixConversationMode,
  setNixPrivacyControls,
  sharedTelemetrySummary,
  visionCameraBusy,
} from "../nix-local-ai-state";
import { nixStageAccent, nixStageInk, nixStageMuted, nixStageOutline, nixStagePill } from "./NixStageChrome";

export interface NixAudioPrivacyBarProps {
  readonly busy: boolean;
  readonly onInterruptSpeaking: () => void;
}

/**
 * Controle discreto e recolhível "Voz & Privacidade" (100% offline) no lado esquerdo do rosto do NIX.
 * - Mostra os 5 modos de conversação: Texto, Pressionar para falar, Wake "NIX", Contínuo e Silencioso.
 * - Microfone e câmera começam DESLIGADOS por padrão (kill switches persistidos).
 * - Preserva integralmente a identidade vocal escolhida em Configurações -> Voz do NIX.
 */
export function NixAudioPrivacyBar(props: NixAudioPrivacyBarProps) {
  const expanded = signal(false);
  const pttHolding = signal(false);

  const privacy = () => nixPrivacyControls();
  const audio = () => nixAudioStatus();
  const voice = () => nixVoiceProfile();
  const hearing = () => nixHearingConfig();
  const mode = () => nixConversationMode();
  const ai = () => localAiStatus();
  const telem = () => sharedTelemetrySummary();

  const plan = () =>
    planMultimodalMemoryBudget({
      activeTier: resolvedIntelligenceTier(),
      activeModel: ai().activeModel,
      ramAvailMb: telem().ramAvailMb,
      visionActive: ai().visionActive,
      preferredTts: voice().engine,
      preferredStt: hearing().sttEngine,
      micAllowed: privacy().micAllowed,
      wakeWordEnabled: mode() === "wake_word" || hearing().wakeWordEnabled,
      cameraAllowed: privacy().cameraAllowed,
    });

  const pillLabel = () => {
    if (audio().speaking) return "Falando · Parar";
    if (audio().phase === "transcribing") return "Transcrevendo…";
    if (pttHolding()) return "Gravando · Enviar";
    if (audio().micActive || audio().listening) {
      return mode() === "wake_word" ? 'Aguardando "NIX"' : "Ouvindo (offline)";
    }
    if (visionCameraBusy()) return "Observando (offline)";
    if (mode() === "silent") return "Modo silencioso";
    const modeShort = CONVERSATION_MODE_CATALOG.find((m) => m.id === mode())?.shortLabel ?? "Texto";
    return `Voz · ${modeShort}`;
  };

  const dotColor = () => {
    if (audio().micActive || audio().listening || pttHolding()) return "#ff6b6b";
    if (visionCameraBusy()) return "#ffa94d";
    if (audio().speaking) return "#63e6be";
    if (mode() === "silent") return nixStageMuted;
    if (privacy().micAllowed || privacy().cameraAllowed) return nixStageAccent;
    return nixStageMuted;
  };

  const togglePushToTalk = () => {
    if (!privacy().micAllowed) {
      nixAudioNotice.set("Libere o Microfone abaixo para usar Pressionar para falar.");
      return;
    }
    if (pttHolding()) {
      pttHolding.set(false);
      dispatchLocalAudioCommand({ action: "finishPushToTalk" });
      nixAudioNotice.set("Transcrevendo fala localmente (Whisper INT8)…");
    } else {
      if (audio().speaking) props.onInterruptSpeaking();
      pttHolding.set(true);
      dispatchLocalAudioCommand({ action: "startPushToTalk" });
      nixAudioNotice.set("Fale agora e toque novamente para enviar ao NIX.");
    }
  };

  const selectMode = (next: NixConversationMode) => {
    const res = setNixConversationMode(next);
    if (res.ok) {
      nixAudioNotice.set(`Modo ativo: ${CONVERSATION_MODE_CATALOG.find((m) => m.id === next)?.label ?? next}.`);
    }
  };

  return (
    <View testID="nix-audio-privacy-selector" class="items-start gap-1.5" style={{ pointerEvents: "box-none" }}>
      <Button
        testID="nix-audio-privacy-toggle"
        accessibilityLabel="Controles offline de voz, modos de conversa e privacidade do NIX"
        onPress={() => {
          if (audio().speaking && !expanded()) {
            props.onInterruptSpeaking();
            return;
          }
          if (pttHolding() && !expanded()) {
            togglePushToTalk();
            return;
          }
          expanded.set(!expanded());
        }}
        class="min-h-9 px-3 rounded-full border flex-row items-center gap-2 active:opacity-75 focus:border-ring"
        style={{ ...nixStagePill, pointerEvents: "auto" }}
      >
        <View
          class="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: dotColor() }}
        />
        <Text class="text-xs font-semibold" style={{ color: nixStageInk, numberOfLines: 1 }}>
          {pillLabel()}
        </Text>
        <Text class="text-xs" style={{ color: nixStageMuted }}>
          {expanded() ? "▴" : "▾"}
        </Text>
      </Button>

      <If when={expanded()}>
        <View
          testID="nix-audio-privacy-panel"
          class="rounded-2xl border p-2.5 gap-2"
          style={{
            backgroundColor: "rgba(38, 22, 60, 0.94)",
            borderColor: nixStageOutline,
            width: 264,
            pointerEvents: "auto",
          }}
        >
          <View class="flex-row items-center justify-between">
            <Text class="text-xs font-bold" style={{ color: nixStageInk }}>
              Voz, Modos & Privacidade
            </Text>
            <Text class="text-xs" style={{ color: "#96f2d7" }}>
              100% offline
            </Text>
          </View>

          {/* Modos de conversação (5 modos) */}
          <View class="flex-row flex-wrap gap-1">
            <Each of={CONVERSATION_MODE_CATALOG} key={(m) => m.id}>{(item) => (
              <Button
                testID={`nix-stage-mode-${item().id}`}
                onPress={() => selectMode(item().id)}
                class="min-h-7 px-2 rounded-lg border items-center justify-center active:opacity-75"
                style={{
                  backgroundColor: mode() === item().id ? "rgba(214, 180, 255, 0.24)" : "rgba(255, 255, 255, 0.05)",
                  borderColor: mode() === item().id ? nixStageAccent : nixStageOutline,
                }}
              >
                <Text class="text-xs font-semibold" style={{ color: mode() === item().id ? nixStageAccent : nixStageInk }}>
                  {item().shortLabel}
                </Text>
              </Button>
            )}</Each>
          </View>

          {/* Kill switches de privacidade (padrão OFF) */}
          <View class="flex-row gap-1.5">
            <Button
              testID="nix-privacy-mic-toggle"
              onPress={() => {
                const next = !privacy().micAllowed;
                setNixPrivacyControls({ micAllowed: next });
                nixAudioNotice.set(next ? "Microfone liberado sob demanda." : "Microfone bloqueado fisicamente.");
              }}
              class="flex-1 min-h-8 px-2 rounded-xl border items-center justify-center active:opacity-75"
              style={{
                backgroundColor: privacy().micAllowed ? "rgba(255, 107, 107, 0.18)" : "rgba(255, 255, 255, 0.05)",
                borderColor: privacy().micAllowed ? "#ff8787" : nixStageOutline,
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: privacy().micAllowed ? "#ffa8a8" : nixStageMuted }}>
                {privacy().micAllowed ? "Mic: Liberado" : "Mic: Desligado"}
              </Text>
            </Button>
            <Button
              testID="nix-privacy-camera-toggle"
              onPress={() => {
                const next = !privacy().cameraAllowed;
                setNixPrivacyControls({ cameraAllowed: next });
                nixAudioNotice.set(next ? "Câmera liberada sob demanda." : "Câmera bloqueada pela privacidade.");
              }}
              class="flex-1 min-h-8 px-2 rounded-xl border items-center justify-center active:opacity-75"
              style={{
                backgroundColor: privacy().cameraAllowed ? "rgba(255, 169, 77, 0.18)" : "rgba(255, 255, 255, 0.05)",
                borderColor: privacy().cameraAllowed ? "#ffa94d" : nixStageOutline,
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: privacy().cameraAllowed ? "#ffd8a8" : nixStageMuted }}>
                {privacy().cameraAllowed ? "Câm: Liberada" : "Câm: Desligada"}
              </Text>
            </Button>
          </View>

          {/* Ações rápidas: Pressionar para falar + Amostra/Interromper */}
          <View class="flex-row gap-1.5">
            <Button
              testID="nix-hearing-ptt-toggle"
              disabled={!privacy().micAllowed || mode() === "silent"}
              onPress={togglePushToTalk}
              class="flex-1 min-h-8 px-2 rounded-xl border items-center justify-center active:opacity-75 disabled:opacity-45"
              style={{
                backgroundColor: pttHolding() ? "rgba(255, 107, 107, 0.28)" : "rgba(214, 180, 255, 0.16)",
                borderColor: pttHolding() ? "#ff6b6b" : nixStageOutline,
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: nixStageInk }}>
                {pttHolding() ? "Enviar fala" : "Pressionar p/ falar"}
              </Text>
            </Button>
            <Button
              testID="nix-voice-speak-toggle"
              disabled={mode() === "silent" && !audio().speaking}
              onPress={() => {
                if (audio().speaking) {
                  props.onInterruptSpeaking();
                } else {
                  dispatchLocalAudioCommand({
                    action: "previewVoice",
                    text: VOICE_PREVIEW_SAMPLE_PTBR,
                    engine: voice().engine,
                    voiceId: voice().voiceId,
                    speed: voice().speed,
                    pitch: voice().pitch,
                    volume: voice().volume,
                    quality: voice().quality,
                  });
                }
              }}
              class="flex-1 min-h-8 px-2 rounded-xl border items-center justify-center active:opacity-75 disabled:opacity-45"
              style={{
                backgroundColor: audio().speaking ? "rgba(99, 230, 190, 0.22)" : "rgba(255, 255, 255, 0.06)",
                borderColor: audio().speaking ? "#63e6be" : nixStageOutline,
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: nixStageInk }}>
                {audio().speaking ? "Parar fala" : "Ouvir voz"}
              </Text>
            </Button>
          </View>

          <If when={Boolean(nixAudioNotice() || audio().lastError)}>
            <Text class="text-xs" style={{ color: audio().lastError ? "#ff8787" : nixStageAccent }}>
              {audio().lastError ?? nixAudioNotice()}
            </Text>
          </If>

          <View class="pt-1 border-t gap-0.5" style={{ borderColor: nixStageOutline }}>
            <Text class="text-xs" style={{ color: nixStageMuted, numberOfLines: 1 }}>
              {`Voz fixa: ${voice().voiceId} (${voice().quality}) · ${voice().speed.toFixed(2)}x`}
            </Text>
            <Text class="text-xs" style={{ color: nixStageMuted, numberOfLines: 1 }}>
              {`JNI: ${audio().jniLoaded ? "ON" : "OFF"} · AEC: ${audio().aecAvailable ? "HW" : "SW"} · RAM ~${plan().estimatedAudioOverheadMb} MB · GPU 0% IA`}
            </Text>
          </View>
        </View>
      </If>
    </View>
  );
}
