import { languageItems } from "./NixLookSettings";
import { localized, t } from "../i18n";
import { createMotion, reduceMotion, keyboardFrame, Canvas, effect, Image, Keyboard, platform, Scroll, signal, Text, token, View, windowSize, type JSX } from "nsh";
import { Button, Input } from "nsh/base";
import release from "../generated/nix-release";
import type { ManagementRoot, SettingsSection, TaskApprovalMode, createAppStore } from "../store";
import { SelectField, SwitchRow } from "./Controls";
import {
  NixCameraSettings,
  NixDeskSettings,
  NixGoogleCalendarSettings,
  NixNotificationReaderSettings,
  NixPersonalitySettings,
  NixRemindersSettings,
  NixWeatherSettings,
} from "./NixSettingsCards";
import { NixGoogleAccountSettings } from "./NixGoogleAccountSettings";
import { appearanceSearchTerms, NixLookSettings } from "./NixLookSettings";
import { ActionIcon, type ActionIconName } from "./HomeIcons";
import { RetainedPage } from "./RetainedPage";
import { NixSettingsEyes, SettingsBlock, SettingsCompanionCard, SettingsRow, SettingsSectionHeader, ConnectedCard, settingsPanelTint } from "./SettingsControls";
import { createUpdateCheck, NixUpdateSettings } from "./NixUpdateSettings";
import { NixDeveloperDiagnosticsSection } from "./NixDiagnosticsView";
import { NixAboutSettings } from "./NixAboutSettings";
import { NixFeedbackCenterView } from "./NixFeedbackCenterView";
import { NixOfflineDownloadsCard } from "./NixOfflineDownloadsCard";
import { openOnboardingWizard } from "../nix-onboarding";
import { NixAgentSettingsView } from "./NixAgentSettingsView";
import { NixVoiceSettings } from "./NixVoiceSettings";
import { NixAlexaSettingsView } from "./NixAlexaSettingsView";
import { localAiStatus } from "../nix-local-ai-state";
import { nixEyeSwatches } from "../nix-eye-style";
import { resolveDuoPalette, type DuoHeaderMode, type DuoThemeId } from "./duo-theme";

const approvalOptions = [
  { id: "ask", title: "taskApprovalAsk", description: "taskApprovalAskDescription" },
  { id: "local_auto", title: "taskApprovalLocalAuto", description: "taskApprovalLocalAutoDescription" },
  { id: "yolo", title: "taskApprovalYolo", description: "taskApprovalYoloDescription" },
] as const satisfies ReadonlyArray<{ id: TaskApprovalMode; title: string; description: string }>;

const voiceTextRepliesLabel = () => localized("用文字回复", "Reply in text", "Responder por texto");
const voiceTextRepliesDescription = () => localized(
  "用语音提问，在屏幕上阅读 NIX 的回复。",
  "Ask by voice and read NIX’s reply on screen.",
  "Pergunte por voz e leia a resposta do NIX na tela.",
);
const colorsAndTextLabel = () => localized("颜色和文字", "Colors and text", "Cores e texto");
const preferencesBackupLabel = () => localized("偏好设置备份", "Preferences backup", "Backup de preferências");

type WorkspaceSection = Exclude<ManagementRoot, "settings">;
type NavigationSection = SettingsSection | WorkspaceSection;
const isWorkspace = (section: NavigationSection | null): section is WorkspaceSection => section === "connections" || section === "companion";

const settingsWindowMaxWidth = 1040;

export function settingsAvailableWidth(insets: { left: number; right: number }, cutout?: { left: number; right: number }) {
  return Math.max(0, windowSize().width - insets.left - insets.right - (cutout?.left ?? 0) - (cutout?.right ?? 0) - 24);
}

function settingsSidebarWidth(availableWidth: number, landscape: boolean) {
  if (!landscape || availableWidth < 510) return 0;
  return availableWidth >= 680 ? 174 : 146;
}

export function settingsWorkspaceWidth(availableWidth: number, landscape: boolean) {
  const side = settingsSidebarWidth(availableWidth, landscape);
  // Inclui as bordas da janela, o divisor lateral e a margem interna do painel.
  return Math.max(0, Math.min(availableWidth, settingsWindowMaxWidth) - side - (side ? 43 : 26));
}

const categories: ReadonlyArray<{
  id: NavigationSection;
  icon: ActionIconName;
  label: () => string;
  description: () => string;
  searchTerms: () => string;
}> = [
  { id: "appearance", icon: "palette", label: () => t("appearance"),
    description: () => localized("主题、眼睛颜色和语言", "Theme, eye color and language", "Tema, cor dos olhos e idioma"),
    searchTerms: () => `${colorsAndTextLabel()} ${appearanceSearchTerms()}` },
  { id: "nix_voice", icon: "sparkle", label: () => localized("NIX 语音", "Voice & microphone", "Voz e microfone"),
    description: () => localized("离线语音、语速、音调和对话模式", "Offline voice, speed, tone and modes", "Voz no aparelho, velocidade, tom e microfone"),
    searchTerms: () => "Voz do NIX Amber offline velocidade tom volume amostra microfone conversa silencioso" },
  { id: "nix_alexa", icon: "sparkle", label: () => localized("AmberDex", "AmberDex", "AmberDex"),
    description: () => localized("语音唤醒与桌面模式", "Voice assistant and table mode", "Assistente por voz e modo mesa"),
    searchTerms: () => "amberdex alexa modo mesa protetor tela chamar por voz oi amber ei nix automacao casa assistente padrao" },
  { id: "nix_agent", icon: "sliders", label: () => localized("人工智能", "Artificial Intelligence", "Inteligência Artificial"),
    description: () => localized("访问权限、联网搜索与活动记录", "Access permissions, web search and activity log", "Permissões de acesso, pesquisa na internet e atividades do NIX"),
    searchTerms: () => "Permissoes de acesso internet dispositivo arquivos compartilhamento nao acessar perguntar sempre acesso a tudo pesquisa provedor tavily brave wikipedia duckduckgo searxng atividades historico agente" },
  { id: "interactions", icon: "sparkle", label: () => localized("互动", "Interactions", "Interações"),
    description: () => localized("性格、天气、提醒、通知、动作和相机", "Personality, weather, reminders, notifications, movement and camera", "Personalidade, clima, lembretes, notificações, movimento e câmera"),
    searchTerms: () => [
      t("nixSelfie"), t("nixRearPhoto"), t("nixLookScene"), t("nixReadText"), t("nixContinuousVision"), t("nixStartGestures"),
      t("nixWeatherTitle"), t("nixRemindersTitle"), t("nixNotifyReadTitle"),
      voiceTextRepliesLabel(), voiceTextRepliesDescription(),
      localized("记忆 棱镜 相册 天气 温度 提醒 闹钟 通知", "Memory Prism album weather temperature forecast alarm notifications", "Memória Prisma álbum clima temperatura previsão alarme lembrete notificações"),
    ].join(" ") },
  { id: "connections", icon: "folder", label: () => localized("连接", "Connections", "Conexões"),
    description: () => localized("模型、语音和智能家居", "Models, voice and smart home", "Modelos, voz e casa inteligente"),
    searchTerms: () => "ChatGPT Claude Gemini API Google Home Matter" },
  { id: "companion", icon: "apps", label: () => localized("伙伴", "Companion", "Companheiro"),
    description: () => localized("任务和插件", "Tasks and plugins", "Tarefas e plugins"),
    searchTerms: () => t("tasks") },
  { id: "account", icon: "person", label: () => localized("Google 账号", "Google Account", "Conta Google"),
    description: () => localized("Google 登录、备份、Google Home 与 Google 日历", "Google sign-in, backup, Google Home and Calendar", "Login Google, backup, Google Home e Google Agenda"),
    searchTerms: () => `${preferencesBackupLabel()} Google Home ${t("nixGoogleCalendarTitle")} ${localized("保存 恢复 日历 同步 家庭", "Save Restore Calendar Sync Home", "Salvar restaurar agenda calendário sincronizar casa")}` },
  { id: "feedback", icon: "message", label: () => localized("反馈与支持", "Feedback & support", "Feedback e suporte"),
    description: () => localized("错误报告、功能建议、兼容性与已知问题", "Bug reports, suggestions, compatibility and known issues", "Relatar bugs, sugerir ideias, compatibilidade e problemas conhecidos"),
    searchTerms: () => "feedback suporte bug relatar erro sugestao funcionalidade compatibilidade github issues rascunhos problemas conhecidos" },
  { id: "updates", icon: "download", label: () => localized("更新", "Updates", "Atualizações"),
    description: () => localized("APK 和 Play 商店", "APK and Play Store", "Instalação de APK e Play Store"),
    searchTerms: () => localized("版本 安装", "Version Install", "Versão Instalar Nova atualização") },
  { id: "advanced", icon: "sliders", label: () => localized("高级", "Advanced", "Avançado"),
    description: () => localized("任务权限和确认", "Task permissions and approvals", "Permissões e aprovação de tarefas"),
    searchTerms: () => approvalOptions.map(option => `${t(option.title)} ${t(option.description)}`).join(" ") },
  { id: "about", icon: "sparkle", label: () => localized("关于", "About", "Sobre"),
    description: () => `${release.editionName ?? "NIX & Amber"} · ${release.version} (build ${release.versionCode})`,
    searchTerms: () => "sobre about edicao npu universal versao build commit compatibilidade hardware ram fisica github licencas creditos assistente" },
];

const startLabel = () => localized("主页", "Home", "Início");
const navigation = [{ id: null, icon: "grid", label: startLabel } as const, ...categories];

export function settingsSectionTitle(section: NavigationSection | null): string {
  return categories.find(item => item.id === section)?.label()
    ?? localized("设置", "Settings", "Configurações");
}

const searchable = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function SettingsSpaceView(props: {
  store: ReturnType<typeof createAppStore>;
  availableWidth: number;
  landscape?: boolean;
  duoInsets?: {left:number; right:number; top:number; bottom:number};
  duoBack?: () => void;
  duoAccent?: string;
  duoTint?: string;
  duoGroup?: string;
  duoName?: string;
  duoTheme?: DuoThemeId;
  duoGlow?: number;
  duoHeaderMode?: DuoHeaderMode;
  workspaceSection?: WorkspaceSection;
  workspaceTitle?: string;
  workspaceOwnBack?: boolean;
  onOpenFaceTools?: () => void;
  children?: JSX.Element;
}) {
  const store = props.store;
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
  const category = () => props.workspaceSection ?? store.settingsSection();
  const search = signal("");
  const profilePhotoFailed = signal(false);
  effect(() => {
    store.googleSession()?.photoUrl;
    profilePhotoFailed.set(false);
  });
  const clockError = signal("");
  const updates = createUpdateCheck();
  let updatesRequested = false;
  effect(() => {
    if (category() === "updates" && !updatesRequested) {
      updatesRequested = true;
      void updates.refresh(true);
    }
  });
  effect(() => {
    if (!store.settingsSearchOpen()) search.set("");
  });
  const colors = () => {
    const custom = store.nixLook().colors;
    return {
      page: custom.background ?? token("background"),
      nav: custom.background ?? token("sidebar"),
      panel: settingsPanelTint(custom.surface) ?? token("manager-glass"),
      text: custom.foreground ?? token("foreground"),
      muted: custom.foreground ?? token("muted-foreground"),
      accent: custom.accent ?? token("manager-selected-fg"),
      border: token("manager-line"), selected: token("manager-selected"),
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
  const landscape = () => props.landscape ?? windowSize().width > windowSize().height;
  const sidebarWidth = () => settingsSidebarWidth(props.availableWidth, landscape());
  const canShowSidebar = () => sidebarWidth() > 0;
  const cardsSideBySide = () => canShowSidebar() && props.availableWidth >= 640;
  const navItemWidth = () => canShowSidebar() ? "100%" : landscape()
    ? Math.max(86, Math.floor((props.availableWidth - 18) / navigation.length))
    : props.availableWidth < 330 ? "50%" : "33.33%";
  const searchNeedsSpace = () => store.settingsSearchOpen() && !props.workspaceSection && windowSize().height < 280;
  const currentApproval = () => approvalOptions.find(option => option.id === store.taskApprovalMode()) ?? approvalOptions[0];
  const searchLabel = () => localized("搜索设置", "Search settings", "Buscar configuração");
  const hasQuery = () => !props.workspaceSection && store.settingsSearchOpen() && Boolean(search().trim());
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
  const open = (section: NavigationSection | null) => {
    closeSearch();
    if (isWorkspace(section)) {
      store.openSpace(section);
      return;
    }
    if (props.workspaceSection) store.openSpace("settings");
    if (section === null) store.settingsSection.set(null);
    else store.openSettingsSection(section);
  };
  const heading = () => (
    <View class="flex-row items-center gap-2">
      <If when={props.workspaceSection && !props.workspaceOwnBack}>
        <Button testID="back-btn" accessibilityLabel={t("back")} onPress={() => store.goBack()}
          class="w-11 h-11 items-center justify-center rounded-xl border active:opacity-75 focus:border-ring"
          style={{ backgroundColor: colors().panel, borderColor: colors().border }}>
          <ActionIcon name="back" size={18} color={colors().accent} />
        </Button>
      </If>
      <Text role="header" class="flex-1 min-w-0 font-bold" style={{ ...copy(25), fontWeight: "700" }}>
        {props.workspaceSection ? props.workspaceTitle : hasQuery()
          ? localized("搜索结果", "Search results", "Resultados da busca")
          : category() === null ? startLabel() : settingsSectionTitle(category())}
      </Text>
    </View>
  );
  const quickRow = (item: {
    id: string; icon: ActionIconName; title: string; description: string; onPress: () => void; last?: boolean;
  }) => (
    <View class="min-w-0">
      <Button testID={item.id} onPress={item.onPress}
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
          testID={item().id === null ? "nix-settings-start" : isWorkspace(item().id) ? `nav-${item().id}`
            : `${hasQuery() ? "nix-settings-menu" : "nix-settings-category"}-${item().id}`}
          accessibilityLabel={item().label()}
          selected={category() === item().id} onPress={() => open(item().id)}
          class="min-h-11 min-w-0 flex-row items-center gap-1.5 px-2 rounded-xl border transition-colors duration-200 motion-reduce:transition-none active:opacity-75 focus:border-ring"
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

  // Todos os destinos avançados recebem o mesmo resumo de estado da interface principal.
  type Overview = [ActionIconName,string,string,string,string[]];
  function overview(): Overview {
    const who = props.duoName || "NIX";
    const current = store.activeSpace();
    const online = store.llm().active;
    const ai = localAiStatus();
    const label = online?.modelId || "Escolha um modelo";
    if (props.workspaceSection) {
      switch(current) {
        case "models": return ["display","Provedor atual",online?.brandId || "Provedores de IA",label,["Google","OpenAI","Claude"]];
        case "home": return ["house","Minha casa","Dispositivos",store.homeSubView()==="services"?"Serviços":"Ambientes",["Cômodos","Conexões","Cenas"]];
        case "plugins": return ["apps","Ferramentas","Extensões",who,["Busca","Categorias","Plugins"]];
        case "voice": return ["microphone","Conversas","Voz ao vivo",store.voiceConfigured()?"Configurada":"Configurar voz",["Voz","Conexão","Serviço"]];
        case "tasks": return ["clock","Atividade","Histórico",who,["Conversas","Tarefas","Detalhes"]];
        default: return ["grid",who,title(),"Serviços",[]];
      }
    }
    switch(category()){
      case "interactions":
        if (props.duoGroup === "camera") return ["camera","Câmera e sensores",store.nixCameraActive()?"Câmera ativa":"Visão e gestos",store.nixCameraBusy()?"Em uso":who,
          [store.nixJournal.photos().length+" fotos",store.nixCameraActive()?"Rastreando":"Em espera",store.nixContinuousVision()?"Contínua":"Sob pedido"]];
        if (props.duoGroup === "daily") return ["clock","Rotina","Seu dia",who,["Clima","Lembretes","Avisos"]];
        return ["sparkle","Assistente",who,"Personalidade",[store.voiceTextReplies()?"Texto":"Voz",store.nixMotionEnabled()?"Movimento":"Sem giro",store.nixJournal.clockEnabled()?"Relógio":"Sem relógio"]];
      case "appearance": return ["palette","Preferências","Texto e idioma",who,[store.nixLook().scale+"%",store.nixLook().bold?"Negrito":"Normal",store.effectiveLocale()]];
      case "nix_voice": return ["microphone","Voz no aparelho","Voz e microfone","Offline",["Timbre","Velocidade","Microfone"]];
      case "nix_alexa": return ["sparkle","Assistente por voz","AmberDex","Modo mesa",["Por voz","Amber","NIX"]];
      case "nix_agent": return ["download","Inteligência local","Modelos e pacotes",ai.resident?"Carregado":"Offline",["GGUF","Voz","Visão"]];
      case "account": return ["person","Conta Google",store.googleSession()?.name || "Modo local",store.googleSessionExpired()?"Sessão expirada":store.googleSession()?"Conectada":"Login opcional",["Perfil","Backup","Agenda"]];
      case "advanced": return ["shield","Sistema","Permissões",who,["Tarefas","Acesso","Hardware"]];
      case "feedback": return ["message","Suporte","Como podemos ajudar?","Feedback",["Erros","Ideias","Relatos"]];
      case "updates": return ["refresh","Versão instalada","Nix & Amber",release.version,["Android","ARM64","APK"]];
      default: return ["sparkle","Sobre","Nix & Amber",release.version,["Aparelho","Sistema","Licenças"]];
    }
  }
  function Summary(propsSummary: { compact?:boolean }) {
    const data=overview;
    const color=()=>duoPalette()!;
    return (
      <View class="rounded-[26px] gap-3 border p-4 shrink-0" style={{backgroundColor:color().surfaceStrong,borderColor:color().border}}>
        <View class="flex-row items-center gap-3">
          <View class="w-14 h-14 rounded-full border items-center justify-center" style={{backgroundColor:color().accentSoft,borderColor:color().border}}>
            <View class="w-10 h-10 rounded-[14px] border items-center justify-center" style={{backgroundColor:color().tileBg,borderColor:color().tileBorder}}>
              <ActionIcon name={data()[0]} color={color().accent} size={21}/>
            </View>
          </View>
          <View class="flex-1 min-w-0 gap-1 items-start">
            <Text class="text-xs" style={{color:color().muted}}>{data()[1]}</Text>
            <Text class="text-xl font-bold" style={{color:color().text,numberOfLines:2}}>{data()[2]}</Text>
            <View class="rounded-full border max-w-full px-2 py-0.5" style={{backgroundColor:color().surfaceInset,borderColor:color().accentLine}}>
              <Text class="text-xs" style={{color:color().accent,numberOfLines:1}}>{data()[3]}</Text>
            </View>
          </View>
        </View>
        <If when={!propsSummary.compact && data()[4].length>0}>
          <View class="flex-row gap-1.5">
            <Each of={data()[4]} key={v=>v}>{v=>
              <View class="flex-1 min-w-0 rounded-[13px] items-center justify-center px-1 py-3" style={{backgroundColor:color().surface}}>
                <Text class="text-xs font-semibold text-center" style={{color:color().accent}}>{v()}</Text>
              </View>
            }</Each>
          </View>
        </If>
      </View>
    );
  }

  // Os formulários são compartilhados, mas o Android não monta a janela antiga,
  // sua barra lateral, a tela inicial de ajustes nem a galeria de rostos.
  const renderForms = () => (
    <View class="flex-1 min-h-0">
          <RetainedPage active={category() === "appearance" && !hasQuery()}>
            <Scroll testID="nix-settings-scroll" class="flex-1" contentClass="pb-6">
              <If when={props.duoBack} else={<NixLookSettings store={store} sideBySide={cardsSideBySide()} />}>
                <View style={{ gap: 24 }}>
                  <View>
                    <SettingsSectionHeader title="Leitura e idioma" />
                    <View style={{ gap: 2 }}>
                      <ConnectedCard position="top">
                        <View class="gap-2">
                          <Text class="text-base font-medium" style={{ color: duoPalette()?.text }}>
                            Tamanho do texto
                          </Text>
                          <SelectField
                            compact={true}
                            accessibilityLabel="Tamanho do texto"
                            items={[90, 100, 110, 125].map((n) => ({ value: String(n), title: `${n}%` }))}
                            value={String(store.nixLook().scale)}
                            onChange={(value) => void store.setNixLook({ ...store.nixLook(), scale: Number(value) })}
                          />
                        </View>
                      </ConnectedCard>
                      <ConnectedCard position="middle">
                        <SwitchRow
                          variant="bare"
                          label="Texto em negrito"
                          description="Aumenta o contraste da leitura"
                          checked={store.nixLook().bold}
                          onChange={(value) => void store.setNixLook({ ...store.nixLook(), bold: value })}
                        />
                      </ConnectedCard>
                      <ConnectedCard position="bottom">
                        <View class="gap-2">
                          <Text class="text-base font-medium" style={{ color: duoPalette()?.text }}>
                            Idioma dos serviços
                          </Text>
                          <SelectField
                            compact={true}
                            accessibilityLabel="Idioma dos serviços"
                            items={languageItems()}
                            value={store.languagePreference()}
                            onChange={(value) => void store.setLanguagePreference(value)}
                          />
                        </View>
                      </ConnectedCard>
                    </View>
                  </View>
                </View>
              </If>
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "nix_voice" && !hasQuery()}>
            <Scroll testID="nix-settings-nix-voice-scroll" class="flex-1" contentClass="pb-6">
              <NixVoiceSettings store={store} />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "nix_alexa" && !hasQuery()}>
            <Scroll testID="nix-settings-nix-alexa-scroll" class="flex-1" contentClass="pb-6">
              <NixAlexaSettingsView look={store.nixLook()} />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "nix_agent" && !hasQuery()}>
            <Scroll testID="nix-settings-nix-agent-scroll" class="flex-1" contentClass="gap-4 pb-6">
              <NixOfflineDownloadsCard />
              <NixAgentSettingsView
                onlineModelActive={Boolean(store.llm().active) && !localAiStatus().enabled}
                onSelectLocalModel={() => store.openSpace("models")}
              />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "interactions" && !hasQuery()}>
            <Scroll testID="nix-settings-interactions-scroll" class="flex-1" contentClass="gap-4 pb-6">
              <If when={!props.duoGroup}>
                <View>
                  <SettingsSectionHeader title={localized("行为", "Behavior", "Comportamento")} />
                  <View style={{ gap: 2 }}>
                    <ConnectedCard position="top" icon="message">
                      <SwitchRow variant="bare" testID="nix-voice-text-replies" label={voiceTextRepliesLabel()}
                        description={voiceTextRepliesDescription()} checked={store.voiceTextReplies()}
                        disabled={!store.ready() || store.savingVoiceTextReplies()}
                        onChange={(enabled) => void store.setVoiceTextReplies(enabled)} />
                    </ConnectedCard>
                    <If when={platform.os === "android"}>
                      <ConnectedCard position="middle" icon="rotate_right">
                        <SwitchRow variant="bare" testID="nix-settings-motion" label={localized("响应手机移动", "React to phone movement", "Reagir ao movimento")}
                          description={localized("眼睛会跟随手机的倾斜。", "The eyes follow the phone's tilt.", "Os olhos acompanham a inclinação do aparelho.")}
                          checked={store.nixMotionEnabled()} onChange={store.setNixMotionEnabled} />
                      </ConnectedCard>
                    </If>
                    <ConnectedCard position="bottom" icon="clock">
                      <SwitchRow variant="bare" testID="nix-settings-clock" label={clockLabel()} description={clockDescription()}
                        checked={store.nixJournal.clockEnabled()} onChange={enabled => {
                          clockError.set("");
                          void store.nixJournal.setClockEnabled(enabled).catch(error => clockError.set(String(error)));
                        }} />
                    </ConnectedCard>
                  </View>
                </View>
                <If when={props.onOpenFaceTools}>
                  {quickRow({ id: "nix-open-face-actions", icon: "sparkle",
                    title: localized("NIX 操作", "NIX actions", "Ações do NIX"),
                    description: localized("打开语音、聊天和日程。", "Open voice, chat and agenda.", "Abra voz, conversa e agenda."),
                    onPress: () => props.onOpenFaceTools?.(), last: true })}
                </If>
              <If when={clockError()}><Text role="alert" class="px-4 text-destructive text-xs">{clockError()}</Text></If>
              <NixPersonalitySettings store={store} />
              <If when={platform.os === "android"}><NixPersonalitySettings store={store} amber={true} /></If>
              </If>
              <If when={!props.duoBack || props.duoGroup === "daily"}>
              <NixWeatherSettings store={store} />
              <NixRemindersSettings store={store} />
              <NixNotificationReaderSettings store={store} />
              </If>
              <If when={!props.duoBack || props.duoGroup === "camera"}>
              <NixDeskSettings store={store} />
              <NixCameraSettings store={store} />
              </If>
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "account" && !hasQuery()}>
            <Scroll testID="nix-settings-account-scroll" class="flex-1" contentClass="gap-4 pb-6">
              <NixGoogleAccountSettings store={store} duoTheme={duoPalette() ?? undefined} onContinueLocal={props.duoBack} />
              <NixGoogleCalendarSettings store={store} duoTheme={duoPalette() ?? undefined} />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "feedback" && !hasQuery()}>
            <Scroll testID="nix-settings-feedback-scroll" class="flex-1" contentClass="gap-4 pb-6">
              <NixFeedbackCenterView store={store} />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "advanced" && !hasQuery()}>
            <Scroll testID="nix-settings-advanced-scroll" class="flex-1" contentClass="gap-4 pb-6">
              <SettingsBlock look={store.nixLook()}>
                <SettingsRow inline={cardsSideBySide()} look={store.nixLook()} title={t("taskApprovalMode")}
                  description={t("taskApprovalModeDescription")} note={t(currentApproval().description)} last={true}>
                  <SelectField compact={true} testID="task-approval-select" accessibilityLabel={t("taskApprovalMode")}
                    items={approvalOptions.map(option => ({ value: option.id, title: t(option.title) }))}
                    value={store.taskApprovalMode()} onChange={value => store.setTaskApprovalMode(value)} />
                </SettingsRow>
              </SettingsBlock>
              <NixDeveloperDiagnosticsSection />
            </Scroll>
          </RetainedPage>
          <RetainedPage active={category() === "updates" && !hasQuery()}>
            <Scroll testID="nix-settings-updates-scroll" class="flex-1" contentClass="gap-4 pb-6">
              <NixUpdateSettings channel={updates} />
            </Scroll>
          </RetainedPage>
          <RetainedPage active={category() === "about" && !hasQuery()}>
            <Scroll testID="nix-settings-about-scroll" class="flex-1" contentClass="gap-4 pb-6">
              <NixAboutSettings
                onOpenDiagnostics={() => open("advanced")}
                onOpenOnboarding={props.duoBack ? undefined : () => {
                  store.backToFace();
                  openOnboardingWizard();
                }}
              />
            </Scroll>
          </RetainedPage>
    </View>
  );
  const title = () => props.workspaceTitle || (category() === "interactions"
    ? props.duoGroup === "daily" ? "Clima e lembretes" : props.duoGroup === "camera" ? "Câmera e sensores" : props.duoBack ? "Personalidade e movimento" : "Interações"
    : category() === "appearance" ? "Texto e idioma" : category() === "nix_voice" ? "Voz e microfone" : category() === "nix_alexa" ? "AmberDex" : settingsSectionTitle(category()));
  if (props.duoBack) {
    const pal = () => duoPalette()!;
    const enter = createMotion();
    effect(()=>{
      category(); store.activeSpace();
      if (reduceMotion()) {enter.reset();return;}
      void enter.play({keyframes:{opacity:[.54,1],translateX:[24,0]},duration:290,easing:[.2,0,0,1]});
    });
    return (
      <View testID="duo-detail" class="flex-1 min-h-0 relative" style={{ backgroundColor: pal().pageBg }}>
        {/* Superfície escura limpa e estável nas configurações (zero ruído visual atrás dos cards) */}
        <View
          class="flex-1 min-h-0"
          style={{
            paddingTop: Math.max(8, (props.duoInsets?.top ?? 0) + 4),
            paddingBottom: Math.max(12, (props.duoInsets?.bottom ?? 0) + 8),
            paddingLeft: 16 + (props.duoInsets?.left ?? 0),
            paddingRight: 16 + (props.duoInsets?.right ?? 0),
          }}
        >
          <View
            class="flex-1 min-h-0"
            style={{
              width: "100%",
              maxWidth: 560,
              alignSelf: "center",
              gap: 12,
              opacity: enter.opacity,
              translate: [enter.translateX, 0],
            }}
          >
            {/* Top bar padronizada: altura fixa 56 px, botão voltar circular 40 px, gap 12 px */}
            <View
              class="flex-row items-center shrink-0"
              style={{ height: 56, gap: 12, backgroundColor: "transparent" }}
            >
              <Button
                testID="duo-detail-back"
                accessibilityLabel="Voltar"
                onPress={() => { Keyboard.dismiss(); props.duoBack?.(); }}
                class="rounded-full items-center justify-center active:opacity-75"
                style={{
                  width: 40,
                  height: 40,
                  backgroundColor: pal().surface,
                  borderColor: pal().border,
                }}
              >
                <Canvas
                  style={{ width: 24, height: 24, pointerEvents: "none" }}
                  draw={(cx, { width, height }) => {
                    cx.clearRect(0, 0, width, height);
                    const s = Math.min(width, height) / 24;
                    cx.strokeStyle = pal().text;
                    cx.lineWidth = 1.9 * s;
                    cx.lineCap = "round";
                    cx.lineJoin = "round";
                    cx.beginPath();
                    cx.moveTo(19 * s, 12 * s);
                    cx.lineTo(5 * s, 12 * s);
                    cx.moveTo(12 * s, 19 * s);
                    cx.lineTo(5 * s, 12 * s);
                    cx.lineTo(12 * s, 5 * s);
                    cx.stroke();
                  }}
                />
              </Button>
              <Text
                role="header"
                class="flex-1 min-w-0 font-semibold"
                style={{ fontSize: title().length > 20 ? 20 : 24, lineHeight: 26, color: pal().text, numberOfLines: 2 }}
              >
                {title()}
              </Text>
            </View>
            <View class="flex-1 min-h-0 overflow-hidden">
              <If when={props.workspaceSection} else={renderForms()}>
                <View class="flex-1 min-h-0 gap-3">
                  {props.children}
                </View>
              </If>
            </View>
          </View>
        </View>
      </View>
    );
  }
  return (
    <View testID="nix-settings-window" class="relative flex-1 min-h-0 overflow-hidden rounded-3xl border"
      style={{ maxWidth: settingsWindowMaxWidth, width: "100%", alignSelf: "center", backgroundColor: colors().page, borderColor: colors().border }}>
      <Canvas class="absolute inset-0" style={{ pointerEvents: "none" }} draw={(cx, { width, height }) => {
        if (width < 1 || height < 1) return;
        cx.clearRect(0, 0, width, height);
        const glow = cx.createRadialGradient(width * .79, height * .36, 0, width * .79, height * .36, Math.max(width, height) * .65);
        glow.addColorStop(0, token("manager-selected-fg"));
        glow.addColorStop(1, "rgba(0,0,0,0)");
        cx.globalAlpha = .16;
        cx.fillStyle = glow;
        cx.fillRect(0, 0, width, height);
        cx.globalAlpha = 1;
      }} />
      <If when={!searchNeedsSpace()}>
        <View class="shrink-0 min-h-[66px] flex-row items-center justify-between gap-2.5 py-2"
          style={{ backgroundColor: colors().panel, paddingLeft: canShowSidebar() ? 20 : 11, paddingRight: canShowSidebar() ? 20 : 11 }}>
          <Button testID="nix-settings-back-to-face" accessibilityLabel={localized("返回 NIX", "Return to NIX", "Voltar ao NIX")}
            onPress={() => { closeSearch(); store.backToFace(); }}
            class="flex-1 min-w-0 flex-row items-center gap-2.5 rounded-xl border border-transparent active:opacity-75 focus:border-ring">
            <NixSettingsEyes small={true} color={eye()} />
            <View class="flex-1 min-w-0">
              <Text class="font-bold" style={{ ...copy(18), numberOfLines: 1, fontWeight: "700" }}>NIX</Text>
              <Text style={{ ...copy(12, true), numberOfLines: 1 }}>{settingsSectionTitle(null)}</Text>
            </View>
          </Button>
          <Button testID="nix-settings-google-profile" accessibilityLabel={settingsSectionTitle("account")} onPress={() => open("account")}
            class="min-w-0 min-h-11 flex-row items-center gap-2 rounded-full border bg-manager-profile pl-1.5 pr-2.5 py-1 active:opacity-75 focus:border-ring"
            style={{ maxWidth: canShowSidebar() ? 248 : "54%", backgroundColor: settingsPanelTint(store.nixLook().colors.surface), borderColor: colors().border }}>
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
            <Scroll testID="nix-settings-navigation" class="shrink-0" contentClass="gap-1 px-2.5 py-3"
              style={{ backgroundColor: colors().nav, width: sidebarWidth() }}>
              {navigationItems()}
            </Scroll>
          </If>
          <View class={canShowSidebar() ? "w-px shrink-0" : "h-px shrink-0"} style={{ backgroundColor: colors().border }} />
        </If>

        <View class={canShowSidebar() ? "flex-1 min-h-0 min-w-0 px-5 pt-3 gap-2" : "flex-1 min-h-0 min-w-0 px-3 pt-2 gap-1.5"}>
          <If when={!props.workspaceSection}>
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
          </If>
          {heading()}

          <RetainedPage active={Boolean(props.workspaceSection)}>{props.children}</RetainedPage>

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
                    onPress: () => open(item().id),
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
                    onPress: () => open("interactions") })}
                  {quickRow({ id: "nix-settings-quick-appearance", icon: "palette",
                    title: colorsAndTextLabel(),
                    description: localized("自定义界面和 NIX 的眼睛", "Customize the interface and NIX’s eyes", "Personalize a interface e os olhos do NIX"),
                    onPress: () => open("appearance") })}
                  {quickRow({ id: "nix-settings-quick-voice", icon: "sparkle",
                    title: localized("NIX 语音", "NIX Voice", "Voz do NIX"),
                    description: localized("离线语音身份与对话模式", "Offline voice identity and conversation modes", "Identidade vocal offline, amostra e modos de conversa"),
                    onPress: () => open("nix_voice") })}
                  {quickRow({ id: "nix-settings-quick-backup", icon: "cloud",
                    title: preferencesBackupLabel(),
                    description: localized("保存或恢复您的设置", "Save or restore your settings", "Salve ou restaure seus ajustes"),
                    onPress: () => open("account"), last: true })}
                </View>

                <SettingsCompanionCard sideBySide={cardsSideBySide()} color={eye()} look={store.nixLook()}
                  title={store.nixLook().name || localized("你的 NIX", "Your NIX", "Seu NIX")}
                  detail={`${release.editionName ?? "NIX & Amber"} · ${release.version}`} testID="nix-settings-see-updates" onPress={() => open("about")}
                  label={localized("关于与兼容性", "About & compatibility", "Sobre e compatibilidade")} />
              </View>
            </Scroll>
          </RetainedPage>

          {renderForms()}
        </View>
      </View>
    </View>
  );
}
