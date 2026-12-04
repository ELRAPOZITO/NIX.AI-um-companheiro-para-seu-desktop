import mossPreviewInputUrl from "./assets/moss-preview-greeting.pcm?url";
import { VideoAccount, type XiaomiVideoLoginState, type XiaomiVideoAuthState } from "./runtime/video-account";
import type { CameraVideoState } from "./ui/CameraVideo";
export type { XiaomiVideoLoginStep, XiaomiVideoLoginState, XiaomiVideoAuthState } from "./runtime/video-account";
import { uiMessage } from "./runtime/messages";
import { HomePowerState } from "./runtime/home-power-state";
import { bindLocale, resolveLocale, t, translateMessage, type LanguagePreference } from "./i18n";
import { voiceProviderLabel } from "./ui/doubao-voices";
import { clearDynamicFaceRecipe, registerDynamicFaceRecipe } from "./ui/face-recipes";
import { encodeJpeg, getNixSceneSpec, isMemeScene, isMotionScene, nixIdleScenes, nixPersonalities, pickNixIdleScene, recognizeNixGesture, type NixPersonality, type NixScene, type NixScenePlayback } from "./nix-interactions";
import { createCatalogRotation } from "./nix-catalog-animations";
import { createNixEyePerformer, isNixConversationEyeIntent, nixConversationEyeIntents, nixTapAnimations, type NixEyePerformance } from "./nix-eye-animation";
import { createNixJournal } from "./nix-journal";
import { createNixAgenda, isNixAgendaCommand } from "./nix-agenda";
import { nixProfileContext, nixProfileFrom, type NixProfile } from "./nix-profile";
import { nixLookFrom, type NixLook } from "./nix-look";
import { googlePhotoUrl, type FirebaseSession } from "./runtime/google-backup";
import firebase from "./generated/firebase-config";
import { centeredNixGaze, NixMotion, type MotionSample } from "./nix-motion";
import { isNixEyeColor, type NixEyeColor } from "./nix-eye-style";
import type { PluginViewContext } from "./ui/plugins/ui-contracts";
import {
  cleanup,
  colorScheme,
  computed,
  effect,
  lifecycle,
  locale,
  openUrl,
  reduceMotion,
  setColorScheme,
  signal,
  Storage,
  windowSize,
} from "nsh";
import {
  CredentialVault,
  DeviceCameraHost,
  LanRoomHost,
  NodeCompat,
  VoiceAudio,
  MiotLoginBrowser,
  XiaomiCameraHost,
} from "super-looi/native";
import { connect } from "websocket";
import {
  utf8Tail,
  type NativeShellOutput,
  VoiceRuntime,
  VoiceTaskCoordinator,
  MiotLoginFlow,
  type VoiceState,
  openRuntime,
  RobotFaceController,
  type HomeAppliance,
  type HomeConfiguration,
  type HomeConnection,
  type HomeDashboardModel,
  type HomeRoomSection,
  type HomeSourceId,
  type TileSpan,
  type NativeRuntime,
  type PluginSnapshot,
  type PluginStagePresentation,
  type ResumableStageView,
  type NativeStep,
  type NativeTask,
  type NativeTaskPage,
  type UiAction,
  type LlmCatalogSnapshot,
  type LlmBrandId,
  type LlmOAuthUiEvent,
} from "./generated/looi-runtime.js";
type TraceContext = { traceId: string; parentSpanId?: string; traceName: string; sessionId?: string };

export const nixChatBrands: ReadonlySet<LlmBrandId> = new Set(["google", "openai", "anthropic"]);

export type AppSpace =
  | "face"
  | "connections"
  | "companion"
  | "models"
  | "gemini"
  | "voice"
  | "home"
  | "tasks"
  | "settings"
  | "plugins";

export type HomeSubView = "devices" | "services" | "video_login";

export type AppearancePreference = "system" | "light" | "dark";
export type SettingsSection = "appearance" | "interactions" | "account" | "advanced" | "updates";
export type ManagementRoot = "connections" | "companion" | "settings";

export function managementRootFor(space: AppSpace): ManagementRoot {
  if (space === "settings") return space;
  if (space === "face" || space === "companion" || space === "tasks" || space === "plugins") return "companion";
  return "connections";
}
export type TaskApprovalMode = "ask" | "local_auto" | "yolo";

const WAKE_GUIDE_DISMISSED_KEY = "wake-guide-dismissed";
const LANGUAGE_PREFERENCE_KEY = "language-preference";
const APPEARANCE_PREFERENCE_KEY = "appearance-preference";
const NIX_EYE_COLOR_KEY = "nix-eye-color";
const TASK_APPROVAL_MODE_KEY = "task-approval-mode";
const NIX_PERSONALITY_KEY = "nix-personality";
const NIX_MOTION_KEY = "nix-motion-enabled";
const NIX_VOICE_TEXT_REPLIES_KEY = "nix-voice-text-replies";
const NIX_WELCOME_KEY = "nix-welcome-completed";
const NIX_LOOK_KEY = "nix-look";

export const INITIAL_LLM_SNAPSHOT: LlmCatalogSnapshot = {
  brands: [
    {
      brandId: "openai",
      label: "OpenAI / ChatGPT",
      shortLabel: "OpenAI",
      configured: false,
      channels: [
        {
          providerId: "openai",
          label: "@looi:runtimeOfficialApiChatgptSubscription",
          baseUrl: "https://api.openai.com/v1",
          protocolLabel: "OpenAI Responses",
          authTypes: ["oauth", "api_key"],
          defaultModelId: "gpt-5.4",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
      ],
    },
    {
      brandId: "kimi",
      label: "Kimi",
      shortLabel: "Kimi",
      configured: false,
      channels: [
        {
          providerId: "kimi-coding",
          label: "@looi:runtimeKimiCodeSubscription",
          baseUrl: "https://api.kimi.com/coding/v1",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["oauth", "api_key"],
          defaultModelId: "k3.1-pro",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
        {
          providerId: "moonshotai-cn",
          label: "@looi:runtimeMoonshotPlatformChina",
          baseUrl: "https://api.moonshot.cn/v1",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["api_key"],
          defaultModelId: "kimi-k3.1-pro",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
        {
          providerId: "moonshotai",
          label: "@looi:runtimeMoonshotPlatformGlobal",
          baseUrl: "https://api.moonshot.ai/v1",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["api_key"],
          defaultModelId: "kimi-k3.1-pro",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
      ],
    },
    {
      brandId: "minimax",
      label: "MiniMax",
      shortLabel: "MiniMax",
      configured: false,
      channels: [
        {
          providerId: "minimax-cn",
          label: "@looi:runtimeChinaMinimaxicom",
          baseUrl: "https://api.minimaxi.com/anthropic",
          protocolLabel: "Anthropic Messages",
          authTypes: ["api_key"],
          defaultModelId: "MiniMax-M3.1-Flash",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
        {
          providerId: "minimax",
          label: "@looi:runtimeGlobalMinimaxio",
          baseUrl: "https://api.minimax.io/anthropic",
          protocolLabel: "Anthropic Messages",
          authTypes: ["api_key"],
          defaultModelId: "MiniMax-M3.1-Flash",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
      ],
    },
    {
      brandId: "xiaomi",
      label: "@looi:runtimeXiaomiMimo",
      shortLabel: "@looi:runtimeXiaomi",
      configured: false,
      channels: [
        {
          providerId: "xiaomi",
          label: "@looi:runtimePayasyougoApi",
          baseUrl: "https://api.xiaomimimo.com/v1",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["api_key"],
          defaultModelId: "mimo-v2.6-flash",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
        {
          providerId: "xiaomi-token-plan-cn",
          label: "@looi:runtimeTokenPlanChina",
          baseUrl: "https://token-plan-cn.xiaomimimo.com/v1",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["api_key"],
          defaultModelId: "mimo-v2.6-flash",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
        {
          providerId: "xiaomi-token-plan-sgp",
          label: "@looi:runtimeTokenPlanSingapore",
          baseUrl: "https://token-plan-sgp.xiaomimimo.com/v1",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["api_key"],
          defaultModelId: "mimo-v2.6-flash",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
        {
          providerId: "xiaomi-token-plan-ams",
          label: "@looi:runtimeTokenPlanEurope",
          baseUrl: "https://token-plan-ams.xiaomimimo.com/v1",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["api_key"],
          defaultModelId: "mimo-v2.6-flash",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
      ],
    },
    {
      brandId: "zai",
      label: "@looi:runtimeZhipuZai",
      shortLabel: "@looi:runtimeZhipu",
      configured: false,
      channels: [
        {
          providerId: "zai-cn",
          label: "@looi:runtimeStandardApiChinaBigmodel",
          baseUrl: "https://open.bigmodel.cn/api/paas/v4",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["api_key"],
          defaultModelId: "glm-5.3-flash",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
        {
          providerId: "zai-intl",
          label: "@looi:runtimeStandardApiGlobalZai",
          baseUrl: "https://api.z.ai/api/paas/v4",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["api_key"],
          defaultModelId: "glm-5.3-flash",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
        {
          providerId: "zai-coding-cn",
          label: "@looi:runtimeCodingPlanChina",
          baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["api_key"],
          defaultModelId: "glm-5.3-flash",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
        {
          providerId: "zai",
          label: "@looi:runtimeCodingPlanGlobal",
          baseUrl: "https://api.z.ai/api/coding/paas/v4",
          protocolLabel: "OpenAI Chat Completions",
          authTypes: ["api_key"],
          defaultModelId: "glm-5.3-flash",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
      ],
    },
    {
      brandId: "custom",
      label: "@looi:runtimeCompatibleApi",
      shortLabel: "@looi:runtimeCompatible",
      configured: false,
      channels: [
        {
          providerId: "custom",
          label: "@looi:runtimeCustomCompatibleEndpoint",
          baseUrl: "",
          protocolLabel: "@looi:runtimeSelectableProtocol",
          authTypes: ["api_key"],
          defaultModelId: "",
          hasApiKey: false,
          hasOAuth: false,
          oauthExpiresAt: null,
          models: [],
        },
      ],
    },
  ],
  active: null,
  custom: { api: "openai-completions", baseUrl: "", modelId: "" },
};

/** One owner for the surface. Credentials stay in the native vault/runtime. */
export function createAppStore(workspaceWidth: () => number = () => windowSize().width) {
  const languagePreference = signal<LanguagePreference>("system");
  const effectiveLocale = () => resolveLocale(languagePreference(), locale());
  bindLocale(effectiveLocale);
  const ready = signal(false),
    busy = signal(false),
    status = signal("@looi:runtimeStandingBy"),
    message = signal(""),
    toast = signal(""),
    wakeGuideDismissed = signal(true);
  const voiceTaskRunning = signal(false);
  const foregroundBusy = computed(() => busy() && !voiceTaskRunning());
  const TOAST_DURATION_MS = 3200;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  const notify = (text: string) => {
    if (!alive) return;
    if (toastTimer) clearTimeout(toastTimer);
    toast.set(text);
    if (text) {
      toastTimer = setTimeout(() => {
        if (alive) toast.set("");
      }, TOAST_DURATION_MS);
    }
  };
  const voiceState = signal<VoiceState>({
    phase: "idle",
    muted: false,
    wakeEnabled: true,
    transcript: "",
    error: "",
  });
  const voiceAudioLevel = signal(0);
  const voiceTextReplies = signal(false);
  const latestVoiceTextReply = signal("");
  const savingVoiceTextReplies = signal(false);
  const voiceConfigured = signal(false);
  const voiceConfiguredProviders = signal<Record<string, boolean>>({});
  const voiceKeyHint = signal("");
  const voiceProviderId = signal("doubao");
  const voiceId = signal("");
  let voice: VoiceRuntime | undefined;
  let voiceTaskCoordinator: VoiceTaskCoordinator | undefined;
  const configuration = signal({ baseUrl: "", model: "", hasKey: false });
  const activeSpace = signal<AppSpace>("face");
  const welcomeComplete = signal(false);
  const welcomeFresh = signal(false);
  const welcomeVisible = computed(() => ready() && welcomeFresh() && !welcomeComplete());
  const googleSession = signal<FirebaseSession | null>(null);
  const nixProfile = signal<NixProfile>({});
  const nixProfileUseInGemini = signal(false);
  const nixLook = signal(nixLookFrom());
  const profileSlot = (uid?: string) => uid ? "nix-profile:google:" + uid : "nix-profile:guest";
  function restoreLocalProfile(vault: CredentialVault, uid?: string) {
    nixProfile.set({});
    nixProfileUseInGemini.set(false);
    const saved = vault.get(profileSlot(uid));
    if (saved) {
      const parsed = JSON.parse(saved);
      nixProfile.set(nixProfileFrom(parsed?.profile));
      nixProfileUseInGemini.set(parsed?.useInGemini === true);
    }
  }
  function setGoogleSession(current: FirebaseSession | null) {
    const vault = new CredentialVault();
    const previous = googleSession()?.uid;
    if (current && firebase) {
      const { uid, name, email, photoUrl, refreshToken } = current;
      vault.set("nix-google", JSON.stringify({ uid, name, email, photoUrl, refreshToken, projectId: firebase.projectId }));
    } else {
      vault.remove("nix-google");
    }
    googleSession.set(current);
    if (previous !== current?.uid) {
      try { restoreLocalProfile(vault, current?.uid); } catch { nixProfile.set({}); }
    }
  }
  const nixAgendaOpen = signal(false);
  const nixAgendaSaving = signal(false);
  const plugins = signal<PluginSnapshot[]>([]);
  const activeStage = signal<{
    pluginId: string;
    revision?: number;
    presentation: PluginStagePresentation;
  } | null>(null);
  const resumableStage = signal<ResumableStageView | null>(null);
  let stageBackInterceptor: (() => boolean) | null = null;
  let lastStageBackExitArmMs = 0;
  const inspectedPluginId = signal<string | null>(null);
  const pluginBusyById = signal<Record<string, boolean>>({});
  const pluginUiErrorById = signal<Record<string, string>>({});
  const setPluginBusy = (id: string, busyVal: boolean) => {
    const next = { ...pluginBusyById() };
    if (busyVal) next[id] = true;
    else delete next[id];
    pluginBusyById.set(next);
  };
  const setPluginUiError = (id: string, message: string) => {
    const next = { ...pluginUiErrorById() };
    if (message) next[id] = message;
    else delete next[id];
    pluginUiErrorById.set(next);
  };
  const pluginContexts = new Map<string, PluginViewContext<any, any>>();
  let unsubscribePlugins: (() => void) | undefined;
  const pluginAction = async <TResult = unknown>(
    id: string,
    run: (host: NativeRuntime) => Promise<TResult>,
  ): Promise<TResult | undefined> => {
    if (!runtime || pluginBusyById()[id]) return undefined;
    setPluginBusy(id, true);
    setPluginUiError(id, "");
    try {
      return await run(runtime);
    } catch (error) {
      if (alive) setPluginUiError(id, error instanceof Error ? error.message : String(error));
      return undefined;
    } finally {
      if (alive) {
        if (runtime) {
          plugins.set(runtime.pluginsSnapshot());
        }
        setPluginBusy(id, false);
      }
    }
  };
  const appearancePreference = signal<AppearancePreference>("system");
  const settingsSection = signal<SettingsSection | null>(null);
  const googleHomeRequests = signal(0);
  const settingsSearchOpen = signal(false);
  const taskApprovalMode = signal<TaskApprovalMode>("ask");
  let languagePreferenceTouched = false;
  let appearancePreferenceTouched = false;
  let taskApprovalModeTouched = false;
  let wakePreferenceTouched = false;
  let wakeGuideTouched = false;
  const llmSnapshot = signal<LlmCatalogSnapshot>(INITIAL_LLM_SNAPSHOT);
  const localizedLlm = computed(() => {
    effectiveLocale();
    const snapshot = llmSnapshot();
    return {
      ...snapshot,
      brands: snapshot.brands.map((brand) => {
        const labels = INITIAL_LLM_SNAPSHOT.brands.find((item) => item.brandId === brand.brandId);
        return {
          ...brand,
          label: translateMessage(labels?.label ?? brand.label),
          shortLabel: translateMessage(labels?.shortLabel ?? brand.shortLabel),
          channels: brand.channels.map((channel) => {
            const channelLabels = labels?.channels.find((item) => item.providerId === channel.providerId);
            return {
              ...channel,
              protocolLabel: translateMessage(channelLabels?.protocolLabel ?? channel.protocolLabel),
              label: translateMessage(channelLabels?.label ?? channel.label),
              modelsError: translateMessage(channel.modelsError ?? ""),
            };
          }),
        };
      }),
    };
  });
  const modelRefreshCounts = signal<Record<string, number>>({});
  const oauthFlow = signal<{
    running: boolean;
    providerId: string;
    kind: "idle" | "device_code" | "auth_url" | "awaiting_callback" | "progress";
    userCode: string;
    url: string;
    instructions: string;
    error: string;
  }>({
    running: false,
    providerId: "",
    kind: "idle",
    userCode: "",
    url: "",
    instructions: "",
    error: "",
  });
  let oauthAttempt = 0;

  const homeConfiguration = signal<HomeConfiguration>({
    mode: "disabled",
    haUrl: "",
    region: "cn",
    hasToken: false,
    hasMiotAccount: false,
    enabledSources: {
      direct_miot: false,
      external_ha: false,
      simulation: false,
    },
  });
  const homeConnection = signal<HomeConnection | undefined>(undefined);
  const homeDevices = signal<Record<string, unknown>>({});
  const homeDashboard = signal<HomeDashboardModel>({
    homeName: "我的家",
    totalAppliances: 0,
    activeAppliances: 0,
    rooms: [],
    allAppliances: [],
  });
  const homePowerState = new HomePowerState(homeDashboard(), (dashboard) => {
    if (alive) homeDashboard.set(dashboard);
  });
  const homeSubView = signal<HomeSubView>("devices");
  let cameraHost: XiaomiCameraHost | undefined;
  const xiaomiVideoAuth = signal<XiaomiVideoAuthState>({ authorized: false, account: "", cameraCount: 0 });
  const xiaomiVideoLogin = signal<XiaomiVideoLoginState>({
    step: "credentials", attempt: 0, account: "", region: "cn", error: null, busy: false, canResume: false,
    captchaImage: "", destination: "", smsCountdown: 0,
  });
  const videoAccount = new VideoAccount({
    native: () => cameraHost,
    onChange: () => {
      if (!alive) return;
      const becameAuthorized = !xiaomiVideoAuth().authorized && videoAccount.auth.authorized;
      xiaomiVideoLogin.set({ ...videoAccount.login });
      xiaomiVideoAuth.set({ ...videoAccount.auth });
      if (becameAuthorized) cameraRetry.update(value => value + 1);
    },
    onAuthorized: () => {
      homeSubView.set("services");
    },
  });
  cleanup(() => videoAccount.cancel());
  const homeSelectedRoom = signal<string>("all");
  const homeOverviewCollapsed = signal(false);
  const homeLayoutEditing = signal<string | null>(null);
  const homeInspectedApplianceId = signal<string | null>(null);
  const homeCamera = signal<{
    phase: "idle" | "loading" | "prepared" | "playing" | "error";
    sessionId: string | null;
    seconds: number;
    buffering: boolean;
    width?: number;
    height?: number;
    error?: string;
    requestedAt?: number;
    preparedAt?: number;
    progressAt?: number;
    firstTimestampMs?: number;
    frames?: number;
  }>({ phase: "idle", sessionId: null, seconds: 0, buffering: false });
  const cameraRetry = signal(0);
  const homeCameraPtzBusy = signal<"left" | "right" | "up" | "down" | null>(null);
  let cameraKey = "";
  let cameraAttempt = 0;
  function stopHomeCamera() {
    ++cameraAttempt;
    homeCamera.set({ phase: "idle", sessionId: null, seconds: 0, buffering: false });
    void runtime?.stopHomeCamera().catch(() => {});
  }
  cleanup(stopHomeCamera);
  const homeLoggingIn = signal(false);
  const homeLoading = signal(true);
  const homeRefreshing = signal(false);
  let homePendingLoads = 0;
  const withHomeLoading = async <T,>(load: () => Promise<T>): Promise<T> => {
    homePendingLoads += 1;
    homeLoading.set(true);
    try {
      return await load();
    } finally {
      homePendingLoads -= 1;
      if (alive) homeLoading.set(homePendingLoads > 0);
    }
  };
  let homeSyncInFlight: Promise<boolean> | undefined;
  const syncHomeDashboard = async (afterCurrent = false): Promise<boolean> => {
    if (homeSyncInFlight) {
      const synced = await homeSyncInFlight;
      return afterCurrent ? syncHomeDashboard(true) : synced;
    }
    if (!alive || !runtime) return false;
    homeSyncInFlight = withHomeLoading(async () => {
      homeConfiguration.set(runtime!.homeConfiguration());
      homeConnection.set(runtime!.homeConnection());
      if (!homeConnection()?.connectionId) {
        homePowerState.replaceDashboard(
          runtime!.cachedHomeDashboard(effectiveLocale()) ?? {
            homeName: "", totalAppliances: 0, activeAppliances: 0, rooms: [], allAppliances: [],
          },
          null,
        );
      }
      try {
        const nextDashboard = await runtime!.homeDashboard(effectiveLocale());
        if (!alive) return false;
        homeConnection.set(runtime!.homeConnection());
        homePowerState.replaceDashboard(nextDashboard, runtime!.homeConnection()?.connectionId ?? null);
        const currentRoom = homeSelectedRoom();
        if (
          currentRoom !== "all" &&
          nextDashboard.rooms.length > 0 &&
          !nextDashboard.rooms.some((r: HomeRoomSection) => r.name === currentRoom)
        ) {
          homeSelectedRoom.set("all");
        }
        const inspected = homeInspectedApplianceId();
        if (
          inspected &&
          !nextDashboard.allAppliances.some((a: HomeAppliance) => a.id === inspected)
        ) {
          homeInspectedApplianceId.set(null);
        }
        return true;
      } catch {
        return false;
      }
    });
    try {
      return await homeSyncInFlight;
    } finally {
      homeSyncInFlight = undefined;
    }
  };
  effect(() => {
    const appliance = homeDashboard().allAppliances.find(
      (item) => item.id === homeInspectedApplianceId(),
    );
    const visible =
      ready() &&
      lifecycle() === "active" &&
      activeSpace() === "home" &&
      homeSubView() === "devices" &&
      appliance?.icon === "camera";
    const kind = appliance?.capabilities.visionStream?.playbackKind;
    const off = appliance?.capabilities.visionStream?.cameraOn === false;
    const videoAuthorized = xiaomiVideoAuth().authorized;
    const restoringVideoAuth = xiaomiVideoLogin().busy && !videoAuthorized;
    const key = visible
      ? JSON.stringify([
          appliance.id,
          kind,
          off,
          homeConnection()?.connectionId,
          videoAuthorized,
          restoringVideoAuth,
          cameraRetry(),
        ])
      : "";
    // The dashboard object is replaced by polling; its playback identity isn't.
    if (key === cameraKey) return;
    cameraKey = key;
    stopHomeCamera();
    if (!visible || !runtime) return;
    if (appliance.source !== "direct_miot" || off) {
      homeCamera.set({
        phase: "error",
        sessionId: null,
        seconds: 0,
        buffering: false,
        error: off ? "miot_camera_off" : "miot_camera_unsupported",
      });
      return;
    }
    if (restoringVideoAuth) {
      homeCamera.set({
        phase: "loading",
        sessionId: null,
        seconds: 0,
        buffering: true,
        requestedAt: Date.now(),
      });
      return;
    }
    const attempt = cameraAttempt;
    homeCamera.set({
      phase: "loading",
      sessionId: null,
      seconds: 0,
      buffering: true,
      requestedAt: Date.now(),
    });
    void runtime.startHomeCamera(appliance.deviceId).then(
      (playback) => {
        if (!alive || attempt !== cameraAttempt) return;
        homeCamera.update((state) => ({ ...state, sessionId: playback.sessionId }));
      },
      (error: unknown) => {
        if (!alive || attempt !== cameraAttempt) return;
        const rawMessage = error instanceof Error ? error.message : String(error ?? "");
        const matchedCode =
          /(miot_camera_(?:unsupported|off|busy|auth|network|action|unavailable)|camera_[a-z0-9_]+)/.exec(
            rawMessage,
          )?.[1];
        homeCamera.set({
          phase: "error",
          sessionId: null,
          seconds: 0,
          buffering: false,
          error: matchedCode ?? "miot_camera_network",
        });
      },
    );
  });
  const canAutoStandby = () =>
    ready() &&
    lifecycle() === "active" &&
    (activeSpace() === "face" || activeSpace() === "voice") &&
    !nixAgendaOpen() &&
    !homeLoggingIn() &&
    !oauthFlow().running;
  let homeLogin: MiotLoginFlow | undefined;
  const tasks = signal<NativeTaskPage>({ total: 0, offset: 0, items: [] });
  const task = signal<NativeTask | undefined>(undefined);
  const shellOutput = signal<{taskId:string;callId:string;command:string;text:string;status:string} | undefined>(undefined);
  const refreshTaskActivity = (historyChanged: boolean) => {
    if (!alive || !runtime || activeSpace() !== "tasks") return;
    try {
      const page = historyChanged ? runtime.taskPage(tasks().offset) : undefined;
      const id = task()?.id ?? (workspaceWidth() >= 600 ? page?.items[0]?.id : undefined);
      if (id) task.set(runtime.taskDetails(id));
      if (page) tasks.set(page);
    } catch (error) {
      fail(error);
    }
  };
  const receiveShellOutput = (event: NativeShellOutput) => {
    if (!alive) return;
    const previous = shellOutput();
    const current = previous?.callId === event.callId && previous.taskId === event.taskId
      ? previous : {taskId:event.taskId,callId:event.callId,command:event.command,text:"",status:""};
    shellOutput.set({ ...current,
      ...(event.stream === "status" ? {status:event.chunk} : {text:utf8Tail(current.text + event.chunk, 16 * 1024),status:""}),
    });
  };
  const interaction = signal<
    (NonNullable<NativeStep["interaction"]> & { taskId: string }) | undefined
  >(undefined);
  const driver = new RobotFaceController({
    onStateChange: () => face.set(driver.getState()),
  });
  driver.attachRecipeSyncBridge((id, recipe) => {
    if (recipe) {
      registerDynamicFaceRecipe(id, recipe);
    } else {
      clearDynamicFaceRecipe(id);
    }
  });
  const face = signal(driver.getState());
  const nixPersonality = signal<NixPersonality>("calmo");
  const nixScene = signal<NixScenePlayback | null>(null);
  const nixJournal = createNixJournal();
  const nixAgenda = createNixAgenda(Storage);
  const nixCameraActive = signal(false);
  const nixCameraBusy = signal(false);
  const nixCameraError = signal("");
  const nixMotionEnabled = signal(true);
  const nixMotionGaze = signal(centeredNixGaze);
  const nixEyeColor = signal<NixEyeColor>("original");
  let eyeColorTouched = false;
  const nixMotionResting = signal(false);
  let motion = new NixMotion();
  let sceneTimer: ReturnType<typeof setTimeout> | undefined;
  let interactionAbort: AbortController | undefined;
  let cameraSession = "";
  let nixCamera: DeviceCameraHost | undefined;
  let readGeminiKey: (() => string) | undefined;
  let lastIdleScene: NixScene | undefined;
  let catalogNextInStandby = true;
  const nextCatalogAnimation = createCatalogRotation();
  const performEyes = createNixEyePerformer();
  let lastConversationEyes = -Infinity;
  let tapSceneIndex = 0;
  let touchReactions = 0;
  let useNaturalStandby = true;
  const tapScenes: readonly NixScene[] = [
    "wink", "butterfly", "peek", "ping_pong", "search",
    ...nixTapAnimations.filter((kind) => kind !== "wink" && kind !== "peek"),
    ...nixIdleScenes.filter(isMemeScene), "wave", "heart", "cheer",
  ];
  const nixInteractionAvailable = () => ready() && lifecycle() === "active" && activeSpace() === "face" &&
    !foregroundBusy() && !activeStage() && !welcomeVisible() && !nixAgendaOpen() && !nixCameraActive() && !reduceMotion() &&
    !["connecting", "listening", "speaking"].includes(voiceState().phase);
  const playNixScene = (kind: NixScene, mirror = false, eyes?: NixEyePerformance) => {
    if (sceneTimer) clearTimeout(sceneTimer);
    nixScene.set({ kind, startedAt: Date.now(), mirror, eyes });
    sceneTimer = setTimeout(() => nixScene.set(null), eyes?.duration ?? getNixSceneSpec(kind).ms);
  };
  const clearNixScene = () => {
    if (sceneTimer) clearTimeout(sceneTimer);
    sceneTimer = undefined;
    nixScene.set(null);
  };
  const stopNixCamera = () => {
    if (!interactionAbort) return;
    interactionAbort.abort();
    if (cameraSession) nixCamera?.closeSession(cameraSession);
    cameraSession = "";
    nixCameraActive.set(false);
  };
  const openNixAgenda = () => {
    if (!ready() || lifecycle() !== "active" || foregroundBusy() || activeStage() || interaction()) return false;
    if (nixAgendaOpen()) return true;
    stopNixCamera();
    clearNixScene();
    nixAgendaOpen.set(true);
    activeSpace.set("face");
    return true;
  };
  const closeNixAgenda = () => {
    if (nixAgendaSaving()) return;
    clearNixScene();
    nixAgendaOpen.set(false);
  };
  const cameraPermission = async (camera: DeviceCameraHost) => {
    if (camera.permission() !== "granted" && await camera.requestPermission() !== "granted") {
      throw new Error(t("nixAllowCamera"));
    }
  };
  const takeNixPhoto = async (facing = "front") => {
    const camera = nixCamera;
    if (!camera || nixCameraBusy()) return false;
    nixCameraBusy.set(true);
    nixCameraError.set("");
    let session = "";
    let ownsSession = false;
    try {
      await cameraPermission(camera);
      if (facing === "front" && cameraSession) session = cameraSession;
      else {
        session = await camera.openSession(facing, 960, 12, "");
        ownsSession = true;
      }
      const frame = await camera.captureFrame(session, 960, 0);
      const image = `data:image/jpeg;base64,${encodeJpeg(frame.jpeg)}`;
      await nixJournal.savePhoto(image);
      if (!alive) return false;
      playNixScene("photo");
      voice?.playDockCue(true, true);
      notify(t("nixPhotoSaved"));
      return true;
    } catch (error) {
      if (alive) nixCameraError.set(error instanceof Error ? error.message : String(error));
      return false;
    } finally {
      if (ownsSession && session) camera.closeSession(session);
      if (alive) nixCameraBusy.set(false);
    }
  };
  const startNixCamera = async () => {
    const camera = nixCamera;
    if (!camera || interactionAbort || nixCameraBusy()) return;
    const apiKey = readGeminiKey?.();
    if (!apiKey) {
      nixCameraError.set(t("nixCameraNeedsGemini"));
      return;
    }
    const controller = new AbortController();
    interactionAbort = controller;
    nixCameraBusy.set(true);
    nixCameraError.set("");
    let session = "";
    let lastGesture: NixScene | undefined;
    let lastReaction = 0;
    let lastFrame = 0;
    const deadline = setTimeout(() => controller.abort(), 60000);
    try {
      await cameraPermission(camera);
      if (controller.signal.aborted) return;
      session = await camera.openSession("front", 640, 8, "");
      if (controller.signal.aborted) return;
      cameraSession = session;
      api.backToFace();
      nixCameraActive.set(true);
      nixCameraBusy.set(false);
      notify(t("nixCameraActive"));
      while (!controller.signal.aborted) {
        const first = await camera.captureFrame(session, 384, lastFrame);
        await new Promise((resolve) => setTimeout(resolve, 480));
        if (controller.signal.aborted) break;
        const second = await camera.captureFrame(session, 384, first.seq);
        lastFrame = second.seq;
        const person = second.faces?.[0];
        if (person) driver.setGaze(person.offsetX, -person.offsetY);
        const gesture = await recognizeNixGesture(apiKey, [first.jpeg, second.jpeg], controller.signal);
        if (gesture && !controller.signal.aborted && (gesture !== lastGesture || Date.now() - lastReaction > 10000)) {
          lastGesture = gesture;
          lastReaction = Date.now();
          playNixScene(gesture);
          if (gesture === "wave" && voiceProviderId() === "google" && voiceState().phase === "listening") {
            voice?.enqueueNotice({ id: `camera-wave-${lastReaction}`, spokenText: "Oi!", verbatim: true });
          } else {
            voice?.playDockCue(true, true);
          }
        } else if (!gesture) {
          lastGesture = undefined;
        }
        await new Promise((resolve) => setTimeout(resolve, 4500));
      }
    } catch (error) {
      if (!controller.signal.aborted && alive) {
        nixCameraError.set(error instanceof Error ? error.message : String(error));
        notify(nixCameraError());
      }
    } finally {
      clearTimeout(deadline);
      if (session) camera.closeSession(session);
      if (cameraSession === session) cameraSession = "";
      if (interactionAbort === controller) {
        interactionAbort = undefined;
        nixCameraActive.set(false);
        nixCameraBusy.set(false);
        driver.setGaze(0, 0);
      }
    }
  };
  let unsubscribeTaskActivity: (() => void) | undefined;
  let runtime: NativeRuntime | undefined,
    alive = true,
    sequence = 0;
  const action = (): UiAction => {
    if (!runtime) throw new Error("@looi:runtimeLocalRuntimeIsNotReady");
    const now = Date.now();
    return {
      event_id: `tap_${now}_${++sequence}`,
      ui_session_id: runtime.uiSessionId,
      kind: "tap",
      captured_at: new Date(now).toISOString(),
      expires_at: new Date(now + 10000).toISOString(),
    };
  };
  const fail = (error: unknown) => {
    const text = error instanceof Error ? error.message : String(error);
    message.set(text);
    notify(text);
    status.set("@looi:runtimeCouldNotCompleteTheRequest");
  };
  const savePreference = async (key: string, value: string) => {
    try {
      await Storage.setItem(key, value);
      return true;
    } catch (error) {
      if (alive) fail(error);
      return false;
    }
  };
  void nixJournal.loaded.catch(fail);
  const stop = async () => {
    interaction.set(undefined);
    try {
      if (voiceTaskCoordinator?.hasActiveTask) {
        await voiceTaskCoordinator.cancel();
        return;
      }
      const stopped = await runtime?.cancel();
      if (!alive) return;
      status.set(stopped?.confirmed ? "@looi:runtimeTaskStopped" : "@looi:runtimeStopResultUnverified");
    } catch (error) {
      if (alive) fail(error);
    }
  };
  effect(() => {
    const active = lifecycle() === "active";
    runtime?.setDeviceCameraForegroundActive(active);
    runtime?.setLanRoomForegroundActive(active);
    runtime?.setPluginsForegroundActive(active);
    const conversational = !active
      ? null
      : nixAgendaOpen()
        ? (nixScene()?.kind === "cheer" ? "celebrate_party" : "curious")
      : voiceState().phase === "speaking"
        ? (voiceTextReplies() && voiceState().purpose === "conversation" ? "thinking" : "speaking")
        : voiceState().phase === "listening"
          ? "listening"
          : voiceState().phase === "connecting"
            ? "curious"
            : foregroundBusy()
              ? "thinking"
              : null;
    if (!active) {
      homeLogin?.cancel();
      if (voiceState().phase !== "idle") voice?.stop();
      else voice?.stopIdleCue();
      driver.setHostPresence({
        systemCritical: "sleeping",
        conversational: null,
        idle: "neutral",
      });
      if (lifecycle() === "background" && busy()) void stop();
    } else {
      driver.setHostPresence({
        systemCritical: null,
        conversational,
        idle: nixMotionResting() ? "sleeping" : nixScene() ? getNixSceneSpec(nixScene()!.kind).expression : nixPersonalities[nixPersonality()].expression,
      });
    }
  });
  effect(() => {
    if (!ready() || !voice) return;
    if (lifecycle() !== "active" || welcomeVisible() || nixAgendaOpen() || homeLoggingIn() || oauthFlow().running) {
      voice.stopStandby();
      if (voiceState().phase !== "idle") voice.stop();
      else voice.stopIdleCue();
    } else if (activeSpace() !== "face" && activeSpace() !== "voice") {
      voice.stopStandby();
      if (voiceState().phase !== "idle") voice.stop();
    } else if (activeSpace() === "face" && voiceState().purpose === "preview") {
      voice.endSession();
    } else if (voiceState().wakeEnabled && voiceState().phase === "idle") {
      void voice.enterStandby();
    }
  });
  effect(() => {
    if (lifecycle() !== "active" || activeSpace() !== "face") {
      if (nixCameraActive()) stopNixCamera();
    }
    if (!nixInteractionAvailable()) return;
    const timer = setInterval(() => {
      if (nixScene() || nixMotionResting()) return;
      if (catalogNextInStandby) {
        playNixScene(nextCatalogAnimation().id, Math.random() < .5);
      } else {
        if (useNaturalStandby) {
          playNixScene("thinking", Math.random() < .5, performEyes("idle"));
        } else {
          lastIdleScene = pickNixIdleScene(lastIdleScene);
          playNixScene(lastIdleScene, Math.random() < .5);
        }
        useNaturalStandby = !useNaturalStandby;
      }
      catalogNextInStandby = !catalogNextInStandby;
    }, nixPersonalities[nixPersonality()].intervalMs);
    return () => clearInterval(timer);
  });
  effect(() => {
    if (activeSpace() !== "face" || lifecycle() !== "active" || nixAgendaOpen() || reduceMotion()) return;
    let timer: ReturnType<typeof setTimeout>;
    const scheduleBlink = () => {
      timer = setTimeout(() => {
        if (!foregroundBusy() && !activeStage() && !nixScene() && !nixMotionResting()) driver.triggerBlink();
        scheduleBlink();
      }, 2700 + Math.random() * 3100);
    };
    scheduleBlink();
    return () => clearTimeout(timer);
  });
  effect(() => {
    if (
      !ready() ||
      lifecycle() !== "active" ||
      activeSpace() !== "home" ||
      homeLoggingIn()
    ) {
      return;
    }
    const pollMs = homeConfiguration().mode === "direct_miot" ? 12000 : 4000;
    void syncHomeDashboard();
    const timer = setInterval(() => {
      if (alive && runtime && !homeLoggingIn()) {
        void syncHomeDashboard();
      }
    }, pollMs);
    return () => clearInterval(timer);
  });
  void (async () => {
    try {
      const [savedLanguage, savedAppearance, savedWakeGuide, savedTaskApprovalMode, savedMotion, savedEyeColor, savedVoiceTextReplies, savedWelcome, savedLook] =
        await Promise.all([
          Storage.getItem(LANGUAGE_PREFERENCE_KEY),
          Storage.getItem(APPEARANCE_PREFERENCE_KEY),
          Storage.getItem(WAKE_GUIDE_DISMISSED_KEY),
          Storage.getItem(TASK_APPROVAL_MODE_KEY),
          Storage.getItem(NIX_MOTION_KEY),
          Storage.getItem(NIX_EYE_COLOR_KEY),
          Storage.getItem(NIX_VOICE_TEXT_REPLIES_KEY),
          Storage.getItem(NIX_WELCOME_KEY),
          Storage.getItem(NIX_LOOK_KEY),
        ]);
      if (!alive) return;
      welcomeComplete.set(savedWelcome === "true");
      try { nixLook.set(nixLookFrom(savedLook ? JSON.parse(savedLook) : undefined)); } catch { nixLook.set(nixLookFrom()); }
      nixMotionEnabled.set(savedMotion !== "false");
      voiceTextReplies.set(savedVoiceTextReplies === "true");
      if (!eyeColorTouched && isNixEyeColor(savedEyeColor)) nixEyeColor.set(savedEyeColor);
      if (
        !languagePreferenceTouched &&
        (savedLanguage === "system" || savedLanguage === "pt-BR" || savedLanguage === "zh-CN" || savedLanguage === "en-US")
      ) {
        languagePreference.set(savedLanguage);
      }
      if (
        !appearancePreferenceTouched &&
        (savedAppearance === "system" ||
          savedAppearance === "light" ||
          savedAppearance === "dark")
      ) {
        setColorScheme(savedAppearance);
        appearancePreference.set(savedAppearance);
      }
      if (!wakeGuideTouched) {
        wakeGuideDismissed.set(savedWakeGuide === "true");
      }
      if (
        !taskApprovalModeTouched &&
        (savedTaskApprovalMode === "ask" ||
          savedTaskApprovalMode === "local_auto" ||
          savedTaskApprovalMode === "yolo")
      ) {
        taskApprovalMode.set(savedTaskApprovalMode);
      }
      const vault = new CredentialVault();
      try {
        const saved = firebase && JSON.parse(vault.get("nix-google") || "null");
        if (firebase && saved?.projectId === firebase.projectId && typeof saved.uid === "string" && typeof saved.refreshToken === "string") {
          googleSession.set({ uid: saved.uid, name: saved.name || "Google", email: saved.email,
            photoUrl: googlePhotoUrl(saved.photoUrl), refreshToken: saved.refreshToken, idToken: "", expiresAt: 0 });
        }
        restoreLocalProfile(vault, googleSession()?.uid);
      } catch { nixProfile.set({}); }
      readGeminiKey = () => {
        try {
          const credential = JSON.parse(vault.get("model") || "{}").credentials?.google;
          return credential?.type === "api_key" && typeof credential.key === "string" ? credential.key : "";
        } catch { return ""; }
      };
      void Storage.getItem(NIX_PERSONALITY_KEY).then((saved) => {
        if (alive && saved && Object.hasOwn(nixPersonalities, saved)) nixPersonality.set(saved as NixPersonality);
      }).catch(fail);
      try {
        cameraHost = new XiaomiCameraHost();
        void videoAccount.initialize();
      } catch (error) {
        xiaomiVideoLogin.update(state => ({ ...state, error: String(error) }));
      }
      const opened = await openRuntime(new NodeCompat(), vault);
      if (!alive) {
        await opened.close();
        return;
      }
      runtime = opened;
      opened.attachFaceController(driver);
      opened.setDeviceCameraForegroundActive(lifecycle() === "active");
      try {
        nixCamera = new DeviceCameraHost();
        opened.attachNativeDeviceCamera(nixCamera);
      } catch {}
      opened.setLanRoomForegroundActive(lifecycle() === "active");
      try {
        opened.attachNativeLanRoom(new LanRoomHost());
      } catch {}
      opened.setPluginsForegroundActive(lifecycle() === "active");
      plugins.set(opened.pluginsSnapshot());
      activeStage.set(opened.activeStagePresentation());
      resumableStage.set(opened.resumableStage());
      unsubscribePlugins = opened.subscribePlugins(event => {
        if (!alive) return;
        if (event.type === "state_changed") {
          plugins.update(current => {
            const idx = current.findIndex(item => item.id === event.pluginId);
            if (idx < 0) return [...current, event.snapshot];
            const next = [...current];
            next[idx] = event.snapshot;
            return next;
          });
        }
        if (event.type === "stage_changed") {
          lastStageBackExitArmMs = 0;
          activeStage.set(
            event.pluginId && event.presentation
              ? {
                  pluginId: event.pluginId,
                  ...(event.revision !== undefined ? { revision: event.revision } : {}),
                  presentation: event.presentation,
                }
              : null,
          );
          resumableStage.set(opened.resumableStage());
        }
        if (event.type === "resumable_changed") {
          resumableStage.set(event.resumable);
        }
        if (event.type === "auth_challenge") {
          const current = plugins().find(item => item.id === event.pluginId);
          if (current?.enabled && current.auth?.state === "authorizing" && current.auth.sessionId === event.sessionId) void openUrl(event.url).catch(error => { if (alive) setPluginUiError(event.pluginId, String(error)); });
        }
      });
      unsubscribeTaskActivity = opened.subscribeTaskActivity(refreshTaskActivity);
      if (cameraHost) opened.attachNativeCamera(cameraHost);
      voiceTaskCoordinator = new VoiceTaskCoordinator({
        defaultLanguage: effectiveLocale,
        isExternalBusy: () => busy(),
        sendRunningTaskMessage: (taskId, message, behavior) => {
          if (!runtime) throw new Error("@looi:runtimeRuntimeUnavailable");
          return runtime.sendTaskMessage(taskId, message, behavior, action());
        },
        runTask: async (prompt, hooks, traceContext) => {
          if (!alive || !runtime || busy() || !prompt.trim()) {
            throw new Error("@looi:runtimeATaskIsRunningTryAgainLater");
          }
          api.dismissWakeGuide();
          voiceTaskRunning.set(true);
          busy.set(true);
          shellOutput.set(undefined);
          try {
            const result = await runtime.run(
              prompt,
              action(),
              (event) => {
                if (!alive) return;
                if (event.interaction && event.taskId) {
                  interaction.set({ ...event.interaction, taskId: event.taskId });
                }
                hooks.onStep(event);
              },
              {
                agentOnly: true,
                mode: "voice",
                approvalMode: taskApprovalMode(),
                traceContext,
                onShellOutput: receiveShellOutput,
                defaultLanguage: effectiveLocale(),
              },
            );
            return { answer: result.answer, taskId: result.taskId };
          } finally {
            if (alive) {
              busy.set(false);
              voiceTaskRunning.set(false);
              interaction.set(undefined);
            }
          }
        },
        cancelRunningTask: async () => {
          interaction.set(undefined);
          try {
            const stopped = await runtime?.cancel();
            if (alive) {
              status.set(
                stopped?.confirmed
                  ? "@looi:runtimeTaskStopped"
                  : "@looi:runtimeStopResultUnverified",
              );
            }
            return Boolean(stopped?.confirmed);
          } catch (error) {
            if (alive) fail(error);
            return false;
          }
        },
        onNotice: (notice) => {
          if (!alive) return;
          let task: ReturnType<typeof opened.taskDetails> | undefined;
          if (notice.taskId) {
            try {
              task = opened.taskDetails(notice.taskId);
            } catch {
              task = undefined;
            }
          }
          const traceContext = task?.trace ? {
            traceId: task.trace.traceId,
            parentSpanId: task.trace.spanId,
            traceName: notice.traceContext?.traceName ?? "agent.run",
            sessionId: notice.traceContext?.sessionId ?? task.sessionId,
          } : notice.traceContext;
          if (traceContext) opened.tracer.start("voice.notice", "span", traceContext, {
            "langfuse.observation.input": notice,
          }).end({ "langfuse.observation.output": { status: "queued" } });
          voice?.enqueueNotice({ ...notice, traceContext });
        },
        onContextNote: (note) => {
          if (alive) voice?.setContextNote(note);
        },
      });
      voice = new VoiceRuntime({
        vault,
        textReplies: voiceTextReplies,
        conversationId: () => opened.voiceConversationId(),
        defaultLanguage: effectiveLocale,
        tracer: opened.tracer,
        audio: new VoiceAudio(),
        previewInput: async () => new Uint8Array(await (await fetch(mossPreviewInputUrl)).arrayBuffer()),
        connect,
        onState: (state) => {
          if (!alive) return;
          const previousError = voiceState().error;
          voiceState.set(state);
          if (voiceTextReplies() && state.purpose === "conversation" && state.transcript) {
            latestVoiceTextReply.set(state.transcript);
          }
          if (state.phase !== "listening" && state.phase !== "speaking") {
            voiceAudioLevel.set(0);
            driver.updateAudioLevel(0);
            face.set(driver.getState());
          }
          if (state.error && state.error !== previousError && activeSpace() !== "voice") {
            notify(state.error);
          }
        },
        onAudioLevel: (level) => {
          if (alive) {
            voiceAudioLevel.set(level);
            driver.updateAudioLevel(level);
            face.set(driver.getState());
          }
        },
        taskBridge: voiceTaskCoordinator,
        home: () => opened.voiceHome(),
        onConversationActivity: () => opened.touchVoiceConversation(),
        initialPluginContext: () => {
          const { note, useInGemini } = nixJournal.memory();
          const context = [`Você é Nix. ${nixPersonalities[nixPersonality()].instruction}`];
          const profileContext = nixProfileContext(nixProfile());
          if (voiceProviderId() === "google" && nixProfileUseInGemini() && profileContext) context.push(profileContext);
          if (voiceProviderId() === "google") {
            context.push("Use nix_express_eyes ocasionalmente para expressar atenção, pensamento, descoberta ou alegria quando surgir no diálogo. Em seguida, responda normalmente.");
          }
          if (voiceProviderId() === "google" && note && useInGemini) {
            context.push(`Preferências informadas pelo usuário. Use como contexto de conversa: ${JSON.stringify(note)}`);
          }
          context.push(opened.pluginAmbientVoiceContext());
          return context.join("\n");
        },
        pluginVoiceTools: () => [
          ...opened.pluginVoiceTools(),
          {
            name: "nix_take_photo",
            description: "Tira uma foto local apenas quando a pessoa pedir explicitamente. Use front para selfie ou back para câmera traseira.",
            parametersJsonSchema: { type: "object", properties: { facing: { type: "string", enum: ["front", "back"] } }, additionalProperties: false },
            execute: async ({ facing }) => ({ saved: await takeNixPhoto(facing === "back" ? "back" : "front") }),
          },
          ...(voiceProviderId() === "google" ? [{
            name: "nix_express_eyes",
            description: "Expressa uma intenção breve pelo olhar do NIX. Use apenas quando fizer sentido na conversa.",
            parametersJsonSchema: { type: "object", properties: { intent: { type: "string", enum: [...nixConversationEyeIntents] } }, required: ["intent"], additionalProperties: false },
            execute: async ({ intent }: Record<string, unknown>) => {
              const now = Date.now();
              if (!isNixConversationEyeIntent(intent) || !ready() || lifecycle() !== "active" || activeSpace() !== "face" ||
                busy() || activeStage() || nixAgendaOpen() || nixCameraActive() || nixMotionResting() || reduceMotion() ||
                nixScene()?.kind === "photo" || now - lastConversationEyes < 3800 ||
                !["listening", "speaking"].includes(voiceState().phase)) return { scheduled: false };
              lastConversationEyes = now;
              playNixScene("thinking", Math.random() < .5, performEyes(intent));
              return { scheduled: true };
            },
          }] : []),
        ],
        evaluateVoiceToolCall: (call) => opened.evaluateVoiceToolCall(call),
        evaluateVoiceUserTurn: async (text) => {
          if (isNixAgendaCommand(text) && openNixAgenda()) return { decision: "handled" };
          return opened.evaluateVoiceUserTurn(text);
        },
        assembleVoiceTurn: (text) => opened.assembleVoiceTurn(text),
        redactSecrets: (text) => (runtime ? runtime.redactSecrets(text) : text),
      });
      opened.setPluginAiBridge({
        speak: ({
          spokenText,
          contextNote,
          delivery,
          capturePolicy,
          verbatim,
          holdAliveMs,
          closeToStandbyOnComplete,
        }) =>
          voice
            ? voice.speak({
                spokenText,
                contextNote,
                delivery,
                capturePolicy,
                verbatim,
                holdAliveMs,
                closeToStandbyOnComplete,
              })
            : Promise.resolve({ completed: false, interruptedReason: "voice_unavailable" }),
        onVoiceContextUpdated: (summaryPrompt) => {
          if (alive) voice?.setPluginContext(summaryPrompt, true);
        },
        onVoiceToolsUpdated: () => {
          if (alive) voice?.refreshPluginVoiceTools();
        },
      });
      void opened.startPlugins().finally(() => {
        if (alive) {
          plugins.set(opened.pluginsSnapshot());
          activeStage.set(opened.activeStagePresentation());
          resumableStage.set(opened.resumableStage());
        }
      });
      if (wakePreferenceTouched) {
        voice.setWakeEnabled(voiceState().wakeEnabled, { autoStandby: false });
      }
      const voiceCfg = voice.configuration();
      voiceConfigured.set(voiceCfg.hasKey);
      voiceConfiguredProviders.set(voiceCfg.configuredProviders);
      voiceKeyHint.set(voiceCfg.keyHint ?? "");
      voiceProviderId.set(voiceCfg.providerId);
      voiceId.set(voiceCfg.voiceId);
      voiceState.set(voice.snapshot());
      configuration.set(opened.configuration());
      llmSnapshot.set(opened.llmSnapshot());
      homeLogin = new MiotLoginFlow({
        runtime: opened,
        browser: () => {
          const browser = new MiotLoginBrowser();
          return {
            open: (authorization: string, redirect: string) => browser.open(authorization, redirect, effectiveLocale()),
            status: () => browser.status(),
            takeCallback: () => browser.takeCallback(),
            cancel: () => browser.cancel(),
          };
        },
        active: () => alive && lifecycle() === "active",
        onRunning: (value) => {
          if (alive) homeLoggingIn.set(value);
        },
      });
      homeConfiguration.set(opened.homeConfiguration());
      homeConnection.set(opened.homeConnection());
      if (opened.homeConfiguration().mode === "disabled") {
        await syncHomeDashboard();
      } else {
        void withHomeLoading(async () => {
          try {
            await syncHomeDashboard();
            if (alive) {
              homeDevices.set(await opened.listHome());
            }
          } catch {}
        });
      }
      ready.set(true);
      if (activeSpace() === "tasks") refreshTaskActivity(true);
      status.set("@looi:runtimeStandingBy");
    } catch (error) {
      if (alive) {
        homeLoading.set(false);
        status.set("@looi:runtimeLocalStorageUnavailable");
        fail(error);
      }
    }
  })();
  cleanup(() => {
    alive = false;
    interactionAbort?.abort();
    if (sceneTimer) clearTimeout(sceneTimer);
    unsubscribeTaskActivity?.();
    unsubscribePlugins?.();
    if (toastTimer) clearTimeout(toastTimer);
    voiceTaskCoordinator?.markExternallyCancelled();
    homeLogin?.cancel();
    runtime?.cancelProviderOAuth();
    runtime?.attachFaceController(undefined);
    driver.attachRecipeSyncBridge(undefined);
    voice?.close();
    driver.dispose();
    void runtime?.close().catch(() => {});
  });

  const api = {
    async analyzeNixSketch(png: string, signal: AbortSignal) {
      if (!runtime) throw new Error("nix_sketch_configure");
      return runtime.analyzeNixSketch(png, effectiveLocale(), signal);
    },
    nixScene,
    nixAgenda,
    nixAgendaOpen,
    welcomeVisible,
    markFreshInstall(fresh: boolean) { welcomeFresh.set(fresh); },
    googleSession,
    setGoogleSession,
    nixProfile,
    nixProfileUseInGemini,
    nixLook,
    async setNixLook(value: NixLook) {
      const look = nixLookFrom(value);
      if (!await savePreference(NIX_LOOK_KEY, JSON.stringify(look))) return false;
      if (alive) nixLook.set(look);
      return true;
    },
    rememberNixProfile(value: NixProfile, useInGemini = nixProfileUseInGemini()) {
      const profile = nixProfileFrom(value);
      new CredentialVault().set(profileSlot(googleSession()?.uid), JSON.stringify({ profile, useInGemini }));
      nixProfile.set(profile);
      nixProfileUseInGemini.set(useInGemini);
    },
    async finishNixWelcome(value: NixProfile, useInGemini: boolean, expectedUid?: string) {
      if (expectedUid && googleSession()?.uid !== expectedUid) throw new Error("A conta mudou durante o primeiro acesso.");
      if (!expectedUid && googleSession()) setGoogleSession(null);
      api.rememberNixProfile(value, useInGemini);
      await Storage.setItem(NIX_WELCOME_KEY, "true");
      if (alive) welcomeComplete.set(true);
    },
    openNixAgenda,
    closeNixAgenda,
    nixAgendaSaving,
    async saveNixAgendaEvent(day: string, title: string) {
      if (!nixAgendaOpen() || nixAgendaSaving()) throw new Error("NIX agenda is not ready to save");
      nixAgendaSaving.set(true);
      try {
        const events = await nixAgenda.add(day, title);
        if (alive && nixAgendaOpen()) playNixScene("cheer");
        return events;
      } finally {
        if (alive) nixAgendaSaving.set(false);
      }
    },
    nixInteractionAvailable,
    playNixInteraction(side?: -1 | 1) {
      if (!nixInteractionAvailable() || nixMotionResting()) return;
      if (touchReactions++ % 5 === 4) {
        playNixScene(tapScenes[tapSceneIndex++ % tapScenes.length], side === -1);
      } else {
        playNixScene("thinking", side === -1, performEyes("touch"));
      }
    },
    nixMotionEnabled,
    nixMotionGaze,
    nixEyeColor,
    async setNixEyeColor(color: NixEyeColor) {
      if (nixLook().colors.eyes && !await api.setNixLook({ ...nixLook(), colors: { ...nixLook().colors, eyes: undefined } })) return false;
      eyeColorTouched = true;
      nixEyeColor.set(color);
      return savePreference(NIX_EYE_COLOR_KEY, color);
    },
    nixMotionResting,
    setNixMotionEnabled(enabled: boolean) {
      nixMotionEnabled.set(enabled);
      return savePreference(NIX_MOTION_KEY, String(enabled));
    },
    receiveNixMotion(sample: MotionSample) {
      const movement = motion.update(sample);
      if (!movement) return;
      if (movement.resting !== nixMotionResting()) {
        nixMotionResting.set(movement.resting);
        if (movement.resting) clearNixScene();
      }
      const gaze = nixMotionGaze();
      const updatedAxis = (previous: number, next: number) => next === 0 || Math.abs(next - previous) >= .006 ? next : previous;
      const x = updatedAxis(gaze.x, movement.gaze.x);
      const y = updatedAxis(gaze.y, movement.gaze.y);
      if (x !== gaze.x || y !== gaze.y) nixMotionGaze.set({ x, y });
      if (movement.reaction && nixScene()?.kind !== "photo") playNixScene(movement.reaction, movement.gaze.x < 0);
    },
    resetNixMotion() {
      motion = new NixMotion();
      nixMotionGaze.set(centeredNixGaze);
      nixMotionResting.set(false);
      const current = nixScene();
      if (current && isMotionScene(current.kind)) clearNixScene();
    },
    nixPersonality,
    nixCameraActive,
    nixCameraBusy,
    nixCameraError,
    nixJournal,
    takeNixPhoto,
    startNixCamera,
    stopNixCamera,
    setNixPersonality(value: NixPersonality) {
      nixPersonality.set(value);
      return savePreference(NIX_PERSONALITY_KEY, value);
    },
    plugins: () => plugins(),
    activeStage: () => activeStage(),
    resumableStage: () => resumableStage(),
    registerStageBackInterceptor(fn: (() => boolean) | null) {
      stageBackInterceptor = fn;
    },
    async resumePluginStage(id?: string) {
      if (!runtime) return;
      try {
        await runtime.resumePluginStage(id);
        activeStage.set(runtime.activeStagePresentation());
        resumableStage.set(runtime.resumableStage());
        plugins.set(runtime.pluginsSnapshot());
        api.backToFace();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        notify(message);
        if (id && alive) setPluginUiError(id, message);
      }
    },
    exitPluginStage(id?: string) {
      const targetId = id ?? activeStage()?.pluginId;
      lastStageBackExitArmMs = 0;
      if (!targetId || !runtime) {
        activeStage.set(null);
        resumableStage.set(runtime ? runtime.resumableStage() : null);
        return;
      }
      runtime.exitPluginStage(targetId);
      activeStage.set(runtime.activeStagePresentation());
      resumableStage.set(runtime.resumableStage());
      plugins.set(runtime.pluginsSnapshot());
    },
    reportPluginStageCrash(
      pluginId: string,
      slot: "StageCanvas" | "StageCompanion" | "StageCapsule" | "StageDrawer",
      error: unknown,
    ) {
      lastStageBackExitArmMs = 0;
      if (runtime) {
        const failure = runtime.reportPluginStageCrash(pluginId, slot, error);
        const code = failure.code !== undefined ? String(failure.code) : "ERR_PLUGIN_STAGE_CRASH";
        setPluginUiError(pluginId, `[stage=${failure.stage} code=${code}] ${failure.reason}`);
        activeStage.set(runtime.activeStagePresentation());
        resumableStage.set(runtime.resumableStage());
        plugins.set(runtime.pluginsSnapshot());
        notify(`${t("pluginStageCrashedReset")} ([${code}] ${pluginId}.${slot}: ${failure.reason})`);
        return;
      }
      const baseReason = error instanceof Error ? error.message : String(error);
      const causeObj = error && typeof error === "object" && "cause" in error ? (error as { cause?: unknown }).cause : undefined;
      const causeText = causeObj instanceof Error ? causeObj.message : causeObj ? String(causeObj) : "";
      const reason = causeText && !baseReason.includes(causeText) ? `${baseReason} (cause: ${causeText})` : baseReason;
      const stage =
        error && typeof error === "object" && "stage" in error && typeof (error as { stage?: unknown }).stage === "string" && (error as { stage: string }).stage
          ? (error as { stage: string }).stage
          : `plugin:${pluginId}:ui.${slot}`;
      const code =
        error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code
          ? String((error as { code?: unknown }).code)
          : "ERR_PLUGIN_STAGE_CRASH";
      setPluginUiError(pluginId, `[stage=${stage} code=${code}] ${reason}`);
      api.exitPluginStage(pluginId);
      notify(`${t("pluginStageCrashedReset")} ([${code}] ${pluginId}.${slot}: ${reason})`);
    },
    inspectedPluginId: () => inspectedPluginId(),
    setInspectedPluginId(id: string | null) {
      inspectedPluginId.set(id);
    },
    pluginBusy: () => {
      const inspected = inspectedPluginId();
      if (inspected && pluginBusyById()[inspected]) return inspected;
      return Object.keys(pluginBusyById())[0] ?? "";
    },
    pluginUiError: () => {
      const inspected = inspectedPluginId();
      return inspected ? (pluginUiErrorById()[inspected] ?? "") : "";
    },
    refreshPlugin: (id: string) => pluginAction(id, host => host.refreshPlugin(id)),
    configurePlugin: (id: string, values: Record<string, string>) => pluginAction(id, host => host.configurePlugin(id, plugins().find(item => item.id === id)?.enabled ?? true, values, action())),
    setPluginEnabled: (id: string, enabled: boolean) => pluginAction(id, host => host.setPluginEnabled(id, enabled, action())),
    sendPluginCommand: <TCommand = unknown, TResult = unknown>(id: string, command: TCommand) =>
      pluginAction<TResult>(id, host => host.sendPluginCommand<TCommand, TResult>(id, command, action())),
    beginPluginLogin: (id: string) => pluginAction(id, host => host.beginPluginLogin(id, action())),
    cancelPluginLogin: (id: string) => pluginAction(id, host => host.cancelPluginLogin(id)),
    logoutPlugin: (id: string) => pluginAction(id, host => host.logoutPlugin(id, action())),
    pluginViewContext<TState = Record<string, unknown>, TCommand = unknown>(
      id: string,
    ): PluginViewContext<TState, TCommand> {
      let cached = pluginContexts.get(id);
      if (!cached) {
        const snap = () => plugins().find(item => item.id === id);
        cached = {
          pluginId: id,
          manifest: () =>
            snap()?.manifest ?? {
              id,
              version: "0.0.0",
              minHostApiVersion: 2,
              category: "utilities",
              icon: "wrench",
              name: { "zh-CN": id, "en-US": id },
              summary: { "zh-CN": "", "en-US": "" },
              author: { name: "Unknown" },
              permissions: [],
            },
          state: () => (snap()?.state ?? {}) as TState,
          configuration: () => snap()?.configuration ?? {},
          enabled: () => snap()?.enabled ?? false,
          lifecycle: () => snap()?.lifecycle ?? "stopped",
          dependencies: () => snap()?.dependencies ?? [],
          busy: () => Boolean(pluginBusyById()[id]),
          uiError: () => pluginUiErrorById()[id] ?? "",
          auth: () => snap()?.auth,
          lastExecution: () => snap()?.lastExecution,
          lastError: () => snap()?.lastError,
          stagePresentation: () => snap()?.stagePresentation,
          locale: () => effectiveLocale(),
          sendCommand: <TResult = unknown>(command: TCommand) =>
            api.sendPluginCommand<TCommand, TResult>(id, command),
          configure: async (values: Record<string, string>) => {
            await api.configurePlugin(id, values);
          },
          refresh: async () => {
            await api.refreshPlugin(id);
          },
          beginLogin: async () => {
            await api.beginPluginLogin(id);
          },
          cancelLogin: async () => {
            await api.cancelPluginLogin(id);
          },
          logout: async () => {
            await api.logoutPlugin(id);
          },
          notify,
          exitStage: () => api.exitPluginStage(id),
          openStage: () => api.backToFace(),
          openPluginSettings: () => {
            if (activeSpace() !== "plugins") {
              api.openSpace("plugins");
            }
            inspectedPluginId.set(id);
          },
        };
        pluginContexts.set(id, cached);
      }
      return cached as PluginViewContext<TState, TCommand>;
    },
    languagePreference: () => languagePreference(),
    effectiveLocale,
    async setLanguagePreference(value: LanguagePreference) {
      languagePreferenceTouched = true;
      languagePreference.set(value);
      syncHomeDashboard();
      return savePreference(LANGUAGE_PREFERENCE_KEY, value);
    },
    activeSpace: () => activeSpace(),
    openSpace(space: AppSpace) {
      if (space === "settings") {
        settingsSection.set(null);
        settingsSearchOpen.set(false);
      }
      if (activeSpace() === space) {
        if (space === "plugins" && inspectedPluginId() !== null) {
          inspectedPluginId.set(null);
        }
        return;
      }
      if (space !== "models" && oauthFlow().running) {
        api.cancelProviderOAuth();
      }
      if (space !== "home" && homeLoggingIn()) {
        api.cancelHomeLogin();
      }
      if (space !== "home" && homeSubView() === "video_login") api.cancelXiaomiVideoLogin();
      activeSpace.set(space);
      if (space === "tasks" && ready()) {
        api.refreshTasks(tasks().offset);
      }
    },
    backToFace() {
      if (oauthFlow().running) {
        api.cancelProviderOAuth();
      }
      if (homeLoggingIn()) {
        api.cancelHomeLogin();
      }
      if (homeSubView() === "video_login") api.cancelXiaomiVideoLogin();
      activeSpace.set("face");
    },
    goBack(): boolean {
      const space = activeSpace();
      if (space === "face") {
        const currentStage = activeStage();
        if (currentStage !== null) {
          if (stageBackInterceptor?.()) {
            lastStageBackExitArmMs = 0;
            return true;
          }
          if (currentStage.presentation.confirmSystemBackExit) {
            const now = Date.now();
            if (now - lastStageBackExitArmMs > TOAST_DURATION_MS) {
              lastStageBackExitArmMs = now;
              notify(t("pluginStageBackConfirm"));
              return true;
            }
          }
          lastStageBackExitArmMs = 0;
          api.exitPluginStage();
          return true;
        }
        return false;
      }
      if (space === "settings") {
        if (settingsSearchOpen()) {
          settingsSearchOpen.set(false);
          return true;
        }
        if (settingsSection() !== null) {
          settingsSection.set(null);
          return true;
        }
      }
      if (space === "plugins" && inspectedPluginId() !== null) {
        inspectedPluginId.set(null);
        return true;
      }
      if (space === "home") {
        if (homeInspectedApplianceId() !== null) {
          api.setHomeInspectedApplianceId(null);
          return true;
        }
        if (homeSubView() === "video_login") {
          api.cancelXiaomiVideoLogin();
          return true;
        }
        if (homeSubView() === "services") {
          if (homeLoggingIn()) api.cancelHomeLogin();
          api.setHomeSubView("devices");
          return true;
        }
      }
      if (space === "tasks" && workspaceWidth() < 600 && task() !== undefined) {
        api.closeTask();
        return true;
      }
      const root = managementRootFor(space);
      if (space !== root) {
        api.openSpace(root);
        return true;
      }
      if (space === "connections" || space === "companion") {
        api.openSpace("settings");
        return true;
      }
      api.backToFace();
      return true;
    },
    appearance: () => colorScheme(),
    settingsSection,
    googleHomeRequests: () => googleHomeRequests(),
    openGoogleHome() {
      api.openSpace("home");
      api.setHomeSubView("services");
      googleHomeRequests.update(value => value + 1);
    },
    settingsSearchOpen,
    openSettingsSection(section: SettingsSection) {
      settingsSection.set(section);
    },
    appearanceMode: () => appearancePreference(),
    taskApprovalMode: () => taskApprovalMode(),
    setTaskApprovalMode(mode: TaskApprovalMode) {
      taskApprovalModeTouched = true;
      taskApprovalMode.set(mode);
      void Storage.setItem(TASK_APPROVAL_MODE_KEY, mode).catch((error) => {
        if (alive) fail(error);
      });
    },
    setAppearance(mode: AppearancePreference) {
      appearancePreferenceTouched = true;
      setColorScheme(mode);
      appearancePreference.set(mode);
      return savePreference(APPEARANCE_PREFERENCE_KEY, mode);
    },
    llm: () => localizedLlm(),
    oauth: () => ({ ...oauthFlow(), instructions: translateMessage(oauthFlow().instructions), error: translateMessage(oauthFlow().error) }),
    isProviderModelsRefreshing: (providerId: string) => (modelRefreshCounts()[providerId] ?? 0) > 0,
    async refreshProviderModels(providerId: string) {
      if (!runtime) return;
      modelRefreshCounts.set({ ...modelRefreshCounts(), [providerId]: (modelRefreshCounts()[providerId] ?? 0) + 1 });
      try {
        llmSnapshot.set(await runtime.refreshProviderModels(providerId));
      } catch {
        llmSnapshot.set(runtime.llmSnapshot());
      } finally {
        modelRefreshCounts.set({ ...modelRefreshCounts(), [providerId]: modelRefreshCounts()[providerId] - 1 });
      }
    },
    async saveProviderApiKey(
      input: Parameters<NativeRuntime["saveProviderApiKey"]>[0],
    ) {
      if (!runtime) throw new Error("@looi:runtimeLocalStorageIsNotReady");
      const snap = await runtime.saveProviderApiKey(input, action());
      llmSnapshot.set(snap);
      const refreshedVoice = voice?.refreshCredentials(canAutoStandby());
      voiceConfigured.set(refreshedVoice?.hasKey ?? false);
      voiceConfiguredProviders.set(refreshedVoice?.configuredProviders ?? {});
      voiceKeyHint.set(refreshedVoice?.keyHint ?? "");
      if (input.providerId !== "custom") {
        await api.refreshProviderModels(input.providerId);
      }
      configuration.set(runtime.configuration());
      status.set("@looi:runtimeStandingBy");
      notify("@looi:runtimeModelSettingsSavedAndApplied");
    },
    async selectActiveModel(
      providerId: string,
      modelId: string,
      addCustomModel?: boolean,
    ) {
      try {
        if (!runtime) throw new Error("@looi:runtimeLocalStorageIsNotReady");
        const snap = await runtime.selectActiveModel(
          { providerId, modelId, addCustomModel },
          action(),
        );
        llmSnapshot.set(snap);
        configuration.set(runtime.configuration());
        notify(uiMessage("switchedModel", { model: modelId }));
      } catch (error) {
        fail(error);
      }
    },
    async removeProviderCredential(providerId: string) {
      try {
        if (!runtime) throw new Error("@looi:runtimeLocalStorageIsNotReady");
        const snap = await runtime.removeProviderCredential(
          providerId,
          action(),
        );
        llmSnapshot.set(snap);
        const refreshedVoice = voice?.refreshCredentials(canAutoStandby());
        voiceConfigured.set(refreshedVoice?.hasKey ?? false);
        voiceConfiguredProviders.set(refreshedVoice?.configuredProviders ?? {});
        voiceKeyHint.set(refreshedVoice?.keyHint ?? "");
        configuration.set(runtime.configuration());
        notify("@looi:runtimeProviderCredentialsRemoved");
      } catch (error) {
        fail(error);
      }
    },
    async startProviderOAuth(providerId: string) {
      if (!runtime) {
        fail(new Error("@looi:runtimeLocalStorageIsNotReady"));
        return;
      }
      const attempt = ++oauthAttempt;
      oauthFlow.set({
        running: true,
        providerId,
        kind: "progress",
        userCode: "",
        url: "",
        instructions: "@looi:runtimeStartingAuthorization",
        error: "",
      });
      try {
        const snap = await runtime.startProviderOAuth(
          providerId,
          action(),
          (ev: LlmOAuthUiEvent) => {
            if (!alive || attempt !== oauthAttempt) return;
            const current = oauthFlow();
            if (ev.kind === "device_code") {
              oauthFlow.set({
                ...current,
                running: true,
                providerId,
                kind: "device_code",
                userCode: ev.userCode,
                url: ev.verificationUri,
                instructions: "",
                error: "",
              });
            } else if (ev.kind === "auth_url") {
              oauthFlow.set({
                ...current,
                running: true,
                providerId,
                kind: "auth_url",
                url: ev.url,
                instructions: ev.instructions ?? "",
                error: "",
              });
            } else if (ev.kind === "awaiting_callback") {
              oauthFlow.set({
                ...current,
                running: true,
                providerId,
                kind: "awaiting_callback",
                // Retain previous url from auth_url
                instructions: ev.message,
                error: "",
              });
            } else if (ev.kind === "progress") {
              oauthFlow.set({
                ...current,
                running: true,
                providerId,
                kind: "progress",
                instructions: ev.message,
                error: "",
              });
            }
          },
        );
        if (!alive || attempt !== oauthAttempt) return;
        llmSnapshot.set(snap);
        configuration.set(runtime.configuration());
        oauthFlow.set({
          running: false,
          providerId: "",
          kind: "idle",
          userCode: "",
          url: "",
          instructions: "",
          error: "",
        });
        status.set("@looi:runtimeStandingBy");
        notify("@looi:runtimeAccountAuthorized");
      } catch (error) {
        if (!alive || attempt !== oauthAttempt) return;
        const text = error instanceof Error ? error.message : String(error);
        const isCancelled = text === "@looi:runtimeSigninCancelled" || text.includes("abort");
        if (isCancelled) {
          oauthFlow.set({
            running: false,
            providerId: "",
            kind: "idle",
            userCode: "",
            url: "",
            instructions: "",
            error: "",
          });
        } else {
          oauthFlow.set({
            ...oauthFlow(),
            running: false,
            error: text,
          });
          fail(error);
        }
      }
    },
    submitProviderOAuthCallback(callbackUrl: string) {
      try {
        if (!runtime) throw new Error("@looi:runtimeLocalRuntimeIsNotReady");
        runtime.submitProviderOAuthCallback(callbackUrl);
        oauthFlow.set({ ...oauthFlow(), error: "" });
      } catch (error) {
        const text = error instanceof Error ? error.message : String(error);
        oauthFlow.set({ ...oauthFlow(), error: text });
        notify(text);
      }
    },
    cancelProviderOAuth() {
      ++oauthAttempt;
      try {
        runtime?.cancelProviderOAuth();
      } catch {}
      oauthFlow.set({
        running: false,
        providerId: "",
        kind: "idle",
        userCode: "",
        url: "",
        instructions: "",
        error: "",
      });
    },
    voiceState: () => ({ ...voiceState(), error: translateMessage(voiceState().error) }),
    voiceTextReplies,
    latestVoiceTextReply,
    savingVoiceTextReplies,
    async setVoiceTextReplies(enabled: boolean) {
      if (!ready() || savingVoiceTextReplies() || enabled === voiceTextReplies()) return;
      savingVoiceTextReplies.set(true);
      try {
        if (await savePreference(NIX_VOICE_TEXT_REPLIES_KEY, String(enabled)) && alive) {
          latestVoiceTextReply.set("");
          voiceTextReplies.set(enabled);
        }
      } finally {
        if (alive) savingVoiceTextReplies.set(false);
      }
    },
    voiceAudioLevel: () => voiceAudioLevel(),
    voiceConfigured: () => voiceConfigured(),
    isVoiceProviderConfigured: (providerId: string) =>
      providerId === voiceProviderId()
        ? voiceConfigured()
        : Boolean(voiceConfiguredProviders()[providerId]),
    voiceKeyHint: () => voiceKeyHint(),
    voiceId: () => voiceId(),
    voiceProviderId: () => voiceProviderId(),
    voiceProviderLabel: () =>
      translateMessage(
        voice?.configuration().providerLabel ??
          voiceProviderLabel(voiceProviderId()),
      ),
    selectVoiceProvider(providerId: string, autoStandby = true) {
      if (!voice) {
        voiceProviderId.set(providerId);
        return;
      }
      const nextCfg = voice.selectProvider(providerId, autoStandby);
      voiceProviderId.set(nextCfg.providerId);
      voiceConfigured.set(nextCfg.hasKey);
      voiceConfiguredProviders.set(nextCfg.configuredProviders);
      voiceKeyHint.set(nextCfg.keyHint ?? "");
      voiceId.set(nextCfg.voiceId);
      voiceState.set(voice.snapshot());
    },
    async startVoice(modelVoice?: "google" | "openai") {
      api.dismissWakeGuide();
      try {
        if (modelVoice && !voiceConfigured()) api.selectVoiceProvider(modelVoice, false);
        await voice?.start();
      } catch (error) {
        fail(error);
      }
    },
    async previewVoice(voiceIdDraft?: string) {
      try {
        await voice?.preview({ voiceId: voiceIdDraft });
      } catch (error) {
        fail(error);
      }
    },
    async restartVoiceSession() {
      api.dismissWakeGuide();
      try {
        await voice?.restartSession();
      } catch (error) {
        fail(error);
      }
    },
    stopVoice() {
      voice?.endSession();
    },
    setWakeEnabled(enabled: boolean) {
      wakePreferenceTouched = true;
      if (!voice) {
        voiceState.update((previous) => ({ ...previous, wakeEnabled: enabled }));
        return;
      }
      try {
        voice.setWakeEnabled(enabled, {
          autoStandby: canAutoStandby(),
        });
      }
      catch (error) { fail(error); }
    },
    muteVoice(value: boolean) {
      voice?.mute(value);
    },
    interruptVoice() {
      voice?.interrupt();
    },
    configureVoice(key: string) {
      if (!voice) throw new Error("@looi:runtimeVoiceIsNotReady");
      voice.configure(key);
      const nextCfg = voice.configuration();
      voiceConfigured.set(nextCfg.hasKey);
      voiceConfiguredProviders.set(nextCfg.configuredProviders);
      voiceKeyHint.set(nextCfg.keyHint ?? "");
    },
    clearVoiceCredentials() {
      if (!voice) throw new Error("@looi:runtimeVoiceIsNotReady");
      voice.clearCredentials();
      const nextCfg = voice.configuration();
      voiceConfigured.set(nextCfg.hasKey);
      voiceConfiguredProviders.set(nextCfg.configuredProviders);
      voiceKeyHint.set(nextCfg.keyHint ?? "");
    },
    configureVoiceId(id: string) {
      if (!voice) throw new Error("@looi:runtimeVoiceIsNotReady");
      voice.configureVoiceId(id);
      voiceId.set(voice.configuration().voiceId);
    },
    ready: () => ready(),
    busy: () => busy(),
    toast: () => translateMessage(toast()),
    notify,
    wakeGuideDismissed: () => wakeGuideDismissed(),
    dismissWakeGuide() {
      if (wakeGuideTouched && wakeGuideDismissed()) return;
      wakeGuideTouched = true;
      wakeGuideDismissed.set(true);
      void Storage.setItem(WAKE_GUIDE_DISMISSED_KEY, "true").catch(fail);
    },
    status: () => translateMessage(
      foregroundBusy()
        ? status()
        : voiceState().phase === "connecting"
          ? "@looi:runtimeConnectingLive"
          : voiceState().phase === "speaking"
            ? "@looi:runtimeLooiIsSpeaking"
            : voiceState().phase === "listening"
              ? voiceState().muted
                ? "@looi:runtimeVoiceMuted"
                : "@looi:runtimeListeningLive"
              : status()),
    message: () => translateMessage(message()),
    face: () => face(),
    configuration: () => configuration(),
    homeConfiguration: () => homeConfiguration(),
    homeConnection: () => homeConnection(),
    homeDevices: () => homeDevices(),
    homeDashboard: () => homeDashboard(),
    homeLoading: () => homeLoading(),
    homeRefreshing: () => homeRefreshing(),
    homeSubView: () => homeSubView(),
    setHomeSubView(view: HomeSubView) {
      if (homeSubView() === "video_login" && view !== "video_login") videoAccount.cancel();
      homeSubView.set(view);
      if (view !== "devices") {
        homeLayoutEditing.set(null);
        homeInspectedApplianceId.set(null);
      }
    },
    xiaomiVideoAuth: () => xiaomiVideoAuth(),
    xiaomiVideoLogin: () => xiaomiVideoLogin(),
    startXiaomiVideoLogin() {
      videoAccount.start(homeConfiguration().region || "cn");
      homeSubView.set("video_login");
    },
    cancelXiaomiVideoLogin() {
      videoAccount.cancel();
      homeSubView.set("services");
    },
    submitVideoCredentials: (params: { account: string; password?: string; region?: string }) => videoAccount.credentials(params),
    refreshVideoCaptcha: () => videoAccount.refreshCaptcha(),
    submitVideoCaptcha: (code: string) => videoAccount.answer(code),
    sendVideoSms: () => videoAccount.resend(),
    submitVideoTwoFactor: (code: string) => videoAccount.answer(code),
    resumeVideoLogin: () => videoAccount.resume(),
    async disconnectXiaomiVideo() {
      stopHomeCamera();
      await videoAccount.disconnect();
      cameraRetry.update(value => value + 1);
    },
    homeSelectedRoom: () => homeSelectedRoom(),
    homeOverviewCollapsed: () => homeOverviewCollapsed(),
    setHomeOverviewCollapsed: (collapsed: boolean) => homeOverviewCollapsed.set(collapsed),
    setHomeSelectedRoom(room: string) {
      homeSelectedRoom.set(room);
      const editingRoom = homeLayoutEditing();
      if (editingRoom && room !== "all" && editingRoom !== room) {
        homeLayoutEditing.set(null);
      }
    },
    homeLayoutEditing: () => homeLayoutEditing(),
    setHomeLayoutEditing(roomName: string | null) {
      homeLayoutEditing.set(roomName);
    },
    homeInspectedApplianceId: () => homeInspectedApplianceId(),
    setHomeInspectedApplianceId(id: string | null) {
      homeInspectedApplianceId.set(id);
    },
    homeCamera: () => homeCamera(),
    homeCameraPtzBusy: () => homeCameraPtzBusy(),
    retryHomeCamera() {
      cameraRetry.update((value) => value + 1);
    },
    async panTiltHomeCamera(did: string, direction: "left" | "right" | "up" | "down") {
      if (homeCameraPtzBusy()) return;
      homeCameraPtzBusy.set(direction);
      try {
        if (!runtime || homeConnection()?.simulation || did.startsWith("sim_")) {
          await new Promise((resolve) => setTimeout(resolve, 280));
          return;
        }
        await runtime.panTiltHomeCamera(did, direction, action());
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        notify(msg.includes("camera_login_required")
          ? `请先在「服务绑定」登录小米视频账号后再控制云台：${msg}`
          : msg);
      } finally {
        if (alive) homeCameraPtzBusy.set(null);
      }
    },
    homeCameraState(event: CameraVideoState) {
      if (homeCamera().sessionId !== event.sessionId) return;
      if (event.failure || event.closed) {
        stopHomeCamera();
        homeCamera.set({ phase: "error", sessionId: null, seconds: 0, buffering: false, error: event.failure ?? "camera_session_closed" });
        return;
      }
      homeCamera.update(state => {
        const progress = event.frames > (state.frames ?? 0);
        const firstTimestampMs = state.firstTimestampMs ?? (event.frames > 0 ? event.timestampMs : undefined);
        return { ...state, width:event.width, height:event.height, frames:event.frames, firstTimestampMs,
          seconds:firstTimestampMs === undefined ? 0 : Math.max(0,(event.timestampMs-firstTimestampMs)/1000),
          phase:event.displayed === true ? "playing" : event.frames > 0 ? "prepared" : "loading",
          buffering:event.frames > 0 && !progress && Date.now()-(state.progressAt ?? Date.now()) > 2000,
          preparedAt:state.preparedAt ?? (event.frames > 0 ? Date.now() : undefined),
          progressAt:progress ? Date.now() : state.progressAt };
      });
    },
    homeLoggingIn: () => homeLoggingIn(),
    cancelHomeLogin() {
      homeLogin?.cancel();
    },
    async loginMiot(region: HomeConfiguration["region"]) {
      stopHomeCamera();
      if (!runtime || !homeLogin) throw new Error("@looi:runtimeLocalRuntimeIsNotReady");
      homeLoggingIn.set(true);
      voice?.stop();
      homeDevices.set({});
      try {
        const connection = await homeLogin.start(region, action());
        homeConnection.set(connection);
        if (connection.configured && connection.connectionId) {
          homeDevices.set(await runtime.listHome());
          homeSubView.set("devices");
        }
      } finally {
        homeLoggingIn.set(false);
        if (alive) {
          await syncHomeDashboard();
        }
      }
    },
    async logoutMiot() {
      stopHomeCamera();
      if (!runtime) throw new Error("@looi:runtimeLocalRuntimeIsNotReady");
      homeLogin?.cancel();
      await runtime.logoutMiot(action());
      await videoAccount.disconnect();
      homeDevices.set({});
      await syncHomeDashboard();
    },
    async configureHome(value: Parameters<NativeRuntime["configureHome"]>[0]) {
      stopHomeCamera();
      homeLogin?.cancel();
      if (!runtime) throw new Error("@looi:runtimeLocalRuntimeIsNotReady");
      homeDevices.set({});
      try {
        homeConfiguration.set(await runtime.configureHome(value, action()));
      } finally {
        await syncHomeDashboard();
      }
    },
    async connectHome() {
      stopHomeCamera();
      if (!runtime) throw new Error("@looi:runtimeLocalRuntimeIsNotReady");
      await withHomeLoading(async () => {
        homeDevices.set({});
        try {
          homeConnection.set(await runtime!.connectHome());
          homeDevices.set(await runtime!.listHome());
        } finally {
          await syncHomeDashboard();
        }
      });
    },
    async refreshHomeDashboard() {
      if (!runtime || homeRefreshing()) return;
      homeRefreshing.set(true);
      try {
        await withHomeLoading(async () => {
          try {
            if (!runtime!.homeConnection()?.healthy && runtime!.homeConfiguration().mode !== "disabled") {
              homeConnection.set(await runtime!.connectHome());
            }
            homeDevices.set(await runtime!.listHome());
          } catch {}
          await syncHomeDashboard();
        });
      } finally {
        if (alive) homeRefreshing.set(false);
      }
    },
    async setHomeSourceEnabled(source: HomeSourceId, enabled: boolean) {
      stopHomeCamera();
      if (!runtime) throw new Error("@looi:runtimeLocalRuntimeIsNotReady");
      await withHomeLoading(async () => {
        try {
          homeConnection.set(await runtime!.setHomeSourceEnabled(source, enabled, action()));
          if (runtime!.homeConnection()?.healthy) {
            homeDevices.set(await runtime!.listHome());
          } else {
            homeDevices.set({});
          }
        } finally {
          await syncHomeDashboard();
        }
      });
    },
    async setHomeApplianceLayout(
      applianceId: string,
      patch: { span?: TileSpan; order?: number },
    ) {
      if (!runtime) return;
      try {
        runtime.setHomeApplianceLayout(applianceId, patch);
        await syncHomeDashboard();
      } catch (error) {
        if (alive) fail(error);
      }
    },
    async reorderHomeAppliances(orders: Array<{ id: string; order: number }>) {
      if (!runtime || orders.length === 0) return;
      try {
        for (const item of orders) {
          runtime.setHomeApplianceLayout(item.id, { order: item.order });
        }
        await syncHomeDashboard();
      } catch (error) {
        if (alive) fail(error);
      }
    },
    async controlHomeAppliance(command: {
      entity_id: string;
      domain: string;
      service: string;
      service_data?: Record<string, unknown>;
    }) {
      if (!runtime) throw new Error("@looi:runtimeLocalRuntimeIsNotReady");
      const inspected = homeDashboard().allAppliances.find(
        (appliance) => appliance.id === homeInspectedApplianceId(),
      );
      if (
        command.service === "turn_off" &&
        inspected?.icon === "camera" &&
        inspected.capabilities.power?.entityId === command.entity_id
      )
        stopHomeCamera();
      try {
        const res = await homePowerState.control(
          command,
          () => runtime!.controlHomeAppliance(command, action()),
          () => syncHomeDashboard(true),
        );
        const reasonOrStatus = res?.receipt?.reason_code ?? res?.receipt?.status;
        if (reasonOrStatus === "action_accepted_no_state_criterion") {
          notify("动作已发送");
        } else if (reasonOrStatus === "action_accepted_state_unverified") {
          notify("命令已发送，等待设备状态同步");
        }
        return res;
      } catch (error) {
        if (alive) fail(error);
        return null;
      }
    },
    async controlRoomPower(roomName: string, turnOn: boolean) {
      if (!runtime) return;
      const room = homeDashboard().rooms.find((r) => r.name === roomName);
      if (!room) return;
      const targets = turnOn
        ? room.roomPowerEntities.turnOnIds
        : room.roomPowerEntities.turnOffIds;
      for (const entityId of targets) {
        const domain = entityId.split(".")[0] || "switch";
        try {
          await runtime.controlHomeAppliance(
            {
              entity_id: entityId,
              domain,
              service: turnOn ? "turn_on" : "turn_off",
              service_data: {},
            },
            action(),
          );
        } catch {}
      }
      if (alive) {
        try {
          homeDevices.set(await runtime.listHome());
        } catch {}
        await syncHomeDashboard();
      }
    },
    tasks: () => tasks(),
    task: () => task(),
    shellOutput: () => shellOutput(),
    refreshTasks(offset = 0) {
      if (!runtime) return;
      try {
        const currentId = task()?.id;
        const page = runtime.taskPage(offset);
        const preferredId =
          currentId && (offset === tasks().offset || page.items.some((item) => item.id === currentId))
            ? currentId
            : workspaceWidth() >= 600
              ? page.items[0]?.id
              : undefined;
        const selectedTask = preferredId ? runtime.taskDetails(preferredId) : undefined;
        tasks.set(page);
        task.set(selectedTask);
      } catch (error) {
        fail(error);
      }
    },
    inspectTask(id: string) {
      if (!runtime) return;
      try {
        task.set(runtime.taskDetails(id));
      } catch (error) {
        fail(error);
      }
    },
    closeTask() {
      task.set(undefined);
    },
    newConversation() {
      if (!runtime || busy()) return false;
      try {
        runtime.newConversation(action());
        voice?.setContextNote("", true);
        message.set("");
        notify("@looi:runtimeNewConversationStarted");
        status.set("@looi:runtimeStandingBy");
        return true;
      } catch (error) {
        fail(error);
        return false;
      }
    },
    interaction: () => interaction(),
    async configure(value: { baseUrl: string; model: string; apiKey: string }) {
      if (!runtime) throw new Error("@looi:runtimeLocalStorageIsNotReady");
      await runtime.configure(value);
      configuration.set(runtime.configuration());
      llmSnapshot.set(runtime.llmSnapshot());
      status.set("@looi:runtimeStandingBy");
      notify("@looi:runtimeModelConfigured");
    },
    async send(prompt: string, agentOnly = false, traceContext?: TraceContext) {
      if (busy() || !runtime || !prompt.trim()) return false;
      api.dismissWakeGuide();
      busy.set(true);
      shellOutput.set(undefined);
      message.set("");
      status.set("@looi:runtimeAgentIsThinking");
      try {
        const result = await runtime.run(
          prompt,
          action(),
          (event) => {
            if (!alive) return;
            status.set(event.summary);
            if (event.interaction && event.taskId)
              interaction.set({ ...event.interaction, taskId: event.taskId });
          },
          { onShellOutput: receiveShellOutput, agentOnly, mode: agentOnly ? "voice" : "text", approvalMode: taskApprovalMode(), traceContext, defaultLanguage: effectiveLocale() },
        );
        if (alive) {
          message.set(result.answer);
          status.set("@looi:runtimeStandingBy");
        }
        return true;
      } catch (error) {
        if (alive) fail(error);
        return false;
      } finally {
        if (alive) {
          busy.set(false);
          interaction.set(undefined);
        }
      }
    },
    approve(allowed: boolean) {
      const current = interaction();
      if (!current || !runtime) return;
      try {
        runtime.respond(current.taskId, current.id, {
          outcome: allowed ? "allowed-once" : "rejected",
          userAction: allowed ? action() : undefined,
        });
        interaction.set(undefined);
      } catch (error) {
        fail(error);
      }
    },
    answer(
      answers: Array<{ id: string; selected: string[]; custom?: string }>,
    ) {
      const current = interaction();
      if (!current || !runtime) return;
      try {
        runtime.respond(current.taskId, current.id, { answers });
        interaction.set(undefined);
      } catch (error) {
        fail(error);
      }
    },
    stop,
  };
  return api;
}
