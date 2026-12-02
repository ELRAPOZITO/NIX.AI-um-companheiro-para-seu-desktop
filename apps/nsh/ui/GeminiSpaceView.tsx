import { openUrl, Scroll, signal, Text, View } from "nsh";
import { t, translateMessage } from "../i18n";
import type { createAppStore } from "../store";
import { ActionButton, TextField } from "./Controls";
import { SettingsCard } from "./SettingsControls";

const apiKeyUrl = "https://aistudio.google.com/apikey";

export function GeminiSpaceView(props: { store: ReturnType<typeof createAppStore> }) {
  const draft = signal("");
  const saving = signal(false);
  const error = signal("");
  const channel = () => props.store.llm().brands.find((brand) => brand.brandId === "google")?.channels[0];
  const hasKey = () => channel()?.hasApiKey ?? false;
  const active = () => props.store.llm().active?.providerId === "google";
  const canSave = () => !saving() && (Boolean(draft().trim()) || (hasKey() && !active()));
  const problem = () => error() || channel()?.modelsError || "";

  async function save() {
    if (!canSave()) return;
    saving.set(true);
    error.set("");
    try {
      await props.store.saveProviderApiKey({ providerId: "google", apiKey: draft() });
      draft.set("");
    } catch (cause) {
      error.set(cause instanceof Error ? cause.message : t("couldNotSaveSettings"));
    } finally {
      saving.set(false);
    }
  }

  async function getKey() {
    error.set("");
    try {
      const { opened } = await openUrl(apiKeyUrl);
      if (!opened) error.set(t("linkNoHandler"));
    } catch {
      error.set(t("linkNoHandler"));
    }
  }

  return (
    <Scroll class="flex-1" contentClass="gap-4 pb-6">
      <View class="w-full max-w-xl">
        <SettingsCard icon="sparkle" title="Google Gemini" description={t("geminiDescription")}>
          <TextField
            compact={true}
            masked={true}
            testID="gemini-api-key"
            label={t("geminiKeyLabel")}
            value={draft()}
            placeholder={t(hasKey() ? "geminiKeySaved" : "geminiKeyPlaceholder")}
            onChange={(value) => { draft.set(value); error.set(""); }}
            onSubmit={() => void save()}
          />
          <If when={active()}>
            <View class="flex-row items-center gap-2">
              <View class="w-2 h-2 rounded-full bg-verified" />
              <Text class="text-foreground text-xs">{t("geminiActive", { model: props.store.llm().active?.modelId })}</Text>
            </View>
          </If>
          <If when={Boolean(problem())}>
            <Text role="alert" class="text-destructive text-xs">{translateMessage(problem())}</Text>
          </If>
          <View class="flex-row flex-wrap gap-2">
            <ActionButton compact={true} kind="primary" testID="gemini-save"
              label={t(saving() ? "saving" : !draft().trim() && hasKey() && !active() ? "geminiActivate" : "geminiSave")}
              disabled={!canSave()} onPress={() => void save()} />
            <ActionButton compact={true} label={t("geminiGetKey")} onPress={() => void getKey()} />
            <If when={hasKey()}>
              <ActionButton compact={true} label="Gemini Live" onPress={() => {
                props.store.selectVoiceProvider("google");
                props.store.openSpace("voice");
              }} />
            </If>
            <If when={hasKey()}>
              <ActionButton compact={true} kind="danger" label={t("voiceClearKey")} disabled={saving()} onPress={() => {
                draft.set("");
                error.set("");
                void props.store.removeProviderCredential("google");
              }} />
            </If>
          </View>
        </SettingsCard>
      </View>
    </Scroll>
  );
}
