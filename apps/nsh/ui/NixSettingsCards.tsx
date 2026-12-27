import { effect, Image, platform, signal, Text, View } from "nsh";
import { formatDate, localized, t } from "../i18n";
import { formatCalendarOptionLabel } from "../nix-google-calendar";
import type { NixPersonality } from "../nix-interactions";
import { nixAlbumLimit, nixMemoryLimit } from "../nix-journal";
import { formatNixReminderClock, nixReminderTitleLimit } from "../nix-reminders";
import { formatNixWeatherVoiceSummary } from "../nix-weather";
import type { createAppStore } from "../store";
import { ActionButton, LoadingIndicator, Panel, SelectField, SwitchRow, TextField } from "./Controls";
import { segmentPositionForIndex } from "../nix-theme-tokens";
import { ConnectedCard, SettingsCard } from "./SettingsControls";
import { duoThemeContext, type DuoPalette } from "./duo-theme";
import { NixPrismGame } from "./NixPrismGame";
import { NixAnimationLibrary } from "./NixAnimationLibrary";

type Store = ReturnType<typeof createAppStore>;

export function NixPersonalitySettings(props: { store: Store; amber?: boolean }) {
  const title = () => props.amber ? localized("Amber 性格", "Amber personality", "Personalidade da Amber") : t("nixPersonality");
  const moods = (): Array<{ value: NixPersonality; title: string }> => [
    { value: "calmo", title: localized("平静", "Calm", props.amber ? "Calma" : "Calmo") },
    { value: "brincalhao", title: localized("顽皮", "Playful", props.amber ? "Brincalhona" : "Brincalhão") },
    { value: "quieto", title: localized("安静", "Quiet", props.amber ? "Quietinha" : "Quietão") },
    { value: "rabugento", title: localized("暴躁", "Grumpy", props.amber ? "Rabugenta" : "Rabugento") },
    { value: "melancolico", title: localized("忧郁", "Melancholic", props.amber ? "Melancólica" : "Melancólico") },
    { value: "ansioso", title: localized("紧张", "Nervous", props.amber ? "Nervosa" : "Nervoso") },
  ];
  return <SettingsCard icon="sparkle" title={title()}>
    <SelectField moods={props.amber ? "amber" : "nix"}
      testID={props.amber ? "amber-personality-select" : "nix-personality-select"} accessibilityLabel={title()}
      value={props.amber ? props.store.amberPersonality() : props.store.nixPersonality()} items={moods()}
      onChange={(value) => props.amber ? props.store.setAmberPersonality(value) : props.store.setNixPersonality(value)} />
  </SettingsCard>;
}

export function NixWeatherSettings(props: { store: Store }) {
  const draftCity = signal(props.store.nixWeatherCity());
  let lastStoreCity = props.store.nixWeatherCity();
  effect(() => {
    const next = props.store.nixWeatherCity();
    if (next !== lastStoreCity) {
      lastStoreCity = next;
      draftCity.set(next);
    }
  });
  return <SettingsCard icon="cloud" title={t("nixWeatherTitle")}>
    <TextField
      testID="nix-weather-city-input"
      compact={true}
      maxLength={80}
      label={t("nixWeatherCityLabel")}
      placeholder={t("nixWeatherCityPlaceholder")}
      value={draftCity()}
      onChange={(value) => draftCity.set(value)}
      onSubmit={() => void props.store.setNixWeatherCity(draftCity())}
    />
    <View class="flex-row flex-wrap gap-2">
      <ActionButton
        fullWidth={Boolean(duoThemeContext())} testID="nix-weather-save"
        compact={true}
        kind="primary"
        label={t("nixWeatherSave")}
        disabled={props.store.nixWeatherBusy()}
        onPress={() => void props.store.setNixWeatherCity(draftCity())}
      />
    </View>
    <SwitchRow
      testID="nix-weather-show-face"
      label={t("nixWeatherShowFace")}
      description={t("nixWeatherShowFaceDescription")}
      checked={props.store.nixWeatherEnabled()}
      onChange={(enabled) => void props.store.setNixWeatherEnabled(enabled)}
    />
    <If when={Boolean(props.store.nixWeather())}>
      <Text testID="nix-weather-summary" class="text-foreground text-xs">
        {formatNixWeatherVoiceSummary(props.store.nixWeather()!, props.store.effectiveLocale())}
      </Text>
    </If>
    <If when={Boolean(props.store.nixWeatherError())}>
      <Text role="alert" class="text-destructive text-xs">{props.store.nixWeatherError()}</Text>
    </If>
  </SettingsCard>;
}

export function NixRemindersSettings(props: { store: Store }) {
  const titleDraft = signal("");
  const minutesDraft = signal("15");
  const pending = () => props.store.nixReminderItems().filter((item) => !item.delivered);

  async function addReminder(delayOverride?: number) {
    const minutes = delayOverride ?? Number(minutesDraft().replace(",", "."));
    try {
      await props.store.scheduleNixReminder({
        title: titleDraft(),
        delayMinutes: Number.isFinite(minutes) ? minutes : undefined,
      });
      titleDraft.set("");
    } catch {
      // Erro já registrado em nixReminderError com etapa, código e causa
    }
  }

  return <SettingsCard icon="clock" title={t("nixRemindersTitle")}>
    <TextField
      testID="nix-reminder-title-input"
      compact={true}
      maxLength={nixReminderTitleLimit}
      label={t("nixRemindersTitleLabel")}
      placeholder={t("nixRemindersTitlePlaceholder")}
      value={titleDraft()}
      onChange={(value) => titleDraft.set(value)}
      onSubmit={() => { if (titleDraft().trim()) void addReminder(); }}
    />
    <TextField
      testID="nix-reminder-minutes-input"
      compact={true}
      maxLength={6}
      label={t("nixRemindersMinutesLabel")}
      placeholder="15"
      value={minutesDraft()}
      onChange={(value) => minutesDraft.set(value)}
      onSubmit={() => { if (titleDraft().trim()) void addReminder(); }}
    />
    <View class="gap-2">
      <ActionButton
        testID="nix-reminder-add"
        fullWidth={true}
        compact={true}
        kind="primary"
        label={t("nixRemindersAdd")}
        disabled={props.store.nixReminderBusy() || !titleDraft().trim()}
        onPress={() => void addReminder()}
      />
      <View class="flex-row gap-2">
        <View class="flex-1">
          <ActionButton compact={true} kind="quiet" fullWidth={true} label="5 min"
            disabled={props.store.nixReminderBusy() || !titleDraft().trim()}
            onPress={() => void addReminder(5)} />
        </View>
        <View class="flex-1">
          <ActionButton compact={true} kind="quiet" fullWidth={true} label="30 min"
            disabled={props.store.nixReminderBusy() || !titleDraft().trim()}
            onPress={() => void addReminder(30)} />
        </View>
      </View>
      <If when={platform.os === "android" && props.store.nixAndroidNotificationPermission() !== "granted"}>
        <ActionButton
          menuIcon="clock" menuHint="Permissão do Android" testID="nix-reminder-permission"
          compact={true}
          label={t("nixRemindersPermissionGrant")}
          onPress={() => void props.store.requestNixNotificationPermission()}
        />
      </If>
    </View>
    <If when={platform.os === "android" && props.store.nixAndroidNotificationPermission() === "denied"}>
      <Text class="text-muted-foreground text-sm">{t("nixRemindersPermissionDenied")}</Text>
    </If>
    <If when={pending().length === 0}>
      <Text class="text-muted-foreground text-sm">{t("nixRemindersEmpty")}</Text>
    </If>
    <If when={pending().length > 0}>
      <View style={{ gap: 2 }}>
        <Each of={pending()} key={(item) => String(item.id)}>{(item, index) => (
          <ConnectedCard position={segmentPositionForIndex(index(), pending().length)}>
            <View class="flex-row items-center justify-between gap-2">
              <Text class="flex-1 text-foreground text-sm">
                {item().title} · {formatNixReminderClock(item().dueAt, props.store.effectiveLocale())}
              </Text>
              <ActionButton
                compact={true}
                kind="danger"
                label={localized("取消", "Cancel", "Cancelar")}
                accessibilityLabel={localized(`取消提醒 ${item().title}`, `Cancel reminder ${item().title}`, `Cancelar lembrete ${item().title}`)}
                disabled={props.store.nixReminderBusy()}
                onPress={() => void props.store.removeNixReminder(item().id)}
              />
            </View>
          </ConnectedCard>
        )}</Each>
      </View>
    </If>
    <If when={Boolean(props.store.nixReminderError())}>
      <Text role="alert" class="text-destructive text-xs">{props.store.nixReminderError()}</Text>
    </If>
  </SettingsCard>;
}

export function NixNotificationReaderSettings(props: { store: Store }) {
  return <SettingsCard icon="message" title={t("nixNotifyReadTitle")}>
    <View style={{ gap: 2 }}>
      <ConnectedCard icon="message" position={props.store.nixNotificationReadEnabled() ? "top" : "single"}>
        <SwitchRow variant="bare"
          testID="nix-notify-read-enable"
          label={t("nixNotifyReadEnable")}
          description={t("nixNotifyReadDescription")}
          checked={props.store.nixNotificationReadEnabled()}
          onChange={(enabled) => void props.store.setNixNotificationReadEnabled(enabled)}
        />
      </ConnectedCard>
      <If when={props.store.nixNotificationReadEnabled()}>
        <ConnectedCard icon="microphone" position="bottom">
          <SwitchRow variant="bare"
            testID="nix-notify-read-speak"
            label={t("nixNotifyReadSpeak")}
            description={t("nixNotifyReadSpeakDescription")}
            checked={props.store.nixNotificationSpeakEnabled()}
            onChange={(enabled) => void props.store.setNixNotificationSpeakEnabled(enabled)}
          />
        </ConnectedCard>
      </If>
    </View>
    <If when={platform.os === "android"}>
      <View class="gap-1.5 items-start">
        <Text class="text-muted-foreground text-sm">
          {props.store.nixAndroidNotificationAccess() ? t("nixNotifyAccessGranted") : t("nixNotifyAccessMissing")}
        </Text>
        <If when={!props.store.nixAndroidNotificationAccess()}>
          <ActionButton
            menuIcon="message" menuHint="Permissão do Android" testID="nix-notify-access-open"
            compact={true}
            label={t("nixNotifyAccessOpen")}
            onPress={() => void props.store.openNixNotificationAccess()}
          />
        </If>
      </View>
    </If>
    <If when={Boolean(props.store.nixLastNotification())}>
      <Text testID="nix-last-notification" class="text-foreground text-xs">{props.store.nixLastNotification()}</Text>
    </If>
    <If when={Boolean(props.store.nixNotificationError())}>
      <Text role="alert" class="text-destructive text-xs">{props.store.nixNotificationError()}</Text>
    </If>
  </SettingsCard>;
}

export function NixGoogleCalendarSettings(props: { store: Store; duoTheme?: DuoPalette }) {
  const store = props.store;
  const duo = () => props.duoTheme ?? duoThemeContext();
  const android = platform.os === "android";
  const permission = () => store.nixAndroidCalendarPermission();
  const googleCalendars = () => store.nixGoogleCalendars().filter((item) => item.isGoogle);
  const config = () => store.nixGoogleCalendarConfig();
  const pendingCount = () => store.nixGoogleCalendarPendingCount();
  const busy = () => store.nixGoogleCalendarBusy();
  const calendarBadge = () =>
    !android
      ? localized("仅 Android", "Android only", "Somente Android")
      : permission() === "granted"
        ? localized("已允许", "Allowed", "Permitido")
        : permission() === "denied"
          ? localized("已拒绝", "Denied", "Permissão negada")
          : localized("需要权限", "Permission required", "Requer permissão");
  const calendarBadgeTone = (): "neutral" | "ok" | "warn" =>
    !android ? "neutral" : permission() === "granted" ? "ok" : "warn";

  return <SettingsCard
    icon="clock"
    title={t("nixGoogleCalendarTitle")}
    badge={duo() ? calendarBadge() : undefined}
    badgeTone={calendarBadgeTone()}
    description={t("nixGoogleCalendarDescription")}
  >
    <If when={!android}>
      <Text class="text-muted-foreground text-sm">{t("nixGoogleCalendarUnsupported")}</Text>
      <ActionButton
        menuIcon="globe" menuHint="Abrir no navegador" testID="nix-google-calendar-open-web"
        compact={true}
        label={t("nixGoogleCalendarOpenApp")}
        onPress={() => void store.openNixGoogleCalendarApp()}
      />
    </If>
    <If when={android}>
      <If when={permission() !== "granted"}>
        <View class={duo() ? "gap-2.5" : "gap-2 items-start"}>
          <If when={permission() === "denied"}>
            <Text class="text-muted-foreground text-sm" style={duo() ? { color: duo()!.muted } : undefined}>{t("nixGoogleCalendarPermissionDenied")}</Text>
          </If>
          <ActionButton
            testID="nix-google-calendar-permission"
            compact={!duo()}
            fullWidth={Boolean(duo())}
            kind="primary"
            label={t("nixGoogleCalendarPermissionGrant")}
            disabled={busy()}
            onPress={() => void store.requestNixCalendarPermission()}
          />
        </View>
      </If>
      <If when={permission() === "granted"}>
        <SwitchRow
          testID="nix-google-calendar-enable"
          label={t("nixGoogleCalendarEnable")}
          description={t("nixGoogleCalendarEnableDescription")}
          checked={config().enabled}
          disabled={busy()}
          onChange={(enabled) => void store.setNixGoogleCalendarEnabled(enabled)}
        />
        <If when={googleCalendars().length > 0}>
          <SelectField
            testID="nix-google-calendar-select"
            accessibilityLabel={t("nixGoogleCalendarSelect")}
            value={config().calendarId || googleCalendars()[0]?.id || ""}
            items={googleCalendars().map((cal) => ({
              value: cal.id,
              title: formatCalendarOptionLabel(cal),
            }))}
            disabled={busy()}
            onChange={(value) => void store.selectNixGoogleCalendar(value)}
          />
        </If>
        <If when={!busy() && googleCalendars().length === 0}>
          <Text class="text-muted-foreground text-sm" style={duo() ? { color: duo()?.muted } : undefined}>{t("nixGoogleCalendarEmpty")}</Text>
        </If>
        <View class={duo() ? "gap-0.5" : "flex-row flex-wrap gap-2"}>
          <ActionButton
            menuIcon="cloud" position="top" testID="nix-google-calendar-sync-now"
            compact={true}
            kind="primary"
            label={pendingCount() > 0 ? `${t("nixGoogleCalendarSyncNow")} (${pendingCount()})` : t("nixGoogleCalendarSyncNow")}
            disabled={busy() || !config().calendarId}
            onPress={() => void store.syncNixAgendaToGoogle()}
          />
          <ActionButton
            menuIcon="refresh" position="middle" testID="nix-google-calendar-refresh"
            compact={true}
            label={t("nixGoogleCalendarRefresh")}
            disabled={busy()}
            onPress={() => void store.refreshNixGoogleCalendars({ autoSelect: !config().calendarId })}
          />
          <ActionButton
            position="bottom" menuIcon="apps" menuHint="Aplicativo de agenda" testID="nix-google-calendar-open-app"
            compact={true}
            label={t("nixGoogleCalendarOpenApp")}
            onPress={() => void store.openNixGoogleCalendarApp()}
          />
        </View>
      </If>
      <If when={busy()}>
        <LoadingIndicator inline={true} label={localized("正在同步 Google 日历…", "Syncing Google Calendar…", "Sincronizando com o Google Agenda…")} />
      </If>
      <If when={Boolean(store.nixGoogleCalendarStatus()) && !busy()}>
        <Text testID="nix-google-calendar-status" class="text-foreground text-xs" style={duo() ? { color: duo()?.text } : undefined}>{store.nixGoogleCalendarStatus()}</Text>
      </If>
      <If when={Boolean(store.nixGoogleCalendarError())}>
        <Text role="alert" class="text-destructive text-xs">{store.nixGoogleCalendarError()}</Text>
      </If>
    </If>
  </SettingsCard>;
}

export function NixCameraSettings(props: { store: Store }) {
  return <View class="gap-4"><SettingsCard icon="camera" title="Câmera">
    <View class={duoThemeContext() ? "gap-0.5" : "flex-row flex-wrap gap-2"}>
      <ActionButton position="top" menuIcon="person" menuHint="Câmera frontal" label={t("nixSelfie")} disabled={props.store.nixCameraBusy()}
        onPress={() => void props.store.takeNixPhoto()} />
      <ActionButton position="middle" menuIcon="camera" menuHint="Câmera traseira" label={t("nixRearPhoto")} disabled={props.store.nixCameraBusy()}
        onPress={() => void props.store.takeNixPhoto("back")} />
      <NixAlbum store={props.store} />
    </View>
  </SettingsCard>
  <SettingsCard icon="eye" title="Visão e gestos">
    <View class={duoThemeContext() ? "gap-0.5" : "flex-row flex-wrap gap-2"}>
      <ActionButton position="top" menuIcon="eye" menuHint="Descrever a cena" testID="nix-camera-describe" label={t("nixLookScene")} disabled={props.store.nixCameraBusy()}
        onPress={() => void props.store.lookWithNixCamera({ facing: "front", mode: "describe" })} />
      <ActionButton position="bottom" menuIcon="scan" menuHint="Usar a câmera traseira" testID="nix-camera-read-text" label={t("nixReadText")} disabled={props.store.nixCameraBusy()}
        onPress={() => void props.store.lookWithNixCamera({ facing: "back", mode: "read_text" })} />
    </View>
    <View class="gap-1.5 items-start">
      <If when={props.store.nixCameraActive()} else={
        <ActionButton menuIcon="video" menuHint="Câmera frontal" testID="nix-camera-start" label={t("nixStartGestures")} disabled={props.store.nixCameraBusy()}
          onPress={() => void props.store.startNixCamera()} />
      }>
        <ActionButton menuIcon="stop" menuHint="Encerrar acompanhamento" testID="nix-camera-stop" kind="danger" label={t("nixStopGestures")}
          onPress={props.store.stopNixCamera} />
      </If>
      <Text class="text-muted-foreground text-sm">{t("nixGestureDescription")}</Text>
    </View>
    <SwitchRow
      testID="nix-camera-continuous-vision"
      label={t("nixContinuousVision")}
      description={t("nixContinuousVisionDescription")}
      checked={props.store.nixContinuousVision()}
      onChange={(enabled) => void props.store.setNixContinuousVision(enabled)}
    />
    <If when={Boolean(props.store.nixVisionSummary())}>
      <Text testID="nix-vision-summary" class="text-foreground text-xs">{props.store.nixVisionSummary()}</Text>
    </If>
    <If when={Boolean(props.store.nixCameraError())}>
      <Text role="alert" class="text-destructive text-xs">{props.store.nixCameraError()}</Text>
    </If>
  </SettingsCard></View>;
}

function NixAlbum(props: { store: Store }) {
  const journal = props.store.nixJournal;
  const open = signal(false);
  const index = signal(0);
  const deleting = signal(false);
  const error = signal("");
  const photo = () => journal.photos()[index()];
  const title = () => localized("NIX 相册", "NIX album", "Álbum do NIX");

  async function deletePhoto() {
    const current = photo();
    if (!current || deleting()) return;
    deleting.set(true);
    error.set("");
    try {
      await journal.deletePhoto(current.id);
      index.set(Math.max(0, Math.min(index(), journal.photos().length - 1)));
    } catch (cause) {
      error.set(String(cause));
    } finally {
      deleting.set(false);
    }
  }

  return <>
    <ActionButton position="bottom" menuIcon="grid" menuHint="Fotos neste aparelho" testID="nix-settings-album" label={title()} onPress={() => {
      index.set(0);
      error.set("");
      open.set(true);
    }} />
    <If when={open()}>
      <Panel open={true} title={title()} onClose={() => open.set(false)} wide={true} height={460}>
        <Text class="text-muted-foreground text-sm">
          {localized(`设备上最多保留 ${nixAlbumLimit} 张最近照片。`, `Keeps up to ${nixAlbumLimit} recent photos on this device.`, `Guarda até ${nixAlbumLimit} fotos recentes neste aparelho.`)}
        </Text>
        <If when={Boolean(photo())} else={
          <Text class="text-muted-foreground text-sm">{localized("还没有照片。", "No photos yet.", "Você ainda não tirou fotos.")}</Text>
        }>
          <Image src={photo()?.image ?? ""} class="h-44 w-full rounded-xl bg-muted object-contain"
            accessibilityLabel={localized("相册照片", "Album photo", "Foto do álbum")} />
          <Text class="text-foreground text-sm">
            {index() + 1} / {journal.photos().length}
            {photo()?.takenAt ? ` · ${formatDate(photo()!.takenAt!, { dateStyle: "short", timeStyle: "short" })}` : ""}
          </Text>
          <View class={duoThemeContext() ? "gap-0.5" : "flex-row flex-wrap gap-2"}>
            <ActionButton compact={true} label={localized("上一张", "Previous", "Anterior")}
              disabled={deleting() || index() === 0} onPress={() => index.update((value) => value - 1)} />
            <ActionButton compact={true} label={localized("下一张", "Next", "Próxima")}
              disabled={deleting() || index() + 1 >= journal.photos().length} onPress={() => index.update((value) => value + 1)} />
            <ActionButton compact={true} kind="danger" label={localized("删除照片", "Delete photo", "Apagar foto")}
              disabled={deleting()} onPress={() => void deletePhoto()} />
          </View>
        </If>
        <If when={Boolean(error())}><Text role="alert" class="text-destructive text-xs">{error()}</Text></If>
      </Panel>
    </If>
  </>;
}

export function NixDeskSettings(props: { store: Store }) {
  const journal = props.store.nixJournal;
  const panel = signal<"memory" | "game" | "animations" | null>(null);
  const note = signal("");
  const share = signal(false);
  const saving = signal(false);
  const error = signal("");
  const memoryTitle = () => localized("NIX 记忆", "NIX memory", "Memória do NIX");
  const gameTitle = () => localized("棱镜", "Prism", "Prisma");

  async function saveMemory() {
    if (saving()) return;
    saving.set(true);
    error.set("");
    try {
      await journal.saveMemory(note(), share());
      panel.set(null);
    } catch (cause) {
      error.set(String(cause));
    } finally {
      saving.set(false);
    }
  }

  return <SettingsCard icon="clock" title={localized("桌面伙伴", "Desk companion", "Companheiro de mesa")}>
    <View class={duoThemeContext() ? "gap-0.5" : "flex-row flex-wrap gap-2"}>
      <ActionButton position="top" menuIcon="folder" menuHint="O que lembrar" testID="nix-settings-memory" label={memoryTitle()} disabled={saving()} onPress={() => {
        note.set(journal.memory().note);
        share.set(journal.memory().useInGemini);
        error.set("");
        panel.set("memory");
      }} />
      <ActionButton position="middle" menuIcon="play" menuHint="Jogar agora" testID="nix-settings-game" label={localized("玩棱镜", "Play Prism", "Jogar Prisma")} onPress={() => panel.set("game")} />
      <ActionButton position="bottom" menuIcon="sparkle" menuHint="Expressões e movimentos" testID="nix-settings-animations" label={localized("动画", "Animations", "Animações")} onPress={() => panel.set("animations")} />
    </View>
    <If when={panel() === null && Boolean(error())}><Text role="alert" class="text-destructive text-xs">{error()}</Text></If>
    <If when={panel() === "memory"}>
      <Panel open={true} title={memoryTitle()} onClose={() => panel.set(null)} height={360}>
        <TextField compact={true} maxLength={nixMemoryLimit} label={localized("想让 NIX 记住什么？", "What should NIX remember?", "O que o NIX deve lembrar?")}
          value={note()} onChange={(value) => note.set(value)} placeholder={localized("例如：叫我 Momo", "For example: call me Momo", "Ex.: me chame de Momo")} />
        <SwitchRow label={localized("在 Gemini Live 中使用", "Use in Gemini Live", "Usar no Gemini Live")} checked={share()} onChange={(value) => share.set(value)} />
        <Text class="text-muted-foreground text-sm">
          {localized("记忆保存在此设备上。启用后，下次语音对话会将其发送给 Gemini。", "Saved on this device. Enable sharing to send this note to Gemini when a new voice conversation starts.", "A nota fica no aparelho. Ao ativar o envio, o Gemini recebe a nota no início de cada nova conversa por voz.")}
        </Text>
        <If when={Boolean(error())}><Text role="alert" class="text-destructive text-xs">{error()}</Text></If>
        <ActionButton compact={true} kind="primary" label={localized("保存记忆", "Save memory", "Salvar memória")} disabled={saving()} onPress={() => void saveMemory()} />
      </Panel>
    </If>
    <If when={panel() === "game"}>
      <Panel open={true} title={gameTitle()} onClose={() => panel.set(null)} height={320}>
        <NixPrismGame />
      </Panel>
    </If>
    <If when={panel() === "animations"}>
      <NixAnimationLibrary eyeColor={props.store.nixEyeColor()} onClose={() => panel.set(null)} />
    </If>
  </SettingsCard>;
}

