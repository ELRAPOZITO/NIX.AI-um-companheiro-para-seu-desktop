import { Button } from "nsh/base";
import { Canvas, effect, Image, nativeComponent, platform, signal, Text, View } from "nsh";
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

/** O seletor de credenciais continua sendo o do Android. */
export function GoogleSignInButton(props: {
  testID: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const label = () => localized("使用 Google 登录", "Sign in with Google", "Entrar com o Google");
  return (
    <Button testID={props.testID} accessibilityLabel={label()} disabled={props.disabled} onPress={props.onPress}
      class="w-full min-h-12 flex-row items-center justify-center rounded-full px-4 py-3 gap-3 active:opacity-80 disabled:opacity-50"
      style={{ backgroundColor: "#ffffff" }}>
      <Canvas style={{ width: 20, height: 20, pointerEvents: "none" }} draw={(cx, size) => {
        cx.save();
        cx.scale(size.width / 24, size.height / 24);
        const segment = (ink: string, start: number, end: number) => {
          cx.beginPath();
          cx.arc(12, 12, 8.9, start, end);
          cx.strokeStyle = ink;
          cx.lineWidth = 4.2;
          cx.stroke();
        };
        segment("#ea4335", 3.62, 5.48);
        segment("#fbbc05", 2.66, 3.64);
        segment("#34a853", 0.72, 2.68);
        segment("#4285f4", 0, 0.74);
        cx.fillStyle = "#4285f4";
        cx.fillRect(12, 10, 11, 4);
        cx.restore();
      }} />
      <Text class="text-base font-medium text-center shrink" style={{ color: "#1f1f1f" }}>{label()}</Text>
    </Button>
  );
}

/** As duas carinhas do Duo, desenhadas localmente mesmo sem conexão. */
function GoogleAccountArt() {
  return (
    <Canvas style={{ width: 176, height: 84, pointerEvents: "none" }} draw={(cx, size) => {
      cx.save();
      cx.scale(size.width / 176, size.height / 84);
      cx.clearRect(0, 0, 176, 84);
      for (const amber of [false, true]) {
        cx.save();
        cx.translate(amber ? 121 : 55, 41);
        cx.rotate(amber ? 0.10 : -0.10);
        const glow = cx.createRadialGradient(0, 0, 0, 0, 0, 42);
        glow.addColorStop(0, amber ? "rgba(255,106,165,0.32)" : "rgba(166,130,255,0.36)");
        glow.addColorStop(1, "rgba(0,0,0,0)");
        cx.fillStyle = glow;
        cx.fillRect(-42, -42, 84, 84);
        const color = cx.createLinearGradient(0, -17, 0, 17);
        color.addColorStop(0, amber ? "#fff1f7" : "#f4efff");
        color.addColorStop(1, amber ? "#ff96bf" : "#b69aff");
        cx.fillStyle = color;
        for (const side of [-1, 1]) {
          cx.save();
          cx.scale(side, 1);
          cx.beginPath();
          cx.moveTo(6, -9);
          cx.quadraticCurveTo(6, -16, 13, -16);
          if (amber) {
            cx.lineTo(30, -16);
            cx.quadraticCurveTo(24, -10, 24, -8);
          } else {
            cx.lineTo(17, -16);
            cx.quadraticCurveTo(24, -16, 24, -9);
          }
          cx.lineTo(24, 6);
          cx.quadraticCurveTo(24, 13, 17, 13);
          cx.lineTo(13, 13);
          cx.quadraticCurveTo(6, 13, 6, 6);
          cx.closePath();
          cx.fill();
          cx.restore();
        }
        cx.beginPath();
        cx.moveTo(-5, 18);
        cx.quadraticCurveTo(0, 24, 5, 18);
        cx.strokeStyle = amber ? "#ffc8de" : "#dfd1ff";
        cx.lineWidth = 2.6;
        cx.lineCap = "round";
        cx.stroke();
        cx.restore();
      }
      for (const [x, y, r] of [[88, 14, 6], [13, 47, 3], [163, 30, 4]]) {
        cx.fillStyle = "#ffdea6";
        cx.beginPath();
        cx.moveTo(x, y - r);
        cx.quadraticCurveTo(x, y, x + r, y);
        cx.quadraticCurveTo(x, y, x, y + r);
        cx.quadraticCurveTo(x, y, x - r, y);
        cx.quadraticCurveTo(x, y, x, y - r);
        cx.fill();
      }
      cx.restore();
    }} />
  );
}

export function NixGoogleAccountSettings(props: {
  store: ReturnType<typeof createAppStore>;
  duoTheme?: DuoPalette;
  onContinueLocal?: () => void;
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

  const pending = () => choosing() || busy() || clearingFor() !== "none";
  const startSignIn = () => {
    if (pending()) return;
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
    if (session()?.uid !== current.uid) return;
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
    if (session()?.uid !== current.uid) return;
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

  const selectAccountLabel = () => localized("等待选择 Google 账号…", "Choose your Google Account…", "Escolha sua conta Google…");

  const accountInitials = () => {
    const raw = (session()?.name || session()?.email || "G").trim();
    return raw.split(/\s+/).slice(0, 2).map((p) => Array.from(p)[0] ?? "").join("").toUpperCase() || "G";
  };

  return (
    <View class="gap-3.5">
    <View class="gap-3">
      <If when={!duo()}>
        <Text role="header" class="text-foreground text-xl font-semibold">{t("nixAccount")}</Text>
      </If>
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
          <Text class="text-sm text-muted-foreground">
            {release.editionName}
          </Text>
        </View>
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
        <View class="gap-3">
          <View class="rounded-[24px] p-4 gap-4 bg-muted" style={{ backgroundColor: duo()?.surface }}>
            <View class="items-center gap-2">
              <GoogleAccountArt />
              <Text class="text-xl font-semibold text-center text-foreground" style={{ color: duo()?.text }}>
                {localized("你的专属空间", "Your space with NIX & Amber", "Seu espaço com NIX & Amber")}
              </Text>
              <Text class="text-sm text-center text-muted-foreground" style={{ color: duo()?.muted, lineHeight: 20 }}>
                {localized("登录后可手动保存和恢复个人资料与偏好。", "Sign in to back up and restore your profile and preferences.", "Entre para salvar seu perfil e recuperar suas preferências em outro aparelho.")}
              </Text>
            </View>
            <GoogleSignInButton testID="nix-google-signin" disabled={pending()} onPress={startSignIn} />
            <Button
              testID="nix-google-continue-without"
              class="min-h-12 items-center justify-center rounded-full active:opacity-75 disabled:opacity-40"
              style={{ backgroundColor: duo()?.surfaceStrong }}
              disabled={busy() || clearingFor() !== "none"}
              onPress={() => {
                if (choosing()) { choosing.set(false); return; }
                failure.set(false);
                store.googleSessionExpired.set(false);
                status.set(localized("已保持本地模式。", "Continuing in local mode.", "Você está no modo local."));
                props.onContinueLocal?.();
              }}
            >
              <Text class="text-base font-medium text-center text-foreground" style={{ color: duo()?.accent }}>
                {choosing() ? localized("取消", "Cancel", "Cancelar") : localized("不使用账号继续", "Continue without account", "Continuar sem conta")}
              </Text>
            </Button>
          </View>
          <View class="flex-row items-start gap-3 px-3 py-1">
            <ActionIcon name="shield" size={20} color={duo()?.accent} />
            <Text class="flex-1 min-w-0 text-sm text-muted-foreground" style={{ color: duo()?.muted, lineHeight: 20 }}>
              {localized("只请求姓名、邮箱和头像。备份为手动操作。", "Google shares your name, email and photo. Backups are manual.", "O Google compartilha nome, e-mail e foto. Você decide quando fazer backup. As conversas não são enviadas ao entrar.")}
            </Text>
          </View>
        </View>
      }>
        <View class="gap-2.5">
          <View
            testID="nix-google-profile"
            class="items-center gap-3 rounded-[24px] bg-manager-hover p-5"
            style={duo() ? { backgroundColor: duo()!.surface } : undefined}
          >
            <View
              class="w-16 h-16 rounded-full bg-manager-selected items-center justify-center overflow-hidden"
              style={duo() ? { backgroundColor: duo()!.accent } : undefined}
            >
              <If when={session()?.photoUrl && !imageFailed()} else={
                duo()
                  ? <Text class="text-base font-bold" style={{ color: duo()!.accentText }}>{accountInitials()}</Text>
                  : <ActionIcon name="person" size={24} tone="managerSelected" />
              }>
                <Image
                  src={session()?.photoUrl ?? ""}
                  class="w-16 h-16 rounded-full object-cover"
                  onError={() => imageFailed.set(true)}
                />
              </If>
            </View>
            <View class="w-full items-center gap-1">
              <Text class="text-foreground text-xl text-center font-semibold" style={{ color: duo()?.text }}>{session()?.name || session()?.email || "Google"}</Text>
              <If when={session()?.email && session()?.email !== session()?.name}>
                <Text class="text-muted-foreground text-sm text-center" style={{ color: duo()?.muted }}>{session()?.email}</Text>
              </If>
            </View>
            <View class="flex-row items-center rounded-full gap-2 px-3 py-1" style={{ backgroundColor: duo()?.okBg }}>
              <ActionIcon name="check" size={16} color={duo()?.okText} />
              <Text class="text-sm font-medium text-foreground" style={{ color: duo()?.okText }}>
                {localized("已连接", "Connected", "Conta conectada")}
              </Text>
            </View>
          </View>

          <View class={duo() ? "gap-0.5" : "flex-row flex-wrap gap-2"}>
            <ActionButton
              position="top" menuIcon="person" testID="nix-google-switch-account"
              compact={true}
              label={localized("切换账号", "Switch account", "Trocar de conta")}
              disabled={pending()}
              onPress={() => beginSwitchAccount()}
            />
            <ActionButton
              position="bottom" menuIcon="shield" testID="nix-google-signout"
              compact={true}
              kind="danger"
              label={localized("退出账号", "Sign out", "Sair da conta")}
              disabled={pending()}
              onPress={() => beginSignOut()}
            />
          </View>

          <If when={!duo()}>
            <View class="gap-1.5 rounded-xl border border-manager-line p-2.5">
              <Text class="text-[11px] font-semibold text-muted-foreground">
                {localized("可选手动备份与服务（从不自动上传）", "Optional manual backup & services (never automatic)", "Backup manual opcional e serviços (nunca automático)")}
              </Text>
              <View class={duo() ? "gap-2" : "flex-row flex-wrap gap-2"}>
                <ActionButton
                  compact={true}
                  label={store.googleHomePhase() === "devices"
                    ? `Google Home · ${store.googleHomeDevices().length}`
                    : "Google Home"}
                  disabled={pending()}
                  onPress={() => store.openGoogleHome()}
                />
                <ActionButton
                  compact={true}
                  kind="primary"
                  label={localized("保存备份", "Save backup", "Salvar backup")}
                  disabled={pending() || !store.ready()}
                  onPress={() => void backup(false)}
                />
                <ActionButton
                  compact={true}
                  label={localized("恢复备份", "Restore backup", "Restaurar backup")}
                  disabled={pending() || !store.ready()}
                  onPress={() => void backup(true)}
                />
                <If when={Object.keys(store.nixProfile()).length > 0}>
                  <ActionButton
                    testID="nix-google-save-profile"
                    compact={true}
                    label={localized("同步个人资料", "Sync NIX profile", "Salvar perfil no Google")}
                    disabled={pending()}
                    onPress={() => void syncProfile(true)}
                  />
                </If>
                <ActionButton
                  testID="nix-google-restore-profile"
                  compact={true}
                  label={localized("恢复个人资料", "Restore NIX profile", "Restaurar perfil do NIX")}
                  disabled={pending()}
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
          disabled={pending()}
          onChange={enabled => void run(async () => store.rememberNixProfile(store.nixProfile(), enabled))}
        />
      </If>

      {/* Native Credential Manager Clear State (Sign-out / Switch Account) */}
      <If when={clearingFor() !== "none" && isAndroid}>
        <GoogleCredential
          action="clear"
          style={{ width: 1, height: 1, opacity: 0 }}
          onResult={(result) => {
            const mode = clearingFor();
            clearingFor.set("none");
            if (mode === "none") return;
            if (!result.cleared) {
              const signOut = mode === "signout";
              if (signOut) store.setGoogleSession(null);
              lastTechnicalDetail.set(sanitizeGoogleDetail(result.error || "credential_clear_failed"));
              failure.set(true);
              status.set(signOut
                ? localized("已在本地退出。Android 未清除账号选择。", "Signed out locally. Android could not reset the account chooser.", "Você saiu do app. O Android não conseguiu limpar a seleção de conta.")
                : localized("未能切换账号。请重试。", "Could not switch accounts. Try again.", "Não foi possível trocar de conta. Sua sessão continua ativa. Tente novamente."));
              return;
            }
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
            menuIcon="sliders" testID="nix-google-auth-diagnostics-toggle"
            compact={!duo()}
            fullWidth={Boolean(duo())}
            kind="quiet"
            label={showDiagnostics()
              ? localized("隐藏登录诊断", "Hide auth diagnostics", "Ocultar diagnóstico do login")
              : localized("登录诊断", "Auth diagnostics", "Diagnóstico do login")}
            onPress={() => showDiagnostics.set(!showDiagnostics())}
          />
        </View>
        <If when={showDiagnostics()}>
          <View
            class="rounded-[20px] p-4 gap-2"
            style={duo() ? { backgroundColor: duo()?.surfaceInset, borderColor: duo()?.border } : undefined}
          >
            <Text class="text-xs font-semibold text-foreground" style={duo() ? { color: duo()?.text } : undefined}>{diag().readinessLabelPt}</Text>
            <Text class="text-sm text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Pacote: ${diag().packageName ?? "Indisponível"} · Edição: ${release.editionName}`}</Text>
            <Text class="text-sm text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Projeto Firebase: ${diag().projectId ?? "Não configurado"} · Web Client ID: ${diag().webClientIdMasked ?? "Ausente"}`}</Text>
            <Text class="text-sm text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Cadastro do pacote: ${diag().exactPackageRegistered ? "Registrado" : "Pendente de registro no Firebase Console"}`}</Text>
            <Text class="text-sm text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Android SDK: ${diag().sdkInt ?? "—"} · Credential Manager: ${diag().credentialManagerAvailable === true ? "Ativo" : diag().credentialManagerAvailable === false ? "Indisponível" : "—"}`}</Text>
            <Text class="text-sm text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Google Play Services: ${diag().gmsAvailable === true ? `Ativo (${diag().gmsVersionName || "instalado"})` : diag().gmsAvailable === false ? "Ausente/desativado" : "—"} · Rede: ${diag().networkOnline === true ? "Online" : diag().networkOnline === false ? "Offline" : "—"}`}</Text>
            <If when={Boolean(diag().signingCertSha1)}>
              <Text class="text-sm text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`SHA-1 do APK: ${diag().signingCertSha1} (${diag().signingCertMatched === true ? "registrado" : "não registrado no OAuth Android"})`}</Text>
            </If>
            <If when={Boolean(diag().signingCertSha256)}>
              <Text class="text-sm text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`SHA-256 do APK: ${diag().signingCertSha256}`}</Text>
            </If>
            <If when={Boolean(diag().lastErrorCode)}>
              <Text class="text-sm text-muted-foreground" style={duo() ? { color: duo()?.muted } : undefined}>{`Último código técnico: ${diag().lastErrorCode}${diag().lastTechnicalDetail ? ` (${diag().lastTechnicalDetail})` : ""}`}</Text>
            </If>
          </View>
        </If>
      </View>
    </View>

    {/* Dedicated Cloud Backup Card in Duo mode (honest manual Firebase backup, zero fake Drive toggle) */}
    <If when={session() && duo()}>
      {(p) => (
        <SettingsCard
          icon="cloud"
          title={localized("备份", "Backup", "Backup")}
          badge={localized("手动", "Manual", "Manual")}
          description={localized(
            "手动保存或恢复偏好设置和 NIX 资料到关联的 Google 账号。不会在后台自动上传。",
            "Manually save or restore preferences and your NIX profile with your signed-in Google account. Nothing is uploaded automatically.",
            "O backup é manual. Suas conversas e arquivos ficam neste aparelho.",
          )}
        >
          <If when={Boolean(session())}>
            <View class="gap-2">
              <View style={{ gap: 2 }}>
                <ActionButton
                  menuIcon="cloud" position="top"
                  compact={true}
                  kind="primary"
                  label={localized("保存备份", "Save backup", "Salvar backup")}
                  disabled={pending() || !store.ready()}
                  onPress={() => void backup(false)}
                />
                <ActionButton
                  menuIcon="download" position="middle"
                  compact={true}
                  label={localized("恢复备份", "Restore backup", "Restaurar backup")}
                  disabled={pending() || !store.ready()}
                  onPress={() => void backup(true)}
                />
                <ActionButton
                  menuIcon="house" position="bottom"
                  compact={true}
                  label={store.googleHomePhase() === "devices"
                    ? `Google Home · ${store.googleHomeDevices().length}`
                    : "Google Home"}
                  disabled={pending()}
                  onPress={() => store.openGoogleHome()}
                />
              </View>
              <View style={{ gap: 2 }}>
                <If when={Object.keys(store.nixProfile()).length > 0}>
                  <ActionButton
                    menuIcon="person" position="top"
                    testID="nix-google-save-profile"
                    compact={true}
                    label={localized("同步个人资料", "Sync NIX profile", "Salvar perfil no Google")}
                    disabled={pending()}
                    onPress={() => void syncProfile(true)}
                  />
                </If>
                <ActionButton
                  menuIcon="refresh" position={Object.keys(store.nixProfile()).length > 0 ? "bottom" : "single"}
                  testID="nix-google-restore-profile"
                  compact={true}
                  label={localized("恢复个人资料", "Restore NIX profile", "Restaurar perfil do NIX")}
                  disabled={pending()}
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
              disabled={pending()}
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
