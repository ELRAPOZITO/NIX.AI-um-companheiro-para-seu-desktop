import { effect, openUrl, Text, View } from "nsh";
import { localized, t } from "../i18n";
import type { createAppStore } from "../store";
import { ActionButton, LoadingIndicator } from "./Controls";
import { SettingsCard, ConnectedCard } from "./SettingsControls";
import { segmentPositionForIndex } from "../nix-theme-tokens";

export function NixGoogleHomeSettings(props: { store: ReturnType<typeof createAppStore> }) {
  const store = props.store;
  const supported = () => store.googleHomeSupported();
  const email = () => store.googleSession()?.email?.trim() ?? "";
  const phase = () => store.googleHomePhase();
  const devices = () => store.googleHomeDevices();
  const busy = () => store.googleHomeBusy();
  const granting = () => store.googleHomeGranting();
  const controlBusyId = () => store.googleHomeControlBusyId();
  const error = () => store.googleHomeError();
  const notice = () => store.googleHomeNotice();

  effect(() => {
    if (!supported() || store.activeSpace() !== "home" || store.homeSubView() !== "services") return;
    if (email() && phase() === "idle" && !busy()) {
      void store.refreshGoogleHome(false);
    }
  });

  function openAccount() {
    store.openSpace("settings");
    store.openSettingsSection("account");
  }

  return (
    <SettingsCard icon="house" title="Google Home">
      <If when={!supported()}>
        <Text class="text-muted-foreground text-sm">{t("nixGoogleHomeSetup")}</Text>
        <ActionButton compact={true} label={t("nixOpenGoogleHome")} onPress={() => void openUrl("https://home.google.com/")} />
      </If>
      <If when={supported() && !email() && !error()}>
        <Text class="text-muted-foreground text-sm">{localized("请登录要连接的 Google 账号。", "Sign in to the account linked to your home.", "Entre com a mesma conta Google que você usa para a sua casa.")}</Text>
        <ActionButton testID="nix-google-home-open-account" compact={true} label={t("nixAccount")} onPress={openAccount} />
      </If>
      <If when={supported() && busy()}>
        <LoadingIndicator inline={true} label={granting()
          ? localized("正在打开 Google Home 授权…", "Opening Google Home permissions…", "Abrindo a autorização do Google Home…")
          : localized("正在读取设备…", "Loading devices…", "Buscando dispositivos…")} />
      </If>
      <If when={supported() && phase() === "permission" && !busy()}>
        <Text class="text-muted-foreground text-sm">{localized("授权访问您要在 NIX 中使用的家庭。", "Allow access to the home you want to use in NIX.", "Autorize o acesso à casa que você quer usar no NIX.")}</Text>
        <ActionButton testID="nix-google-home-connect" compact={true} kind="primary" label={localized("连接 Google Home", "Connect Google Home", "Conectar Google Home")} onPress={() => void store.refreshGoogleHome(true)} />
      </If>
      <If when={supported() && phase() === "devices"}>
        <If when={devices().length === 0}>
          <Text class="text-muted-foreground text-sm">{localized("此家庭未显示任何设备。", "No devices were shared with NIX.", "A casa não compartilhou nenhum dispositivo com o NIX.")}</Text>
        </If>
        <View class="gap-0.5">
          <Each of={devices()} key={device => device.id}>
            {(device, index) => (
              <ConnectedCard position={segmentPositionForIndex(index(), devices().length)} icon={device().kind === "display" ? "display" : device().kind === "light" ? "sun" : "house"}>
                <View class="flex-row items-center gap-3">
                <View class="flex-1 min-w-0 gap-0.5">
                  <Text class="text-foreground text-base font-medium">{device().name}</Text>
                  <Text class="text-muted-foreground text-sm">
                    {[
                      device().home,
                      device().room,
                      device().isOn === true ? t("nixGoogleHomeStateOn") : device().isOn === false ? t("nixGoogleHomeStateOff") : "",
                    ].filter(Boolean).join(" · ")}
                  </Text>
                </View>
                <If when={device().canToggle}>
                  <ActionButton
                    compact={true}
                    kind={device().isOn === true ? "quiet" : "primary"}
                    label={controlBusyId() === device().id
                      ? localized("确认中…", "Confirming…", "Confirmando…")
                      : device().isOn === true ? t("nixGoogleHomeTurnOff") : t("nixGoogleHomeTurnOn")}
                    accessibilityLabel={`${device().isOn === true ? t("nixGoogleHomeTurnOff") : t("nixGoogleHomeTurnOn")} ${device().name}`}
                    disabled={busy() || controlBusyId() === device().id}
                    onPress={() => void store.controlGoogleHomeDevice(device().id, device().isOn !== true)}
                  />
                </If>
                </View>
              </ConnectedCard>
            )}
          </Each>
        </View>
      </If>
      <If when={!error() && notice()}>
        <Text class="text-muted-foreground text-sm">{notice()}</Text>
      </If>
      <If when={error()}>
        <Text role="alert" class="text-destructive text-sm">{error()}</Text>
      </If>
      <If when={supported() && phase() === "unsupported"}>
        <Text class="text-muted-foreground text-sm">{localized("Google Home 需要 Android 10 或更高版本。", "Google Home requires Android 10 or later.", "O Google Home exige Android 10 ou mais recente.")}</Text>
      </If>
      <If when={supported() && Boolean(email()) && phase() !== "permission" && phase() !== "unsupported" && !busy()}>
        <View class="gap-0.5">
          <ActionButton menuIcon="refresh" position="top" testID="nix-google-home-refresh" compact={true} label={t("refresh")} onPress={() => void store.refreshGoogleHome(false)} />
          <ActionButton menuIcon="shield" position="bottom" testID="nix-google-home-permissions" compact={true} label={localized("更改家庭权限", "Change home permissions", "Alterar casa e permissões")} onPress={() => void store.refreshGoogleHome(true)} />
        </View>
      </If>
    </SettingsCard>
  );
}
