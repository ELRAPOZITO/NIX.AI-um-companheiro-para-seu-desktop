/**
 * Configurações de Voz e Microfone — 100% locais no aparelho.
 *
 * Arquitetura limpa (1 ação por linha):
 * - Seção 1 ("Voz"): seletor simétrico de 3 vozes (Padrão C) + toggle (Padrão B) + 1 botão primário ("Ouvir amostra").
 * - Seção 2 ("Microfone"): 2 toggles limpos (Padrão B).
 * - Rodapé ("Avançado"): ajustes finos de velocidade, tom, volume, modo de conversa e motor offline.
 *
 * Licença: GNU GPL-3.0-only (zero telemetria, zero servidor externo de voz).
 */

import { signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import type { createAppStore } from "../store";
import {
  canActivateConversationMode,
  clampVoiceProfile,
  CONVERSATION_MODE_CATALOG,
  OFFLINE_TTS_CATALOG,
  VOICE_PREVIEW_SAMPLE_PTBR,
  type NixConversationMode,
  type NixVoiceProfile,
  type NixVoiceQuality,
  type OfflineTtsEngineId,
} from "../nix-hearing-voice";
import {
  dispatchLocalAudioCommand,
  nixAudioStatus,
  nixConversationMode,
  nixHearingConfig,
  nixPrivacyControls,
  nixVoiceProfile,
  setNixConversationMode,
  setNixPrivacyControls,
  updateNixHearingConfig,
  updateNixVoiceProfile,
} from "../nix-local-ai-state";
import { ActionButton, SelectField, SwitchRow } from "./Controls";
import {
  ConnectedCard,
  SettingsReveal,
  ConnectedSegmentPills,
  NavigationRowCard,
  SettingsSectionHeader,
} from "./SettingsControls";
import { duoThemeContext } from "./duo-theme";

function shortVoiceLabel(rawLabel: string): string {
  const idx = rawLabel.indexOf("(");
  return (idx > 0 ? rawLabel.slice(0, idx) : rawLabel).trim();
}

export function NixVoiceSettings(_props: { store?: ReturnType<typeof createAppStore> } = {}) {
  const advancedOpen = signal(false);
  const duo = () => duoThemeContext();

  const profile = () => nixVoiceProfile();
  const audio = () => nixAudioStatus();
  const privacy = () => nixPrivacyControls();
  const mode = () => nixConversationMode();

  const currentEngineSpec = () =>
    OFFLINE_TTS_CATALOG.find((item) => item.id === profile().engine) ?? OFFLINE_TTS_CATALOG[0];

  const applyPatch = (patch: Partial<NixVoiceProfile>) => {
    updateNixVoiceProfile(clampVoiceProfile(patch, profile()));
  };

  const selectEngine = (engine: OfflineTtsEngineId) => {
    const spec = OFFLINE_TTS_CATALOG.find((item) => item.id === engine) ?? OFFLINE_TTS_CATALOG[0];
    applyPatch({ engine: spec.id, voiceId: spec.defaultVoiceId });
  };

  const selectQuality = (quality: NixVoiceQuality) => {
    applyPatch({ quality });
  };

  const togglePreviewSample = () => {
    if (audio().speaking) {
      dispatchLocalAudioCommand({ action: "stopSpeaking" });
      return;
    }
    const p = profile();
    dispatchLocalAudioCommand({
      action: "previewVoice",
      text: VOICE_PREVIEW_SAMPLE_PTBR,
      engine: p.engine,
      voiceId: p.voiceId,
      speed: p.speed,
      pitch: p.pitch,
      volume: p.volume,
      quality: p.quality,
    });
  };

  return (
    <View testID="nix-voice-settings" style={{ gap: 16, paddingBottom: 24 }}>
      {/* Seção 1 — Voz (Padrão C + Padrão B + único botão primário da tela) */}
      <View>
        <SettingsSectionHeader title="Voz no aparelho" />
        <View style={{ gap: 2 }}>
          <ConnectedCard position="top">
            <ConnectedSegmentPills
              options={currentEngineSpec().availableVoices.slice(0, 3).map((voice) => ({
                id: voice.id,
                testID: `nix-voice-select-${voice.id}`,
                label: shortVoiceLabel(voice.label),
                active: profile().voiceId === voice.id,
                onPress: () => applyPatch({ voiceId: voice.id }),
              }))}
            />
          </ConnectedCard>

          <ConnectedCard position="bottom">
            <SwitchRow
              variant="bare"
              testID="nix-voice-speak-text-replies"
              label="Responder em voz alta"
              description="Lê as respostas automaticamente"
              checked={profile().speakResponsesAutomatically}
              onChange={(checked) => applyPatch({ speakResponsesAutomatically: checked })}
            />
          </ConnectedCard>
        </View>
      </View>

      {/* Único botão primário preenchido da tela */}
      <Button
        testID="nix-voice-preview-sample"
        onPress={togglePreviewSample}
        class="w-full rounded-full items-center justify-center active:opacity-80"
        style={{
          height: 50,
          backgroundColor: duo()?.accent ?? "#cabaff",
        }}
      >
        <Text
          style={{
            fontSize: 14,
            fontWeight: "500",
            color: duo()?.accentText ?? "#1d1236",
            numberOfLines: 1,
          }}
        >
          {audio().speaking ? "Parar amostra" : "Ouvir amostra"}
        </Text>
      </Button>

      {/* Seção 2 — Microfone (2 linhas Padrão B limpas) */}
      <View>
        <SettingsSectionHeader title="Microfone" />
        <View style={{ gap: 2 }}>
          <ConnectedCard position="top">
            <SwitchRow
              variant="bare"
              testID="nix-voice-privacy-mic"
              label="Permitir microfone"
              description="Processado direto no aparelho"
              checked={privacy().micAllowed}
              onChange={(checked) => setNixPrivacyControls({ micAllowed: checked })}
            />
          </ConnectedCard>

          <ConnectedCard position="bottom">
            <SwitchRow
              variant="bare"
              testID="nix-voice-bargein"
              label="Interromper falando"
              description="Fale enquanto o assistente responde"
              checked={nixHearingConfig().bargeInEnabled}
              onChange={(checked) => updateNixHearingConfig({ bargeInEnabled: checked })}
            />
          </ConnectedCard>
        </View>
      </View>

      {/* Rodapé — Avançado recolhido (velocidade, tom, volume, modo e motor) */}
      <View style={{ gap: 2 }}>
        <NavigationRowCard
          position={advancedOpen() ? "top" : "single"}
          icon="sliders"
          testID="nix-voice-advanced-toggle"
          title="Avançado"
          subtitle="Velocidade, tom, volume e motor offline"
          expanded={advancedOpen()}
          onPress={() => advancedOpen.update((v) => !v)}
        />

        <If when={advancedOpen()}>
          <SettingsReveal>
            <ConnectedCard position="middle">
              <View style={{ gap: 10 }}>
                <Text style={{ fontSize: 16, fontWeight: "500", color: duo()?.text ?? "#f6f3ff" }}>
                  {`Velocidade · ${profile().speed.toFixed(2)}x`}
                </Text>
                <ConnectedSegmentPills options={[
                  { id: "dec", testID: "nix-voice-speed-dec", label: "−", accessibilityLabel: "Diminuir velocidade", active: false, onPress: () => applyPatch({ speed: profile().speed - 0.06 }) },
                  { id: "reset", testID: "nix-voice-speed-reset", label: "1.0x", accessibilityLabel: "Restaurar velocidade", active: false, onPress: () => applyPatch({ speed: 1.0 }) },
                  { id: "inc", testID: "nix-voice-speed-inc", label: "+", accessibilityLabel: "Aumentar velocidade", active: false, onPress: () => applyPatch({ speed: profile().speed + 0.06 }) },
                ]} />
              </View>
            </ConnectedCard>

            <ConnectedCard position="middle">
              <View style={{ gap: 10 }}>
                <Text style={{ fontSize: 16, fontWeight: "500", color: duo()?.text ?? "#f6f3ff" }}>
                  {`Tom · ${profile().pitch.toFixed(2)}`}
                </Text>
                <ConnectedSegmentPills options={[
                  { id: "dec", testID: "nix-voice-pitch-dec", label: "−", accessibilityLabel: "Diminuir tom", active: false, onPress: () => applyPatch({ pitch: profile().pitch - 0.06 }) },
                  { id: "reset", testID: "nix-voice-pitch-reset", label: "1.0", accessibilityLabel: "Restaurar tom", active: false, onPress: () => applyPatch({ pitch: 1.0 }) },
                  { id: "inc", testID: "nix-voice-pitch-inc", label: "+", accessibilityLabel: "Aumentar tom", active: false, onPress: () => applyPatch({ pitch: profile().pitch + 0.06 }) },
                ]} />
              </View>
            </ConnectedCard>

            <ConnectedCard position="middle">
              <View style={{ gap: 10 }}>
                <Text style={{ fontSize: 16, fontWeight: "500", color: duo()?.text ?? "#f6f3ff" }}>
                  {`Volume · ${Math.round(profile().volume * 100)}%`}
                </Text>
                <ConnectedSegmentPills options={[
                  { id: "dec", testID: "nix-voice-vol-dec", label: "−", accessibilityLabel: "Diminuir volume", active: false, onPress: () => applyPatch({ volume: profile().volume - 0.1 }) },
                  { id: "inc", testID: "nix-voice-vol-inc", label: "+", accessibilityLabel: "Aumentar volume", active: false, onPress: () => applyPatch({ volume: profile().volume + 0.1 }) },
                ]} />
              </View>
            </ConnectedCard>

            <ConnectedCard position="middle">
              <View style={{ gap: 10 }}>
                <Text style={{ fontSize: 16, fontWeight: "500", color: duo()?.text ?? "#f6f3ff" }}>
                  Modo de conversa
                </Text>
                <SelectField testID="nix-conv-mode" accessibilityLabel="Modo de conversa"
                  value={mode()}
                  items={CONVERSATION_MODE_CATALOG.map((item) => ({
                    value: item.id,
                    title: item.label,
                    disabled: !canActivateConversationMode(item.id, privacy()).allowed,
                  }))}
                  onChange={(id: NixConversationMode) => { setNixConversationMode(id); }}
                />
                <If when={!privacy().micAllowed || !privacy().continuousModeAuthorized}>
                  <Text style={{ fontSize: 14, color: duo()?.muted ?? "#bab2d2" }}>
                    {canActivateConversationMode("continuous", privacy()).reason}
                  </Text>
                </If>
              </View>
            </ConnectedCard>

            <ConnectedCard position="middle">
              <View style={{ gap: 10 }}>
                <Text style={{ fontSize: 16, fontWeight: "500", color: duo()?.text ?? "#f6f3ff" }}>
                  Motor de voz offline
                </Text>
                <ConnectedSegmentPills
                  options={OFFLINE_TTS_CATALOG.slice(0, 3).map((eng) => ({
                    id: eng.id,
                    testID: `nix-tts-engine-${eng.id}`,
                    label: eng.label,
                    active: profile().engine === eng.id,
                    onPress: () => selectEngine(eng.id),
                  }))}
                />
              </View>
            </ConnectedCard>

            <ConnectedCard position="bottom">
              <View style={{ gap: 10 }}>
                <Text style={{ fontSize: 16, fontWeight: "500", color: duo()?.text ?? "#f6f3ff" }}>
                  Qualidade de síntese
                </Text>
                <ConnectedSegmentPills
                  options={[
                    {
                      id: "economica",
                      testID: "nix-voice-quality-economica",
                      label: "Econômica",
                      active: profile().quality === "economica",
                      onPress: () => selectQuality("economica"),
                    },
                    {
                      id: "natural",
                      testID: "nix-voice-quality-natural",
                      label: "Natural",
                      active: profile().quality === "natural",
                      onPress: () => selectQuality("natural"),
                    },
                  ]}
                />
              </View>
            </ConnectedCard>
          </SettingsReveal>
        </If>
      </View>
    </View>
  );
}
