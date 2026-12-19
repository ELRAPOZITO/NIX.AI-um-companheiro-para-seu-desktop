import { effect, signal, Text, View } from "nsh";
import type { createAppStore } from "../store";
import {
  ONLINE_LIVE_PROVIDERS,
  type NixLocalLlmPreference,
  type NixOnlineLiveProviderId,
} from "../nix-live-config";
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
  nixLiveConfig,
  nixPrivacyControls,
  nixVoiceProfile,
  setNixConversationMode,
  setNixPrivacyControls,
  updateNixHearingConfig,
  updateNixLiveConfig,
  updateNixVoiceProfile,
} from "../nix-local-ai-state";
import { ActionButton, SwitchRow, TextField } from "./Controls";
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
export function NixVoiceSettings(props: { store?: ReturnType<typeof createAppStore> } = {}) {
  const saved = () => nixVoiceProfile();
  const draft = signal<NixVoiceProfile>({ ...nixVoiceProfile() });
  const previewStatus = signal<string | null>(null);
  const savedBanner = signal<string | null>(null);
  const onlineKeyDraft = signal("");
  const onlineModelDraft = signal(nixLiveConfig().online.modelId);
  const onlineCredStatus = signal<string | null>(null);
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
  const liveCfg = () => nixLiveConfig();
  const onlineProviderSpec = () =>
    ONLINE_LIVE_PROVIDERS.find((p) => p.id === liveCfg().online.providerId) ?? ONLINE_LIVE_PROVIDERS[0];

  const selectOnlineProvider = (providerId: NixOnlineLiveProviderId) => {
    const spec = ONLINE_LIVE_PROVIDERS.find((p) => p.id === providerId) ?? ONLINE_LIVE_PROVIDERS[0];
    onlineModelDraft.set(spec.defaultModelId);
    updateNixLiveConfig({
      online: { ...liveCfg().online, providerId, modelId: spec.defaultModelId },
    });
    props.store?.selectVoiceProvider(providerId, false, spec.defaultModelId);
    onlineCredStatus.set(null);
  };

  const selectOnlineModel = (modelId: string) => {
    const clean = modelId.trim();
    if (!clean) return;
    onlineModelDraft.set(clean);
    updateNixLiveConfig({
      online: { ...liveCfg().online, modelId: clean },
    });
    props.store?.selectVoiceProvider(liveCfg().online.providerId, false, clean);
  };

  const saveOnlineCredentialSecurely = () => {
    const key = onlineKeyDraft().trim();
    if (!key) {
      onlineCredStatus.set("Informe uma chave de API válida para salvar no Vault seguro.");
      return;
    }
    try {
      props.store?.selectVoiceProvider(liveCfg().online.providerId, false, liveCfg().online.modelId);
      props.store?.configureVoice(key);
      onlineKeyDraft.set("");
      onlineCredStatus.set("Credencial salva com criptografia no Vault nativo do Android.");
    } catch (err) {
      onlineCredStatus.set(err instanceof Error ? err.message : "Falha ao salvar credencial.");
    }
  };

  const selectLocalLlmPref = (pref: NixLocalLlmPreference) => {
    updateNixLiveConfig({ local: { ...liveCfg().local, llmPreference: pref } });
  };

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
                menuIcon="microphone" radio={true} testID={`nix-voice-engine-${engine().id}`}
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
                menuIcon="message" radio={true} testID={`nix-voice-select-${voice().id}`}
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
              menuIcon="sliders" radio={true} testID="nix-voice-quality-economica"
              compact={true}
              kind={draft().quality === "economica" ? "primary" : "quiet"}
              label="Econômica (menos CPU/bateria)"
              onPress={() => selectQuality("economica")}
            />
            <ActionButton
              menuIcon="sliders" radio={true} testID="nix-voice-quality-natural"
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

      <SettingsCard icon="sparkle" title="NIX Live — IA Local (Offline) e IA Online (Realtime)">
        <Text class="text-xs text-muted-foreground">
          Experiência de voz contínua sem precisar pressionar o microfone a cada mensagem. O NIX nunca alterna automaticamente para a nuvem sem sua autorização explícita.
        </Text>

        {/* Escolha principal: IA Local vs IA Online */}
        <View class="flex-row flex-wrap gap-1.5 pt-1">
          <ActionButton
            testID="nix-live-settings-mode-local"
            compact={true}
            kind={liveCfg().mode === "local" ? "primary" : "quiet"}
            label="IA Local (100% Offline · S23 NPU)"
            onPress={() => updateNixLiveConfig({ mode: "local" })}
          />
          <ActionButton
            testID="nix-live-settings-mode-online"
            compact={true}
            kind={liveCfg().mode === "online" ? "primary" : "quiet"}
            label="IA Online (Gemini Live / OpenAI Realtime)"
            onPress={() => updateNixLiveConfig({ mode: "online" })}
          />
        </View>

        {/* Pilha IA Local */}
        <If when={liveCfg().mode === "local"}>
          <View class="gap-1.5 pt-1">
            <Text class="text-xs font-bold text-foreground">Pilha IA Local (100% Offline)</Text>
            <Text class="text-xs text-muted-foreground">
              {`STT: Whisper INT8 (JNI) · Acelerador: NPU Hexagon HTP0 (--no-host) · TTS: ${saved().engine === "kokoro-82m-ptbr" ? "Kokoro-82M INT8" : saved().engine === "piper-vits-ptbr" ? "Piper PT-BR" : "Android Offline"}`}
            </Text>
            <View class="flex-row flex-wrap gap-1.5">
              <ActionButton
                testID="nix-live-local-llm-active"
                compact={true}
                kind={liveCfg().local.llmPreference === "active" ? "primary" : "quiet"}
                label="LLM: Seguir Nível do NIX"
                onPress={() => selectLocalLlmPref("active")}
              />
              <ActionButton
                testID="nix-live-local-llm-qwen3"
                compact={true}
                kind={liveCfg().local.llmPreference === "qwen3" ? "primary" : "quiet"}
                label="LLM: Qwen3 (HTP0)"
                onPress={() => selectLocalLlmPref("qwen3")}
              />
              <ActionButton
                testID="nix-live-local-llm-gemma4"
                compact={true}
                kind={liveCfg().local.llmPreference === "gemma4" ? "primary" : "quiet"}
                label="LLM: Gemma 4 E4B (HTP0)"
                onPress={() => selectLocalLlmPref("gemma4")}
              />
            </View>
            <Text class="text-xs text-muted-foreground">
              Zero internet · Memórias, personalidade e visão sob demanda permanecem 100% no aparelho.
            </Text>
          </View>
        </If>

        {/* Pilha IA Online */}
        <If when={liveCfg().mode === "online"}>
          <View class="gap-2 pt-1">
            <SwitchRow
              variant="flat"
              testID="nix-live-online-authorize"
              label="Autorizar processamento de voz Online"
              description="Obrigatório para ativar Gemini Live ou OpenAI Realtime. Nunca é ligado automaticamente."
              checked={liveCfg().online.onlineAuthorized}
              onChange={(checked) =>
                updateNixLiveConfig({ online: { ...liveCfg().online, onlineAuthorized: checked } })
              }
            />

            <View class="flex-row flex-wrap gap-1.5">
              <Each of={ONLINE_LIVE_PROVIDERS} key={(p) => p.id}>{(prov) => (
                <ActionButton
                  testID={`nix-live-online-provider-${prov().id}`}
                  compact={true}
                  kind={liveCfg().online.providerId === prov().id ? "primary" : "quiet"}
                  label={prov().label}
                  onPress={() => selectOnlineProvider(prov().id)}
                />
              )}</Each>
            </View>

            <Text class="text-xs text-muted-foreground">
              {`${onlineProviderSpec().protocolLabel} · ${onlineProviderSpec().audioFormatSummary}`}
            </Text>
            <Text class="text-xs text-muted-foreground">
              {`Custos oficiais de referência: ${onlineProviderSpec().pricingSummaryPtBr}`}
            </Text>

            <View class="flex-row flex-wrap gap-1.5">
              <Each of={onlineProviderSpec().models} key={(m) => m.id}>{(model) => (
                <ActionButton
                  testID={`nix-live-online-model-${model().id}`}
                  compact={true}
                  kind={liveCfg().online.modelId === model().id ? "primary" : "quiet"}
                  label={model().label}
                  onPress={() => selectOnlineModel(model().id)}
                />
              )}</Each>
            </View>

            <TextField
              testID="nix-live-online-model-input"
              compact={true}
              maxLength={80}
              label="Modelo configurável"
              placeholder={onlineProviderSpec().defaultModelId}
              value={onlineModelDraft()}
              onChange={(v) => onlineModelDraft.set(v)}
            />
            <View class="flex-row flex-wrap gap-1.5">
              <ActionButton
                testID="nix-live-online-model-apply"
                compact={true}
                kind="quiet"
                label="Aplicar modelo"
                onPress={() => selectOnlineModel(onlineModelDraft())}
              />
            </View>

            <TextField
              testID="nix-live-online-key-input"
              compact={true}
              maxLength={220}
              masked={true}
              label={`API Key segura (${onlineProviderSpec().label} · Vault Android)`}
              placeholder={props.store?.isVoiceProviderConfigured(liveCfg().online.providerId)
                ? `Salva no Vault (${props.store?.voiceKeyHint() || "ativa"}) — digite para substituir`
                : "Cole a chave de API (armazenamento criptografado)"}
              value={onlineKeyDraft()}
              onChange={(v) => onlineKeyDraft.set(v)}
            />
            <View class="flex-row flex-wrap gap-1.5">
              <ActionButton
                testID="nix-live-online-key-save"
                compact={true}
                kind="primary"
                label="Salvar chave no Vault"
                onPress={saveOnlineCredentialSecurely}
              />
              <If when={Boolean(props.store?.isVoiceProviderConfigured(liveCfg().online.providerId))}>
                <ActionButton
                  testID="nix-live-online-key-clear"
                  compact={true}
                  kind="danger"
                  label="Remover chave"
                  onPress={() => {
                    props.store?.selectVoiceProvider(liveCfg().online.providerId, false, liveCfg().online.modelId);
                    props.store?.clearVoiceCredentials();
                    onlineCredStatus.set("Credencial removida do Vault seguro.");
                  }}
                />
              </If>
            </View>

            <If when={Boolean(onlineCredStatus())}>
              <Text class="text-xs text-muted-foreground">{onlineCredStatus()}</Text>
            </If>

            <SwitchRow
              variant="flat"
              testID="nix-live-cloud-memories"
              label="Permitir memórias contextuais selecionadas na nuvem"
              description="Desligado por padrão. Quando desligado, memórias pessoais nunca são enviadas à nuvem."
              checked={liveCfg().sendPersonalMemoriesToCloud}
              onChange={(checked) => updateNixLiveConfig({ sendPersonalMemoriesToCloud: checked })}
            />
          </View>
        </If>

        <SwitchRow
          variant="flat"
          testID="nix-live-autocollapse"
          label="Recolher menu automaticamente ao iniciar Live"
          description="Mantém o rosto e as expressões do NIX como protagonistas durante a conversa por voz."
          checked={liveCfg().autoCollapseMenuOnStart}
          onChange={(checked) => updateNixLiveConfig({ autoCollapseMenuOnStart: checked })}
        />
      </SettingsCard>
    </View>
  );
}
