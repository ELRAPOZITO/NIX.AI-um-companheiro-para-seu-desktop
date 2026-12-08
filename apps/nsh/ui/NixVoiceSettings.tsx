import { effect, signal, Text, View } from "nsh";
import {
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
  nixAudioNotice,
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
import { ActionButton, SwitchRow } from "./Controls";
import { SettingsCard } from "./SettingsControls";

/**
 * Seção dedicada "Voz do NIX" nas Configurações (100% offline).
 *
 * - Permite experimentar motor, voz, velocidade, tom, volume e qualidade (Econômica vs Natural)
 *   em rascunho, ouvir uma amostra ao vivo e salvar permanentemente a identidade vocal do NIX.
 * - Totalmente independente dos níveis de inteligência Baixa, Média e Alta:
 *   alternar modelos de linguagem nunca altera a voz escolhida pelo usuário.
 * - Gerencia os 5 modos de conversação: Texto, Pressionar para falar, Palavra "NIX",
 *   Conversação contínua (quando autorizada) e Modo silencioso.
 */
export function NixVoiceSettings() {
  const saved = () => nixVoiceProfile();
  const draft = signal<NixVoiceProfile>({ ...nixVoiceProfile() });
  const previewStatus = signal<string | null>(null);
  const savedBanner = signal<string | null>(null);
  let lastSavedJson = JSON.stringify(nixVoiceProfile());

  effect(() => {
    const current = nixVoiceProfile();
    const serialized = JSON.stringify(current);
    if (serialized !== lastSavedJson) {
      lastSavedJson = serialized;
      draft.set({ ...current });
    }
  });

  const currentEngineSpec = () =>
    OFFLINE_TTS_CATALOG.find((item) => item.id === draft().engine) ?? OFFLINE_TTS_CATALOG[0];

  const hasUnsavedChanges = () => {
    const s = saved();
    const d = draft();
    return (
      s.engine !== d.engine ||
      s.voiceId !== d.voiceId ||
      s.speed !== d.speed ||
      s.pitch !== d.pitch ||
      s.volume !== d.volume ||
      s.quality !== d.quality ||
      s.speakResponsesAutomatically !== d.speakResponsesAutomatically
    );
  };

  const patchDraft = (patch: Partial<NixVoiceProfile>) => {
    savedBanner.set(null);
    draft.update((prev) => clampVoiceProfile(patch, prev));
  };

  const selectEngine = (engine: OfflineTtsEngineId) => {
    const spec = OFFLINE_TTS_CATALOG.find((item) => item.id === engine) ?? OFFLINE_TTS_CATALOG[0];
    patchDraft({ engine: spec.id, voiceId: spec.defaultVoiceId });
  };

  const selectQuality = (quality: NixVoiceQuality) => {
    patchDraft({ quality });
  };

  const playPreviewSample = () => {
    const d = draft();
    const spec = currentEngineSpec();
    const voiceLabel = spec.availableVoices.find((v) => v.id === d.voiceId)?.label ?? d.voiceId;
    previewStatus.set(`Reproduzindo amostra (${voiceLabel} · ${d.speed.toFixed(2)}x · tom ${d.pitch.toFixed(2)})…`);
    dispatchLocalAudioCommand({
      action: "previewVoice",
      text: VOICE_PREVIEW_SAMPLE_PTBR,
      engine: d.engine,
      voiceId: d.voiceId,
      speed: d.speed,
      pitch: d.pitch,
      volume: d.volume,
      quality: d.quality,
    });
  };

  const confirmAndSaveIdentity = () => {
    const d = draft();
    updateNixVoiceProfile(d);
    lastSavedJson = JSON.stringify(nixVoiceProfile());
    previewStatus.set(null);
    savedBanner.set("Identidade vocal do NIX salva permanentemente (independente dos níveis Baixa, Média e Alta).");
  };

  const selectConversationMode = (mode: NixConversationMode) => {
    const res = setNixConversationMode(mode);
    if (!res.ok && res.reason) {
      previewStatus.set(res.reason);
    } else {
      previewStatus.set(null);
    }
  };

  const audio = () => nixAudioStatus();
  const privacy = () => nixPrivacyControls();
  const mode = () => nixConversationMode();

  return (
    <View class="gap-3">
      <SettingsCard icon="sparkle" title="Identidade Vocal do NIX (100% Offline)">
        <Text class="text-xs text-muted-foreground">
          Escolha o motor de voz, experimente as vozes disponíveis com uma amostra ao vivo e salve sua identidade vocal permanente. Trocar o nível de inteligência (Baixa, Média ou Alta) nunca altera a voz escolhida.
        </Text>

        {/* 1. Seleção do motor de voz */}
        <View class="gap-1.5 pt-1">
          <Text class="text-xs font-bold text-foreground">Motor de síntese de voz</Text>
          <View class="flex-row flex-wrap gap-1.5">
            <Each of={OFFLINE_TTS_CATALOG} key={(e) => e.id}>{(engine) => (
              <ActionButton
                testID={`nix-voice-engine-${engine().id}`}
                compact={true}
                kind={draft().engine === engine().id ? "primary" : "quiet"}
                label={engine().label}
                onPress={() => selectEngine(engine().id)}
              />
            )}</Each>
          </View>
          <Text class="text-xs text-muted-foreground">
            {`${currentEngineSpec().recommendedRole} · Pico estimado: ~${currentEngineSpec().peakRamMb} MB RAM`}
          </Text>
        </View>

        {/* 2. Seleção de vozes do motor escolhido */}
        <View class="gap-1.5 pt-1">
          <Text class="text-xs font-bold text-foreground">Vozes disponíveis</Text>
          <View class="flex-row flex-wrap gap-1.5">
            <Each of={currentEngineSpec().availableVoices} key={(v) => v.id}>{(voice) => (
              <ActionButton
                testID={`nix-voice-select-${voice().id}`}
                compact={true}
                kind={draft().voiceId === voice().id ? "primary" : "quiet"}
                label={voice().label}
                onPress={() => patchDraft({ voiceId: voice().id })}
              />
            )}</Each>
          </View>
          <Text class="text-xs text-muted-foreground">
            {`Perfil selecionado: ${currentEngineSpec().availableVoices.find((v) => v.id === draft().voiceId)?.tone ?? "natural"}`}
          </Text>
        </View>

        {/* 3. Qualidade Econômica vs Natural */}
        <View class="gap-1.5 pt-1">
          <Text class="text-xs font-bold text-foreground">Qualidade e consumo</Text>
          <View class="flex-row flex-wrap gap-1.5">
            <ActionButton
              testID="nix-voice-quality-economica"
              compact={true}
              kind={draft().quality === "economica" ? "primary" : "quiet"}
              label="Econômica (menos CPU/bateria)"
              onPress={() => selectQuality("economica")}
            />
            <ActionButton
              testID="nix-voice-quality-natural"
              compact={true}
              kind={draft().quality === "natural" ? "primary" : "quiet"}
              label="Natural (máxima expressividade)"
              onPress={() => selectQuality("natural")}
            />
          </View>
        </View>

        {/* 4. Controles de Velocidade, Tom e Volume */}
        <View class="gap-2 pt-1">
          <View class="flex-row items-center justify-between gap-2">
            <Text class="text-xs font-semibold text-foreground">{`Velocidade: ${draft().speed.toFixed(2)}x`}</Text>
            <View class="flex-row gap-1.5">
              <ActionButton testID="nix-voice-speed-dec" compact={true} kind="quiet" label="−" onPress={() => patchDraft({ speed: draft().speed - 0.06 })} />
              <ActionButton testID="nix-voice-speed-reset" compact={true} kind="quiet" label="1.0x" onPress={() => patchDraft({ speed: 1.0 })} />
              <ActionButton testID="nix-voice-speed-inc" compact={true} kind="quiet" label="+" onPress={() => patchDraft({ speed: draft().speed + 0.06 })} />
            </View>
          </View>

          <View class="flex-row items-center justify-between gap-2">
            <Text class="text-xs font-semibold text-foreground">{`Tom / Entonação: ${draft().pitch.toFixed(2)}`}</Text>
            <View class="flex-row gap-1.5">
              <ActionButton testID="nix-voice-pitch-dec" compact={true} kind="quiet" label="−" onPress={() => patchDraft({ pitch: draft().pitch - 0.06 })} />
              <ActionButton testID="nix-voice-pitch-reset" compact={true} kind="quiet" label="1.0" onPress={() => patchDraft({ pitch: 1.0 })} />
              <ActionButton testID="nix-voice-pitch-inc" compact={true} kind="quiet" label="+" onPress={() => patchDraft({ pitch: draft().pitch + 0.06 })} />
            </View>
          </View>

          <View class="flex-row items-center justify-between gap-2">
            <Text class="text-xs font-semibold text-foreground">{`Volume da voz: ${Math.round(draft().volume * 100)}%`}</Text>
            <View class="flex-row gap-1.5">
              <ActionButton testID="nix-voice-vol-dec" compact={true} kind="quiet" label="−" onPress={() => patchDraft({ volume: draft().volume - 0.1 })} />
              <ActionButton testID="nix-voice-vol-inc" compact={true} kind="quiet" label="+" onPress={() => patchDraft({ volume: draft().volume + 0.1 })} />
            </View>
          </View>
        </View>

        <SwitchRow
          variant="flat"
          testID="nix-voice-speak-text-replies"
          label="Falar respostas automaticamente no modo Texto"
          description="Lê cada frase em streaming enquanto o modelo local ainda está gerando (sem ler código ou Markdown)."
          checked={draft().speakResponsesAutomatically}
          onChange={(checked) => patchDraft({ speakResponsesAutomatically: checked })}
        />

        {/* 5. Ouvir amostra e Salvar permanentemente */}
        <View class="flex-row flex-wrap gap-2 pt-1">
          <ActionButton
            testID="nix-voice-preview-sample"
            compact={true}
            kind="quiet"
            label={audio().speaking ? "Parar amostra" : "Ouvir amostra"}
            onPress={() => {
              if (audio().speaking) {
                dispatchLocalAudioCommand({ action: "stopSpeaking" });
                previewStatus.set("Amostra interrompida.");
              } else {
                playPreviewSample();
              }
            }}
          />
          <ActionButton
            testID="nix-voice-save-identity"
            compact={true}
            kind="primary"
            disabled={!hasUnsavedChanges()}
            label={hasUnsavedChanges() ? "Salvar identidade vocal" : "Identidade salva"}
            onPress={confirmAndSaveIdentity}
          />
        </View>

        <If when={Boolean(previewStatus())}>
          <Text class="text-xs text-muted-foreground">{previewStatus()}</Text>
        </If>
        <If when={Boolean(savedBanner())}>
          <Text testID="nix-voice-saved-banner" class="text-xs font-semibold text-foreground">{savedBanner()}</Text>
        </If>
        <If when={Boolean(audio().ttsFallbackReason)}>
          <Text class="text-xs text-muted-foreground">{`Nota do motor: ${audio().ttsFallbackReason}`}</Text>
        </If>
      </SettingsCard>

      <SettingsCard icon="sparkle" title="Modos de Conversação & Privacidade">
        <Text class="text-xs text-muted-foreground">
          Escolha como conversar com o NIX. Em qualquer modo falado você pode interromper o NIX naturalmente (barge-in) e continuar a conversa sem perder o contexto.
        </Text>

        <View class="flex-row flex-wrap gap-1.5 pt-1">
          <Each of={CONVERSATION_MODE_CATALOG} key={(m) => m.id}>{(item) => (
            <ActionButton
              testID={`nix-conv-mode-${item().id}`}
              compact={true}
              kind={mode() === item().id ? "primary" : "quiet"}
              label={item().label}
              onPress={() => selectConversationMode(item().id)}
            />
          )}</Each>
        </View>
        <Text class="text-xs text-muted-foreground">
          {CONVERSATION_MODE_CATALOG.find((m) => m.id === mode())?.description ?? ""}
        </Text>

        <SwitchRow
          variant="flat"
          testID="nix-voice-privacy-mic"
          label="Autorizar microfone (100% offline)"
          description="Desligado por padrão. Quando desativado, o AudioRecord é encerrado fisicamente."
          checked={privacy().micAllowed}
          onChange={(checked) => setNixPrivacyControls({ micAllowed: checked })}
        />
        <SwitchRow
          variant="flat"
          testID="nix-voice-privacy-continuous"
          label="Autorizar conversação contínua (mãos-livres)"
          description="Exige autorização explícita. Usa AEC de hardware + proteção anti-eco em 5 camadas."
          checked={privacy().continuousModeAuthorized}
          onChange={(checked) => setNixPrivacyControls({ continuousModeAuthorized: checked })}
        />
        <SwitchRow
          variant="flat"
          testID="nix-voice-bargein"
          label="Interrupção natural durante a fala (barge-in)"
          description="Permite interromper o NIX falando ou tocando na tela sem perder o histórico da conversa."
          checked={nixHearingConfig().bargeInEnabled}
          onChange={(checked) => updateNixHearingConfig({ bargeInEnabled: checked })}
        />

        <View class="flex-row flex-wrap items-center justify-between gap-2 pt-1">
          <Text class="text-xs text-muted-foreground">
            {`JNI Sherpa: ${audio().jniLoaded ? (audio().jniAbiVersion ?? "carregado") : "aguardando dispositivo"} · Pacotes voz: ${audio().installedVoiceModels.length} · Audição: ${audio().installedHearingModels.length}`}
          </Text>
          <ActionButton
            testID="nix-voice-unload-aux"
            compact={true}
            kind="quiet"
            label="Liberar modelos auxiliares da RAM"
            onPress={() => {
              dispatchLocalAudioCommand({ action: "unloadAuxiliary" });
              nixAudioNotice.set("Modelos auxiliares de áudio descarregados da RAM (LLM na NPU preservado).");
            }}
          />
        </View>
      </SettingsCard>
    </View>
  );
}
