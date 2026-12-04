import { effect, Image, nativeComponent, platform, signal, Text, View } from "nsh";
import firebase from "../generated/firebase-config";
import { localized, t } from "../i18n";
import { cloudNixProfileWithSession, cloudPreferences, loadGoogleProfile, refreshGoogleSession, sanitizeGoogleDetail, signInWithGoogle, type FirebaseSession } from "../runtime/google-backup";
import type { createAppStore } from "../store";
import { ActionButton, LoadingIndicator, SwitchRow } from "./Controls";
import { ActionIcon } from "./HomeIcons";
import { SettingsCard } from "./SettingsControls";

export const GoogleCredential = nativeComponent<{ clientId: string }, { result: { token?: string; error?: string } }>(
  "nix.GoogleCredential", { props: ["clientId"], events: ["result"] },
);
export function NixGoogleAccountSettings(props: { store: ReturnType<typeof createAppStore> }) {
  const supported = platform.os === "android" && firebase !== null;
  const choosing = signal(false);
  const busy = signal(false);
  const status = signal("");
  const failure = signal(false);
  const imageFailed = signal(false);
  const store = props.store;
  const session = store.googleSession;

  const run = async (operation: () => Promise<void>) => {
    if (busy()) return;
    busy.set(true);
    status.set("");
    failure.set(false);
    try {
      await operation();
    } catch (error) {
      failure.set(true);
      status.set(sanitizeGoogleDetail(error instanceof Error ? error.message : String(error)));
    } finally {
      busy.set(false);
    }
  };
  const saveSession = (current: FirebaseSession) => {
    if (current.photoUrl !== session()?.photoUrl) imageFailed.set(false);
    store.setGoogleSession(current);
  };
  const syncProfile = (saveToCloud: boolean) => run(async () => {
    const current = session();
    if (!firebase || !current) return;
    const localProfile = store.nixProfile();
    if (saveToCloud && Object.keys(localProfile).length === 0) {
      status.set(localized("暂无可保存的本地资料。", "No local NIX profile to save yet.", "Ainda não há perfil local do NIX para salvar."));
      return;
    }
    try {
      const { profile: saved, session: refreshed } = await cloudNixProfileWithSession(
        firebase,
        current,
        saveToCloud ? localProfile : undefined,
      );
      if (session()?.uid !== current.uid) return;
      if (refreshed !== current) saveSession(refreshed);
      store.nixProfileSyncError.set("");
      if (saved) store.rememberNixProfile(saved);
      status.set(saveToCloud
        ? localized("个人资料已同步到 Google。", "NIX profile saved to Google.", "Perfil do NIX salvo na conta Google.")
        : saved
          ? localized("个人资料已恢复。", "NIX profile restored.", "Perfil do NIX restaurado.")
          : localized("没有云端资料。", "No cloud profile was found.", "Nenhum perfil foi encontrado na conta."));
    } catch (error) {
      const detail = sanitizeGoogleDetail(error instanceof Error ? error.message : String(error));
      store.nixProfileSyncError.set(detail);
      throw new Error(detail);
    }
  });
  const backup = (restore: boolean) => run(async () => {
    const current = session();
    if (!current || !firebase || !store.ready()) return;
    const refreshed = await refreshGoogleSession(firebase, current);
    if (refreshed !== current) saveSession(refreshed);
    if (!restore) {
      await cloudPreferences(firebase, refreshed, {
        schema: 1, language: store.languagePreference(), appearance: store.appearanceMode(),
        personality: store.nixPersonality(), motion: store.nixMotionEnabled(),
      });
      status.set(localized("备份已保存。", "Backup saved.", "Backup salvo."));
      return;
    }
    const saved = await cloudPreferences(firebase, refreshed);
    if (!saved) {
      status.set(localized("未找到备份。", "No backup found for this account.", "Esta conta ainda não tem backup."));
      return;
    }
    const applied = await Promise.all([
      store.setLanguagePreference(saved.language),
      store.setAppearance(saved.appearance),
      store.setNixPersonality(saved.personality),
      store.setNixMotionEnabled(saved.motion),
    ]);
    if (applied.includes(false)) {
      status.set(localized("部分设置未保存。", "Some settings could not be saved.", "Algumas preferências não puderam ser salvas."));
      return;
    }
    status.set(localized("已恢复设置。", "Settings restored.", "Preferências restauradas."));
  });
  let checkedUid: string | undefined;
  effect(() => {
    const previous = session();
    if (!firebase || !previous || previous.email !== undefined || checkedUid === previous.uid) return;
    const config = firebase;
    checkedUid = previous.uid;
    void run(async () => {
      const checked = await loadGoogleProfile(config, previous);
      if (session()?.uid === previous.uid) saveSession(checked);
    });
  });

  const signInLabel = () => localized("使用 Google 登录", "Sign in with Google", "Entrar com Google");
  const selectAccountLabel = () => localized("等待选择 Google 账号…", "Waiting for Google account selection…", "Aguardando a escolha da conta Google…");

  return (
    <SettingsCard icon="person" title={t("nixAccount")} description={
      localized("备份语言、主题、性格和动作设置。", "Back up your language, theme, personality and motion settings.", "Salve idioma, tema, personalidade e reações ao movimento.")
    }>
      <If when={supported} else={
        <Text class="text-muted-foreground text-xs">{localized(
          "当前版本未配置 Google 登录。", "Google sign-in is unavailable in this build.", "Login Google indisponível nesta versão.",
        )}</Text>
      }>
        <If when={session()} else={
          <View class="flex-row flex-wrap items-center gap-2">
            <ActionButton testID="nix-google-signin" kind="primary" label={signInLabel()}
              disabled={choosing() || busy()}
              onPress={() => { status.set(""); failure.set(false); choosing.set(true); }} />
            <If when={choosing()}>
              <ActionButton compact={true} label={localized("取消", "Cancel", "Cancelar")} onPress={() => choosing.set(false)} />
            </If>
          </View>
        }>
          <View testID="nix-google-profile" class="flex-row items-center gap-3 rounded-2xl border border-manager-line bg-manager-hover p-3">
            <View class="w-12 h-12 rounded-full bg-manager-selected items-center justify-center overflow-hidden">
              <If when={session()?.photoUrl && !imageFailed()} else={<ActionIcon name="person" size={24} tone="managerSelected" />}>
                <Image src={session()?.photoUrl ?? ""} class="w-12 h-12 rounded-full object-cover"
                  onError={() => imageFailed.set(true)} />
              </If>
            </View>
            <View class="flex-1 min-w-0 gap-0.5">
              <Text class="text-foreground text-base font-semibold">{session()?.name}</Text>
              <If when={session()?.email && session()?.email !== session()?.name}>
                <Text class="text-muted-foreground text-sm" style={{ numberOfLines: 1 }}>{session()?.email}</Text>
              </If>
            </View>
            <ActionIcon name="check" tone="verified" size={20} />
          </View>
          <View class="flex-row flex-wrap gap-2">
            <ActionButton compact={true} label={store.googleHomePhase() === "devices"
              ? `Google Home · ${store.googleHomeDevices().length}`
              : "Google Home"} disabled={busy()} onPress={() => store.openGoogleHome()} />
            <ActionButton compact={true} kind="primary" label={localized("保存备份", "Save backup", "Salvar backup")}
              disabled={busy() || !store.ready()} onPress={() => void backup(false)} />
            <ActionButton compact={true} label={localized("恢复备份", "Restore backup", "Restaurar backup")}
              disabled={busy() || !store.ready()} onPress={() => void backup(true)} />
            <If when={Object.keys(store.nixProfile()).length > 0}>
              <ActionButton testID="nix-google-save-profile" compact={true} label={localized("同步个人资料", "Sync NIX profile", "Salvar perfil no Google")}
                disabled={busy()} onPress={() => void syncProfile(true)} />
            </If>
            <ActionButton testID="nix-google-restore-profile" compact={true} label={localized("恢复个人资料", "Restore NIX profile", "Restaurar perfil do NIX")}
              disabled={busy()} onPress={() => void syncProfile(false)} />
            <ActionButton compact={true} label={localized("退出", "Sign out", "Sair")}
              disabled={busy()} onPress={() => void run(async () => {
                store.setGoogleSession(null);
              })} />
          </View>
        </If>
      </If>
      <If when={Object.keys(store.nixProfile()).length > 0}>
        <SwitchRow icon="sparkle" label={localized("在 Gemini 中使用喜好", "Use preferences in Gemini", "Usar preferências no Gemini")}
          checked={store.nixProfileUseInGemini()} disabled={busy()} onChange={enabled =>
            void run(async () => store.rememberNixProfile(store.nixProfile(), enabled))} />
      </If>
      <If when={choosing() && firebase}>
        <GoogleCredential clientId={firebase?.webClientId ?? ""} style={{ width: 1, height: 1, opacity: 0 }}
          onResult={(result) => {
            if (!choosing()) return;
            choosing.set(false);
            if (result.token && firebase) {
              const config = firebase;
              const token = result.token;
              void run(async () => {
                const signedIn = await signInWithGoogle(config, token);
                saveSession(signedIn);
                const localProfile = store.nixProfile();
                const hasLocal = Object.keys(localProfile).length > 0;
                try {
                  const { profile: synced, session: refreshed } = await cloudNixProfileWithSession(
                    config,
                    signedIn,
                    hasLocal ? localProfile : undefined,
                  );
                  if (session()?.uid !== signedIn.uid) return;
                  if (refreshed !== signedIn) saveSession(refreshed);
                  store.nixProfileSyncError.set("");
                  if (synced) store.rememberNixProfile({ ...localProfile, ...synced });
                  status.set(localized("Google 账号已连接。", "Google account connected.", "Conta Google conectada."));
                } catch (syncFailure) {
                  // Mantém a conta conectada e o perfil salvo no aparelho mesmo se o Firestore negar acesso.
                  const detail = sanitizeGoogleDetail(syncFailure instanceof Error ? syncFailure.message : String(syncFailure));
                  store.nixProfileSyncError.set(detail);
                  failure.set(true);
                  status.set(`${localized(
                    "账号已连接，但云端资料同步失败。",
                    "Account connected, but cloud profile sync failed.",
                    "Conta conectada. Perfil mantido neste aparelho, mas a sincronização falhou:",
                  )} ${detail}`);
                }
              });
            } else if (result.error !== "cancelled") {
              failure.set(true);
              const message = result.error === "timeout"
                ? localized("Google 账号选择未响应。", "Google account selection timed out.", "O seletor de contas Google demorou a responder. Tente de novo.")
                : localized("无法打开 Google 登录。", "Google account selection failed.", "Não foi possível entrar com Google.");
              status.set(`${message}${result.error && result.error !== "timeout" ? ` [stage=google.credential code=${sanitizeGoogleDetail(result.error)}]` : ""}`);
            }
          }} />
      </If>
      <If when={choosing() || busy()}>
        <LoadingIndicator inline={true} label={choosing() ? selectAccountLabel() : localized("请稍候…", "Contacting Google…", "Conectando ao Google…")} />
      </If>
      <If when={!busy() && (status() || store.nixProfileSyncError())}>
        <Text role={failure() || (!status() && Boolean(store.nixProfileSyncError())) ? "alert" : undefined}
          class={failure() || (!status() && Boolean(store.nixProfileSyncError())) ? "text-destructive text-sm" : "text-muted-foreground text-sm"}>
          {status() || `${localized("上次资料同步失败：", "Last profile sync failed: ", "Última sincronização do perfil falhou: ")}${store.nixProfileSyncError()}`}
        </Text>
      </If>
    </SettingsCard>
  );
}
