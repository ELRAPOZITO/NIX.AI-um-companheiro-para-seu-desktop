import { localized, t } from "../i18n";
import { cleanup, effect, safeAreaInsets, signal, Text, View, Scroll } from "nsh";
import { Button } from "nsh/base";
import type { LlmBrandId } from "../generated/looi-runtime.js";
import { managementRootFor, nixChatBrands, type createAppStore, type AppSpace } from "../store";
import { ActionButton, IconButton, LightToast } from "./Controls";
import { duoThemeContext, resolveDuoPalette, type DuoHeaderMode, type DuoThemeId } from "./duo-theme";
import { ModelsSpaceView } from "./ModelsSpaceView";
import { GeminiSpaceView } from "./GeminiSpaceView";
import { VoiceServiceBar, VoiceSpaceView } from "./VoiceSpaceView";
import { HomeSpaceView } from "./HomeSpaceView";
import { TasksSpaceView } from "./TasksSpaceView";
import { PluginsContextBar, PluginsSpaceView } from "./PluginsSpaceView";
import { settingsAvailableWidth, settingsSectionTitle, settingsWorkspaceWidth, SettingsSpaceView } from "./SettingsSpaceView";
import { RetainedPage } from "./RetainedPage";
import { SettingsBlock } from "./SettingsControls";
import { ActionIcon, type ActionIconName } from "./HomeIcons";
import { ManagementRow, managementIndexWidth, managementTab } from "./ManagementSurfaces";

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
  duoBack?: () => void;
  duoAccent?: string;
  duoTint?: string;
  duoGroup?: string;
  duoName?: string;
  duoTheme?: DuoThemeId;
  duoGlow?: number;
  duoHeaderMode?: DuoHeaderMode;
  onOpenFaceTools?: () => void;
  cutoutInsets?: { left: number; right: number };
  landscape: boolean;
}) {
  const duoPalette = () =>
    props.duoBack
      ? resolveDuoPalette({
          theme: props.duoTheme,
          accent: props.duoAccent,
          tint: props.duoTint,
          glow: props.duoGlow,
          headerMode: props.duoHeaderMode,
        })
      : null;
  effect(() => {
    duoThemeContext.set(duoPalette());
  });
  cleanup(() => {
    duoThemeContext.set(null);
  });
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

  const space = props.store.activeSpace;
  const workspaceSection = () => {
    const root = managementRootFor(space());
    return space() === "face" || root === "settings" ? undefined : root;
  };
  const workspaceTitle = () => {
    const current = space();
    if (current === "connections" || current === "companion") return settingsSectionTitle(current);
    return [...sections.connections, ...sections.companion].find(item => item.space === current)?.title() ?? "";
  };
  const workspaceHasTools = () => ["models", "voice", "home", "tasks", "plugins"].includes(space());
  const availableWidth = () => settingsAvailableWidth(insets(), props.cutoutInsets);
  const workspaceWidth = () => props.duoBack ? Math.min(860,availableWidth()) - 18 : settingsWorkspaceWidth(availableWidth(), props.landscape);

  const renderIndex = (group: "connections" | "companion") => (
    <Scroll testID={`${group}-index`} class="flex-1" contentClass="pb-4" style={{ width: "100%", maxWidth: managementIndexWidth, alignSelf: "flex-start" }}>
      <SettingsBlock look={props.store.nixLook()}>
        <Each of={sections[group]} key={item => item.space}>
          {item => (
            <ManagementRow icon={item().icon} title={item().title()} description={item().description()}
              testID={item().space === "face" ? "back-to-face" : `nav-${item().space}`}
              last={sections[group].at(-1)?.space === item().space}
              onPress={() => item().space === "face" ? props.store.backToFace() : props.store.openSpace(item().space)} />
          )}
        </Each>
      </SettingsBlock>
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
    <View class={duoPalette() ? "flex-1 min-w-0 min-h-12 flex-row items-center" : "flex-1 min-w-0 h-11 flex-row items-center"}>
      <If when={props.store.activeSpace() === "models"}>
        <Scroll
          horizontal={true}
          scrollbar={false}
          class={duoPalette() ? "flex-1 min-h-12" : "flex-1 h-11"}
          contentClass={duoPalette() ? "flex-row items-center gap-1.5 min-h-12 pr-1" : "flex-row items-center gap-1 h-11 pr-1"}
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
                  style={duoPalette() ? {
                    backgroundColor: isSelected() ? duoPalette()!.accentSoft : "transparent",
                    borderColor: isSelected() ? duoPalette()!.accent : "transparent",
                    minHeight: 48,
                  } : undefined}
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
                    style={duoPalette()
                      ? { numberOfLines: 1, color: isSelected() ? duoPalette()!.accent : duoPalette()!.muted }
                      : { numberOfLines: 1 }}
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
        <PluginsContextBar store={props.store} availableWidth={workspaceWidth()} />
      </If>
      <If when={props.store.activeSpace() === "voice"}>
        <VoiceServiceBar store={props.store} />
      </If>

      <If when={props.store.activeSpace() === "home"}>
        <View class={duoPalette() ? "flex-1 min-w-0 min-h-12 flex-row items-center justify-between gap-2" : "flex-1 min-w-0 h-11 flex-row items-center justify-between gap-2"}>
          <Scroll
            horizontal={true}
            scrollbar={false}
            class={duoPalette() ? "flex-1 min-h-12" : "flex-1 h-11"}
            contentClass={duoPalette() ? "flex-row items-center gap-1.5 min-h-12" : "flex-row items-center gap-1.5 h-11"}
          >
            <Button
              testID="home-tab-devices"
              selected={props.store.homeSubView() === "devices"}
              onPress={() => props.store.setHomeSubView("devices")}
              class={managementTab(props.store.homeSubView() === "devices")}
              style={duoPalette() ? {
                backgroundColor: props.store.homeSubView() === "devices" ? duoPalette()!.accentSoft : "transparent",
                borderColor: props.store.homeSubView() === "devices" ? duoPalette()!.accent : "transparent",
                minHeight: 48,
              } : undefined}
            >
              <Text
                class={
                  props.store.homeSubView() === "devices"
                    ? "text-manager-selected-fg text-sm font-semibold"
                    : "text-foreground text-sm font-medium"
                }
                style={duoPalette() ? {
                  color: props.store.homeSubView() === "devices" ? duoPalette()!.accent : duoPalette()!.muted,
                } : undefined}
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
              style={duoPalette() ? {
                backgroundColor: props.store.homeSubView() === "services" ? duoPalette()!.accentSoft : "transparent",
                borderColor: props.store.homeSubView() === "services" ? duoPalette()!.accent : "transparent",
                minHeight: 48,
              } : undefined}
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
                style={duoPalette() ? {
                  color: props.store.homeSubView() === "services" ? duoPalette()!.accent : duoPalette()!.muted,
                } : undefined}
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
        <View class="flex-1 min-w-0 h-11 flex-row items-center justify-end gap-2">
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
          availableWidth={workspaceWidth()}
        />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "voice"}>
        <VoiceSpaceView store={props.store} availableWidth={workspaceWidth()} />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "gemini"}>
        <GeminiSpaceView store={props.store} />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "home"}>
        <HomeSpaceView
          store={props.store}
          modeTab={() => homeModeTab()}
          availableWidth={workspaceWidth()}
        />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "tasks"}>
        <TasksSpaceView store={props.store} availableWidth={workspaceWidth()} />
      </RetainedPage>
      <RetainedPage active={props.store.activeSpace() === "plugins"}>
        <PluginsSpaceView store={props.store} availableWidth={workspaceWidth()} />
      </RetainedPage>
    </View>
  );

  return (
    <View class="flex-1 min-h-0 relative bg-background" style={{
      paddingLeft: props.duoBack ? 0 : leftInset() + 12, paddingRight: props.duoBack ? 0 : rightInset() + 12,
      paddingTop: props.duoBack ? 0 : insets().top + 8, paddingBottom: props.duoBack ? 0 : insets().bottom + 8,
      backgroundColor: duoPalette() ? duoPalette()!.pageBg : props.store.nixLook().colors.background,
    }}>
      <SettingsSpaceView store={props.store} availableWidth={availableWidth()} landscape={props.landscape}
        duoInsets={{left:leftInset(),right:rightInset(),top:insets().top,bottom:insets().bottom}} duoBack={props.duoBack} duoTint={props.duoTint} duoName={props.duoName} duoAccent={props.duoAccent} duoGroup={props.duoGroup}
        duoTheme={props.duoTheme} duoGlow={props.duoGlow} duoHeaderMode={props.duoHeaderMode}
        workspaceSection={workspaceSection()} workspaceTitle={workspaceTitle()} onOpenFaceTools={props.onOpenFaceTools}
        workspaceOwnBack={space() === workspaceSection() || (space() === "plugins" && Boolean(props.store.inspectedPluginId()))}>
        <View class="flex-1 min-h-0 gap-2.5">
          <If when={workspaceHasTools()}>
            <View
              class="shrink-0 min-w-0 rounded-2xl border border-manager-line bg-manager-glass px-2 py-1"
              style={duoPalette() ? {
                backgroundColor: duoPalette()!.surface,
                borderColor: duoPalette()!.border,
              } : undefined}
            >
              {renderContextBar()}
            </View>
          </If>
          {renderActiveWorkspace()}
        </View>
      </SettingsSpaceView>
      <If when={props.store.toast()}>
        <View class="absolute top-2 inset-x-0 items-center pointer-events-none z-30">
          <LightToast text={props.store.toast()} />
        </View>
      </If>
    </View>
  );
}
