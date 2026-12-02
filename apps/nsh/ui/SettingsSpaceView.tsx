import { localized, t, type AppLocale, type LanguagePreference } from "../i18n";
import { effect, Image, Keyboard, Scroll, signal, Text, View, windowSize } from "nsh";
import { Button, Input } from "nsh/base";
import type { AppearancePreference, SettingsSection, TaskApprovalMode, createAppStore } from "../store";
import { SelectField, SwitchRow } from "./Controls";
import { NixCameraSettings, NixDeskSettings, NixPersonalitySettings } from "./NixSettingsCards";
import { NixGoogleAccountSettings } from "./NixGoogleAccountSettings";
import { NixLookSettings } from "./NixLookSettings";
import { ActionIcon, type ActionIconName } from "./HomeIcons";
import { RetainedPage } from "./RetainedPage";
import { ManagementGroup, ManagementRow, managementIndexWidth } from "./ManagementSurfaces";
import { SettingsCard, SettingsChoice } from "./SettingsControls";
import { createUpdateCheck, NixUpdateSettings } from "./NixUpdateSettings";
import { nixEyeColors, nixEyeSwatches, type NixEyeColor } from "../nix-eye-style";

const languageNames: Record<AppLocale, string> = {
  "pt-BR": "Português (Brasil)",
  "zh-CN": "简体中文",
  "en-US": "English",
};

const appearanceOptions: Array<{ id: AppearancePreference; label: () => string }> = [
  { id: "system", label: () => localized("系统", "System", "Sistema") },
  { id: "light", label: () => t("appearanceOptionLight") },
  { id: "dark", label: () => t("appearanceOptionDark") },
];

const approvalOptions = [
  { id: "ask", title: "taskApprovalAsk", description: "taskApprovalAskDescription" },
  { id: "local_auto", title: "taskApprovalLocalAuto", description: "taskApprovalLocalAutoDescription" },
  { id: "yolo", title: "taskApprovalYolo", description: "taskApprovalYoloDescription" },
] as const satisfies ReadonlyArray<{ id: TaskApprovalMode; title: string; description: string }>;

const eyeColorLabels: Record<NixEyeColor, () => string> = {
  original: () => localized("原色", "Original", "Original"),
  blue: () => localized("蓝色", "Blue", "Azul"),
  red: () => localized("红色", "Red", "Vermelho"),
  green: () => localized("绿色", "Green", "Verde"),
};

const voiceTextRepliesLabel = () => localized("用文字回复", "Reply in text", "Responder por texto");
const voiceTextRepliesDescription = () => localized(
  "用语音提问，在屏幕上阅读 NIX 的回复。",
  "Ask by voice and read NIX’s reply on screen.",
  "Pergunte por voz e leia a resposta do NIX na tela.",
);

const languageItems = (): Array<{ value: LanguagePreference; title: string }> => [
  { value: "system", title: t("systemDefault") },
  { value: "pt-BR", title: languageNames["pt-BR"] },
  { value: "zh-CN", title: languageNames["zh-CN"] },
  { value: "en-US", title: languageNames["en-US"] },
];

const categories: ReadonlyArray<{
  id: SettingsSection;
  group: "general" | "system";
  icon: ActionIconName;
  label: () => string;
  description: () => string;
  searchTerms: () => string;
}> = [
  { id: "appearance", group: "general", icon: "sun", label: () => t("appearance"),
    description: () => localized("主题、眼睛颜色和语言", "Theme, eye color and language", "Tema, cor dos olhos e idioma"),
    searchTerms: () => [...appearanceOptions.map(option => option.label()), ...Object.values(eyeColorLabels).map(label => label()), ...Object.values(languageNames),
      localized("颜色 字体 背景 文本", "color font background text", "cor fonte fundo texto cartões")].join(" ") },
  { id: "interactions", group: "general", icon: "sparkle", label: () => localized("互动", "Interactions", "Interações"),
    description: () => localized("性格、动作、动画和相机", "Personality, movement, animations and camera", "Personalidade, movimento, animações e câmera"),
    searchTerms: () => [
      t("nixSelfie"), t("nixRearPhoto"), t("nixStartGestures"),
      voiceTextRepliesLabel(), voiceTextRepliesDescription(),
      localized("记忆 棱镜 相册", "Memory Prism album", "Memória Prisma álbum"),
    ].join(" ") },
  { id: "account", group: "system", icon: "person", label: () => localized("账号", "Account", "Conta"),
    description: () => localized("Google 登录和备份", "Google sign-in and backup", "Login Google e backup"),
    searchTerms: () => localized("保存 恢复", "Save Restore", "Salvar Restaurar") },
  { id: "advanced", group: "system", icon: "shield", label: () => localized("高级", "Advanced", "Avançado"),
    description: () => localized("任务权限和确认", "Task permissions and approvals", "Permissões e aprovação de tarefas"),
    searchTerms: () => approvalOptions.map(option => `${t(option.title)} ${t(option.description)}`).join(" ") },
  { id: "updates", group: "system", icon: "refresh", label: () => localized("更新", "Updates", "Atualizações"),
    description: () => localized("APK 和 Play 商店", "APK and Play Store", "Instalação de APK e Play Store"),
    searchTerms: () => localized("版本 安装", "Version Install", "Versão Instalar Nova atualização") },
];

export function settingsSectionTitle(section: SettingsSection | null): string {
  return categories.find(item => item.id === section)?.label()
    ?? localized("设置", "Settings", "Configurações");
}

const searchable = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function SettingsSpaceView(props: { store: ReturnType<typeof createAppStore> }) {
  const store = props.store;
  const category = store.settingsSection;
  const search = signal("");
  const profilePhotoFailed = signal(false);
  effect(() => {
    store.googleSession()?.photoUrl;
    profilePhotoFailed.set(false);
  });
  const clockError = signal("");
  const updates = createUpdateCheck();
  void updates.refresh();
  effect(() => {
    if (!store.settingsSearchOpen()) search.set("");
  });
  const matches = (text: string) => {
    const copy = searchable(text);
    return searchable(search().trim()).split(/\s+/).every(part => copy.includes(part));
  };
  const matching = () => categories.filter(item => matches(`${item.label()} ${item.description()} ${item.searchTerms()}`));
  const clockLabel = () => localized("待机时钟", "Standby clock", "Relógio em espera");
  const clockDescription = () => localized("在待机时显示时间", "Shows the time while NIX is idle", "Mostra a hora enquanto o NIX está em espera");
  const showClock = () => matches(`${clockLabel()} ${clockDescription()}`);
  const searchLabel = () => localized("搜索设置", "Search settings", "Buscar nos Ajustes");
  const groupRows = (group: "general" | "system", icon: ActionIconName, title: () => string) => {
    const items = () => matching().filter(item => item.group === group);
    const withClock = () => group === "general" && showClock();
    return (
      <If when={items().length > 0 || withClock()}>
        <ManagementGroup icon={icon} title={title()}>
          <If when={withClock()}>
            <SwitchRow testID="nix-settings-clock" icon="clock" variant="glass" label={clockLabel()} description={clockDescription()}
              checked={store.nixJournal.clockEnabled()} onChange={enabled => {
                clockError.set("");
                void store.nixJournal.setClockEnabled(enabled).catch(error => clockError.set(String(error)));
              }} />
          </If>
          <Each of={items()} key={item => item.id}>
            {item => (
              <ManagementRow testID={`nix-settings-category-${item().id}`} title={item().label()}
                icon={item().icon} description={item().id === "updates" && updates.latest() ?
                  localized("有新版本可用", "New update available", "Nova atualização disponível") : item().description()}
                first={!withClock() && item().id === items()[0]?.id} last={item().id === items().at(-1)?.id}
                onPress={() => { Keyboard.dismiss(); store.openSettingsSection(item().id); }} />
            )}
          </Each>
        </ManagementGroup>
      </If>
    );
  };

  return (
    <View class="flex-1 min-h-0" style={{ maxWidth: windowSize().width >= 720 ? 730 : managementIndexWidth, width: "100%", alignSelf: "center" }}>
      <RetainedPage active={category() === null}>
        <Scroll testID="nix-settings-index" class="flex-1" contentClass="gap-4 pb-3">
          <Button testID="nix-settings-google-profile" onPress={() => store.openSettingsSection("account")}
            style={{ backgroundColor: store.nixLook().colors.surface, borderColor: store.nixLook().colors.accent }}
            class="min-h-16 flex-row items-center gap-3 rounded-3xl border border-manager-line bg-manager-glass px-4">
            <View class="w-11 h-11 shrink-0 rounded-full bg-manager-selected overflow-hidden items-center justify-center">
              <If when={Boolean(store.googleSession()?.photoUrl) && !profilePhotoFailed()} else={<ActionIcon name="person" size={20} />}>
                <Image src={store.googleSession()?.photoUrl ?? ""} class="w-11 h-11 rounded-full object-cover"
                  onError={() => profilePhotoFailed.set(true)} />
              </If>
            </View>
            <View class="flex-1 min-w-0">
              <Text class="text-foreground text-base font-semibold" style={{ color: store.nixLook().colors.foreground }}>
                {store.googleSession()?.name || localized("Google 账号", "Google Account", "Conta Google")}
              </Text>
              <Text class="text-muted-foreground text-sm" style={{ numberOfLines: 1, color: store.nixLook().colors.foreground }}>
                {store.googleSession()?.email || localized("登录和备份", "Sign-in and backup", "Login e backup")}
              </Text>
            </View>
            <ActionIcon name="move_right" size={17} />
          </Button>
          <If when={store.settingsSearchOpen()}>
            <View class="min-h-12 flex-row items-center gap-3 rounded-full bg-manager-glass border border-manager-line px-4">
              <ActionIcon name="search" tone="muted" size={20} />
              <Input testID="settings-search" accessibilityLabel={searchLabel()} placeholder={searchLabel()}
                autoFocus={true} value={search()} onChange={(event) => search.set(event.value)}
                class="flex-1 min-w-0 h-12 text-foreground text-sm placeholder:text-muted-foreground" />
              <If when={Boolean(search())}>
                <Button testID="clear-settings-search" onPress={() => search.set("")}
                  class="min-h-11 justify-center px-2">
                  <Text class="text-primary text-sm font-medium">{localized("清除", "Clear", "Limpar")}</Text>
                </Button>
              </If>
            </View>
          </If>
          {groupRows("general", "sparkle", () => localized("桌面伙伴", "Desk companion", "Companheiro de mesa"))}
          <If when={clockError()}><Text role="alert" class="px-4 text-destructive text-xs">{clockError()}</Text></If>
          {groupRows("system", "sliders", () => localized("系统", "System", "Sistema"))}
          <If when={matching().length === 0 && !showClock()}>
            <Text class="px-4 text-muted-foreground text-sm">{localized("没有找到设置", "No settings found", "Nenhum ajuste encontrado")}</Text>
          </If>
        </Scroll>
      </RetainedPage>

      <RetainedPage active={category() === "appearance"}>
        <Scroll testID="nix-settings-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
          <SettingsCard icon="sun" look={store.nixLook()} title={localized("主题", "Theme", "Tema")}
            description={t("currentlyActive", { value: t(store.appearance() === "dark" ? "appearanceOptionDark" : "appearanceOptionLight") })}>
            <View class="flex-row gap-1.5">
              <Each of={appearanceOptions} key={(option) => option.id}>
                {(option) => (
                  <SettingsChoice testID={`appearance-${option().id}`} label={option().label()}
                    selected={store.appearanceMode() === option().id} onPress={() => store.setAppearance(option().id)} />
                )}
              </Each>
            </View>
          </SettingsCard>

          <SettingsCard icon="eye" title={localized("眼睛颜色", "Eye color", "Cor dos olhos")}>
            <View class="flex-row flex-wrap gap-1.5">
              <Each of={nixEyeColors} key={(color) => color}>
                {(color) => (
                  <SettingsChoice testID={`eye-color-${color()}`} label={eyeColorLabels[color()]()}
                    swatch={nixEyeSwatches[color()]} selected={!store.nixLook().colors.eyes && store.nixEyeColor() === color()}
                    onPress={() => void store.setNixEyeColor(color())} />
                )}
              </Each>
            </View>
          </SettingsCard>
          <NixLookSettings store={store} />

          <SettingsCard icon="globe" title={t("language")}
            description={t("currentlyActive", { value: languageNames[store.effectiveLocale()] })}>
            <SelectField testID="language-select" accessibilityLabel={t("language")}
              items={languageItems()} value={store.languagePreference()}
              onChange={(next) => void store.setLanguagePreference(next)} />
            <Text class="text-muted-foreground text-xs">{t("languageDescription")}</Text>
          </SettingsCard>
        </Scroll>
      </RetainedPage>

      <RetainedPage active={category() === "interactions"}>
        <Scroll testID="nix-settings-interactions-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
          <SwitchRow testID="nix-voice-text-replies" icon="microphone" label={voiceTextRepliesLabel()}
            description={voiceTextRepliesDescription()} checked={store.voiceTextReplies()}
            disabled={!store.ready() || store.savingVoiceTextReplies()}
            onChange={(enabled) => void store.setVoiceTextReplies(enabled)} />
          <NixPersonalitySettings store={store} />
          <NixDeskSettings store={store} />
          <NixCameraSettings store={store} />
        </Scroll>
      </RetainedPage>

      <RetainedPage active={category() === "account"}>
        <Scroll testID="nix-settings-account-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
          <NixGoogleAccountSettings store={store} />
        </Scroll>
      </RetainedPage>

      <RetainedPage active={category() === "advanced"}>
        <Scroll testID="nix-settings-advanced-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
          <SettingsCard icon="shield" title={t("taskApprovalMode")} description={t("taskApprovalModeDescription")}>
            <View class="gap-1.5">
              <Each of={approvalOptions} key={(option) => option.id}>
                {(option) => (
                  <SettingsChoice testID={`task-approval-${option().id}`} label={t(option().title)} description={t(option().description)}
                    selected={store.taskApprovalMode() === option().id} onPress={() => store.setTaskApprovalMode(option().id)} />
                )}
              </Each>
            </View>
          </SettingsCard>
        </Scroll>
      </RetainedPage>
      <RetainedPage active={category() === "updates"}>
        <Scroll testID="nix-settings-updates-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
          <NixUpdateSettings channel={updates} />
        </Scroll>
      </RetainedPage>
    </View>
  );
}
