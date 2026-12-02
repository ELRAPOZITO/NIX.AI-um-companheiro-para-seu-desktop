import { Image, platform, signal, Text, View } from "nsh";
import { formatDate, localized, t } from "../i18n";
import type { NixPersonality } from "../nix-interactions";
import { nixAlbumLimit, nixMemoryLimit } from "../nix-journal";
import type { createAppStore } from "../store";
import { ActionButton, Panel, SelectField, SwitchRow, TextField } from "./Controls";
import { SettingsCard } from "./SettingsControls";
import { NixPrismGame } from "./NixPrismGame";
import { NixAnimationLibrary } from "./NixAnimationLibrary";

type Store = ReturnType<typeof createAppStore>;

export function NixPersonalitySettings(props: { store: Store }) {
  const moods = (): Array<{ value: NixPersonality; title: string }> => [
    { value: "calmo", title: localized("平静", "Calm", "Calmo") },
    { value: "brincalhao", title: localized("顽皮", "Playful", "Brincalhão") },
    { value: "quieto", title: localized("安静", "Quiet", "Quietão") },
    { value: "rabugento", title: localized("暴躁", "Grumpy", "Rabugento") },
    { value: "melancolico", title: localized("忧郁", "Melancholic", "Melancólico") },
    { value: "ansioso", title: localized("紧张", "Nervous", "Nervoso") },
  ];
  return <SettingsCard icon="sparkle" title={t("nixPersonality")}>
    <SelectField testID="nix-personality-select" accessibilityLabel={t("nixPersonality")}
      value={props.store.nixPersonality()} items={moods()}
      onChange={(value) => props.store.setNixPersonality(value)} />
  </SettingsCard>;
}

export function NixCameraSettings(props: { store: Store }) {
  return <SettingsCard icon="camera" title={t("nixCamera")}>
    <View class="flex-row flex-wrap gap-2">
      <ActionButton label={t("nixSelfie")} disabled={props.store.nixCameraBusy()}
        onPress={() => void props.store.takeNixPhoto()} />
      <ActionButton label={t("nixRearPhoto")} disabled={props.store.nixCameraBusy()}
        onPress={() => void props.store.takeNixPhoto("back")} />
      <NixAlbum store={props.store} />
    </View>
    <View class="gap-1.5 items-start">
      <ActionButton label={t("nixStartGestures")} disabled={props.store.nixCameraBusy()}
        onPress={() => void props.store.startNixCamera()} />
      <Text class="text-muted-foreground text-xs">{t("nixGestureDescription")}</Text>
    </View>
    <If when={Boolean(props.store.nixCameraError())}>
      <Text role="alert" class="text-destructive text-xs">{props.store.nixCameraError()}</Text>
    </If>
  </SettingsCard>;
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
    <ActionButton testID="nix-settings-album" label={title()} onPress={() => {
      index.set(0);
      error.set("");
      open.set(true);
    }} />
    <If when={open()}>
      <Panel open={true} title={title()} onClose={() => open.set(false)} wide={true} height={460}>
        <Text class="text-muted-foreground text-xs">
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
          <View class="flex-row flex-wrap gap-2">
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
    <If when={platform.os === "android"}>
      <SwitchRow testID="nix-settings-motion" label={localized("响应手机移动", "React to phone movement", "Reagir ao movimento")}
        checked={props.store.nixMotionEnabled()} onChange={props.store.setNixMotionEnabled} />
    </If>
    <View class="flex-row flex-wrap gap-2">
      <ActionButton testID="nix-settings-memory" label={memoryTitle()} disabled={saving()} onPress={() => {
        note.set(journal.memory().note);
        share.set(journal.memory().useInGemini);
        error.set("");
        panel.set("memory");
      }} />
      <ActionButton testID="nix-settings-game" label={localized("玩棱镜", "Play Prism", "Jogar Prisma")} onPress={() => panel.set("game")} />
      <ActionButton testID="nix-settings-animations" label={localized("动画", "Animations", "Animações")} onPress={() => panel.set("animations")} />
    </View>
    <If when={panel() === null && Boolean(error())}><Text role="alert" class="text-destructive text-xs">{error()}</Text></If>
    <If when={panel() === "memory"}>
      <Panel open={true} title={memoryTitle()} onClose={() => panel.set(null)} height={360}>
        <TextField compact={true} maxLength={nixMemoryLimit} label={localized("想让 NIX 记住什么？", "What should NIX remember?", "O que o NIX deve lembrar?")}
          value={note()} onChange={(value) => note.set(value)} placeholder={localized("例如：叫我 Momo", "For example: call me Momo", "Ex.: me chame de Momo")} />
        <SwitchRow label={localized("在 Gemini Live 中使用", "Use in Gemini Live", "Usar no Gemini Live")} checked={share()} onChange={(value) => share.set(value)} />
        <Text class="text-muted-foreground text-xs">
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

