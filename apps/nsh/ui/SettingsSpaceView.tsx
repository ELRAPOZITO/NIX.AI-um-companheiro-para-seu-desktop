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
import { NixSettingsEyes, SettingsBlock, SettingsCompanionCard, SettingsRow, settingsPanelTint } from "./SettingsControls";
import { createUpdateCheck, NixUpdateSettings } from "./NixUpdateSettings";
import { NixDeveloperDiagnosticsSection } from "./NixDiagnosticsView";
import { NixAboutSettings } from "./NixAboutSettings";
import { NixFeedbackCenterView } from "./NixFeedbackCenterView";
import { NixOfflineDownloadsCard } from "./NixOfflineDownloadsCard";
import { openOnboardingWizard } from "../nix-onboarding";
import { NixAgentSettingsView } from "./NixAgentSettingsView";
import { NixVoiceSettings } from "./NixVoiceSettings";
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
  { id: "nix_voice", icon: "sparkle", label: () => localized("NIX 语音", "NIX Voice", "Voz do NIX"),
    description: () => localized("离线语音身份、语速、音调和对话模式", "Offline voice identity, speed, pitch and conversation modes", "Identidade vocal offline, motores, amostra, velocidade, tom e modos"),
    searchTerms: () => "Voz do NIX Piper Kokoro offline velocidade tom volume amostra push to talk wake word continuo silencioso microfone" },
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
  void updates.refresh();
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
      case "nix_voice": return ["microphone","Síntese de fala","Voz do assistente","No aparelho",["Motor","Timbre","Qualidade"]];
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
            <Scroll testID="nix-settings-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <If when={props.duoBack}><Summary /></If>
              <If when={props.duoBack} else={<NixLookSettings store={store} sideBySide={cardsSideBySide()} />}>
                <View class="gap-3">
                <SettingsBlock look={store.nixLook()}>
                  <SettingsRow last={true} title="Tamanho do texto" look={store.nixLook()}>
                    <SelectField compact={true} accessibilityLabel="Tamanho do texto"
                      items={[90,100,110,125].map(n=>({value:String(n),title:String(n)+"%"}))}
                      value={String(store.nixLook().scale)} onChange={value=>void store.setNixLook({...store.nixLook(),scale:Number(value)})} />
                  </SettingsRow>
                </SettingsBlock>
                  <SwitchRow label="Texto em negrito" checked={store.nixLook().bold}
                    onChange={value=>void store.setNixLook({...store.nixLook(),bold:value})} />
                <SettingsBlock look={store.nixLook()}>
                  <SettingsRow title="Idioma dos serviços" look={store.nixLook()} last={true}>
                    <SelectField compact={true} accessibilityLabel="Idioma dos serviços" items={languageItems()}
                      value={store.languagePreference()} onChange={value=>void store.setLanguagePreference(value)} />
                  </SettingsRow>
                </SettingsBlock>
                </View>
              </If>
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "nix_voice" && !hasQuery()}>
            <Scroll testID="nix-settings-nix-voice-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <If when={props.duoBack}><Summary /></If>
              <NixVoiceSettings store={store} />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "nix_agent" && !hasQuery()}>
            <Scroll testID="nix-settings-nix-agent-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <If when={props.duoBack}><Summary /></If>
              <NixOfflineDownloadsCard />
              <NixAgentSettingsView
                onlineModelActive={Boolean(store.llm().active) && !localAiStatus().enabled}
                onSelectLocalModel={() => store.openSpace("models")}
              />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "interactions" && !hasQuery()}>
            <Scroll testID="nix-settings-interactions-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <If when={props.duoBack}><Summary /></If>
              <If when={!props.duoGroup}>
              <SettingsBlock look={store.nixLook()}>
                <SwitchRow variant="flat" testID="nix-voice-text-replies" label={voiceTextRepliesLabel()}
                  description={voiceTextRepliesDescription()} checked={store.voiceTextReplies()}
                  disabled={!store.ready() || store.savingVoiceTextReplies()}
                  onChange={(enabled) => void store.setVoiceTextReplies(enabled)} />
                <If when={platform.os === "android"}>
                  <SwitchRow variant="flat" testID="nix-settings-motion" label={localized("响应手机移动", "React to phone movement", "Reagir ao movimento")}
                    description={localized("眼睛会跟随手机的倾斜。", "The eyes follow the phone's tilt.", "Os olhos acompanham a inclinação do aparelho.")}
                    checked={store.nixMotionEnabled()} onChange={store.setNixMotionEnabled} />
                </If>
                <If when={props.onOpenFaceTools}>
                  {quickRow({ id: "nix-open-face-actions", icon: "sparkle",
                    title: localized("NIX 操作", "NIX actions", "Ações do NIX"),
                    description: localized("打开语音、聊天和日程。", "Open voice, chat and agenda.", "Abra voz, conversa e agenda."),
                    onPress: () => props.onOpenFaceTools?.(), last: true })}
                </If>
              </SettingsBlock>
              <SwitchRow variant="flat" testID="nix-settings-clock" label={clockLabel()} description={clockDescription()}
                checked={store.nixJournal.clockEnabled()} onChange={enabled => {
                  clockError.set("");
                  void store.nixJournal.setClockEnabled(enabled).catch(error => clockError.set(String(error)));
                }} />
              <If when={clockError()}><Text role="alert" class="px-4 text-destructive text-xs">{clockError()}</Text></If>
              <NixPersonalitySettings store={store} />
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
            <Scroll testID="nix-settings-account-scroll" class="flex-1" contentClass="gap-3.5 pb-4">
              <If when={props.duoBack}><Summary /></If>
              <NixGoogleAccountSettings store={store} duoTheme={duoPalette() ?? undefined} />
              <NixGoogleCalendarSettings store={store} duoTheme={duoPalette() ?? undefined} />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "feedback" && !hasQuery()}>
            <Scroll testID="nix-settings-feedback-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <If when={props.duoBack}><Summary /></If>
              <NixFeedbackCenterView store={store} />
            </Scroll>
          </RetainedPage>

          <RetainedPage active={category() === "advanced" && !hasQuery()}>
            <Scroll testID="nix-settings-advanced-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <If when={props.duoBack}><Summary /></If>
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
            <Scroll testID="nix-settings-updates-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <If when={props.duoBack}><Summary /></If>
              <NixUpdateSettings channel={updates} />
            </Scroll>
          </RetainedPage>
          <RetainedPage active={category() === "about" && !hasQuery()}>
            <Scroll testID="nix-settings-about-scroll" class="flex-1" contentClass="gap-2.5 pb-2">
              <If when={props.duoBack}><Summary /></If>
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
    ? props.duoGroup === "daily" ? "Lembretes e avisos" : props.duoGroup === "camera" ? "Câmera e sensores" : "Interações"
    : category() === "appearance" ? "Texto e idioma" : category() === "nix_voice" ? "Voz e microfone" : settingsSectionTitle(category()));
  if (props.duoBack) {
    const pal = () => duoPalette()!;
    const enter = createMotion();
    effect(()=>{
      category(); store.activeSpace();
      if (reduceMotion()) {enter.reset();return;}
      void enter.play({keyframes:{opacity:[.15,1],translateY:[12,0]},duration:320,easing:"easeOut"});
    });
    return (
      <View testID="duo-detail" class="flex-1 min-h-0 relative" style={{backgroundColor:pal().pageBg}}>
        {/* O fundo ocupa a janela inteira. Somente os controles recebem as margens seguras. */}
        <Canvas class="absolute inset-0" style={{pointerEvents:"none"}} draw={(cx,{width,height})=>{
          if (width<1 || height<1) return;
          cx.clearRect(0,0,width,height);
          const p=pal();
          const radius=Math.max(width,height);
          for(const [x,y,r,opacity] of [[.20,.43,.44,.39],[.95,.61,.4,.23],[.32,.92,.32,.09]] as const){
            const g=cx.createRadialGradient(width*x,height*y,0,width*x,height*y,radius*r);
            g.addColorStop(0,p.tint);
            g.addColorStop(1,"rgba(0,0,0,0)");
            cx.globalAlpha=opacity*p.glow;
            cx.fillStyle=g;
            cx.fillRect(0,0,width,height);
          }
          // Marca d'água das abas: mesmos caminhos e proporções do SVG da tela inicial.
          const scale=Math.min(width*.55,height*.46,238)/280;
          const left=(width-280*scale)/2, top=(height-178*scale)/2;
          cx.fillStyle=p.accent;
          cx.globalAlpha=.027+.047*p.glow;
          for(const mirror of [false,true]){
            const x=(n:number)=>left+(mirror?280-n:n)*scale;
            const y=(n:number)=>top+n*scale;
            cx.beginPath();
            if(p.theme==="ai" || p.theme==="ai-blue"){
              cx.roundRect(x(mirror?116:39),y(15),77*scale,113*scale,24*scale);
            } else {
              cx.moveTo(x(15),y(19));
              cx.quadraticCurveTo(x(11),y(15),x(17),y(15));
              cx.lineTo(x(98),y(15));
              cx.quadraticCurveTo(x(116),y(15),x(116),y(34));
              cx.lineTo(x(116),y(109));
              cx.quadraticCurveTo(x(116),y(128),x(96),y(128));
              cx.lineTo(x(59),y(128));
              cx.quadraticCurveTo(x(40),y(128),x(40),y(109));
              cx.lineTo(x(40),y(48));
              cx.quadraticCurveTo(x(40),y(39),x(32),y(35));
              cx.closePath();
            }
            cx.fill();
          }
          cx.beginPath();
          cx.roundRect(left+125*scale,top+148*scale,30*scale,7*scale,3.5*scale);
          cx.fill();
          if (p.headerMode === "gradient") {
            const h = Math.min(height, 132);
            const fade = cx.createLinearGradient(0,0,0,h);
            fade.addColorStop(0,p.tint);
            fade.addColorStop(1,"rgba(0,0,0,0)");
            cx.globalAlpha=.035*p.glow;
            cx.fillStyle=fade;
            cx.fillRect(0,0,width,h);
          }
          cx.globalAlpha=1;
        }}/>
        <View class="flex-1 min-h-0" style={{
          paddingTop:Math.max(10,(props.duoInsets?.top ?? 0)+6),
          paddingBottom:Math.max(12,(props.duoInsets?.bottom ?? 0)+6),
          paddingLeft:14+(props.duoInsets?.left ?? 0), paddingRight:14+(props.duoInsets?.right ?? 0),
        }}>
        <View class="flex-1 min-h-0 gap-2.5" style={{width:"100%",maxWidth:860,alignSelf:"center",opacity:enter.opacity,translate:[0,enter.translateY]}}>
        <View class="flex-row items-center gap-2.5 shrink-0 rounded-[18px]"
          style={{minHeight:52,backgroundColor:pal().headerBg}}>
          <Button
            testID="duo-detail-back"
            accessibilityLabel="Voltar"
            onPress={() => { Keyboard.dismiss(); props.duoBack?.(); }}
            class="rounded-[17px] border w-12 h-12 items-center justify-center active:opacity-75"
            style={{
              backgroundColor: pal().surfaceStrong,
              borderColor: pal().border,
            }}
          >
            <ActionIcon name="back" size={20} color={pal().text} />
          </Button>
          <Text role="header" class="flex-1 min-w-0 font-bold text-xl" style={{color:pal().text,numberOfLines:2}}>{title()}</Text>
        </View>
        <View class="flex-1 min-h-0 overflow-hidden">
          <If when={props.workspaceSection} else={renderForms()}>
            <View class="flex-1 min-h-0 gap-2.5">
              <If when={windowSize().height>700 && windowSize().width<630 && keyboardFrame().height===0}>
                <Summary compact={true}/>
              </If>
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
