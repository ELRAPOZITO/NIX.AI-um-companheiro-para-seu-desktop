import { Canvas, effect, lifecycle, nativeComponent, openUrl, platform, reduceMotion, signal, Text, token, View } from "nsh";
import { localized } from "../i18n";
import release from "../generated/nix-release";
import { ActionButton } from "./Controls";
import { SettingsCard } from "./SettingsControls";
import { duoFeed, duoPackage, githubReleases, newestDuoApk, onlineApk, type AndroidUpdate } from "./nix-update-channel";

type UpdateStatus = {
  phase: "downloading" | "reading" | "verifying" | "ready" | "confirm" | "installed" | "permission" | "opened" | "cancelled" | "error";
  percent?: number;
  error?: string;
};

const ApkUpdate = nativeComponent<{ action: "pick" | "play" | `download:${string}`; confirm: boolean }, { status: UpdateStatus }>(
  "nix.ApkUpdate", { props: ["action", "confirm"], events: ["status"] },
);

const playUrl = "https://play.google.com/store/apps/details?id=com.nixdesk.app";

const isDuo = release.id === duoPackage;
function newChannel() {
  const checking = signal(false);
  const latest = signal<string | null>(null);
  const apk = signal<AndroidUpdate | null>(null);
  const error = signal("");
  const checked = signal(false);
  const published = signal(false);
  const url = isDuo ? duoFeed : release.updateManifest;
  const canCheck = platform.os === "android" && Boolean(url);
  let lastAttempt = 0;
  return { checking, checked, published, latest, apk, error, canCheck, async refresh(automatic = false) {
    if (!canCheck || checking() || !url) return;
    const now = Date.now();
    const interval = error() ? 15 * 60_000 : 2 * 60 * 60_000;
    if (now >= lastAttempt && now - lastAttempt < (automatic ? interval : 1500)) return;
    lastAttempt = now;
    checking.set(true);
    error.set("");
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "NIX-Amber-Android/" + release.version },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const catalog = await response.json();
      if (isDuo) {
        const candidate = newestDuoApk(catalog);
        const next = candidate && candidate.versionCode > release.versionCode ? candidate : null;
        published.set(Boolean(candidate));
        apk.set(next);
        latest.set(next?.version ?? null);
        checked.set(true);
        return;
      }
      published.set(false);
      latest.set(null);
      apk.set(null);
      if (!catalog || typeof catalog !== "object" || Array.isArray(catalog)) {
        throw new Error(localized("更新频道无效。", "Invalid update channel.", "O canal de atualizações é inválido."));
      }
      const entry = (catalog as Record<string, unknown>)[release.id];
      if (entry === undefined) {
        checked.set(true);
        return;
      }
      if (!entry || typeof entry !== "object" || !("versionCode" in entry) || !("version" in entry) ||
          typeof entry.versionCode !== "number" || !Number.isSafeInteger(entry.versionCode) || entry.versionCode < 1 ||
          typeof entry?.version !== "string" || !entry.version.trim()) {
        throw new Error(localized("更新频道没有此应用的有效版本。", "The update channel has no valid entry for this app.", "O canal não informa uma versão válida para este aplicativo."));
      }
      published.set(true);
      if (entry.versionCode > release.versionCode) {
        latest.set(entry.version);
        apk.set(onlineApk(entry, release.id));
      }
      checked.set(true);
    } catch (cause) {
      const reason = cause instanceof Error ? cause.message : String(cause);
      error.set(isDuo ? "Não consegui consultar o GitHub. " + reason : reason);
    } finally {
      checking.set(false);
    }
  } };
}

// O cabeçalho e os ajustes observam a mesma consulta, inclusive após voltar ao app.
export const duoUpdates = newChannel();
export function createUpdateCheck() {
  return isDuo ? duoUpdates : newChannel();
}

// The animated wave and round caps follow Morphe's Material 3 progress treatment.
function UpdateRing(props: { label: string; percent?: number }) {
  const frame = signal(0);
  effect(() => {
    if (lifecycle() !== "active" || reduceMotion()) return;
    const start = Date.now();
    const timer = setInterval(() => frame.set((Date.now() - start) / 1000), 32);
    return () => clearInterval(timer);
  });
  return (
    <View role="progressbar" accessibilityLabel={props.label} class="w-16 h-16 items-center justify-center relative shrink-0">
      <Canvas class="absolute inset-0" draw={(cx, { width, height }) => {
        const time = frame();
        const x = width / 2;
        const y = height / 2;
        const radius = Math.min(x, y) - 6;
        const known = typeof props.percent === "number";
        const portion = known ? Math.min(100, Math.max(0, props.percent ?? 0)) / 100 : .32 + .07 * Math.sin(time * 3);
        const start = -Math.PI / 2 + (known ? 0 : time * 3.8);
        cx.clearRect(0, 0, width, height);
        cx.lineWidth = 4;
        cx.lineCap = "round";
        cx.strokeStyle = token("manager-line");
        cx.beginPath(); cx.arc(x, y, radius, 0, 2 * Math.PI); cx.stroke();
        if (portion === 0) return;
        cx.strokeStyle = token("manager-selected-line");
        cx.beginPath();
        const points = Math.max(2, Math.ceil(portion * 80));
        const amplitude = reduceMotion() ? 0 : known && portion === 1 ? .75 : 1.8;
        for (let index = 0; index <= points; index++) {
          const angle = start + index / points * portion * 2 * Math.PI;
          const offset = radius + Math.sin(angle * 8 - time * 8) * amplitude;
          const px = x + Math.cos(angle) * offset;
          const py = y + Math.sin(angle) * offset;
          if (index === 0) cx.moveTo(px, py);
          else cx.lineTo(px, py);
        }
        cx.stroke();
      }} />
      <If when={typeof props.percent === "number"}>
        <Text class="text-foreground text-xs font-semibold">{props.percent}%</Text>
      </If>
    </View>
  );
}

export function NixUpdateSettings(props: { channel: ReturnType<typeof createUpdateCheck> }) {
  type Command = "pick" | "play" | `download:${string}`;
  const action = signal<{ command: Command } | null>(null);
  const status = signal<UpdateStatus | null>(null);
  const confirming = signal(false);
  const android = platform.os === "android";
  const request = (next: Command) => {
    status.set(null);
    confirming.set(false);
    if (android) action.set({ command: next });
    else if (next === "play") void openUrl(playUrl).catch(cause => status.set({ phase: "error", error: String(cause) }));
  };
  const message = () => {
    const state = status();
    switch (state?.phase) {
      case "downloading": return localized("正在下载 APK…", "Downloading APK…", "Baixando APK…");
      case "reading": return localized("正在读取 APK…", "Reading APK…", "Preparando o APK…");
      case "verifying": return localized("Android 正在验证 APK…", "Android is verifying the APK…", "O Android está verificando o APK…");
      case "ready": return localized("APK 已准备。", "APK ready to install.", "APK preparado para instalação.");
      case "confirm": return localized("请在 Android 安装器中确认。", "Confirm in the Android installer.", "Confirme a atualização no instalador do Android.");
      case "permission": return localized("授予安装权限，然后重试。", "Allow installation, then try again.", "Autorize esta fonte no Android e repita a ação ao voltar.");
      case "installed": return localized("安装完成。", "Update installed.", "Atualização instalada.");
      case "cancelled": return localized("已取消。", "Update cancelled.", "Instalação cancelada.");
      case "error": return state.error?.startsWith("nix_update_")
        ? localized("无法准备更新。", "Could not prepare the update.", "Não foi possível preparar a atualização.") +
          ` (${state.error})` : state.error;
      default: return "";
    }
  };
  const channelMessage = () => {
    if (!props.channel.canCheck) return localized("尚未发布在线更新频道。", "An online update channel has not been published yet.", "O canal online de atualizações ainda não está publicado.");
    if (props.channel.checking()) return localized("正在检查…", "Checking for updates…", "Buscando atualizações…");
    if (props.channel.error()) return props.channel.error();
    const next = props.channel.latest();
    if (next) return localized(`新版本可用：${next}`, `New update available · ${next}`, `Nova atualização disponível · ${next}`);
    if (props.channel.checked() && !props.channel.published()) {
      return localized("尚无此版本的更新。", "No update has been published for this variant.", "Ainda não há atualização publicada para esta variante.");
    }
    if (props.channel.checked()) return localized("已是当前版本。", "NIX is up to date.", "O NIX está atualizado.");
    return "";
  };
  const preparing = () => status()?.phase === "downloading" || status()?.phase === "reading" || status()?.phase === "verifying";

  return (
    <SettingsCard icon="refresh" title={localized("应用更新", "App updates", "Atualizações")} description={"NIX & Amber · " + release.version + " (" + release.versionCode + ")"}>
      <If when={channelMessage()}>
        <Text testID="nix-update-channel-status" class={props.channel.latest() ? "text-primary text-sm font-semibold" : "text-muted-foreground text-sm"}>{channelMessage()}</Text>
      </If>
      <View class="gap-0.5">
        <If when={android}>
          <ActionButton position="top" menuIcon="folder" testID="nix-update-pick" label={localized("安装 APK", "Install APK", "Instalar APK")}
            kind="primary" disabled={Boolean(action())} onPress={() => request("pick")} />
        </If>
        <If when={isDuo} else={
        <ActionButton position={props.channel.canCheck || props.channel.apk() ? (android ? "middle" : "top") : (android ? "bottom" : "single")} menuIcon="apps" testID="nix-update-play" label={localized("打开 Play 商店", "Open Play Store", "Abrir Play Store")}
          disabled={Boolean(action())} onPress={() => request("play")} />
        }>
          <ActionButton position="middle" menuIcon="globe" testID="nix-update-github" label="Versões no GitHub"
            disabled={Boolean(action())} onPress={() => void openUrl(githubReleases).catch(() =>
              status.set({phase:"error",error:"Não consegui abrir o GitHub."}))} />
        </If>
        <If when={props.channel.canCheck}>
          <ActionButton position={props.channel.apk() ? "middle" : "bottom"} menuIcon="refresh" testID="nix-update-check" label={localized("检查更新", "Check for updates", "Buscar atualizações")}
            disabled={props.channel.checking() || Boolean(action())} onPress={() => void props.channel.refresh()} />
        </If>
        <If when={props.channel.apk()}>
          {(update) => <ActionButton position="bottom" menuIcon="download" testID="nix-update-download" kind="primary"
            label={localized("下载更新", "Download update", "Baixar atualização")} disabled={Boolean(action())}
            onPress={() => request(`download:${JSON.stringify(update())}`)} />}
        </If>
      </View>
      <If when={status()?.phase === "ready"}>
        <View class="flex-row flex-wrap gap-2">
          <ActionButton testID="nix-update-confirm" kind="primary" disabled={confirming()}
            label={localized("继续安装", "Continue installation", "Continuar instalação")} onPress={() => confirming.set(true)} />
          <ActionButton label={localized("取消", "Cancel", "Cancelar")} onPress={() => {
            action.set(null);
            status.set({ phase: "cancelled" });
          }} />
        </View>
      </If>
      <If when={status()?.phase === "downloading"}>
        <ActionButton label={localized("取消下载", "Cancel download", "Cancelar download")} onPress={() => {
          action.set(null);
          status.set({ phase: "cancelled" });
        }} />
      </If>
      <If when={message()}>
        <View class="flex-row gap-3 items-center">
          <If when={preparing()}><UpdateRing label={message() ?? ""} percent={status()?.percent} /></If>
          <Text class={status()?.phase === "error" ? "flex-1 text-destructive text-sm" : "flex-1 text-muted-foreground text-sm"}
            role={status()?.phase === "error" ? "alert" : undefined}>{message()}</Text>
        </View>
      </If>
      <If when={action()}>
        {(active) => {
          const request = active();
          return <ApkUpdate action={request.command} confirm={confirming()} style={{ width: 1, height: 1, opacity: 0 }}
            onStatus={(next) => {
              if (action() !== request) return;
              status.set(next);
              if (next.phase !== "downloading" && next.phase !== "reading" && next.phase !== "verifying" && next.phase !== "ready" && next.phase !== "confirm") action.set(null);
            }} />;
        }}
      </If>
    </SettingsCard>
  );
}
