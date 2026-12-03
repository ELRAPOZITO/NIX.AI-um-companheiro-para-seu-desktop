import { localized, t, type AppLocale, type LanguagePreference } from "../i18n";
import { Canvas, effect, Image, Keyboard, Scroll, signal, Text, View, windowSize } from "nsh";
import { Button, Input } from "nsh/base";
import release from "../generated/nix-release";
import type { AppearancePreference, SettingsSection, TaskApprovalMode, createAppStore } from "../store";
import { SelectField, SwitchRow } from "./Controls";
import { NixCameraSettings, NixDeskSettings, NixPersonalitySettings } from "./NixSettingsCards";
import { NixGoogleAccountSettings } from "./NixGoogleAccountSettings";
import { NixLookSettings } from "./NixLookSettings";
import { ActionIcon, type ActionIconName } from "./HomeIcons";
import { RetainedPage } from "./RetainedPage";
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
const colorsAndTextLabel = () => localized("颜色和文字", "Colors and text", "Cores e texto");
const preferencesBackupLabel = () => localized("偏好设置备份", "Preferences backup", "Backup de preferências");

const languageItems = (): Array<{ value: LanguagePreference; title: string }> => [
  { value: "system", title: t("systemDefault") },
  { value: "pt-BR", title: languageNames["pt-BR"] },
  { value: "zh-CN", title: languageNames["zh-CN"] },
  { value: "en-US", title: languageNames["en-US"] },
];

const categories: ReadonlyArray<{
  id: SettingsSection;
  icon: ActionIconName;
  label: () => string;
  description: () => string;
  searchTerms: () => string;
}> = [
  { id: "appearance", icon: "palette", label: () => t("appearance"),
    description: () => localized("主题、眼睛颜色和语言", "Theme, eye color and language", "Tema, cor dos olhos e idioma"),
    searchTerms: () => [colorsAndTextLabel(), ...appearanceOptions.map(option => option.label()), ...Object.values(eyeColorLabels).map(label => label()), ...Object.values(languageNames),
      localized("颜色 字体 背景 文本", "color font background text", "cor fonte fundo texto cartões")].join(" ") },
  { id: "interactions", icon: "sparkle", label: () => localized("互动", "Interactions", "Interações"),
    description: () => localized("性格、动作、动画和相机", "Personality, movement, animations and camera", "Personalidade, movimento, animações e câmera"),
    searchTerms: () => [
      t("nixSelfie"), t("nixRearPhoto"), t("nixStartGestures"),
      voiceTextRepliesLabel(), voiceTextRepliesDescription(),
      localized("记忆 棱镜 相册", "Memory Prism album", "Memória Prisma álbum"),
    ].join(" ") },
  { id: "account", icon: "person", label: () => localized("Google 账号", "Google Account", "Conta Google"),
    description: () => localized("Google 登录和备份", "Google sign-in and backup", "Login Google e backup"),
    searchTerms: () => `${preferencesBackupLabel()} ${localized("保存 恢复", "Save Restore", "Salvar restaurar")}` },
  { id: "updates", icon: "download", label: () => localized("更新", "Updates", "Atualizações"),
    description: () => localized("APK 和 Play 商店", "APK and Play Store", "Instalação de APK e Play Store"),
    searchTerms: () => localized("版本 安装", "Version Install", "Versão Instalar Nova atualização") },
  { id: "advanced", icon: "sliders", label: () => localized("高级", "Advanced", "Avançado"),
    description: () => localized("任务权限和确认", "Task permissions and approvals", "Permissões e aprovação de tarefas"),
    searchTerms: () => approvalOptions.map(option => `${t(option.title)} ${t(option.description)}`).join(" ") },
];

const startLabel = () => localized("主页", "Home", "Início");
const navigation = [{ id: null, icon: "grid", label: startLabel } as const, ...categories];
const darkMenu = {
  page: "#171521", panel: "#242032", profile: "#29243a", nav: "#1f1a2d", text: "#fbf5ff",
  muted: "#c5b8d6", border: "#3d344f", accent: "#d0adff", selected: "#3c2c53", device: "#33274c",
};
const lightMenu: typeof darkMenu = {
  page: "#f4f1fa", panel: "#fffaff", profile: "#fcf6ff", nav: "#efebf7", text: "#292136",
  muted: "#665b76", border: "#ded4eb", accent: "#5d378d", selected: "#eee0fc", device: "#e7d8f7",
};

export function settingsSearchNeedsSpace(store: ReturnType<typeof createAppStore>): boolean {
  return store.settingsSearchOpen() && windowSize().height < 280;
}

function NixSettingsEyes(props: { small?: boolean; color: string }) {
  const diameter = () => props.small ? 7 : 21;
  const eyeStyle = () => ({ width: diameter(), height: diameter(), backgroundColor: props.color });
  return (
    <View class="shrink-0 flex-row items-center justify-center" style={{
      width: props.small ? 43 : 91, height: props.small ? 43 : 58,
      gap: props.small ? 5 : 15, backgroundColor: "#211d2c", borderRadius: props.small ? 15 : 14,
    }}>
      <View class="rounded-full" style={eyeStyle()} />
      <View class="rounded-full" style={eyeStyle()} />
    </View>
  );
}

export function settingsSectionTitle(section: SettingsSection | null): string {
  return categories.find(item => item.id === section)?.label()
    ?? localized("设置", "Settings", "Configurações");
}

const searchable = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function SettingsSpaceView(props: { store: ReturnType<typeof createAppStore>; availableWidth: number }) {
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
  const colors = () => {
    const defaults = store.appearance() === "dark" ? darkMenu : lightMenu;
    const custom = store.nixLook().colors;
    return {
      ...defaults,
      page: custom.background ?? defaults.page,
      nav: custom.background ?? defaults.nav,
      panel: custom.surface ?? defaults.panel,
      profile: custom.surface ?? defaults.profile,
      text: custom.foreground ?? defaults.text,
      muted: custom.foreground ?? defaults.muted,
      accent: custom.accent ?? defaults.accent,
    };
  };
  const copy = (size: number, muted = false) => {
    const look = store.nixLook();
    return {
      color: muted ? colors().muted : colors().text,
      fontSize: size * look.scale / 100,
      fontFamily: look.font === "system" ? undefined : look.font,
      fontWeight: look.bold ? "600" as const : undefined,
    };
  };
  const eye = () => store.nixLook().colors.eyes ?? nixEyeSwatches[store.nixEyeColor()];
  const landscape = () => windowSize().width > windowSize().height;
  const canShowSidebar = () => landscape() && props.availableWidth >= 510;
  const cardsSideBySide = () => canShowSidebar() && props.availableWidth >= 640;
  const sidebarWidth = () => props.availableWidth >= 680 ? 174 : 146;
  const navItemWidth = () => canShowSidebar() ? "100%" : landscape() ? 142 : props.availableWidth < 330 ? "50%" : "33.33%";
  const searchNeedsSpace = () => settingsSearchNeedsSpace(store);
  const searchLabel = () => localized("搜索设置", "Search settings", "Buscar configuração");
  const hasQuery = () => store.settingsSearchOpen() && Boolean(search().trim());
  const matches = (text: string) => {
    const copy = searchable(text);
    return searchable(search().trim()).split(/\s+/).every(part => copy.includes(part));
  };
  const clockLabel = () => localized("待机时钟", "Standby clock", "Relógio em espera");
  const clockDescription = () => localized("在待机时显示时间", "Shows the time while NIX is idle", "Mostra a hora enquanto o NIX está em espera");
  const matching = () => categories.filter(item => matches([
    item.label(), item.description(), item.searchTerms(),
    item.id === "interactions" ? `${clockLabel()} ${clockDescription()}` : "",
  ].join(" ")));
  const accountName = () => store.googleSession()?.name || store.googleSession()?.email || settingsSectionTitle("account");
  const initials = () => accountName().trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join("").toUpperCase();
  const closeSearch = () => {
    Keyboard.dismiss();
    store.settingsSearchOpen.set(false);
    search.set("");
  };
  const open = (section: SettingsSection | null) => {
    closeSearch();
    if (section === null) store.settingsSection.set(null);
    else store.openSettingsSection(section);
  };
  const heading = () => (
    <View class="flex-row items-center gap-2">
      <If when={category() !== null && !hasQuery()}>
        <Button testID="settings-back" accessibilityLabel={t("back")} onPress={() => open(null)}
          class="w-11 h-11 items-center justify-center rounded-xl border active:opacity-75 focus:border-ring"
          style={{ backgroundColor: colors().panel, borderColor: colors().border }}>
          <ActionIcon name="back" size={18} color={colors().accent} />
        </Button>
      </If>
      <Text role="header" class="flex-1 min-w-0 font-bold" style={{ ...copy(25), fontWeight: "700" }}>
        {hasQuery()
          ? localized("搜索结果", "Search results", "Resultados da busca")
          : category() === null ? startLabel() : settingsSectionTitle(category())}
      </Text>
    </View>
  );
  const quickRow = (item: {
    id: string; icon: ActionIconName; title: string; description: string; section: SettingsSection; last?: boolean;
  }) => (
    <View class="min-w-0">
      <Button testID={item.id} onPress={() => open(item.section)}
        class="w-full min-h-[52px] flex-row items-center gap-2.5 rounded-lg border border-transparent px-0.5 py-1.5 active:opacity-75 focus:border-ring">
        <View class="w-[34px] h-[34px] shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: colors().selected }}>
          <ActionIcon name={item.icon} size={16} color={colors().accent} />
        </View>
        <View class="flex-1 min-w-0 gap-0.5">
          <Text class="font-bold" style={{ ...copy(14), fontWeight: "700" }}>{item.title}</Text>
          <Text style={copy(12, true)}>{item.description}</Text>
        </View>
        <ActionIcon name="move_right" size={15} color={colors().muted} />
      </Button>
      <If when={!item.last}><View class="h-px" style={{ backgroundColor: colors().border }} /></If>
    </View>
  );

  const navigationItems = () => (
    <Each of={navigation} key={item => item.id ?? "start"}>{item => (
      <View class="min-w-0" style={{ width: navItemWidth(), padding: canShowSidebar() ? 0 : 2 }}>
        <Button
          testID={item().id === null ? "nix-settings-start" : `${hasQuery() ? "nix-settings-menu" : "nix-settings-category"}-${item().id}`}
          accessibilityLabel={item().label()}
          selected={category() === item().id} onPress={() => open(item().id)}
          class="min-h-11 min-w-0 flex-row items-center gap-1.5 px-2 rounded-xl border active:opacity-75 focus:border-ring"
          style={{
            backgroundColor: category() === item().id ? colors().selected : "transparent",
            borderColor: category() === item().id ? colors().border : "transparent",
          }}>
          <ActionIcon name={item().icon} size={16} color={category() === item().id ? colors().accent : colors().muted} />
          <Text class="flex-1 min-w-0" style={{
            ...copy(canShowSidebar() ? 14 : 12, category() !== item().id),
            color: category() === item().id ? colors().accent : colors().muted,
            fontWeight: category() === item().id ? "700" : copy(12).fontWeight,
          }}>{item().label()}</Text>
        </Button>
      </View>
    )}</Each>
  );

  return (
    <View testID="nix-settings-window" class="flex-1 min-h-0 overflow-hidden rounded-3xl border"
      style={{ maxWidth: 1040, width: "100%", alignSelf: "center", backgroundColor: colors().page, borderColor: colors().border }}>
      <If when={!searchNeedsSpace()}>
        <View class="shrink-0 min-h-[66px] flex-row items-center justify-between gap-2.5 py-2"
          style={{ backgroundColor: colors().panel, paddingLeft: canShowSidebar() ? 20 : 11, paddingRight: canShowSidebar() ? 20 : 11 }}>
          <Button testID="nix-settings-back-to-face" accessibilityLabel={localized("返回 NIX", "Return to NIX", "Voltar ao NIX")}
            onPress={() => { closeSearch(); store.backToFace(); }}
            class="flex-1 min-w-0 flex-row items-center gap-2.5 rounded-xl border border-transparent active:opacity-75 focus:border-ring">
            <NixSettingsEyes small={true} color={eye()} />
            <View class="flex-1 min-w-0">
              <Text class="font-bold" style={{ ...copy(18), numberOfLines: 1, fontWeight: "700" }}>NIX.AI</Text>
              <Text style={{ ...copy(12, true), numberOfLines: 1 }}>{settingsSectionTitle(null)}</Text>
            </View>
          </Button>
          <Button testID="nix-settings-google-profile" accessibilityLabel={settingsSectionTitle("account")} onPress={() => open("account")}
            class="min-w-0 min-h-11 flex-row items-center gap-2 rounded-full border pl-1.5 pr-2.5 py-1 active:opacity-75 focus:border-ring"
            style={{ maxWidth: canShowSidebar() ? 248 : "54%", backgroundColor: colors().profile, borderColor: colors().border }}>
            <View class="w-9 h-9 shrink-0 rounded-full overflow-hidden items-center justify-center" style={{ backgroundColor: colors().selected }}>
              <If when={Boolean(store.googleSession()?.photoUrl) && !profilePhotoFailed()} else={
                <If when={Boolean(store.googleSession())} else={<ActionIcon name="person" size={17} color={colors().accent} />}>
                  <Text class="font-bold" style={{ ...copy(12), color: colors().accent, numberOfLines: 1 }}>{initials()}</Text>
                </If>
              }>
                <Image src={store.googleSession()?.photoUrl ?? ""} class="w-9 h-9 rounded-full object-cover"
                  onError={() => profilePhotoFailed.set(true)} />
              </If>
            </View>
            <View class="min-w-0 shrink">
              <Text class="font-bold" style={{ ...copy(13), numberOfLines: 1, fontWeight: "700" }}>{accountName()}</Text>
              <Text style={{ ...copy(11, true), numberOfLines: 1 }}>{store.googleSession()
                ? settingsSectionTitle("account")
                : localized("登录和备份", "Sign-in and backup", "Login e backup")}</Text>
            </View>
            <ActionIcon name="move_right" color={colors().muted} size={15} />
          </Button>
        </View>
        <View class="h-px shrink-0" style={{ backgroundColor: colors().border }} />
      </If>

      <View class={canShowSidebar() ? "flex-1 min-h-0 flex-row" : "flex-1 min-h-0"}>
        <If when={!searchNeedsSpace()}>
          <If when={canShowSidebar()} else={
            <If when={landscape()} else={
              <View testID="nix-settings-navigation" class="shrink-0 flex-row flex-wrap px-2 py-1" style={{ backgroundColor: colors().nav }}>
                {navigationItems()}
              </View>
            }>
              <Scroll testID="nix-settings-navigation" horizontal={true} scrollbar={false}
                class="h-[52px] shrink-0" contentClass="flex-row items-center px-2" style={{ backgroundColor: colors().nav }}>
                {navigationItems()}
              </Scroll>
            </If>
          }>
            <Scroll testID="nix-settings-navigation" scrollbar={false} class="shrink-0" contentClass="gap-1 px-2.5 py-3"
              style={{ backgroundColor: colors().nav, width: sidebarWidth() }}>
              {navigationItems()}
            </Scroll>
          </If>
          <View class={canShowSidebar() ? "w-px shrink-0" : "h-px shrink-0"} style={{ backgroundColor: colors().border }} />
        </If>

        <View class={canShowSidebar() ? "flex-1 min-h-0 min-w-0 px-5 pt-3 gap-2" : "flex-1 min-h-0 min-w-0 px-3 pt-2 gap-1.5"}>
          <If when={store.settingsSearchOpen()} else={
            <Button testID="settings-open-search" accessibilityLabel={searchLabel()}
              onPress={() => store.settingsSearchOpen.set(true)}
              class="min-h-11 shrink-0 w-full flex-row items-center gap-2.5 rounded-xl border px-3 active:opacity-75 focus:border-ring"
              style={{ maxWidth: 460, backgroundColor: colors().panel, borderColor: colors().border }}>
              <ActionIcon name="search" size={17} color={colors().muted} />
              <Text style={copy(14, true)}>{searchLabel()}</Text>
            </Button>
          }>
            <View class="min-h-11 shrink-0 w-full flex-row items-center gap-2 rounded-xl border px-3"
              style={{ maxWidth: 460, backgroundColor: colors().panel, borderColor: colors().border }}>
              <ActionIcon name="search" size={17} color={colors().muted} />
              <Input testID="settings-search" accessibilityLabel={searchLabel()} placeholder={searchLabel()}
                autoFocus={true} value={search()} onChange={(event) => search.set(event.value)}
                class="flex-1 min-w-0 h-11 placeholder:text-muted-foreground" style={copy(14)} />
              <If when={hasQuery()} else={
                <Button accessibilityLabel={localized("关闭搜索", "Close search", "Fechar busca")} onPress={closeSearch}
                  class="w-11 h-11 items-center justify-center rounded-xl active:opacity-75">
                  <ActionIcon name="close" size={17} color={colors().muted} />
                </Button>
              }>
                <Button testID="clear-settings-search" onPress={() => search.set("")}
                  class="min-h-11 justify-center px-2 active:opacity-75">
                  <Text class="font-semibold" style={{ ...copy(12), color: colors().accent }}>{localized("清除", "Clear", "Limpar")}</Text>
                </Button>
              </If>
            </View>
          </If>
          {heading()}

          <RetainedPage active={hasQuery()}>
            <Scroll class="flex-1" contentClass="pb-3">
              <If when={matching().length > 0} else={
                <Text style={copy(14, true)}>{localized("没有找到设置", "No settings found", "Nenhuma configuração encontrada")}</Text>
              }>
                <View class="rounded-2xl border px-3" style={{ backgroundColor: colors().panel, borderColor: colors().border }}>
                  <Each of={matching()} key={item => item.id}>{item => quickRow({
                    id: `nix-settings-category-${item().id}`,
                    icon: item().icon,
                    title: item().label(),
                    description: item().description(),
                    section: item().id,
                    last: item().id === matching().at(-1)?.id,
                  })}</Each>
                </View>
              </If>
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === null && !hasQuery()}>
            <Scroll testID="nix-settings-index" class="flex-1" contentClass="pb-3">
              <View class={cardsSideBySide() ? "flex-row gap-3" : "gap-3"}>
                <View class="flex-1 min-w-0 rounded-2xl border px-3 py-1"
                  style={{ backgroundColor: colors().panel, borderColor: colors().border }}>
                  <Text role="header" class="px-0.5 pt-2 pb-1 font-bold" style={{ ...copy(15), fontWeight: "700" }}>
                    {localized("快捷设置", "Quick access", "Acesso rápido")}
                  </Text>
                  {quickRow({ id: "nix-settings-quick-text", icon: "message", title: voiceTextRepliesLabel(),
                    description: localized("用语音提问，阅读回复", "Ask by voice and read the reply", "Pergunte por voz e leia a resposta"),
                    section: "interactions" })}
                  {quickRow({ id: "nix-settings-quick-appearance", icon: "palette",
                    title: colorsAndTextLabel(),
                    description: localized("自定义界面和 NIX 的眼睛", "Customize the interface and NIX’s eyes", "Personalize a interface e os olhos do NIX"),
                    section: "appearance" })}
                  {quickRow({ id: "nix-settings-quick-backup", icon: "cloud",
                    title: preferencesBackupLabel(),
                    description: localized("保存或恢复您的设置", "Save or restore your settings", "Salve ou restaure seus ajustes"),
                    section: "account", last: true })}
                </View>

                <View class="relative overflow-hidden min-w-0 items-center justify-center gap-1.5 rounded-2xl border p-3"
                  style={{ width: cardsSideBySide() ? "29%" : "100%", minWidth: cardsSideBySide() ? 144 : 0,
                    backgroundColor: colors().device, borderColor: colors().border }}>
                  <Canvas class="absolute inset-0" style={{ pointerEvents: "none" }} draw={(cx, { width, height }) => {
                    const gradient = cx.createRadialGradient(width * .55, height * .21, 0, width * .55, height * .21, Math.max(1, width * .76));
                    gradient.addColorStop(0, "rgba(204,170,255,0.24)");
                    gradient.addColorStop(1, "rgba(204,170,255,0)");
                    cx.fillStyle = gradient;
                    cx.fillRect(0, 0, width, height);
                  }} />
                  <NixSettingsEyes color={eye()} />
                  <Text class="font-bold text-center" style={{ ...copy(15), fontWeight: "700" }}>
                    {store.nixLook().name || localized("你的 NIX", "Your NIX", "Seu NIX")}
                  </Text>
                  <Text class="text-center" style={copy(12, true)}>NIX.AI · {release.version}</Text>
                  <Button testID="nix-settings-see-updates" onPress={() => open("updates")}
                    class="max-w-full min-h-11 items-center justify-center rounded-xl border px-2 active:opacity-75 focus:border-ring"
                    style={{ backgroundColor: colors().selected, borderColor: colors().border }}>
                    <Text class="font-semibold text-center" style={{ ...copy(12), color: colors().accent }}>
                      {updates.latest()
                        ? localized("有新版本可用", "Update available", "Atualização disponível")
                        : localized("查看更新", "View updates", "Ver atualizações")}
                    </Text>
                  </Button>
                </View>
              </View>
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "appearance" && !hasQuery()}>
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

              <SettingsCard icon="eye" look={store.nixLook()} title={localized("眼睛颜色", "Eye color", "Cor dos olhos")}>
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

              <SettingsCard icon="globe" look={store.nixLook()} title={t("language")}
                description={t("currentlyActive", { value: languageNames[store.effectiveLocale()] })}>
                <SelectField testID="language-select" accessibilityLabel={t("language")}
                  items={languageItems()} value={store.languagePreference()}
                  onChange={(next) => void store.setLanguagePreference(next)} />
                <Text class="text-muted-foreground text-xs">{t("languageDescription")}</Text>
              </SettingsCard>
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "interactions" && !hasQuery()}>
            <Scroll testID="nix-settings-interactions-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <SwitchRow testID="nix-voice-text-replies" icon="microphone" label={voiceTextRepliesLabel()}
                description={voiceTextRepliesDescription()} checked={store.voiceTextReplies()}
                disabled={!store.ready() || store.savingVoiceTextReplies()}
                onChange={(enabled) => void store.setVoiceTextReplies(enabled)} />
              <SwitchRow testID="nix-settings-clock" icon="clock" label={clockLabel()} description={clockDescription()}
                checked={store.nixJournal.clockEnabled()} onChange={enabled => {
                  clockError.set("");
                  void store.nixJournal.setClockEnabled(enabled).catch(error => clockError.set(String(error)));
                }} />
              <If when={clockError()}><Text role="alert" class="px-4 text-destructive text-xs">{clockError()}</Text></If>
              <NixPersonalitySettings store={store} />
              <NixDeskSettings store={store} />
              <NixCameraSettings store={store} />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "account" && !hasQuery()}>
            <Scroll testID="nix-settings-account-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <NixGoogleAccountSettings store={store} />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "advanced" && !hasQuery()}>
            <Scroll testID="nix-settings-advanced-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <SettingsCard icon="sliders" look={store.nixLook()} title={t("taskApprovalMode")} description={t("taskApprovalModeDescription")}>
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
          <RetainedPage active={category() === "updates" && !hasQuery()}>
            <Scroll testID="nix-settings-updates-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <NixUpdateSettings channel={updates} />
            </Scroll>
          </RetainedPage>
        </View>
      </View>
    </View>
  );
}
