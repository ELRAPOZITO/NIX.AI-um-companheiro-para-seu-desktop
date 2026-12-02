import { effect, nativeComponent, openUrl, platform, signal, Text, View } from "nsh";
import { CredentialVault } from "super-looi/native";
import { localized, t } from "../i18n";
import firebase from "../generated/firebase-config";
import release from "../generated/nix-release";
import type { createAppStore } from "../store";
import { ActionButton, LoadingIndicator } from "./Controls";
import { ActionIcon } from "./HomeIcons";
import { SettingsCard } from "./SettingsControls";

type HomeDevice = { id: string; name: string; room: string; home: string; kind: "light" | "display" | "device" };
type HomeResult = { phase: "devices"; devices: HomeDevice[] } | { phase: "permission" | "unsupported" } | { phase: "error"; error: string };
type HomeRequest = { email: string; grant: boolean };

const GoogleHome = nativeComponent<{ request: HomeRequest }, { result: HomeResult }>(
  "nix.GoogleHome", { props: ["request"], events: ["result"] },
);

export function NixGoogleHomeSettings(props: { store: ReturnType<typeof createAppStore> }) {
  const supported = platform.os === "android" && release.googleHomeEnabled;
  const email = signal<string | null>(null);
  const request = signal<HomeRequest | null>(null);
  const result = signal<HomeResult | null>(null);

  effect(() => {
    if (!supported || props.store.activeSpace() !== "home" || props.store.homeSubView() !== "services") {
      request.set(null);
      return;
    }
    result.set(null);
    email.set(null);
    try {
      const account = JSON.parse(new CredentialVault().get("nix-google") || "null");
      if (firebase && account?.projectId === firebase.projectId && typeof account.email === "string" && account.email) {
        email.set(account.email);
        request.set({ email: account.email, grant: false });
      }
    } catch (cause) {
      result.set({ phase: "error", error: cause instanceof Error ? cause.message : String(cause) });
    }
  });

  function start(grant: boolean) {
    const current = email();
    if (current) request.set({ email: current, grant });
  }

  function openAccount() {
    props.store.openSpace("settings");
    props.store.openSettingsSection("account");
  }

  const devices = () => {
    const current = result();
    return current?.phase === "devices" ? current.devices : [];
  };
  const error = () => {
    const current = result();
    return current?.phase === "error" ? current.error : "";
  };

  return (
    <SettingsCard icon="house" title="Google Home">
      <If when={!supported}>
        <Text class="text-muted-foreground text-sm">{t("nixGoogleHomeSetup")}</Text>
        <ActionButton compact={true} label={t("nixOpenGoogleHome")} onPress={() => void openUrl("https://home.google.com/")} />
      </If>
      <If when={supported && !email() && !error()}>
        <Text class="text-muted-foreground text-sm">{localized("请登录要连接的 Google 账号。", "Sign in to the account linked to your home.", "Entre com a mesma conta Google que você usa para a sua casa.")}</Text>
        <ActionButton compact={true} label={t("nixAccount")} onPress={openAccount} />
      </If>
      <If when={supported && Boolean(request())}>
        <LoadingIndicator inline={true} label={request()?.grant
          ? localized("正在打开 Google Home 授权…", "Opening Google Home permissions…", "Abrindo a autorização do Google Home…")
          : localized("正在读取设备…", "Loading devices…", "Buscando dispositivos…")} />
      </If>
      <If when={result()?.phase === "permission" && !request()}>
        <Text class="text-muted-foreground text-sm">{localized("授权访问您要在 NIX 中使用的家庭。", "Allow access to the home you want to use in NIX.", "Autorize o acesso à casa que você quer usar no NIX.")}</Text>
        <ActionButton compact={true} kind="primary" label={localized("连接 Google Home", "Connect Google Home", "Conectar Google Home")} onPress={() => start(true)} />
      </If>
      <If when={result()?.phase === "devices"}>
        <If when={devices().length === 0}>
          <Text class="text-muted-foreground text-sm">{localized("此家庭未显示任何设备。", "No devices were shared with NIX.", "A casa não compartilhou nenhum dispositivo com o NIX.")}</Text>
        </If>
        <View class="gap-1">
          <Each of={devices()} key={device => device.id}>
            {device => (
              <View class="min-h-14 flex-row items-center gap-3 rounded-xl border border-manager-line bg-manager-hover px-3 py-2">
                <ActionIcon name={device().kind === "display" ? "display" : device().kind === "light" ? "sun" : "house"} size={20} />
                <View class="flex-1 min-w-0 gap-0.5">
                  <Text class="text-foreground font-semibold">{device().name}</Text>
                  <If when={device().room || device().home}>
                    <Text class="text-muted-foreground text-xs">{[device().home, device().room].filter(Boolean).join(" · ")}</Text>
                  </If>
                </View>
              </View>
            )}
          </Each>
        </View>
      </If>
      <If when={error()}>
        <Text role="alert" class="text-destructive text-sm">{error()}</Text>
      </If>
      <If when={result()?.phase === "unsupported"}>
        <Text class="text-muted-foreground text-sm">{localized("Google Home 需要 Android 10 或更高版本。", "Google Home requires Android 10 or later.", "O Google Home exige Android 10 ou mais recente.")}</Text>
      </If>
      <If when={Boolean(email()) && result()?.phase !== "permission" && result()?.phase !== "unsupported" && !request()}>
        <View class="flex-row flex-wrap gap-2">
          <ActionButton compact={true} label={t("refresh")} onPress={() => start(false)} />
          <ActionButton compact={true} label={localized("更改家庭权限", "Change home permissions", "Alterar casa e permissões")} onPress={() => start(true)} />
        </View>
      </If>
      <If when={request()}>
        {command => <GoogleHome request={command()} style={{ width: 1, height: 1, opacity: 0 }}
          onResult={value => { result.set(value); request.set(null); }} />}
      </If>
    </SettingsCard>
  );
}
