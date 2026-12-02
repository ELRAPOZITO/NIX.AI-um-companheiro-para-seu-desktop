import { localized, t } from "../i18n";
import { effect, safeAreaInsets, signal, Text, View, Scroll, windowSize } from "nsh";
import { Button } from "nsh/base";
import type { LlmBrandId } from "../generated/looi-runtime.js";
import { managementRootFor, nixChatBrands, type createAppStore, type AppSpace, type ManagementRoot } from "../store";
import { ActionButton, IconButton, LightToast } from "./Controls";
import { ModelsSpaceView } from "./ModelsSpaceView";
import { GeminiSpaceView } from "./GeminiSpaceView";
import { VoiceServiceBar, VoiceSpaceView } from "./VoiceSpaceView";
import { HomeSpaceView } from "./HomeSpaceView";
import { TasksSpaceView } from "./TasksSpaceView";
import { PluginsContextBar, PluginsSpaceView } from "./PluginsSpaceView";
import { SettingsSpaceView, settingsSectionTitle } from "./SettingsSpaceView";
import { RetainedPage } from "./RetainedPage";
import { ActionIcon, type ActionIconName } from "./HomeIcons";
import { ManagementBackdrop, ManagementGroup, ManagementRow, managementIndexWidth, managementTab, managementTitle } from "./ManagementSurfaces";

const roots: Record<ManagementRoot, { icon: ActionIconName; label: () => string }> = {
  connections: { icon: "folder", label: () => localized("连接", "Connections", "Conexões") },
  companion: { icon: "apps", label: () => localized("伙伴", "Companion", "Companheiro") },
  settings: { icon: "gear", label: () => settingsSectionTitle(null) },
};

const sections: Record<"connections" | "companion", ReadonlyArray<{
  space: AppSpace;
  icon: ActionIconName;
  title: () => string;
  description: () => string;
}>> = {
  connections: [
    { space: "models", icon: "display", title: () => t("models"), description: () => "Gemini, ChatGPT, Claude" },
    { space: "gemini", icon: "sparkle", title: () => "Gemini",
      description: () => localized("Google AI Studio API 密钥", "Google AI Studio API key", "Chave da API do Google AI Studio") },
    { space: "voice", icon: "microphone", title: () => t("voice"),
      description: () => localized("实时语音、音色与唤醒", "Live conversation, voices and wake word", "Conversa ao vivo, vozes e ativação") },
    { space: "home", icon: "house", title: () => t("home"),
      description: () => localized("智能家居设备和服务", "Smart home devices and services", "Dispositivos e serviços da casa") },
  ],
  companion: [
    { space: "face", icon: "eye", title: () => localized("返回 NIX", "Back to NIX", "Voltar ao NIX"),
      description: () => localized("打开 NIX 的脸", "Open the companion face", "Abrir o rosto do companheiro") },
    { space: "tasks", icon: "check", title: () => t("tasks"),
      description: () => localized("活动和历史", "Activity and history", "Atividade e histórico") },
    { space: "plugins", icon: "grid", title: () => t("plugins"),
      description: () => localized("扩展 NIX 的功能", "Extend NIX with plugins", "Funções extras do NIX") },
  ],
};

export function ManagementShell(props: {
  store: ReturnType<typeof createAppStore>;
  onNewConversation: () => void;
  cutoutInsets?: { left: number; right: number };
}) {
  const insets = safeAreaInsets();
  const leftInset = () => insets().left + (props.cutoutInsets?.left ?? 0);
  const rightInset = () => insets().right + (props.cutoutInsets?.right ?? 0);
  const selectedBrandId = signal<LlmBrandId>("openai");
  const homeModeTab = signal<"direct_miot" | "external_ha" | "simulation">(
    "direct_miot",
  );

  // Sync selectedBrandId only when active brand transitions
  let lastSyncedActiveBrand: LlmBrandId | null = null;
  effect(() => {
    const activeBrand = props.store.llm().active?.brandId ?? null;
    if (activeBrand && nixChatBrands.has(activeBrand) && activeBrand !== lastSyncedActiveBrand) {
      lastSyncedActiveBrand = activeBrand;
      selectedBrandId.set(activeBrand);
    }
  });

  // Sync homeModeTab only when configured home mode transitions
  let lastSyncedHomeMode = "";
  effect(() => {
    const mode = props.store.homeConfiguration().mode;
    if (mode === lastSyncedHomeMode) return;
    lastSyncedHomeMode = mode;
    if (mode === "external_ha") {
      homeModeTab.set("external_ha");
    } else if (mode === "simulation") {
      homeModeTab.set("simulation");
    } else if (mode === "direct_miot") {
      homeModeTab.set("direct_miot");
    }
  });

  const wide = () => windowSize().width - leftInset() - rightInset() >= 700;
  const space = props.store.activeSpace;
  const root = () => managementRootFor(space());
  const settingsSubpage = () => space() === "settings" && props.store.settingsSection() !== null;
  const isIndex = () => space() === root() && !settingsSubpage();
  const railWidth = () => wide() ? Math.min(220, windowSize().width * .25) + leftInset() / 2 : 0;
  const workspacePadding = () => {
    const left = (wide() ? 0 : leftInset()) + 16;
    const right = rightInset() + 16;
    const width = windowSize().width - railWidth() - left - right;
    const centered = space() === "settings" || isIndex();
    const gutter = centered ? Math.max(0, (width - managementIndexWidth) / 2) : 0;
    return { paddingLeft: left + gutter, paddingRight: right + gutter };
  };

  const renderIndex = (group: "connections" | "companion") => (
    <Scroll testID={`${group}-index`} class="flex-1" contentClass="pb-4" style={{ width: "100%", maxWidth: managementIndexWidth, alignSelf: "center" }}>
      <ManagementGroup icon={roots[group].icon}>
        <Each of={sections[group]} key={item => item.space}>
          {item => (
            <ManagementRow icon={item().icon} title={item().title()} description={item().description()}
              testID={item().space === "face" ? "back-to-face" : `nav-${item().space}`}
              first={sections[group][0].space === item().space} last={sections[group].at(-1)?.space === item().space}
              onPress={() => item().space === "face" ? props.store.backToFace() : props.store.openSpace(item().space)} />
          )}
        </Each>
      </ManagementGroup>
    </Scroll>
  );

  const homeModes: Array<{
    id: "direct_miot" | "external_ha" | "simulation";
    label: string;
  }> = [
    { id: "direct_miot", get label() { return t("xiaomiHome92"); } },
    { id: "external_ha", label: "Home Assistant" },
    { id: "simulation", get label() { return t("offlineDemo"); } },
  ];

  const renderContextBar = () => (
    <View class="flex-1 min-w-0 h-11 flex-row items-center">
      <If when={props.store.activeSpace() === "models"}>
        <Scroll
          horizontal={true}
          scrollbar={false}
          class="flex-1 h-11"
          contentClass="flex-row items-center gap-1 h-11 pr-1"
        >
          <Each of={props.store.llm().brands.filter((brand) => nixChatBrands.has(brand.brandId))} key={(b) => b.brandId}>
            {(b) => {
              const isSelected = () => selectedBrandId() === b().brandId;
              const hasCreds = () =>
                b().configured ||
                b().channels.some((c) => c.hasApiKey || c.hasOAuth);

              return (
                <Button
                  testID={`brand-${b().brandId}`}
                  onPress={() => selectedBrandId.set(b().brandId)}
                  selected={isSelected()}
                  class={managementTab(isSelected())}
                >
                  <If when={hasCreds()}>
                    <View class="w-1.5 h-1.5 rounded-full bg-verified" />
                  </If>
                  <Text
                    class={
                      isSelected()
                        ? "text-manager-selected-fg text-sm font-semibold"
                        : "text-foreground text-sm font-medium"
                    }
                    style={{ numberOfLines: 1 }}
                  >
                    {b().label}
                  </Text>
                </Button>
              );
            }}
          </Each>
        </Scroll>
      </If>

      <If when={props.store.activeSpace() === "plugins"}>
        <PluginsContextBar store={props.store} />
      </If>
      <If when={props.store.activeSpace() === "voice"}>
        <VoiceServiceBar store={props.store} />
      </If>

      <If when={props.store.activeSpace() === "home"}>
        <View class="flex-1 min-w-0 h-11 flex-row items-center justify-between gap-2">
          <Scroll
            horizontal={true}
            scrollbar={false}
            class="flex-1 h-11"
            contentClass="flex-row items-center gap-1.5 h-11"
          >
            <Button
              testID="home-tab-devices"
              selected={props.store.homeSubView() === "devices"}
              onPress={() => props.store.setHomeSubView("devices")}
              class={managementTab(props.store.homeSubView() === "devices")}
            >
              <Text
                class={
                  props.store.homeSubView() === "devices"
                    ? "text-manager-selected-fg text-sm font-semibold"
                    : "text-foreground text-sm font-medium"
                }
              >
                {props.store.homeDashboard().totalAppliances > 0
                  ? `${t("myDevices")} · ${props.store.homeDashboard().totalAppliances}`
                  : t("myDevices")}
              </Text>
            </Button>

            <Button
              testID="home-tab-services"
              selected={props.store.homeSubView() === "services"}
              onPress={() => props.store.setHomeSubView("services")}
              class={managementTab(props.store.homeSubView() === "services")}
            >
              <If when={props.store.homeConnection()?.healthy}>
                <View class="w-1.5 h-1.5 rounded-full bg-verified" />
              </If>
              <Text
                class={
                  props.store.homeSubView() === "services"
                    ? "text-manager-selected-fg text-sm font-semibold"
                    : "text-foreground text-sm font-medium"
                }
              >
                {t("serviceBinding")}
              </Text>
            </Button>
          </Scroll>

          <If
            when={
              props.store.homeSubView() === "services" &&
              props.store.homeConfiguration().mode !== "disabled"
            }
          >
            <Button
              testID="home-disable"
              onPress={() =>
                void props.store.configureHome({ mode: "disabled" })
              }
              class="min-h-11 px-3 rounded-2xl border border-border bg-muted items-center justify-center shrink-0 active:opacity-75 focus:border-ring"
            >
              <Text class="text-muted-foreground text-xs font-medium">{t("disableHome95")}</Text>
            </Button>
          </If>

          <If
            when={
              props.store.homeSubView() === "devices" &&
              props.store.homeDashboard().totalAppliances > 0
            }
          >
            <View class="flex-row items-center gap-1.5">
              <IconButton
                testID="home-refresh-btn"
                icon="refresh"
                label={t("refresh")}
                busy={props.store.homeRefreshing()}
                onPress={() => void props.store.refreshHomeDashboard()}
              />
            </View>
          </If>
        </View>
      </If>

      <If when={props.store.activeSpace() === "tasks"}>
        <View class="flex-1 min-w-0 h-11 flex-row items-center justify-between gap-2">
          <Text class="text-foreground text-base font-semibold flex-1 min-w-0" role="header" style={{ numberOfLines: 1 }}>
            {t("tasks")}
          </Text>
          <View class="flex-row items-center gap-1.5 shrink-0">
            <ActionButton
              testID="new-conversation-btn"
              label={t("newConversation")}
              kind="primary"
              compact={true}
              disabled={!props.store.ready() || props.store.busy()}
              onPress={() => props.onNewConversation()}
            />
            <IconButton
              icon="refresh"
              label={t("refresh")}
              testID="refresh-tasks-btn"
              disabled={!props.store.ready()}
              onPress={() => props.store.refreshTasks(props.store.tasks().offset)}
            />
          </View>
        </View>
      </If>

      <If when={props.store.activeSpace() === "settings"}>
        <View class="flex-row items-center gap-2 flex-1 min-w-0 h-11">
          <Text role="header" class="flex-1 min-w-0 text-foreground font-semibold" style={managementTitle}>
            {settingsSectionTitle(props.store.settingsSection())}
          </Text>
          <If when={!settingsSubpage()}>
            <Button testID="settings-open-search" accessibilityLabel={localized("搜索设置", "Search settings", "Buscar nas Configurações")}
              selected={props.store.settingsSearchOpen()} onPress={() => props.store.settingsSearchOpen.set(!props.store.settingsSearchOpen())}
              class="w-10 h-10 rounded-full shrink-0 bg-manager-glass items-center justify-center border border-transparent focus:border-ring active:opacity-75">
              <ActionIcon name={props.store.settingsSearchOpen() ? "close" : "search"} size={23} />
            </Button>
          </If>
        </View>
      </If>
      <If when={space() === "connections" || space() === "companion"}>
        <Text role="header" class="text-foreground font-semibold" style={managementTitle}>{roots[root()].label()}</Text>
      </If>
      <If when={space() === "gemini"}>
        <Text role="header" class="text-foreground font-semibold" style={managementTitle}>Gemini</Text>
      </If>
    </View>
  );

  const renderActiveWorkspace = () => (
    <View class="flex-1 min-h-0">
      <RetainedPage active={space() === "connections"}>{renderIndex("connections")}</RetainedPage>
      <RetainedPage active={space() === "companion"}>{renderIndex("companion")}</RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "models"}>
        <ModelsSpaceView
          store={props.store}
          selectedBrandId={() => selectedBrandId()}
        />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "voice"}>
        <VoiceSpaceView store={props.store} />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "gemini"}>
        <GeminiSpaceView store={props.store} />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "home"}>
        <HomeSpaceView
          store={props.store}
          modeTab={() => homeModeTab()}
        />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "tasks"}>
        <TasksSpaceView store={props.store} />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "plugins"}>
        <PluginsSpaceView store={props.store} />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "settings"}>
        <SettingsSpaceView store={props.store} />
      </RetainedPage>
    </View>
  );

  const renderNavigation = (rail: boolean) => (
    <Each of={["connections", "companion", "settings"] as const} key={item => item}>
      {(item) => {
        const nav = () => roots[item()];
        const chosen = () => root() === item();
        return (
          <Button testID={`nav-${item()}`} accessibilityLabel={nav().label()} selected={chosen()}
            onPress={() => props.store.openSpace(item())}
            class={`min-h-12 rounded-full border flex-row items-center justify-center gap-2.5 px-3 active:opacity-75 focus:border-ring ${rail ? "w-full" : "flex-1 min-w-0"} ${
              chosen() ? "bg-manager-selected border-manager-selected-line" : "bg-manager-glass border-manager-line hover:bg-manager-hover"
            }`}>
            <ActionIcon name={nav().icon} size={21} tone={chosen() ? "managerSelected" : "foreground"} />
            <Text class={chosen() ? "shrink text-manager-selected-fg text-sm font-bold" : "shrink text-foreground text-sm font-bold"}
              style={{ numberOfLines: rail ? 2 : 1 }}>{nav().label()}</Text>
          </Button>
        );
      }}
    </Each>
  );

  return (
    <View class={wide() ? "flex-1 min-h-0 relative flex-row bg-manager-bg" : "flex-1 min-h-0 relative bg-manager-bg"}>
      <ManagementBackdrop active={space() !== "face"} background={props.store.nixLook().colors.background} />
      <If when={wide()}>
        <View class="relative shrink-0 justify-center gap-2.5"
          style={{
            width: railWidth(),
            paddingLeft: leftInset() + 12,
            paddingRight: 12,
            paddingTop: insets().top,
            paddingBottom: insets().bottom,
          }}>
          {renderNavigation(true)}
          <View class="absolute right-0 w-px bg-manager-line" style={{
            top: insets().top + 36,
            bottom: insets().bottom + 30,
            pointerEvents: "none",
          }} />
        </View>
      </If>

      <View class="flex-1 min-w-0 min-h-0">
        <View class="shrink-0" style={{
          paddingTop: insets().top + (wide() ? 30 : 8),
          paddingBottom: 5,
          ...workspacePadding(),
        }}>
          <View class="min-h-12 flex-row items-center gap-2" style={{
            width: "100%", maxWidth: isIndex() || space() === "settings" ? managementIndexWidth : 960, alignSelf: "center",
          }}>
            <If when={!isIndex() && (space() !== "plugins" || !props.store.inspectedPluginId())}>
              <IconButton testID={settingsSubpage() ? "settings-back" : "back-btn"} icon="back"
                label={t("back")} onPress={() => props.store.goBack()} />
            </If>
            {renderContextBar()}
          </View>
        </View>

        <View class="flex-1 min-h-0 relative" style={{
          ...workspacePadding(),
          paddingBottom: wide() ? Math.max(18, insets().bottom) : 4,
        }}>
          {renderActiveWorkspace()}
          <If when={props.store.toast()}>
            <View class="absolute top-2 inset-x-0 items-center pointer-events-none z-30">
              <LightToast text={props.store.toast()} />
            </View>
          </If>
        </View>
      </View>

      <If when={!wide()}>
        <View class="shrink-0 flex-row gap-1.5 pt-1" style={{
          paddingBottom: insets().bottom + 8, paddingLeft: leftInset() + 8, paddingRight: rightInset() + 8,
        }}>
          {renderNavigation(false)}
        </View>
      </If>
    </View>
  );
}
