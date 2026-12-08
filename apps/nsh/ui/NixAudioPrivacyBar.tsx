import { signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import {
  OFFLINE_TTS_CATALOG,
  planMultimodalMemoryBudget,
  type OfflineTtsEngineId,
} from "../nix-hearing-voice";
import {
  dispatchLocalAudioCommand,
  localAiStatus,
  nixAudioNotice,
  nixAudioStatus,
  nixHearingConfig,
  nixPrivacyControls,
  nixVoiceProfile,
  resolvedIntelligenceTier,
  setNixPrivacyControls,
  sharedTelemetrySummary,
  updateNixHearingConfig,
  updateNixVoiceProfile,
  visionCameraBusy,
} from "../nix-local-ai-state";
import { nixStageAccent, nixStageInk, nixStageMuted, nixStageOutline, nixStagePill } from "./NixStageChrome";

export interface NixAudioPrivacyBarProps {
  readonly busy: boolean;
  readonly onInterruptSpeaking: () => void;
}

/**
 * Controle discreto e recolhível "Voz & Privacidade" (100% offline) no lado esquerdo do rosto do NIX.
 * - Microfone e câmera começam DESLIGADOS por padrão (kill switches persistidos).
 * - Mostra indicador visual imediato quando o NIX está ouvindo, observando ou falando.
 * - Permite interromper a fala do NIX instantaneamente (barge-in manual ou por voz).
 */
export function NixAudioPrivacyBar(props: NixAudioPrivacyBarProps) {
  const expanded = signal(false);

  const privacy = () => nixPrivacyControls();
  const audio = () => nixAudioStatus();
  const voice = () => nixVoiceProfile();
  const hearing = () => nixHearingConfig();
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
      wakeWordEnabled: hearing().wakeWordEnabled,
      cameraAllowed: privacy().cameraAllowed,
    });

  const pillLabel = () => {
    if (audio().speaking) return "Falando · Parar";
    if (audio().micActive || audio().listening) return "Ouvindo (offline)";
    if (visionCameraBusy()) return "Observando (offline)";
    if (privacy().micAllowed && hearing().wakeWordEnabled) return `Voz · "${hearing().wakeWordPhrase}"`;
    return "Voz & Privacidade";
  };

  const dotColor = () => {
    if (audio().micActive || audio().listening) return "#ff6b6b";
    if (visionCameraBusy()) return "#ffa94d";
    if (audio().speaking) return "#63e6be";
    if (privacy().micAllowed || privacy().cameraAllowed) return nixStageAccent;
    return nixStageMuted;
  };

  const cycleTtsEngine = () => {
    const order: OfflineTtsEngineId[] = ["piper-vits-ptbr", "kokoro-82m-ptbr", "android-offline-tts"];
    const idx = order.indexOf(voice().engine);
    const nextEngine = order[(idx + 1) % order.length];
    const spec = OFFLINE_TTS_CATALOG.find((item) => item.id === nextEngine);
    updateNixVoiceProfile({
      engine: nextEngine,
      voiceId: spec?.defaultVoiceId ?? voice().voiceId,
    });
  };

  const toggleMicListening = () => {
    if (!privacy().micAllowed) {
      nixAudioNotice.set("Ative o Microfone abaixo para permitir audição 100% offline.");
      return;
    }
    if (audio().listening || audio().micActive) {
      dispatchLocalAudioCommand({ action: "stopListening" });
      nixAudioNotice.set("Microfone desligado.");
    } else {
      dispatchLocalAudioCommand({ action: "startListening" });
      nixAudioNotice.set("Ouvindo localmente com AEC de hardware (zero nuvem).");
    }
  };

  const testOfflineVoice = () => {
    nixAudioNotice.set("Testando voz offline do NIX…");
    dispatchLocalAudioCommand({
      action: "speak",
      queue: false,
      text: "Oi! Aqui é o NIX falando totalmente offline no seu Galaxy S23 Ultra.",
    });
  };

  return (
    <View testID="nix-audio-privacy-selector" class="items-start gap-1.5" style={{ pointerEvents: "box-none" }}>
      <Button
        testID="nix-audio-privacy-toggle"
        accessibilityLabel="Controles offline de voz e privacidade do NIX"
        onPress={() => {
          if (audio().speaking && !expanded()) {
            props.onInterruptSpeaking();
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
            width: 256,
            pointerEvents: "auto",
          }}
        >
          <View class="flex-row items-center justify-between">
            <Text class="text-xs font-bold" style={{ color: nixStageInk }}>
              Audição, Voz & Privacidade
            </Text>
            <Text class="text-xs" style={{ color: "#96f2d7" }}>
              100% offline
            </Text>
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

          {/* Ações de audição sob demanda e fala */}
          <View class="flex-row gap-1.5">
            <Button
              testID="nix-hearing-listen-toggle"
              disabled={!privacy().micAllowed}
              onPress={toggleMicListening}
              class="flex-1 min-h-8 px-2 rounded-xl border items-center justify-center active:opacity-75 disabled:opacity-45"
              style={{
                backgroundColor: audio().listening ? "rgba(255, 107, 107, 0.25)" : "rgba(214, 180, 255, 0.16)",
                borderColor: audio().listening ? "#ff6b6b" : nixStageOutline,
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: nixStageInk }}>
                {audio().listening ? "Parar escuta" : "Ouvir agora"}
              </Text>
            </Button>
            <Button
              testID="nix-voice-speak-toggle"
              onPress={() => {
                if (audio().speaking) {
                  props.onInterruptSpeaking();
                } else {
                  testOfflineVoice();
                }
              }}
              class="flex-1 min-h-8 px-2 rounded-xl border items-center justify-center active:opacity-75"
              style={{
                backgroundColor: audio().speaking ? "rgba(99, 230, 190, 0.22)" : "rgba(255, 255, 255, 0.06)",
                borderColor: audio().speaking ? "#63e6be" : nixStageOutline,
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: nixStageInk }}>
                {audio().speaking ? "Parar fala" : "Testar voz"}
              </Text>
            </Button>
          </View>

          {/* Resposta falada em streaming + Palavra de ativação */}
          <View class="flex-row gap-1.5">
            <Button
              testID="nix-voice-autoread-toggle"
              onPress={() => updateNixVoiceProfile({ speakResponsesAutomatically: !voice().speakResponsesAutomatically })}
              class="flex-1 min-h-8 px-2 rounded-xl border items-center justify-center active:opacity-75"
              style={{
                backgroundColor: voice().speakResponsesAutomatically ? "rgba(99, 230, 190, 0.16)" : "rgba(255, 255, 255, 0.05)",
                borderColor: voice().speakResponsesAutomatically ? "#63e6be" : nixStageOutline,
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: voice().speakResponsesAutomatically ? "#96f2d7" : nixStageInk }}>
                {voice().speakResponsesAutomatically ? "Falar respostas: ON" : "Falar respostas: OFF"}
              </Text>
            </Button>
            <Button
              testID="nix-hearing-wake-toggle"
              disabled={!privacy().micAllowed}
              onPress={() => updateNixHearingConfig({ wakeWordEnabled: !hearing().wakeWordEnabled })}
              class="flex-1 min-h-8 px-2 rounded-xl border items-center justify-center active:opacity-75 disabled:opacity-45"
              style={{
                backgroundColor: hearing().wakeWordEnabled && privacy().micAllowed ? "rgba(214, 180, 255, 0.22)" : "rgba(255, 255, 255, 0.05)",
                borderColor: hearing().wakeWordEnabled && privacy().micAllowed ? nixStageAccent : nixStageOutline,
              }}
            >
              <Text class="text-xs font-semibold" style={{ color: nixStageInk }}>
                {`Wake "${hearing().wakeWordPhrase}": ${hearing().wakeWordEnabled ? "ON" : "OFF"}`}
              </Text>
            </Button>
          </View>

          {/* Personalização rápida da voz (motor + velocidade) */}
          <View class="flex-row items-center gap-1.5 pt-1 border-t" style={{ borderColor: nixStageOutline }}>
            <Button
              testID="nix-voice-engine-cycle"
              onPress={cycleTtsEngine}
              class="flex-1 min-h-8 px-2 rounded-lg border items-center justify-center active:opacity-75"
              style={{ backgroundColor: "rgba(255, 255, 255, 0.05)", borderColor: nixStageOutline }}
            >
              <Text class="text-xs" style={{ color: nixStageInk, numberOfLines: 1 }}>
                {`TTS: ${plan().selectedTtsEngine === "kokoro-82m-ptbr" ? "Kokoro" : plan().selectedTtsEngine === "piper-vits-ptbr" ? "Piper" : "Local"}`}
              </Text>
            </Button>
            <Button
              testID="nix-voice-speed-down"
              onPress={() => updateNixVoiceProfile({ speed: voice().speed - 0.08 })}
              class="min-h-8 px-2 rounded-lg border items-center justify-center active:opacity-75"
              style={{ backgroundColor: "rgba(255, 255, 255, 0.05)", borderColor: nixStageOutline }}
            >
              <Text class="text-xs font-bold" style={{ color: nixStageInk }}>−</Text>
            </Button>
            <Text class="text-xs font-semibold" style={{ color: nixStageAccent }}>
              {`${voice().speed.toFixed(2)}x`}
            </Text>
            <Button
              testID="nix-voice-speed-up"
              onPress={() => updateNixVoiceProfile({ speed: voice().speed + 0.08 })}
              class="min-h-8 px-2 rounded-lg border items-center justify-center active:opacity-75"
              style={{ backgroundColor: "rgba(255, 255, 255, 0.05)", borderColor: nixStageOutline }}
            >
              <Text class="text-xs font-bold" style={{ color: nixStageInk }}>+</Text>
            </Button>
          </View>

          <If when={Boolean(nixAudioNotice() || audio().lastError)}>
            <Text class="text-xs" style={{ color: audio().lastError ? "#ff8787" : nixStageAccent }}>
              {audio().lastError ?? nixAudioNotice()}
            </Text>
          </If>

          <View class="pt-1 border-t gap-0.5" style={{ borderColor: nixStageOutline }}>
            <Text class="text-xs" style={{ color: nixStageMuted, numberOfLines: 1 }}>
              {`AEC hw: ${audio().aecAvailable ? (audio().aecActive ? "ativo" : "pronto") : "fallback sw"} · Sherpa: ${audio().sherpaBundled ? "pronto" : "pendente"}`}
            </Text>
            <Text class="text-xs" style={{ color: nixStageMuted, numberOfLines: 1 }}>
              {`RAM áudio: ~${plan().estimatedAudioOverheadMb} MB · GPU: 0% IA`}
            </Text>
          </View>
        </View>
      </If>
    </View>
  );
}
