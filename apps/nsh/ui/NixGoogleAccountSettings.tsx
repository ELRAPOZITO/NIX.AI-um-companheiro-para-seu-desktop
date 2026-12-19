import { effect, Image, nativeComponent, platform, signal, Text, View } from "nsh";
import firebase from "../generated/firebase-config";
import release from "../generated/nix-release";
import { localized, t } from "../i18n";
import {
  classifyGoogleAuthError,
  evaluateGoogleAuthDiagnostics,
  isSessionExpiredOrRevokedError,
  type GoogleAuthErrorCode,
  type GoogleAuthPreflightProbe,
} from "../nix-google-auth";
import {
  cloudNixProfileWithSession,
  cloudPreferences,
  googlePhotoUrl,
  loadGoogleProfile,
  refreshGoogleSession,
  sanitizeGoogleDetail,
  signInWithGoogle,
  type FirebaseSession,
} from "../runtime/google-backup";
import type { createAppStore } from "../store";
import { ActionButton, LoadingIndicator, SwitchRow } from "./Controls";
import { ActionIcon } from "./HomeIcons";
import { SettingsCard } from "./SettingsControls";
import { duoThemeContext, type DuoPalette } from "./duo-theme";

export interface GoogleCredentialResult {
  token?: string;
  displayName?: string;
  email?: string;
  photoUrl?: string;
  error?: string;
  detail?: string;
  cleared?: boolean;
}

export const GoogleCredential = nativeComponent<
  { clientId?: string; action?: "signin" | "clear" | "probe" },
  { result: GoogleCredentialResult; probe: GoogleAuthPreflightProbe }
>("nix.GoogleCredential", { props: ["clientId", "action"], events: ["result", "probe"] });

export function NixGoogleAccountSettings(props: {
  store: ReturnType<typeof createAppStore>;
  duoTheme?: DuoPalette;
}) {
  const isAndroid = platform.os === "android";
  const duo = () => props.duoTheme ?? duoThemeContext();
  const firebaseReady = isAndroid && Boolean(firebase?.projectId && firebase?.apiKey && firebase?.webClientId);
  const choosing = signal(false);
  const clearingFor = signal<"none" | "signout" | "switch">("none");
  const busy = signal(false);
  const status = signal("");
  const failure = signal(false);
  const imageFailed = signal(false);
  const showDiagnostics = signal(false);
  const probe = signal<GoogleAuthPreflightProbe | null>(null);
  const lastErrorCode = signal<GoogleAuthErrorCode | null>(null);
  const lastTechnicalDetail = signal<string | null>(null);
  const store = props.store;
  const session = store.googleSession;

  const pickLocalizedError = (
    rawCode?: string | null,
    rawDetail?: string | null,
  ) => {
    const classified = classifyGoogleAuthError(rawCode, rawDetail, {
      firebaseConfig: firebase,
      probe: probe(),
    });
    if (!classified.isCancellation) {
      lastErrorCode.set(classified.code);
      lastTechnicalDetail.set(classified.technicalHint);
    }
    return {
      classified,
      message: localized(
        classified.userMessageZh,
        classified.userMessageEn,
        classified.userMessagePt,
      ),
    };
  };

  const run = async (operation: () => Promise<void>) => {
    if (busy()) return;
    busy.set(true);
    status.set("");
    failure.set(false);
    try {
      await operation();
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      if (isSessionExpiredOrRevokedError(raw)) {
        store.setGoogleSession(null);
        store.googleSessionExpired.set(true);
      }
      const { classified, message } = pickLocalizedError(raw, raw);
      failure.set(!classified.isCancellation);
      status.set(message);
    } finally {
      busy.set(false);
    }
  };

  const saveSession = (current: FirebaseSession) => {
    if (current.photoUrl !== session()?.photoUrl) imageFailed.set(false);
    store.setGoogleSession(current);
  };

  const startSignIn = () => {
    status.set("");
    failure.set(false);
    if (!firebaseReady) {
      const { message } = pickLocalizedError("missing_config", "firebase_config_null");
      failure.set(true);
      status.set(message);
      return;
    }
    choosing.set(true);
  };

  const beginSignOut = () => {
    if (busy() || choosing()) return;
    status.set("");
    failure.set(false);
    if (isAndroid) {
      clearingFor.set("signout");
    } else {
      store.setGoogleSession(null);
      status.set(localized(
        "已退出 Google 账号，本地数据已保留。",
        "Signed out of Google. Your local data, models, and memories were preserved.",
        "Conta Google desconectada. Seus dados locais, modelos e memórias foram preservados.",
      ));
    }
  };

  const beginSwitchAccount = () => {
    if (busy() || choosing()) return;
    status.set("");
    failure.set(false);
    if (!firebaseReady) {
      startSignIn();
      return;
    }
    clearingFor.set("switch");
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
        ? localized("个人资料已手动同步到 Google。", "NIX profile manually saved to Google.", "Perfil do NIX salvo manualmente na conta Google.")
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
      status.set(localized("备份已手动保存。", "Backup manually saved.", "Backup salvo manualmente."));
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

  const diag = () =>
    evaluateGoogleAuthDiagnostics(firebase, probe(), {
      isAndroid,
      fallbackPackageName: release.id,
      lastErrorCode: lastErrorCode(),
      lastTechnicalDetail: lastTechnicalDetail(),
    });

  const signInLabel = () => localized("使用 Google 登录", "Sign in with Google", "Entrar com o Google");
  const selectAccountLabel = () => localized("等待选择 Google 账号…", "Waiting for Google account selection…", "Aguardando a escolha da conta Google…");

  const accountBadge = () =>
    session()
      ? localized("已连接", "Connected", "Conectado")
      : store.googleSessionExpired()
        ? localized("会话已过期", "Session expired", "Sessão expirada")
        : localized("本地模式", "Local mode", "Modo local");
  const accountBadgeTone = (): "neutral" | "ok" | "warn" =>
    session() ? "ok" : store.googleSessionExpired() ? "warn" : "neutral";
  const accountInitials = () => {
    const raw = (session()?.name || session()?.email || "G").trim();
    return raw.split(/\s+/).slice(0, 2).map((p) => Array.from(p)[0] ?? "").join("").toUpperCase() || "G";
  };

  return (
    <View class="gap-3.5">
    <SettingsCard
      icon="person"
      title={t("nixAccount")}
      badge={duo() ? accountBadge() : undefined}
      badgeTone={accountBadgeTone()}
      description={localized(
        "可选 Google 登录。所有本地 AI、语音、视觉与记忆功能无需登录即可离线使用。",
        "Optional Google sign-in. All local AI, voice, vision, and memory features work offline without an account.",
        "Login com Google opcional. IA local, voz, audição, visão, memórias e histórico funcionam offline sem conta.",
      )}
    >
      {/* Read-only preflight diagnostic probe on Android */}
      <If when={isAndroid}>
        <GoogleCredential
          action="probe"
          style={{ width: 1, height: 1, opacity: 0 }}
          onProbe={(info) => probe.set(info)}
        />
      </If>

      {/* Connection State Header (desktop / non-Duo) */}
      <If when={!duo()}>
        <View class="flex-row flex-wrap items-center justify-between gap-2 rounded-xl border border-manager-line px-3 py-2">
          <Text class="text-xs font-semibold text-foreground">
            {session()
              ? localized("状态：已连接 Google", "Status: Connected with Google", "Estado: Conectado com Google")
              : store.googleSessionExpired()
                ? localized("状态：会话已过期（本地模式正常）", "Status: Session expired (local mode active)", "Estado: Sessão expirada (modo local ativo)")
                : localized("状态：本地模式（未登录）", "Status: Local mode (no account)", "Estado: Modo local (sem conta)")}
          </Text>
          <Text class="text-[11px] text-muted-foreground">
            {release.editionName}
          </Text>
        </View>
      </If>

      {/* Offline feature chips + installed edition pill (Duo visual language) */}
      <If when={duo()}>
        {(p) => (
          <View class="gap-2">
            <View class="flex-row gap-2">
              <View class="flex-1 flex-row items-center gap-2 rounded-xl px-3 py-2.5" style={{ backgroundColor: "rgba(255,255,255,0.05)" }}>
                <ActionIcon name="display" size={16} color={p().accent} />
                <Text class="text-xs font-medium" style={{ color: p().text }}>IA local</Text>
              </View>
              <View class="flex-1 flex-row items-center gap-2 rounded-xl px-3 py-2.5" style={{ backgroundColor: "rgba(255,255,255,0.05)" }}>
                <ActionIcon name="microphone" size={16} color={p().accent} />
                <Text class="text-xs font-medium" style={{ color: p().text }}>Voz e audição</Text>
              </View>
            </View>
            <View class="flex-row gap-2">
              <View class="flex-1 flex-row items-center gap-2 rounded-xl px-3 py-2.5" style={{ backgroundColor: "rgba(255,255,255,0.05)" }}>
                <ActionIcon name="eye" size={16} color={p().accent} />
                <Text class="text-xs font-medium" style={{ color: p().text }}>Visão</Text>
              </View>
              <View class="flex-1 flex-row items-center gap-2 rounded-xl px-3 py-2.5" style={{ backgroundColor: "rgba(255,255,255,0.05)" }}>
                <ActionIcon name="sparkle" size={16} color={p().accent} />
                <Text class="text-xs font-medium" style={{ color: p().text }}>Memórias</Text>
              </View>
            </View>
            <View
              class="flex-row items-center justify-between rounded-2xl border px-3.5 py-2.5"
              style={{ backgroundColor: p().surfaceInset, borderColor: p().border }}
            >
              <Text class="text-xs font-bold" style={{ color: p().text }}>Edição instalada</Text>
              <View
                class="px-2.5 py-0.5 rounded-full border"
                style={{ backgroundColor: p().surface, borderColor: p().border }}
              >
                <Text class="text-[11px] font-semibold" style={{ color: p().muted }}>
                  {release.editionName || "NIX & Amber"}
                </Text>
              </View>
            </View>
          </View>
        )}
      </If>

      {/* Expired session helper notice */}
      <If when={!session() && store.googleSessionExpired()}>
        <Text class="text-xs text-muted-foreground" style={duo() ? { color: duo()!.muted } : undefined}>
          {localized(
            "您的 Google 会话已过期或被撤销。本地数据完好无损，如需重新连接请点击登录。",
            "Your previous Google session expired or was revoked. All local data is intact; sign in again if you want to reconnect.",
            "Sua sessão Google anterior expirou ou foi revogada. Todos os seus dados locais estão intactos; entre novamente se desejar reconectar.",
          )}
        </Text>
      </If>

      {/* Main Account View */}
      <If when={session()} else={
        <View class="gap-2.5">
          <View class={duo() ? "gap-2.5" : "flex-row flex-wrap items-center gap-2"}>
            <ActionButton
              testID="nix-google-signin"
              kind="primary"
              fullWidth={Boolean(duo())}
              label={signInLabel()}
              disabled={choosing() || busy() || clearingFor() !== "none"}
              onPress={() => startSignIn()}
            />
            <ActionButton
              testID="nix-google-continue-without"
              compact={!duo()}
              fullWidth={Boolean(duo())}
              label={localized("不使用账号继续", "Continue without account", "Continuar sem conta")}
              disabled={busy()}
              onPress={() => {
                choosing.set(false);
                failure.set(false);
                store.googleSessionExpired.set(false);
                status.set(localized(
                  "已保持本地模式。无需 Google 账号即可使用全部离线功能。",
                  "Continuing in local mode. All offline AI, voice, vision, and memory features remain available without signing in.",
                  "Continuando sem conta. Todos os recursos locais (IA offline, voz, visão, memórias e histórico) permanecem disponíveis.",
                ));
              }}
            />
            <If when={choosing()}>
              <ActionButton
                compact={true}
                fullWidth={Boolean(duo())}
                label={localized("取消", "Cancel", "Cancelar")}
                onPress={() => choosing.set(false)}
              />
            </If>
          </View>
          <Text class="text-[11px] text-muted-foreground" style={duo() ? { color: duo()!.muted, lineHeight: 16 } : undefined}>
            {localized(
              "仅请求基本身份信息（姓名、邮箱、头像）。登录不会自动上传聊天或记忆，也不包含免费 Gemini API 额度。",
              "Requests basic identity only (name, email, avatar). Signing in never enables automatic cloud sync and does not grant free Gemini API access.",
              "Solicita apenas identificação básica (nome, e-mail e foto). Entrar não ativa sincronização automática de conversas/memórias e não concede acesso gratuito à API do Gemini.",
            )}
          </Text>
        </View>
      }>
        <View class="gap-2.5">
          <View
            testID="nix-google-profile"
            class="flex-row items-center gap-3 rounded-2xl border border-manager-line bg-manager-hover p-3"
            style={duo() ? { backgroundColor: duo()!.okBg, borderColor: duo()!.okBorder } : undefined}
          >
            <View
              class="w-12 h-12 rounded-full bg-manager-selected items-center justify-center overflow-hidden"
              style={duo() ? { backgroundColor: duo()!.accent } : undefined}
            >
              <If when={session()?.photoUrl && !imageFailed()} else={
                duo()
                  ? <Text class="text-base font-bold" style={{ color: duo()!.accentText }}>{accountInitials()}</Text>
                  : <ActionIcon name="person" size={24} tone="managerSelected" />
              }>
                <Image
                  src={session()?.photoUrl ?? ""}
                  class="w-12 h-12 rounded-full object-cover"
                  onError={() => imageFailed.set(true)}
                />
              </If>
            </View>
            <View class="flex-1 min-w-0 gap-0.5">
              <Text class="text-foreground text-base font-semibold" style={duo() ? { color: duo()!.text } : undefined}>{session()?.name}</Text>
              <If when={session()?.email && session()?.email !== session()?.name}>
                <Text class="text-muted-foreground text-sm" style={{ numberOfLines: 1, color: duo() ? duo()!.muted : undefined }}>{session()?.email}</Text>
              </If>
              <Text class="text-[11px] text-muted-foreground" style={duo() ? { color: duo()!.muted } : undefined}>
                {localized("Google 账号已连接 · 仅手动备份", "Connected · Manual backup only", "Conectado com Google · Sincronização apenas manual")}
              </Text>
            </View>
            <ActionIcon name="check" tone="verified" size={20} />
          </View>

          <View class="flex-row flex-wrap gap-2">
            <ActionButton
              testID="nix-google-switch-account"
              compact={true}
              label={localized("切换账号", "Switch account", "Trocar de conta")}
              disabled={busy() || choosing() || clearingFor() !== "none"}
              onPress={() => beginSwitchAccount()}
            />
            <ActionButton
              testID="nix-google-signout"
              compact={true}
              kind="danger"
              label={localized("退出账号", "Sign out", "Sair da conta")}
              disabled={busy() || choosing() || clearingFor() !== "none"}
              onPress={() => beginSignOut()}
            />
          </View>

          <If when={!duo()}>
            <View class="gap-1.5 rounded-xl border border-manager-line p-2.5">
              <Text class="text-[11px] font-semibold text-muted-foreground">
                {localized("可选手动备份与服务（从不自动上传）", "Optional manual backup & services (never automatic)", "Backup manual opcional e serviços (nunca automático)")}
              </Text>
              <View class="flex-row flex-wrap gap-2">
                <ActionButton
                  compact={true}
                  label={store.googleHomePhase() === "devices"
                    ? `Google Home · ${store.googleHomeDevices().length}`
                    : "Google Home"}
                  disabled={busy()}
                  onPress={() => store.openGoogleHome()}
                />
                <ActionButton
                  compact={true}
                  kind="primary"
                  label={localized("保存备份", "Save backup", "Salvar backup")}
                  disabled={busy() || !store.ready()}
                  onPress={() => void backup(false)}
                />
                <ActionButton
                  compact={true}
                  label={localized("恢复备份", "Restore backup", "Restaurar backup")}
                  disabled={busy() || !store.ready()}
                  onPress={() => void backup(true)}
                />
                <If when={Object.keys(store.nixProfile()).length > 0}>
                  <ActionButton
                    testID="nix-google-save-profile"
                    compact={true}
                    label={localized("同步个人资料", "Sync NIX profile", "Salvar perfil no Google")}
                    disabled={busy()}
                    onPress={() => void syncProfile(true)}
                  />
                </If>
                <ActionButton
                  testID="nix-google-restore-profile"
                  compact={true}
                  label={localized("恢复个人资料", "Restore NIX profile", "Restaurar perfil do NIX")}
                  disabled={busy()}
                  onPress={() => void syncProfile(false)}
                />
              </View>
            </View>
          </If>
        </View>
      </If>

      <If when={!duo() && Object.keys(store.nixProfile()).length > 0}>
        <SwitchRow
          icon="sparkle"
          label={localized("在 Gemini 中使用喜好", "Use preferences in Gemini", "Usar preferências no Gemini")}
          checked={store.nixProfileUseInGemini()}
          disabled={busy()}
          onChange={enabled => void run(async () => store.rememberNixProfile(store.nixProfile(), enabled))}
        />
      </If>

      {/* Native Credential Manager Clear State (Sign-out / Switch Account) */}
      <If when={clearingFor() !== "none" && isAndroid}>
        <GoogleCredential
          action="clear"
          style={{ width: 1, height: 1, opacity: 0 }}
          onResult={() => {
            const mode = clearingFor();
            clearingFor.set("none");
            if (mode === "signout") {
              store.setGoogleSession(null);
              store.googleSessionExpired.set(false);
              failure.set(false);
              status.set(localized(
                "已退出 Google 账号，本地数据、模型和记忆均已保留。",
                "Signed out of Google. Local data, models, and memories were preserved.",
                "Conta Google desconectada. Seus dados locais, modelos e memórias foram preservados.",
              ));
            } else if (mode === "switch") {
              choosing.set(true);
            }
          }}
        />
      </If>

      {/* Native Credential Manager Sign in with Google */}
      <If when={choosing() && firebaseReady && firebase}>
        <GoogleCredential
          action="signin"
          clientId={firebase?.webClientId ?? ""}
          style={{ width: 1, height: 1, opacity: 0 }}
          onResult={(result) => {
            if (!choosing()) return;
            choosing.set(false);
            if (result.token && firebase) {
              const config = firebase;
              const token = result.token;
              void run(async () => {
                const signedIn = await signInWithGoogle(config, token);
                const merged: FirebaseSession = {
                  ...signedIn,
                  name: signedIn.name || result.displayName || result.email || "Google",
                  email: signedIn.email || result.email,
                  photoUrl: signedIn.photoUrl || googlePhotoUrl(result.photoUrl),
                };
                saveSession(merged);
                lastErrorCode.set(null);
                lastTechnicalDetail.set(null);
                status.set(localized(
                  "Google 账号已连接。本地数据保持私有（未开启自动云同步）。",
                  "Google account connected. Local data remains private on this device (no automatic cloud sync).",
                  "Conta Google conectada. Seus dados locais permanecem privados neste aparelho (nenhuma sincronização automática foi ativada).",
                ));
              });
            } else {
              const { classified, message } = pickLocalizedError(result.error, result.detail);
              failure.set(!classified.isCancellation);
              status.set(message);
            }
          }}
        />
      </If>

      <If when={choosing() || busy() || clearingFor() !== "none"}>
        <LoadingIndicator
          inline={true}
          label={
            choosing()
              ? selectAccountLabel()
              : clearingFor() === "signout"
                ? localized("正在安全退出…", "Signing out safely…", "Desconectando com segurança…")
                : clearingFor() === "switch"
                  ? localized("准备切换账号…", "Preparing account switcher…", "Preparando troca de conta…")
                  : localized("请稍候…", "Contacting Google…", "Conectando ao Google…")
          }
        />
      </If>

      <If when={!busy() && (status() || store.nixProfileSyncError())}>
        <Text
          role={failure() || (!status() && Boolean(store.nixProfileSyncError())) ? "alert" : undefined}
          class={failure() || (!status() && Boolean(store.nixProfileSyncError())) ? "text-destructive text-sm" : "text-muted-foreground text-sm"}
          style={!(failure() || (!status() && Boolean(store.nixProfileSyncError()))) && duo() ? { color: duo()?.muted } : undefined}
        >
          {status() || `${localized("上次资料同步失败：", "Last profile sync failed: ", "Última sincronização do perfil falhou: ")}${store.nixProfileSyncError()}`}
        </Text>
      </If>

      {/* Collapsible Technical Diagnostics (zero tokens or secrets) */}
      <View class="pt-1 gap-1.5">
        <View class={duo() ? "w-full" : "flex-row items-center"}>
          <ActionButton
            testID="nix-google-auth-diagnostics-toggle"
            compact={!duo()}
            fullWidth={Boolean(duo())}
            kind="quiet"
            label={showDiagnostics()
              ? localized("隐藏登录诊断", "Hide auth diagnostics", "Ocultar diagnóstico de autenticação")
              : localized("登录诊断", "Auth diagnostics", "Diagnóstico de autenticação")}
            onPress={() => showDiagnostics.set(!showDiagnostics())}
          />
        </View>
        <If when={showDiagnostics()}>
          <View
            class="rounded-xl border border-manager-line p-3 gap-1"
            style={duo() ? { backgroundColor: duo()?.surfaceInset, borderColor: duo()?.border } : undefined}
          >
            <Text class="text-xs font-semibold text-foreground" style={duo() ? { color: duo()?.text } : undefined}>{diag().readinessLabelPt}</Text>
            <Text class="text-[11px] text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Pacote: ${diag().packageName ?? "Indisponível"} · Edição: ${release.editionName}`}</Text>
            <Text class="text-[11px] text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Projeto Firebase: ${diag().projectId ?? "Não configurado"} · Web Client ID: ${diag().webClientIdMasked ?? "Ausente"}`}</Text>
            <Text class="text-[11px] text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Pacote no google-services.json: ${diag().exactPackageRegistered ? "Registrado" : "Pendente de registro no Firebase Console"}`}</Text>
            <Text class="text-[11px] text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Android SDK: ${diag().sdkInt ?? "—"} · Credential Manager: ${diag().credentialManagerAvailable === true ? "Ativo" : diag().credentialManagerAvailable === false ? "Indisponível" : "—"}`}</Text>
            <Text class="text-[11px] text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Google Play Services: ${diag().gmsAvailable === true ? `Ativo (${diag().gmsVersionName || "instalado"})` : diag().gmsAvailable === false ? "Ausente/desativado" : "—"} · Rede: ${diag().networkOnline === true ? "Online" : diag().networkOnline === false ? "Offline" : "—"}`}</Text>
            <If when={Boolean(diag().signingCertSha1)}>
              <Text class="text-[11px] text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`SHA-1 do APK: ${diag().signingCertSha1} (${diag().signingCertMatched === true ? "registrado" : "não registrado no OAuth Android"})`}</Text>
            </If>
            <If when={Boolean(diag().signingCertSha256)}>
              <Text class="text-[11px] text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`SHA-256 do APK: ${diag().signingCertSha256}`}</Text>
            </If>
            <If when={Boolean(diag().lastErrorCode)}>
              <Text class="text-[11px] text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Último código técnico: ${diag().lastErrorCode}${diag().lastTechnicalDetail ? ` (${diag().lastTechnicalDetail})` : ""}`}</Text>
            </If>
          </View>
        </If>
      </View>
    </SettingsCard>

    {/* Dedicated Cloud Backup Card in Duo mode (honest manual Firebase backup, zero fake Drive toggle) */}
    <If when={duo()}>
      {(p) => (
        <SettingsCard
          icon="cloud"
          title={localized("备份", "Backup", "Backup")}
          badge={session()
            ? localized("手动可用", "Manual ready", "Manual · pronto")
            : localized("未登录", "Sign in first", "Entre para ativar")}
          badgeTone={session() ? "ok" : "neutral"}
          description={localized(
            "手动保存或恢复偏好设置和 NIX 资料到关联的 Google 账号。不会在后台自动上传。",
            "Manually save or restore preferences and your NIX profile with your signed-in Google account. Nothing is uploaded automatically.",
            "Salve ou restaure preferências e perfil na sua conta Google quando quiser. O backup é sempre manual (não há envio automático ao Google Drive nesta versão).",
          )}
        >
          <If when={Boolean(session())}>
            <View class="gap-2">
              <View class="flex-row flex-wrap gap-2">
                <ActionButton
                  compact={true}
                  kind="primary"
                  label={localized("保存备份", "Save backup", "Salvar backup")}
                  disabled={busy() || !store.ready()}
                  onPress={() => void backup(false)}
                />
                <ActionButton
                  compact={true}
                  label={localized("恢复备份", "Restore backup", "Restaurar backup")}
                  disabled={busy() || !store.ready()}
                  onPress={() => void backup(true)}
                />
                <ActionButton
                  compact={true}
                  label={store.googleHomePhase() === "devices"
                    ? `Google Home · ${store.googleHomeDevices().length}`
                    : "Google Home"}
                  disabled={busy()}
                  onPress={() => store.openGoogleHome()}
                />
              </View>
              <View class="flex-row flex-wrap gap-2">
                <If when={Object.keys(store.nixProfile()).length > 0}>
                  <ActionButton
                    testID="nix-google-save-profile"
                    compact={true}
                    label={localized("同步个人资料", "Sync NIX profile", "Salvar perfil no Google")}
                    disabled={busy()}
                    onPress={() => void syncProfile(true)}
                  />
                </If>
                <ActionButton
                  testID="nix-google-restore-profile"
                  compact={true}
                  label={localized("恢复个人资料", "Restore NIX profile", "Restaurar perfil do NIX")}
                  disabled={busy()}
                  onPress={() => void syncProfile(false)}
                />
              </View>
            </View>
          </If>
          <If when={Object.keys(store.nixProfile()).length > 0}>
            <SwitchRow
              icon="sparkle"
              label={localized("在 Gemini 中使用喜好", "Use preferences in Gemini", "Usar preferências no Gemini")}
              checked={store.nixProfileUseInGemini()}
              disabled={busy()}
              onChange={enabled => void run(async () => store.rememberNixProfile(store.nixProfile(), enabled))}
            />
          </If>
          <View class="flex-row items-center gap-2 pt-1">
            <ActionIcon name="shield" size={15} color={p().muted} />
            <Text class="text-xs" style={{ color: p().muted }}>
              Seus dados continuam sob seu controle.
            </Text>
          </View>
        </SettingsCard>
      )}
    </If>
    </View>
  );
}
