import mossPreviewInputUrl from "./assets/moss-preview-greeting.pcm?url";
import { VideoAccount, type XiaomiVideoLoginState, type XiaomiVideoAuthState } from "./runtime/video-account";
import type { CameraVideoState } from "./ui/CameraVideo";
export type { XiaomiVideoLoginStep, XiaomiVideoLoginState, XiaomiVideoAuthState } from "./runtime/video-account";
import { uiMessage } from "./runtime/messages";
import { HomePowerState } from "./runtime/home-power-state";
import { bindLocale, resolveLocale, t, translateMessage, type LanguagePreference } from "./i18n";
import { voiceProviderLabel } from "./ui/doubao-voices";
import { clearDynamicFaceRecipe, registerDynamicFaceRecipe } from "./ui/face-recipes";
import { smartDisplayConfig } from "./nix-alexa-runtime";
import { encodeJpeg, getNixSceneSpec, isMemeScene, isMotionScene, nixIdleScenes, nixPersonalities, pickNixIdleScene, type NixPersonality, type NixScene, type NixScenePlayback } from "./nix-interactions";
import {
  createNixContinuousVisionGate,
  createNixFaceTracker,
  createNixGestureGate,
  formatNixContinuousObservation,
  gestureToNixScene,
  inspectNixCameraView,
  recognizeNixGesture,
  sanitizeVisionMessage,
  scanNixContinuousVision,
  type NixVisionMode,
} from "./nix-vision";
import {
  createNixBatteryResponder,
  createNixLocalSoundGate,
  describeNixBatteryReaction,
  NIX_CUE_SAMPLE_RATE,
  nixCueDurationMs,
  selectNixSoundForGesture,
  selectNixSoundForMotion,
  synthesizeNixCuePcm,
  type NixBatterySample,
  type NixLocalSoundCue,
} from "./nix-battery-sound";
import { createCatalogRotation } from "./nix-catalog-animations";
import {
  conversationPhasePacing,
  createNixEyePerformer,
  isNixConversationEyeIntent,
  nextNixBlinkDelay,
  nixConversationEyeIntents,
  nixTapAnimations,
  planNixIdleStep,
  type NixConversationPhase,
  type NixEyePerformance,
} from "./nix-eye-animation";
import { createNixJournal } from "./nix-journal";
import { createNixAgenda, isNixAgendaCommand, isNixDayKey, nixDayKey, type NixAgendaEvent } from "./nix-agenda";
import {
  countPendingGoogleCalendarEvents,
  defaultNixGoogleCalendarConfig,
  formatGoogleCalendarSyncSummary,
  parseNixGoogleCalendarConfig,
  parseNixGoogleCalendars,
  selectPreferredGoogleCalendar,
  syncNixAgendaEventsToGoogle,
  syncNixAgendaEventToGoogle,
  type NixCalendarPermissionState,
  type NixGoogleCalendarAccount,
  type NixGoogleCalendarConfig,
} from "./nix-google-calendar";
import {
  formatNixGoogleHomeSummary,
  matchNixGoogleHomeDevice,
  normalizeNixGoogleHomeDevices,
  type NixGoogleHomeDevice,
  type NixGoogleHomePhase,
  type NixGoogleHomeRequest,
  type NixGoogleHomeResult,
} from "./nix-google-home";
import {
  describeWmoWeather,
  fetchNixWeather,
  formatNixWeatherBadge,
  formatNixWeatherVoiceSummary,
  isNixWeatherFresh,
  NIX_WEATHER_CACHE_TTL_MS,
  normalizeWeatherCity,
  parseNixWeatherCache,
  weatherMatchesCity,
  type NixWeatherSnapshot,
} from "./nix-weather";
import {
  createNixReminders,
  duePendingReminders,
  formatNixReminderBanner,
  formatNixReminderClock,
  resolveReminderDueAt,
  type NixReminder,
} from "./nix-reminders";
import {
  createNixNotificationFilter,
  type NixIncomingNotification,
} from "./nix-notifications";
import { nixProfileContext, nixProfileFrom, type NixProfile } from "./nix-profile";
import { nixLookFrom, type NixLook } from "./nix-look";
import { googlePhotoUrl, refreshGoogleSession, type FirebaseSession } from "./runtime/google-backup";
import { isSessionExpiredOrRevokedError } from "./nix-google-auth";
import firebase from "./generated/firebase-config";
import release from "./generated/nix-release";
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
  platform,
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
export type SettingsSection = "appearance" | "nix_voice" | "nix_alexa" | "nix_agent" | "interactions" | "account" | "feedback" | "advanced" | "updates" | "about";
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
const AMBER_PERSONALITY_KEY = "amber-personality";
const NIX_MOTION_KEY = "nix-motion-enabled";
const NIX_CONTINUOUS_VISION_KEY = "nix-continuous-vision";
const NIX_VOICE_TEXT_REPLIES_KEY = "nix-voice-text-replies";
const NIX_WELCOME_KEY = "nix-welcome-completed";
const NIX_LOOK_KEY = "nix-look";
const NIX_WEATHER_CITY_KEY = "nix-weather-city";
const NIX_WEATHER_ENABLED_KEY = "nix-weather-enabled";
const NIX_WEATHER_CACHE_KEY = "nix-weather-cache";
const NIX_NOTIFY_READ_KEY = "nix-notification-read-enabled";
const NIX_NOTIFY_SPEAK_KEY = "nix-notification-speak-enabled";
const NIX_GOOGLE_CALENDAR_CONFIG_KEY = "nix-google-calendar-config";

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
  const languagePreference = signal<LanguagePreference>(platform.os === "android" ? "pt-BR" : "system");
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
  const notify = (text: string, durationMs = TOAST_DURATION_MS) => {
    if (!alive) return;
    if (toastTimer) clearTimeout(toastTimer);
    toast.set(text);
    if (text) {
      toastTimer = setTimeout(() => {
        if (alive) toast.set("");
      }, durationMs);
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
  const googleSessionExpired = signal(false);
  const nixProfile = signal<NixProfile>({});
  const nixProfileUseInGemini = signal(false);
  const nixProfileSyncError = signal("");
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
      googleSessionExpired.set(false);
    } else {
      vault.remove("nix-google");
    }
    googleSession.set(current);
    if (previous !== current?.uid) {
      nixProfileSyncError.set("");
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
  if (platform.os === "android") setColorScheme("dark");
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
  const amberPersonality = signal<NixPersonality>("brincalhao");
  let amberPersonalityEdited = false;
  const nixScene = signal<NixScenePlayback | null>(null);
  const nixJournal = createNixJournal();
  const nixAgenda = createNixAgenda(Storage);
  const nixCameraActive = signal(false);
  const nixCameraBusy = signal(false);
  const nixCameraError = signal("");
  const nixVisionSummary = signal("");
  const nixContinuousVision = signal(false);
  let continuousVisionTouched = false;
  const nixCameraGaze = signal(centeredNixGaze);
  let cameraOpsInFlight = 0;
  const nixMotionEnabled = signal(true);
  const nixMotionGaze = signal(centeredNixGaze);
  const nixEyeColor = signal<NixEyeColor>("original");
  let eyeColorTouched = false;
  const nixMotionResting = signal(false);
  const nixBattery = signal<NixBatterySample | null>(null);
  let motion = new NixMotion();
  const batteryResponder = createNixBatteryResponder();
  const localSoundGate = createNixLocalSoundGate(1100);
  const playLocalSound = (
    cue: NixLocalSoundCue | undefined,
    source: "touch" | "motion" | "battery" | "camera" | "idle",
  ) => {
    if (platform.os === "android" || !cue || !voice || !alive) return;
    if (!localSoundGate.shouldPlay(Date.now(), { personality: nixPersonality(), source })) return;
    voice.playLocalCue(synthesizeNixCuePcm(cue), NIX_CUE_SAMPLE_RATE, nixCueDurationMs(cue));
  };
  let sceneTimer: ReturnType<typeof setTimeout> | undefined;
  let interactionAbort: AbortController | undefined;
  let continuousVisionAbort: AbortController | undefined;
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
  const setCameraBusyDelta = (delta: number) => {
    cameraOpsInFlight = Math.max(0, cameraOpsInFlight + delta);
    if (alive) nixCameraBusy.set(cameraOpsInFlight > 0);
  };
  const redactCameraError = (error: unknown, secret?: string) => {
    const raw = error instanceof Error ? error.message : String(error);
    const stripped = sanitizeVisionMessage(raw, secret);
    return runtime ? runtime.redactSecrets(stripped) : stripped;
  };
  const sleepAbortable = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  const stopNixCamera = () => {
    const activeAbort = interactionAbort;
    interactionAbort = undefined;
    const activeSession = cameraSession;
    cameraSession = "";
    if (activeAbort) activeAbort.abort();
    if (activeSession) nixCamera?.closeSession(activeSession);
    if (alive) {
      nixCameraActive.set(false);
      nixCameraGaze.set(centeredNixGaze);
    }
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
  /** Captura individual sob demanda 100% offline (fecha a câmera imediatamente em finally; nunca envia à nuvem). */
  const captureSingleNixCameraFrame = async (facing: "front" | "back" = "back"): Promise<{ ok: true; imageDataUrl: string; facing: "front" | "back" } | { ok: false; error: string }> => {
    const camera = nixCamera;
    if (!camera) {
      return { ok: false, error: "Câmera indisponível neste dispositivo." };
    }
    if (cameraOpsInFlight > 0) {
      return { ok: false, error: "A câmera já está em uso em outra captura." };
    }
    setCameraBusyDelta(1);
    nixCameraError.set("");
    let session = "";
    let ownsSession = false;
    try {
      await cameraPermission(camera);
      if (facing === "front" && cameraSession) {
        session = cameraSession;
      } else {
        if (facing === "back" && (cameraSession || interactionAbort)) stopNixCamera();
        session = await camera.openSession(facing, 768, 8, "");
        ownsSession = true;
      }
      const frame = await camera.captureFrame(session, 768, 0);
      const imageDataUrl = `data:image/jpeg;base64,${encodeJpeg(frame.jpeg)}`;
      return { ok: true, imageDataUrl, facing };
    } catch (error) {
      const msg = redactCameraError(error);
      if (alive) nixCameraError.set(msg);
      return { ok: false, error: msg };
    } finally {
      if (ownsSession && session) camera.closeSession(session);
      setCameraBusyDelta(-1);
    }
  };
  const takeNixPhoto = async (facing = "front") => {
    const camera = nixCamera;
    if (!camera || cameraOpsInFlight > 0) return false;
    setCameraBusyDelta(1);
    nixCameraError.set("");
    let session = "";
    let ownsSession = false;
    try {
      await cameraPermission(camera);
      if (facing === "front" && cameraSession) session = cameraSession;
      else {
        if (facing === "back" && (cameraSession || interactionAbort)) stopNixCamera();
        session = await camera.openSession(facing, 960, 12, "");
        ownsSession = true;
      }
      const frame = await camera.captureFrame(session, 960, 0);
      const image = `data:image/jpeg;base64,${encodeJpeg(frame.jpeg)}`;
      await nixJournal.savePhoto(image);
      if (!alive) return false;
      playNixScene("photo");
      if (platform.os !== "android") voice?.playDockCue(true, true);
      notify(t("nixPhotoSaved"));
      return true;
    } catch (error) {
      if (alive) nixCameraError.set(redactCameraError(error));
      return false;
    } finally {
      if (ownsSession && session) camera.closeSession(session);
      setCameraBusyDelta(-1);
    }
  };
  const lookWithNixCamera = async (options?: { facing?: "front" | "back"; mode?: NixVisionMode; question?: string; signal?: AbortSignal }) => {
    const camera = nixCamera;
    if (!camera) {
      const error = "Visão do NIX [stage=camera code=ERR_DEVICE_CAMERA_UNAVAILABLE]: câmera indisponível.";
      if (alive) nixCameraError.set(error);
      return { ok: false, error };
    }
    if (cameraOpsInFlight > 0) {
      return { ok: false, error: "Visão do NIX [stage=camera code=ERR_CAMERA_BUSY]: câmera ocupada em outra captura." };
    }
    const apiKey = readGeminiKey?.();
    if (!apiKey) {
      const error = t("nixCameraNeedsGemini");
      nixCameraError.set(error);
      notify(error);
      return { ok: false, error };
    }
    const facing = options?.facing === "back" ? "back" : "front";
    const mode = options?.mode ?? "describe";
    setCameraBusyDelta(1);
    nixCameraError.set("");
    nixVisionSummary.set("");
    let session = "";
    let ownsSession = false;
    const reqController = new AbortController();
    const onExternalAbort = () => reqController.abort();
    options?.signal?.addEventListener("abort", onExternalAbort, { once: true });
    const reqTimer = setTimeout(() => reqController.abort(), 20000);
    try {
      await cameraPermission(camera);
      if (reqController.signal.aborted) throw new Error("Visão do NIX [stage=vision code=ERR_ABORTED]: operação cancelada.");
      if (facing === "front" && cameraSession) session = cameraSession;
      else {
        if (facing === "back" && (cameraSession || interactionAbort)) stopNixCamera();
        session = await camera.openSession(facing, 768, 8, "");
        ownsSession = true;
      }
      const frame = await camera.captureFrame(session, 768, 0);
      const summary = await inspectNixCameraView(apiKey, frame.jpeg, {
        mode,
        locale: effectiveLocale(),
        question: options?.question,
        signal: reqController.signal,
      });
      if (!alive) return { ok: false, error: "cancelled" };
      nixVisionSummary.set(summary);
      if (activeSpace() === "face" && !reduceMotion() && !nixMotionResting()) {
        const voiceLive = ["connecting", "listening", "speaking"].includes(voicePhase());
        const discovery = performEyes("discovery");
        if (voiceLive || !nixScene()) {
          playNixScene("thinking", Math.random() < .5, { ...discovery, conversation: voiceLive });
        }
      }
      notify(summary);
      return { ok: true, summary };
    } catch (error) {
      const message = reqController.signal.aborted && !options?.signal?.aborted
        ? "Visão do NIX [stage=vision code=ERR_TIMEOUT]: tempo esgotado ao consultar Gemini."
        : redactCameraError(error, apiKey);
      if (alive) {
        nixCameraError.set(message);
        notify(message);
      }
      return { ok: false, error: message };
    } finally {
      clearTimeout(reqTimer);
      options?.signal?.removeEventListener("abort", onExternalAbort);
      if (ownsSession && session) camera.closeSession(session);
      setCameraBusyDelta(-1);
    }
  };
  const startNixCamera = async () => {
    const camera = nixCamera;
    if (!camera || interactionAbort || cameraOpsInFlight > 0) return;
    const controller = new AbortController();
    interactionAbort = controller;
    setCameraBusyDelta(1);
    let setupHeldBusy = true;
    nixCameraError.set("");
    let session = "";
    let lastFrame = 0;
    let previousJpeg: Uint8Array | undefined;
    let gestureInFlight = false;
    let nextGestureAt = 0;
    let continuousVisionInFlight = false;
    let lastActivityAt = Date.now();
    const tracker = createNixFaceTracker();
    const gestureGate = createNixGestureGate(9500);
    const continuousVisionGate = createNixContinuousVisionGate();
    const idleLimitMs = 180000;
    const releaseSetupBusy = () => {
      if (setupHeldBusy) {
        setupHeldBusy = false;
        setCameraBusyDelta(-1);
      }
    };
    try {
      await cameraPermission(camera);
      if (controller.signal.aborted || !alive || lifecycle() !== "active") return;
      session = await camera.openSession("front", 640, 8, "");
      if (controller.signal.aborted || !alive || lifecycle() !== "active") return;
      cameraSession = session;
      if (platform.os !== "android") api.backToFace();
      nixCameraActive.set(true);
      releaseSetupBusy();
      const hasInitialKey = Boolean(readGeminiKey?.());
      notify(t(
        !hasInitialKey
          ? "nixCameraLocalActive"
          : nixContinuousVision()
            ? "nixCameraContinuousActive"
            : "nixCameraActive",
      ));
      while (!controller.signal.aborted && alive && lifecycle() === "active") {
        const frame = await camera.captureFrame(session, 384, lastFrame);
        if (controller.signal.aborted || !alive) break;
        lastFrame = frame.seq;
        const now = Date.now();
        const tracked = tracker.update(frame.faces, now);
        const shownGaze = nixCameraGaze();
        const gazeMoved = Math.abs(tracked.gaze.x - shownGaze.x) >= 0.006
          || Math.abs(tracked.gaze.y - shownGaze.y) >= 0.006
          || (tracked.gaze.x === 0 && tracked.gaze.y === 0 && (shownGaze.x !== 0 || shownGaze.y !== 0));
        if (gazeMoved) nixCameraGaze.set(tracked.gaze);
        if (tracked.present) {
          lastActivityAt = now;
          if (tracked.arrived && !nixScene() && !reduceMotion() && !nixMotionResting()) {
            const voiceLive = ["connecting", "listening", "speaking"].includes(voicePhase());
            if (!voiceLive) {
              const greeting = performEyes("touch");
              playNixScene("thinking", tracked.side === -1, greeting);
              playLocalSound(selectNixSoundForGesture(greeting.gesture) ?? "curious_chirp", "camera");
            }
          }
        }
        const apiKey = readGeminiKey?.();
        if (apiKey && previousJpeg && !gestureInFlight && now >= nextGestureAt) {
          const pair: readonly Uint8Array[] = [previousJpeg, frame.jpeg];
          gestureInFlight = true;
          nextGestureAt = now + 4200;
          const gestureController = new AbortController();
          const onSessionAbort = () => gestureController.abort();
          controller.signal.addEventListener("abort", onSessionAbort, { once: true });
          const gestureTimer = setTimeout(() => gestureController.abort(), 12000);
          void recognizeNixGesture(apiKey, pair, gestureController.signal)
            .then((detected) => {
              if (controller.signal.aborted || !alive) return;
              const accepted = gestureGate.accept(detected, Date.now());
              if (!accepted) return;
              lastActivityAt = Date.now();
              const voiceLive = ["connecting", "listening", "speaking"].includes(voicePhase());
              if (accepted === "photo") {
                void takeNixPhoto("front");
                return;
              }
              if (accepted === "drowsy") {
                if (voicePhase() === "speaking") voice?.interrupt();
                if (!reduceMotion()) {
                  if (voiceLive) {
                    const calm = performEyes("listening");
                    playNixScene("thinking", tracked.side === -1, calm);
                  } else {
                    playNixScene(gestureToNixScene(accepted), tracked.side === -1);
                  }
                }
                return;
              }
              if (!reduceMotion() && !voiceLive) {
                playNixScene(gestureToNixScene(accepted), tracked.side === -1);
              }
              if (accepted === "wave" && voiceProviderId() === "google" && voicePhase() === "listening") {
                const spokenText = effectiveLocale() === "en-US" ? "Hi!" : effectiveLocale() === "zh-CN" ? "嗨！" : "Oi!";
                voice?.enqueueNotice({ id: `camera-wave-${lastActivityAt}`, spokenText, verbatim: true });
              } else {
                if (platform.os !== "android") voice?.playDockCue(true, true);
              }
            })
            .catch((error) => {
              if (controller.signal.aborted || !alive) return;
              nextGestureAt = Date.now() + 9000;
              nixCameraError.set(
                gestureController.signal.aborted
                  ? "Câmera gestos [stage=gesture code=ERR_TIMEOUT]: tempo esgotado ao consultar Gemini."
                  : redactCameraError(error, apiKey),
              );
            })
            .finally(() => {
              clearTimeout(gestureTimer);
              controller.signal.removeEventListener("abort", onSessionAbort);
              gestureInFlight = false;
            });
        } else if (
          apiKey &&
          nixContinuousVision() &&
          !continuousVisionInFlight &&
          !gestureInFlight &&
          !["connecting", "listening", "speaking"].includes(voicePhase()) &&
          !nixMotionResting() &&
          !busy() &&
          !activeStage() &&
          frame.jpeg.byteLength > 0 &&
          continuousVisionGate.shouldScan(now, { jpegBytes: frame.jpeg.byteLength, facePresent: tracked.present })
        ) {
          const snapshotJpeg = frame.jpeg;
          const lookSide = tracked.side;
          continuousVisionInFlight = true;
          const visionController = new AbortController();
          continuousVisionAbort = visionController;
          const onSessionAbort = () => visionController.abort();
          controller.signal.addEventListener("abort", onSessionAbort, { once: true });
          const visionTimer = setTimeout(() => visionController.abort(), 12000);
          void scanNixContinuousVision(apiKey, snapshotJpeg, {
            locale: effectiveLocale(),
            signal: visionController.signal,
          })
            .then((observed) => {
              if (controller.signal.aborted || !alive || !nixContinuousVision()) return;
              nixCameraError.set("");
              const accepted = continuousVisionGate.accept(observed, Date.now());
              if (!accepted) return;
              const stillAllowed = !["connecting", "listening", "speaking"].includes(voicePhase()) &&
                !nixMotionResting() &&
                !busy() &&
                !activeStage();
              if (!stillAllowed) return;
              lastActivityAt = Date.now();
              const formatted = formatNixContinuousObservation(accepted, effectiveLocale());
              nixVisionSummary.set(formatted);
              notify(formatted, 5200);
              if (!reduceMotion() && nixScene()?.kind !== "photo") {
                playNixScene(accepted.kind === "text" ? "eureka" : "curious_tilt", lookSide === -1);
                playLocalSound(accepted.kind === "text" ? "happy_pop" : "curious_chirp", "camera");
              }
            })
            .catch((error) => {
              if (controller.signal.aborted || !alive || !nixContinuousVision()) return;
              const detail = visionController.signal.aborted
                ? "Visão contínua do NIX [stage=continuous_vision code=ERR_TIMEOUT]: tempo esgotado ao consultar Gemini."
                : redactCameraError(error, apiKey);
              const isAuthOrQuota = /status=(?:401|403|429)\b/.test(detail);
              continuousVisionGate.backoff(Date.now(), isAuthOrQuota ? 60_000 : 18_000);
              nixCameraError.set(detail);
            })
            .finally(() => {
              clearTimeout(visionTimer);
              controller.signal.removeEventListener("abort", onSessionAbort);
              if (continuousVisionAbort === visionController) {
                continuousVisionAbort = undefined;
              }
              continuousVisionInFlight = false;
            });
        }
        previousJpeg = frame.jpeg;
        if (now - lastActivityAt >= idleLimitMs) break;
        await sleepAbortable(220, controller.signal);
      }
    } catch (error) {
      if (!controller.signal.aborted && alive) {
        nixCameraError.set(redactCameraError(error));
        notify(nixCameraError());
      }
    } finally {
      if (!controller.signal.aborted) controller.abort();
      releaseSetupBusy();
      if (session) camera.closeSession(session);
      if (cameraSession === session) cameraSession = "";
      if (interactionAbort === controller) {
        interactionAbort = undefined;
      }
      if (alive && !interactionAbort) {
        nixCameraActive.set(false);
        nixCameraGaze.set(centeredNixGaze);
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
  let stopLocal: ((background: boolean) => void) | undefined;
  const stop = async (background = false) => {
    interaction.set(undefined);
    try {
      if (stopLocal) {
        stopLocal(background);
        return;
      }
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
      if (lifecycle() === "background" && busy()) void stop(true);
    } else {
      driver.setHostPresence({
        systemCritical: null,
        conversational,
        // NIX Organic Face Physics substitui os ciclos aleatórios antigos por repouso tranquilo
        idle: nixMotionResting() ? "sleeping" : "neutral",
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
  // Backup preservado: ciclos antigos de animações avulsas/aleatórias desativados na era NIX Organic Face Physics.
  const LEGACY_RANDOM_FACE_ANIMATIONS_ENABLED = false;
  effect(() => {
    if (lifecycle() !== "active") {
      if (nixCameraActive() || interactionAbort) stopNixCamera();
    } else if (activeSpace() !== "face" && nixCameraActive()) {
      stopNixCamera();
    }
    if (!LEGACY_RANDOM_FACE_ANIMATIONS_ENABLED || !nixInteractionAvailable()) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let consecutiveStillness = 0;
    const scheduleIdle = () => {
      if (disposed) return;
      const step = planNixIdleStep(nixPersonalities[nixPersonality()].intervalMs, consecutiveStillness);
      timer = setTimeout(() => {
        if (disposed || !alive) return;
        if (!nixScene() && !nixMotionResting()) {
          if (step.mode === "stillness") {
            // Deixa o NIX simplesmente quieto neste ciclo, só respirando e piscando.
            consecutiveStillness += 1;
          } else if (step.mode === "short_glance") {
            consecutiveStillness = 0;
            const idlePerf = performEyes("idle");
            playNixScene("thinking", Math.random() < .5, idlePerf);
            playLocalSound(selectNixSoundForGesture(idlePerf.gesture), "idle");
          } else {
            consecutiveStillness = 0;
            if (catalogNextInStandby) {
              playNixScene(nextCatalogAnimation().id, Math.random() < .5);
            } else {
              lastIdleScene = pickNixIdleScene(lastIdleScene);
              playNixScene(lastIdleScene, Math.random() < .5);
            }
            catalogNextInStandby = !catalogNextInStandby;
          }
        }
        scheduleIdle();
      }, step.delayMs);
    };
    scheduleIdle();
    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
    };
  });
  const voicePhase = computed(() => voiceState().phase);
  const conversationalEyePhase = computed<NixConversationPhase | null>(() => {
    const phase = voicePhase();
    if (phase === "listening") return "listening";
    if (phase === "speaking") {
      return voiceTextReplies() && voiceState().purpose === "conversation" ? "thinking" : "speaking";
    }
    if (phase === "connecting" || (foregroundBusy() && !activeStage())) return "thinking";
    return null;
  });
  effect(() => {
    if (!LEGACY_RANDOM_FACE_ANIMATIONS_ENABLED) return;
    const phase = conversationalEyePhase();
    const voiceEyesEligible = ready() && lifecycle() === "active" && activeSpace() === "face" &&
      !activeStage() && !welcomeVisible() && !nixAgendaOpen() && !nixCameraActive() &&
      !nixMotionResting() && !reduceMotion();
    if (!voiceEyesEligible || !phase) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let activeVoiceEyes: NixEyePerformance | undefined;
    const pacing = conversationPhasePacing(phase);
    const scheduleNext = (delayMs: number) => {
      if (disposed) return;
      timer = setTimeout(() => {
        if (disposed || !alive || conversationalEyePhase() !== phase) return;
        if (!nixScene()) {
          const performance = performEyes(phase);
          activeVoiceEyes = performance;
          playNixScene("thinking", Math.random() < .5, performance);
          const restGap = pacing.restGapMinMs + Math.random() * (pacing.restGapMaxMs - pacing.restGapMinMs);
          scheduleNext(performance.duration + restGap);
        } else {
          scheduleNext(720);
        }
      }, delayMs);
    };
    scheduleNext(pacing.initialDelayMs);
    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      if (activeVoiceEyes && nixScene()?.eyes === activeVoiceEyes) clearNixScene();
    };
  });
  effect(() => {
    if (!LEGACY_RANDOM_FACE_ANIMATIONS_ENABLED) return;
    const phase = conversationalEyePhase() ?? "idle";
    if (activeSpace() !== "face" || lifecycle() !== "active" || nixAgendaOpen() || reduceMotion()) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    let afterDouble = false;
    const scheduleBlink = () => {
      if (disposed) return;
      const next = nextNixBlinkDelay(phase, afterDouble);
      afterDouble = next.isDouble;
      timer = setTimeout(() => {
        if (disposed || !alive) return;
        if (!activeStage() && !nixScene() && !nixMotionResting()) driver.triggerBlink();
        scheduleBlink();
      }, next.delayMs);
    };
    scheduleBlink();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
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
  // --- Clima no rosto e na voz (Open-Meteo sem chave) ---
  const nixWeatherCity = signal("");
  let weatherCityTouched = false;
  const nixWeatherEnabled = signal(true);
  let weatherEnabledTouched = false;
  const nixWeather = signal<NixWeatherSnapshot | null>(null);
  const nixWeatherBusy = signal(false);
  const nixWeatherError = signal("");
  let weatherOpsInFlight = 0;
  let activeWeatherAbort: AbortController | undefined;
  const nixFaceWeatherText = computed(() => {
    const current = nixWeather();
    if (!nixWeatherEnabled() || !current) return "";
    return formatNixWeatherBadge(current, effectiveLocale(), false);
  });

  // --- Lembretes com notificação Android + leitura optativa de notificações ---
  const nixReminders = createNixReminders(Storage);
  const nixReminderItems = signal<readonly NixReminder[]>([]);
  const nixReminderBusy = signal(false);
  const nixReminderError = signal("");
  const nixNotificationReadEnabled = signal(false);
  let notifyReadTouched = false;
  const nixNotificationSpeakEnabled = signal(false);
  let notifySpeakTouched = false;
  const nixLastNotification = signal("");
  const nixNotificationError = signal("");
  const nixAndroidNotificationPermission = signal<"granted" | "denied" | "undetermined">(
    platform.os === "android" ? "undetermined" : "granted",
  );
  const nixAndroidNotificationAccess = signal(false);
  const nixSystemConfig = computed(() => JSON.stringify({
    readNotifications: nixNotificationReadEnabled(),
  }));
  const nixSystemCommand = signal("");
  const notificationFilter = createNixNotificationFilter({ minGapMs: 4_000, dedupeWindowMs: 25_000 });
  const deliveringReminderIds = new Set<number>();

  type NativeCompanionResult = { readonly ok: boolean; readonly status: string; readonly error: string; readonly data: string };
  let companionCmdSeq = 0;
  let companionCmdChain: Promise<unknown> = Promise.resolve();
  let companionAttached = platform.os !== "android";
  let companionResynced = false;
  let resolveCompanionReady: (() => void) | undefined;
  const companionReadyPromise = companionAttached
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        resolveCompanionReady = resolve;
      });
  const pendingCompanionCmds = new Map<string, {
    resolve: (res: NativeCompanionResult) => void;
    timer: ReturnType<typeof setTimeout>;
  }>();

  const receiveNixSystemCommandResult = (result: { reqId?: string; ok?: boolean; status?: string; error?: string; data?: string }) => {
    const reqId = typeof result?.reqId === "string" ? result.reqId : "";
    if (!reqId) return;
    const entry = pendingCompanionCmds.get(reqId);
    if (!entry) return;
    clearTimeout(entry.timer);
    pendingCompanionCmds.delete(reqId);
    entry.resolve({
      ok: Boolean(result.ok),
      status: typeof result.status === "string" ? result.status : "",
      error: typeof result.error === "string" ? result.error : "",
      data: typeof result.data === "string" ? result.data : "",
    });
  };

  const sendNativeCompanionCommand = (
    action: string,
    payload: Record<string, unknown> = {},
    awaitResult = true,
  ): Promise<NativeCompanionResult> => {
    if (platform.os !== "android") {
      return Promise.resolve({ ok: true, status: "local_only", error: "", data: "" });
    }
    const run = async (): Promise<NativeCompanionResult> => {
      if (!alive) return { ok: false, status: "disposed", error: "Aplicativo encerrado.", data: "" };
      if (!companionAttached) {
        let readyTimer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          companionReadyPromise,
          new Promise<void>((resolve) => {
            readyTimer = setTimeout(resolve, 2_500);
          }),
        ]);
        if (readyTimer) clearTimeout(readyTimer);
      }
      if (!alive) return { ok: false, status: "disposed", error: "Aplicativo encerrado.", data: "" };
      const seq = ++companionCmdSeq;
      const reqId = `cmd_${seq}_${Date.now()}`;
      if (!awaitResult) {
        nixSystemCommand.set(JSON.stringify({ seq, reqId: "", action, ...payload }));
        // Pequeno respiro para o host NSH entregar a prop antes de um eventual comando seguinte
        await new Promise<void>((resolve) => setTimeout(resolve, 60));
        return { ok: true, status: "sent", error: "", data: "" };
      }
      return await new Promise<NativeCompanionResult>((resolve) => {
        const timer = setTimeout(() => {
          pendingCompanionCmds.delete(reqId);
          resolve({
            ok: false,
            status: "timeout",
            error: `Sistema Android [stage=android.${action} code=ERR_TIMEOUT]: sem confirmação do componente nativo.`,
            data: "",
          });
        }, 8_000);
        pendingCompanionCmds.set(reqId, { resolve, timer });
        nixSystemCommand.set(JSON.stringify({ seq, reqId, action, ...payload }));
      });
    };
    const next = companionCmdChain.then(run, run);
    companionCmdChain = next.then(() => {}, () => {});
    return next;
  };

  const resyncPendingAndroidReminders = () => {
    if (platform.os !== "android" || !companionAttached || companionResynced || !alive) return;
    const future = nixReminderItems().filter((item) => !item.delivered && item.dueAt > Date.now() + 1_000);
    if (future.length === 0) return;
    companionResynced = true;
    const appLabel = nixLook().name || "NIX.AI";
    for (const item of future) {
      void sendNativeCompanionCommand(
        "scheduleReminder",
        { id: item.id, title: item.title, dueAt: item.dueAt, appLabel },
        false,
      );
    }
  };

  const refreshNixWeather = async (
    cityOverride?: string,
    options?: { readonly signal?: AbortSignal; readonly force?: boolean },
  ): Promise<NixWeatherSnapshot> => {
    const targetCity = (cityOverride ?? nixWeatherCity()).trim();
    if (!targetCity) {
      throw new Error("Clima do NIX [stage=weather.input code=ERR_EMPTY_CITY]: configure uma cidade nas Configurações ou informe a cidade.");
    }
    const isSavedCity = !cityOverride || normalizeWeatherCity(targetCity) === normalizeWeatherCity(nixWeatherCity());
    const cached = nixWeather();
    if (
      isSavedCity &&
      !options?.force &&
      cached &&
      isNixWeatherFresh(cached, Date.now(), NIX_WEATHER_CACHE_TTL_MS) &&
      weatherMatchesCity(cached, targetCity)
    ) {
      return cached;
    }
    const controller = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => controller.abort();
    options?.signal?.addEventListener("abort", onExternalAbort, { once: true });
    if (isSavedCity) {
      activeWeatherAbort?.abort();
      activeWeatherAbort = controller;
    }
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 12_000);
    weatherOpsInFlight++;
    if (alive) {
      nixWeatherBusy.set(true);
      if (isSavedCity) nixWeatherError.set("");
    }
    try {
      const snapshot = await fetchNixWeather(targetCity, {
        locale: effectiveLocale(),
        signal: controller.signal,
      });
      if (!alive) return snapshot;
      const stillCurrentSaved = isSavedCity &&
        activeWeatherAbort === controller &&
        weatherMatchesCity(snapshot, nixWeatherCity());
      if (stillCurrentSaved) {
        nixWeather.set(snapshot);
        nixWeatherError.set("");
        void Storage.setItem(NIX_WEATHER_CACHE_KEY, JSON.stringify(snapshot)).catch(() => {});
      }
      return snapshot;
    } catch (error) {
      const isCurrentSaved = isSavedCity && activeWeatherAbort === controller;
      if (timedOut && !options?.signal?.aborted) {
        const timeoutErr = new Error("Clima do NIX [stage=weather code=ERR_TIMEOUT]: tempo esgotado ao consultar o serviço de clima.");
        if (alive && isCurrentSaved) nixWeatherError.set(timeoutErr.message);
        throw timeoutErr;
      }
      const msg = error instanceof Error ? error.message : String(error);
      if (alive && isCurrentSaved && !controller.signal.aborted) nixWeatherError.set(msg);
      throw error;
    } finally {
      clearTimeout(timeout);
      options?.signal?.removeEventListener("abort", onExternalAbort);
      if (activeWeatherAbort === controller) activeWeatherAbort = undefined;
      weatherOpsInFlight = Math.max(0, weatherOpsInFlight - 1);
      if (alive) nixWeatherBusy.set(weatherOpsInFlight > 0);
    }
  };

  const setNixWeatherCity = async (rawCity: string): Promise<boolean> => {
    const city = rawCity.trim().slice(0, 80);
    const previousCity = nixWeatherCity().trim();
    weatherCityTouched = true;
    nixWeatherCity.set(city);
    nixWeatherError.set("");
    if (normalizeWeatherCity(city) !== normalizeWeatherCity(previousCity)) {
      activeWeatherAbort?.abort();
      nixWeather.set(null);
      void Storage.setItem(NIX_WEATHER_CACHE_KEY, "").catch(() => {});
    }
    const saved = await savePreference(NIX_WEATHER_CITY_KEY, city);
    if (!saved) return false;
    if (!city) return true;
    try {
      const snap = await refreshNixWeather(city, { force: true });
      if (alive && normalizeWeatherCity(nixWeatherCity()) === normalizeWeatherCity(city)) {
        notify(formatNixWeatherBadge(snap, effectiveLocale(), false));
      }
      return true;
    } catch (error) {
      if (alive && normalizeWeatherCity(nixWeatherCity()) === normalizeWeatherCity(city)) {
        const msg = error instanceof Error ? error.message : String(error);
        nixWeatherError.set(msg);
      }
      return false;
    }
  };

  const setNixWeatherEnabled = (enabled: boolean) => {
    weatherEnabledTouched = true;
    nixWeatherEnabled.set(enabled);
    return savePreference(NIX_WEATHER_ENABLED_KEY, String(enabled));
  };

  const scheduleNixReminder = async (input: {
    readonly title: string;
    readonly delayMinutes?: number;
    readonly isoTime?: string;
  }) => {
    nixReminderBusy.set(true);
    nixReminderError.set("");
    try {
      const dueAt = resolveReminderDueAt({ delayMinutes: input.delayMinutes, isoTime: input.isoTime });
      const { reminder, items } = await nixReminders.add({ title: input.title, dueAt });
      const native = await sendNativeCompanionCommand("scheduleReminder", {
        id: reminder.id,
        title: reminder.title,
        dueAt: reminder.dueAt,
        appLabel: nixLook().name || "NIX.AI",
      });
      if (platform.os === "android" && !native.ok) {
        const rolledBack = await nixReminders.remove(reminder.id).catch(() => items);
        if (alive) nixReminderItems.set(rolledBack);
        const cause = native.error || "Lembrete Android [stage=android.alarm code=ERR_SCHEDULE]: não foi possível agendar a notificação.";
        if (alive) nixReminderError.set(cause);
        throw new Error(cause);
      }
      if (alive) {
        nixReminderItems.set(items);
        notify(`${formatNixReminderBanner(reminder.title, effectiveLocale())} · ${formatNixReminderClock(reminder.dueAt, effectiveLocale())}`);
      }
      return {
        reminder,
        androidNotification: platform.os === "android" && native.ok && native.status === "granted",
        permission: native.status,
      };
    } catch (error) {
      if (alive) nixReminderError.set(error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      if (alive) nixReminderBusy.set(false);
    }
  };

  const removeNixReminder = async (id: number) => {
    nixReminderBusy.set(true);
    nixReminderError.set("");
    try {
      const native = await sendNativeCompanionCommand("cancelReminder", { id });
      if (platform.os === "android" && !native.ok) {
        const cause = native.error || "Lembrete Android [stage=android.alarm code=ERR_CANCEL]: não foi possível cancelar o alarme.";
        if (alive) nixReminderError.set(cause);
        throw new Error(cause);
      }
      const items = await nixReminders.remove(id);
      if (alive) nixReminderItems.set(items);
      return items;
    } catch (error) {
      if (alive) nixReminderError.set(error instanceof Error ? error.message : String(error));
      throw error;
    } finally {
      if (alive) nixReminderBusy.set(false);
    }
  };

  const nixAgendaEvents = signal<readonly NixAgendaEvent[]>([]);
  const nixAndroidCalendarPermission = signal<NixCalendarPermissionState>(
    platform.os === "android" ? "undetermined" : "unavailable",
  );
  const nixGoogleCalendars = signal<readonly NixGoogleCalendarAccount[]>([]);
  const nixGoogleCalendarConfig = signal<NixGoogleCalendarConfig>(defaultNixGoogleCalendarConfig);
  const nixGoogleCalendarBusy = signal(false);
  const nixGoogleCalendarError = signal("");
  const nixGoogleCalendarStatus = signal("");
  let googleCalendarConfigTouched = false;
  let googleCalendarsAutoLoaded = false;

  const nixGoogleCalendarPendingCount = computed(() => {
    const cfg = nixGoogleCalendarConfig();
    return cfg.enabled && cfg.calendarId
      ? countPendingGoogleCalendarEvents(nixAgendaEvents(), cfg.calendarId)
      : 0;
  });

  const saveNixGoogleCalendarConfig = async (next: NixGoogleCalendarConfig): Promise<boolean> => {
    googleCalendarConfigTouched = true;
    nixGoogleCalendarConfig.set(next);
    return savePreference(NIX_GOOGLE_CALENDAR_CONFIG_KEY, JSON.stringify(next));
  };

  const googleCalendarBridge = {
    async upsertEvent(input: {
      readonly calendarId: string;
      readonly title: string;
      readonly startUtcMs: number;
      readonly endUtcMs: number;
      readonly description: string;
      readonly existingEventId?: string;
    }) {
      if (platform.os !== "android") {
        return {
          ok: false,
          error: "Google Agenda [stage=android.calendar code=ERR_UNSUPPORTED]: sincronização nativa disponível apenas no Android.",
        };
      }
      const res = await sendNativeCompanionCommand("upsertCalendarEvent", {
        calendarId: input.calendarId,
        title: input.title,
        startUtcMs: input.startUtcMs,
        endUtcMs: input.endUtcMs,
        description: input.description,
        existingEventId: input.existingEventId ?? "",
      });
      return {
        ok: res.ok,
        eventId: res.data,
        error: res.error,
      };
    },
  };

  const refreshNixGoogleCalendars = async (options?: { readonly autoSelect?: boolean; readonly silent?: boolean }) => {
    if (platform.os !== "android") {
      return [] as readonly NixGoogleCalendarAccount[];
    }
    if (nixGoogleCalendarBusy()) return nixGoogleCalendars();
    nixGoogleCalendarBusy.set(true);
    if (!options?.silent) {
      nixGoogleCalendarError.set("");
      nixGoogleCalendarStatus.set("");
    }
    try {
      const res = await sendNativeCompanionCommand("listCalendars");
      if (!alive) return [] as readonly NixGoogleCalendarAccount[];
      if (!res.ok) {
        if (!options?.silent) {
          nixGoogleCalendarError.set(res.error || "Google Agenda [stage=android.calendar.query code=ERR_LIST]: não foi possível ler os calendários.");
        }
        return [] as readonly NixGoogleCalendarAccount[];
      }
      const calendars = parseNixGoogleCalendars(res.data);
      nixGoogleCalendars.set(calendars);
      googleCalendarsAutoLoaded = true;
      const googleOnly = calendars.filter((item) => item.isGoogle);
      if (googleOnly.length === 0) {
        if (!options?.silent) {
          nixGoogleCalendarError.set(
            "Google Agenda [stage=android.calendar.query code=ERR_NO_GOOGLE_CALENDAR]: nenhum calendário Google gravável encontrado no aparelho. Abra o Google Agenda e verifique sua conta.",
          );
        }
        return calendars;
      }
      const current = nixGoogleCalendarConfig();
      const chosen = selectPreferredGoogleCalendar(googleOnly, googleSession()?.email, current.calendarId);
      if (chosen && (options?.autoSelect || !current.calendarId || !googleOnly.some((item) => item.id === current.calendarId))) {
        await saveNixGoogleCalendarConfig({
          enabled: current.enabled,
          calendarId: chosen.id,
          calendarName: chosen.name,
          accountName: chosen.accountName,
        });
      }
      return calendars;
    } finally {
      if (alive) nixGoogleCalendarBusy.set(false);
    }
  };

  const requestNixCalendarPermission = async () => {
    if (platform.os !== "android") return;
    nixGoogleCalendarError.set("");
    nixGoogleCalendarStatus.set("");
    const res = await sendNativeCompanionCommand("requestCalendarPermission");
    if (!alive) return;
    if (!res.ok) {
      nixGoogleCalendarError.set(res.error || "Google Agenda [stage=android.calendar.permission code=ERR_PERMISSION]: não foi possível solicitar permissão.");
      return;
    }
    if (res.status === "granted") {
      nixAndroidCalendarPermission.set("granted");
      await refreshNixGoogleCalendars({ autoSelect: true });
    }
  };

  const selectNixGoogleCalendar = async (calendarId: string) => {
    const target = nixGoogleCalendars().find((item) => item.id === calendarId);
    if (!target) return false;
    nixGoogleCalendarError.set("");
    return saveNixGoogleCalendarConfig({
      enabled: nixGoogleCalendarConfig().enabled,
      calendarId: target.id,
      calendarName: target.name,
      accountName: target.accountName,
    });
  };

  const setNixGoogleCalendarEnabled = async (enabled: boolean) => {
    nixGoogleCalendarError.set("");
    nixGoogleCalendarStatus.set("");
    if (!enabled) {
      return saveNixGoogleCalendarConfig({ ...nixGoogleCalendarConfig(), enabled: false });
    }
    if (platform.os !== "android") {
      nixGoogleCalendarError.set("Google Agenda [stage=android.calendar code=ERR_UNSUPPORTED]: a sincronização nativa com o Google Agenda exige Android.");
      return false;
    }
    if (nixAndroidCalendarPermission() !== "granted") {
      await requestNixCalendarPermission();
      if (nixAndroidCalendarPermission() !== "granted") {
        return false;
      }
    }
    let calendars = nixGoogleCalendars().filter((item) => item.isGoogle);
    if (calendars.length === 0) {
      const loaded = await refreshNixGoogleCalendars({ autoSelect: true });
      calendars = loaded.filter((item) => item.isGoogle);
    }
    const current = nixGoogleCalendarConfig();
    const chosen = selectPreferredGoogleCalendar(calendars, googleSession()?.email, current.calendarId);
    if (!chosen) {
      nixGoogleCalendarError.set(
        "Google Agenda [stage=android.calendar.config code=ERR_NO_GOOGLE_CALENDAR]: nenhum calendário Google encontrado no aparelho.",
      );
      return false;
    }
    const saved = await saveNixGoogleCalendarConfig({
      enabled: true,
      calendarId: chosen.id,
      calendarName: chosen.name,
      accountName: chosen.accountName,
    });
    if (saved && countPendingGoogleCalendarEvents(nixAgendaEvents(), chosen.id) > 0) {
      void syncNixAgendaToGoogle();
    }
    return saved;
  };

  const syncNixAgendaToGoogle = async () => {
    if (platform.os !== "android") {
      const error = "Google Agenda [stage=android.calendar code=ERR_UNSUPPORTED]: disponível apenas no Android.";
      nixGoogleCalendarError.set(error);
      return { synced: 0, failed: 0, skipped: nixAgendaEvents().length, lastError: error, events: nixAgendaEvents() };
    }
    if (nixGoogleCalendarBusy()) {
      return { synced: 0, failed: 0, skipped: 0, lastError: "", events: nixAgendaEvents() };
    }
    if (nixAndroidCalendarPermission() !== "granted") {
      await requestNixCalendarPermission();
      if (nixAndroidCalendarPermission() !== "granted") {
        const error = "Google Agenda [stage=android.calendar.permission code=ERR_PERMISSION_DENIED]: conceda acesso à agenda do Android para sincronizar.";
        nixGoogleCalendarError.set(error);
        return { synced: 0, failed: 0, skipped: nixAgendaEvents().length, lastError: error, events: nixAgendaEvents() };
      }
    }
    let config = nixGoogleCalendarConfig();
    if (!config.calendarId) {
      const loaded = await refreshNixGoogleCalendars({ autoSelect: true });
      const chosen = selectPreferredGoogleCalendar(loaded.filter((item) => item.isGoogle), googleSession()?.email);
      if (chosen) {
        await saveNixGoogleCalendarConfig({
          enabled: true,
          calendarId: chosen.id,
          calendarName: chosen.name,
          accountName: chosen.accountName,
        });
        config = nixGoogleCalendarConfig();
      }
    }
    if (!config.calendarId) {
      const error = "Google Agenda [stage=android.calendar.config code=ERR_NO_GOOGLE_CALENDAR]: selecione um calendário Google antes de sincronizar.";
      nixGoogleCalendarError.set(error);
      return { synced: 0, failed: 0, skipped: nixAgendaEvents().length, lastError: error, events: nixAgendaEvents() };
    }
    nixGoogleCalendarBusy.set(true);
    nixGoogleCalendarError.set("");
    nixGoogleCalendarStatus.set("");
    try {
      const report = await syncNixAgendaEventsToGoogle(
        nixAgenda,
        { calendarId: config.calendarId, locale: effectiveLocale() },
        googleCalendarBridge,
      );
      if (alive) {
        nixAgendaEvents.set(report.events);
        const summary = formatGoogleCalendarSyncSummary(report, effectiveLocale());
        nixGoogleCalendarStatus.set(summary);
        if (report.lastError) nixGoogleCalendarError.set(report.lastError);
        notify(summary);
      }
      return report;
    } finally {
      if (alive) nixGoogleCalendarBusy.set(false);
    }
  };

  const addNixAgendaEvent = async (day: string, title: string) => {
    const added = await nixAgenda.add(day, title);
    if (alive) nixAgendaEvents.set(added);
    const created = added.at(-1);
    const config = nixGoogleCalendarConfig();
    if (created && platform.os === "android" && config.enabled && config.calendarId) {
      try {
        const outcome = await syncNixAgendaEventToGoogle(
          nixAgenda,
          created,
          { calendarId: config.calendarId, locale: effectiveLocale() },
          googleCalendarBridge,
        );
        if (alive) {
          nixAgendaEvents.set(outcome.events);
          if (outcome.ok) {
            nixGoogleCalendarError.set("");
          } else if (outcome.error) {
            nixGoogleCalendarError.set(outcome.error);
          }
        }
        return {
          events: outcome.events,
          event: outcome.events.find((item) => item.id === created.id) ?? created,
          syncedToGoogle: outcome.ok,
          calendarName: config.calendarName || config.accountName,
          syncError: outcome.error ?? "",
        };
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        const marked = await nixAgenda.markGoogleSyncError(created.id, msg).catch(() => added);
        if (alive) {
          nixAgendaEvents.set(marked);
          nixGoogleCalendarError.set(msg);
        }
        return {
          events: marked,
          event: marked.find((item) => item.id === created.id) ?? created,
          syncedToGoogle: false,
          calendarName: config.calendarName || config.accountName,
          syncError: msg,
        };
      }
    }
    return {
      events: added,
      event: created,
      syncedToGoogle: false,
      calendarName: config.calendarName || config.accountName,
      syncError: "",
    };
  };

  const deleteNixAgendaEvent = async (id: number) => {
    const current = await nixAgenda.load();
    const existing = current.find((item) => item.id === id);
    if (existing?.googleEventId) {
      const res = await sendNativeCompanionCommand("deleteCalendarEvent", { eventId: existing.googleEventId });
      if (!res.ok) {
        const detail = res.error || "Google Agenda [stage=android.calendar.delete code=ERR_UNCONFIRMED]: exclusão não confirmada.";
        if (alive) nixGoogleCalendarError.set(detail);
        throw new Error(detail);
      }
    }
    const next = await nixAgenda.remove(id);
    if (alive) nixAgendaEvents.set(next);
    return next;
  };

  const googleHomeSupported = platform.os === "android" && release.googleHomeEnabled;
  const googleHomePhase = signal<NixGoogleHomePhase>("idle");
  const googleHomeDevices = signal<readonly NixGoogleHomeDevice[]>([]);
  const googleHomeBusy = signal(false);
  const googleHomeGranting = signal(false);
  const googleHomeControlBusyId = signal<string | null>(null);
  const googleHomeError = signal("");
  const googleHomeNotice = signal("");
  const googleHomeCommand = signal<NixGoogleHomeRequest | null>(null);
  let googleHomeCmdSeq = 0;
  let googleHomeCmdChain: Promise<unknown> = Promise.resolve();
  let googleHomeLastAutoEmail = "";
  let googleHomeInFlight: Promise<NixGoogleHomeResult> | null = null;
  const pendingGoogleHomeCmds = new Map<string, {
    resolve: (res: NixGoogleHomeResult) => void;
    timer: ReturnType<typeof setTimeout>;
  }>();

  const receiveGoogleHomeResult = (raw: NixGoogleHomeResult) => {
    if (!alive || !raw) return;
    const reqId = typeof raw.reqId === "string" ? raw.reqId : "";
    if (reqId && !pendingGoogleHomeCmds.has(reqId)) return;
    const normalized: NixGoogleHomeResult = raw.phase === "devices"
      ? {
          ...raw,
          devices: normalizeNixGoogleHomeDevices(raw.devices),
        }
      : raw;
    if (normalized.phase === "devices") {
      googleHomePhase.set("devices");
      googleHomeDevices.set(normalized.devices);
      googleHomeError.set("");
    } else if (normalized.phase === "permission") {
      googleHomePhase.set("permission");
      googleHomeDevices.set([]);
      googleHomeError.set("");
    } else if (normalized.phase === "unsupported") {
      googleHomePhase.set("unsupported");
      googleHomeDevices.set([]);
      googleHomeError.set("");
    } else if (normalized.phase === "error") {
      googleHomePhase.set("error");
      googleHomeError.set(normalized.error || "Google Home [stage=home code=ERR_UNKNOWN]: falha inesperada.");
    }
    const key = reqId || pendingGoogleHomeCmds.keys().next().value;
    if (key) {
      const entry = pendingGoogleHomeCmds.get(key);
      if (entry) {
        clearTimeout(entry.timer);
        pendingGoogleHomeCmds.delete(key);
        entry.resolve(normalized);
      }
    }
  };

  const sendGoogleHomeCommand = (
    action: "list" | "grant" | "control",
    extra: { readonly deviceId?: string; readonly turnOn?: boolean } = {},
  ): Promise<NixGoogleHomeResult> => {
    if (!googleHomeSupported) {
      return Promise.resolve({
        phase: "error",
        error: "Google Home [stage=home code=ERR_UNSUPPORTED]: esta compilação não inclui o SDK do Google Home.",
      });
    }
    const email = googleSession()?.email?.trim() ?? "";
    if (!email) {
      return Promise.resolve({
        phase: "error",
        error: "Google Home [stage=home.auth code=ERR_NO_ACCOUNT]: entre com uma conta Google antes de vincular o Google Home.",
      });
    }
    const run = async (): Promise<NixGoogleHomeResult> => {
      if (!alive) return { phase: "error", error: "Aplicativo encerrado." };
      const reqId = `gh_${++googleHomeCmdSeq}_${Date.now()}`;
      const timeoutMs = action === "grant" ? 90_000 : 25_000;
      return await new Promise<NixGoogleHomeResult>((resolve) => {
        const timer = setTimeout(() => {
          pendingGoogleHomeCmds.delete(reqId);
          const err: NixGoogleHomeResult = {
            phase: "error",
            reqId,
            error: `Google Home [stage=home.${action} code=ERR_TIMEOUT]: tempo esgotado ao comunicar com o Google Home.`,
          };
          if (alive) {
            googleHomePhase.set("error");
            googleHomeError.set(err.error);
          }
          resolve(err);
        }, timeoutMs);
        pendingGoogleHomeCmds.set(reqId, { resolve, timer });
        googleHomeCommand.set({
          reqId,
          email,
          grant: action === "grant",
          action,
          ...(extra.deviceId ? { deviceId: extra.deviceId } : {}),
          ...(extra.turnOn !== undefined ? { turnOn: extra.turnOn } : {}),
        });
      });
    };
    const next = googleHomeCmdChain.then(run, run);
    googleHomeCmdChain = next.then(() => {}, () => {});
    return next;
  };

  const refreshGoogleHome = async (grant = false): Promise<NixGoogleHomeResult> => {
    if (googleHomeInFlight) {
      return googleHomeInFlight;
    }
    googleHomeBusy.set(true);
    googleHomeGranting.set(grant);
    googleHomeError.set("");
    googleHomeNotice.set("");
    const task = sendGoogleHomeCommand(grant ? "grant" : "list").finally(() => {
      if (googleHomeInFlight === task) googleHomeInFlight = null;
      if (alive) {
        googleHomeBusy.set(false);
        googleHomeGranting.set(false);
      }
    });
    googleHomeInFlight = task;
    return task;
  };

  const controlGoogleHomeDevice = async (deviceId: string, turnOn: boolean) => {
    if (!deviceId.trim()) {
      return {
        ok: false,
        verified: false,
        error: "Google Home [stage=home.control code=ERR_INVALID_ID]: dispositivo inválido.",
      };
    }
    googleHomeControlBusyId.set(deviceId);
    googleHomeError.set("");
    googleHomeNotice.set("");
    try {
      const result = await sendGoogleHomeCommand("control", { deviceId, turnOn });
      if (result.phase === "devices") {
        const device = result.devices.find((item) => item.id === deviceId);
        const observed = result.isOn ?? device?.isOn;
        const confirmed = result.verified === true && observed === turnOn;
        if (!confirmed) {
          const desired = turnOn ? "ligado" : "desligado";
          const detail = `Google Home [stage=home.control.verify code=ERR_UNCONFIRMED]: comando enviado para ${device?.name ?? deviceId}, mas o dispositivo ainda não confirmou o estado ${desired}.`;
          if (alive) googleHomeError.set(detail);
          return {
            ok: false,
            verified: false,
            isOn: observed,
            device,
            error: detail,
          };
        }
        if (alive) {
          googleHomeNotice.set(`${device?.name ?? "Dispositivo"} ${turnOn ? "ligado" : "desligado"} (confirmado pelo dispositivo).`);
        }
        return {
          ok: true,
          verified: true,
          isOn: observed,
          device,
          error: "",
        };
      }
      const errDetail = result.phase === "error"
        ? result.error
        : "Google Home [stage=home.control code=ERR_PERMISSION]: autorize o acesso à casa no Google Home.";
      if (alive) googleHomeError.set(errDetail);
      return {
        ok: false,
        verified: false,
        error: errDetail,
      };
    } finally {
      if (alive && googleHomeControlBusyId() === deviceId) {
        googleHomeControlBusyId.set(null);
      }
    }
  };

  // Mantém o estado do Google Home sincronizado com a conta Google ativa
  effect(() => {
    const email = googleSession()?.email?.trim() ?? "";
    if (!email) {
      googleHomeLastAutoEmail = "";
      googleHomePhase.set("idle");
      googleHomeDevices.set([]);
      googleHomeError.set("");
      googleHomeNotice.set("");
      return;
    }
    if (googleHomeSupported && ready() && googleHomeLastAutoEmail !== email) {
      googleHomeLastAutoEmail = email;
      void refreshGoogleHome(false);
    }
  });

  const receiveNixSystemStatus = (status: { postPermission?: string; listenerGranted?: boolean; calendarPermission?: string }) => {
    if (!alive || !status) return;
    if (!companionAttached) {
      companionAttached = true;
      resolveCompanionReady?.();
      resolveCompanionReady = undefined;
    }
    if (status.postPermission === "granted" || status.postPermission === "denied" || status.postPermission === "undetermined") {
      nixAndroidNotificationPermission.set(status.postPermission);
    }
    if (typeof status.listenerGranted === "boolean") {
      nixAndroidNotificationAccess.set(status.listenerGranted);
    }
    if (status.calendarPermission === "granted" || status.calendarPermission === "denied" || status.calendarPermission === "undetermined") {
      const prev = nixAndroidCalendarPermission();
      nixAndroidCalendarPermission.set(status.calendarPermission);
      if (status.calendarPermission === "granted" && (!googleCalendarsAutoLoaded || prev !== "granted")) {
        void refreshNixGoogleCalendars({ autoSelect: !nixGoogleCalendarConfig().calendarId, silent: true });
      }
    }
    resyncPendingAndroidReminders();
  };

  const receiveNixNotification = (raw: NixIncomingNotification) => {
    if (!alive || !ready() || !nixNotificationReadEnabled()) return;
    const summary = notificationFilter.accept(raw, Date.now(), effectiveLocale());
    if (!summary) return;
    nixLastNotification.set(summary.display);
    if (lifecycle() !== "active" || welcomeVisible() || nixMotionResting()) return;
    const phase = voicePhase();
    const voiceLive = ["connecting", "listening", "speaking"].includes(phase);
    if (!voiceLive) {
      notify(summary.display, 5_000);
    }
    const faceFree = activeSpace() === "face" && !busy() && !activeStage() && !nixAgendaOpen() && !voiceLive;
    if (faceFree) {
      if (!reduceMotion() && nixScene()?.kind !== "photo") {
        playNixScene("curious_tilt", false);
      }
      // Só fala via TTS offline quando phase === "idle" (nunca em "standby", evitando eco no KWS)
      const willSpeak = nixNotificationSpeakEnabled() && platform.os === "android" && phase === "idle";
      if (willSpeak) {
        void sendNativeCompanionCommand("speakLocal", { text: summary.spoken, locale: effectiveLocale() }, false);
      } else {
        playLocalSound("curious_chirp", "camera");
      }
    }
  };

  cleanup(() => {
    activeWeatherAbort?.abort();
    resolveCompanionReady?.();
    resolveCompanionReady = undefined;
    for (const [, entry] of pendingCompanionCmds) {
      clearTimeout(entry.timer);
      entry.resolve({ ok: false, status: "disposed", error: "Aplicativo encerrado.", data: "" });
    }
    pendingCompanionCmds.clear();
    for (const [, entry] of pendingGoogleHomeCmds) {
      clearTimeout(entry.timer);
      entry.resolve({ phase: "error", error: "Aplicativo encerrado." });
    }
    pendingGoogleHomeCmds.clear();
  });

  // Atualização periódica de clima enquanto o app está ativo (não re-inscreve em nixWeather)
  effect(() => {
    if (!ready() || lifecycle() !== "active" || !nixWeatherEnabled()) return;
    const city = nixWeatherCity().trim();
    if (!city) return;
    const initial = setTimeout(() => {
      if (!alive || lifecycle() !== "active" || !nixWeatherEnabled()) return;
      if (!isNixWeatherFresh(nixWeather(), Date.now(), NIX_WEATHER_CACHE_TTL_MS) || !weatherMatchesCity(nixWeather(), city)) {
        void refreshNixWeather(city).catch(() => {});
      }
    }, 0);
    const timer = setInterval(() => {
      if (alive && lifecycle() === "active" && nixWeatherEnabled() && nixWeatherCity().trim()) {
        void refreshNixWeather(nixWeatherCity().trim()).catch(() => {});
      }
    }, NIX_WEATHER_CACHE_TTL_MS);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  });

  // Disparo in-app de lembretes vencidos sem reentrada reativa (complementa a notificação nativa Android)
  effect(() => {
    if (!ready() || lifecycle() !== "active") return;
    const checkDue = () => {
      const now = Date.now();
      const due = duePendingReminders(nixReminderItems(), now);
      if (due.length === 0) return;
      for (const item of due) {
        if (deliveringReminderIds.has(item.id)) continue;
        deliveringReminderIds.add(item.id);
        const stale = now - item.dueAt > 2 * 60_000;
        void nixReminders.markDelivered(item.id).then(({ changed, items: updated }) => {
          if (!alive) return;
          nixReminderItems.set(updated);
          if (!changed || stale) return;
          const banner = formatNixReminderBanner(item.title, effectiveLocale());
          notify(banner, 6_000);
          const phase = voicePhase();
          const voiceLive = ["connecting", "listening", "speaking"].includes(phase);
          if (!voiceLive && activeSpace() === "face" && !nixMotionResting()) {
            if (!reduceMotion() && nixScene()?.kind !== "photo") {
              playNixScene("eureka", false);
            }
            // Evita eco de TTS no microfone do KWS em standby e evita sobrepor chime + fala
            if (platform.os === "android" && phase === "idle") {
              void sendNativeCompanionCommand("speakLocal", { text: banner, locale: effectiveLocale() }, false);
            } else {
              playLocalSound("full_chime", "battery");
            }
          }
        }).catch(() => {}).finally(() => {
          deliveringReminderIds.delete(item.id);
        });
      }
    };
    const initial = setTimeout(checkDue, 250);
    const timer = setInterval(checkDue, 5_000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  });

  void (async () => {
    try {
      const [
        savedLanguage, savedAppearance, savedWakeGuide, savedTaskApprovalMode,
        savedMotion, savedContinuousVision, savedEyeColor, savedVoiceTextReplies,
        savedWelcome, savedLook, savedWeatherCity, savedWeatherEnabled, savedWeatherCache,
        savedNotifyRead, savedNotifySpeak, savedReminders, savedGoogleCalendarConfig, savedAgendaEvents,
      ] =
        await Promise.all([
          Storage.getItem(LANGUAGE_PREFERENCE_KEY),
          Storage.getItem(APPEARANCE_PREFERENCE_KEY),
          Storage.getItem(WAKE_GUIDE_DISMISSED_KEY),
          Storage.getItem(TASK_APPROVAL_MODE_KEY),
          Storage.getItem(NIX_MOTION_KEY),
          Storage.getItem(NIX_CONTINUOUS_VISION_KEY),
          Storage.getItem(NIX_EYE_COLOR_KEY),
          Storage.getItem(NIX_VOICE_TEXT_REPLIES_KEY),
          Storage.getItem(NIX_WELCOME_KEY),
          Storage.getItem(NIX_LOOK_KEY),
          Storage.getItem(NIX_WEATHER_CITY_KEY),
          Storage.getItem(NIX_WEATHER_ENABLED_KEY),
          Storage.getItem(NIX_WEATHER_CACHE_KEY),
          Storage.getItem(NIX_NOTIFY_READ_KEY),
          Storage.getItem(NIX_NOTIFY_SPEAK_KEY),
          nixReminders.load().catch(() => [] as readonly NixReminder[]),
          Storage.getItem(NIX_GOOGLE_CALENDAR_CONFIG_KEY),
          nixAgenda.load().catch(() => [] as readonly NixAgendaEvent[]),
        ]);
      if (!alive) return;
      welcomeComplete.set(savedWelcome === "true");
      try { nixLook.set(nixLookFrom(savedLook ? JSON.parse(savedLook) : undefined)); } catch { nixLook.set(nixLookFrom()); }
      nixMotionEnabled.set(savedMotion !== "false");
      if (!continuousVisionTouched) nixContinuousVision.set(savedContinuousVision === "true");
      if (!weatherCityTouched && typeof savedWeatherCity === "string" && savedWeatherCity.trim()) {
        nixWeatherCity.set(savedWeatherCity.trim());
      }
      if (!weatherEnabledTouched) nixWeatherEnabled.set(savedWeatherEnabled !== "false");
      const cachedWeather = parseNixWeatherCache(savedWeatherCache);
      if (cachedWeather && !nixWeather() && weatherMatchesCity(cachedWeather, nixWeatherCity())) {
        nixWeather.set(cachedWeather);
      }
      if (!notifyReadTouched) nixNotificationReadEnabled.set(savedNotifyRead === "true");
      if (!notifySpeakTouched) nixNotificationSpeakEnabled.set(savedNotifySpeak === "true");
      if (!googleCalendarConfigTouched) {
        nixGoogleCalendarConfig.set(parseNixGoogleCalendarConfig(savedGoogleCalendarConfig));
      }
      nixAgendaEvents.set(savedAgendaEvents);
      nixReminderItems.set(savedReminders);
      resyncPendingAndroidReminders();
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
        setColorScheme(platform.os === "android" ? "dark" : savedAppearance);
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
          const restored: FirebaseSession = {
            uid: saved.uid,
            name: saved.name || "Google",
            email: saved.email,
            photoUrl: googlePhotoUrl(saved.photoUrl),
            refreshToken: saved.refreshToken,
            idToken: "",
            expiresAt: 0,
          };
          googleSession.set(restored);
          const cfg = firebase;
          void refreshGoogleSession(cfg, restored)
            .then((refreshed) => {
              if (!alive || googleSession()?.uid !== restored.uid) return;
              if (refreshed !== restored) setGoogleSession(refreshed);
            })
            .catch((err) => {
              if (!alive || googleSession()?.uid !== restored.uid) return;
              const msg = err instanceof Error ? err.message : String(err);
              if (isSessionExpiredOrRevokedError(msg)) {
                setGoogleSession(null);
                googleSessionExpired.set(true);
              }
            });
        }
        restoreLocalProfile(vault, googleSession()?.uid);
      } catch { nixProfile.set({}); }
      readGeminiKey = () => {
        try {
          const credential = JSON.parse(vault.get("model") || "{}").credentials?.google;
          return credential?.type === "api_key" && typeof credential.key === "string" ? credential.key : "";
        } catch { return ""; }
      };
      if (platform.os === "android") void Storage.getItem(AMBER_PERSONALITY_KEY).then((saved) => {
        if (alive && !amberPersonalityEdited && saved && Object.hasOwn(nixPersonalities, saved))
          amberPersonality.set(saved as NixPersonality);
      }).catch(fail);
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
          const amber = platform.os === "android" && smartDisplayConfig().activeCharacter === "amber";
          const context = [amber
            ? "Você é Amber. " + nixPersonalities[amberPersonality()].instruction
            : "Você é Nix. " + nixPersonalities[nixPersonality()].instruction];
          const profileContext = nixProfileContext(nixProfile());
          if (voiceProviderId() === "google" && nixProfileUseInGemini() && profileContext) context.push(profileContext);
          if (voiceProviderId() === "google") {
            context.push("Use nix_express_eyes ocasionalmente para expressar atenção, pensamento, descoberta ou alegria quando surgir no diálogo. Em seguida, responda normalmente.");
          }
          if (voiceProviderId() === "google" || Boolean(readGeminiKey?.())) {
            context.push("Use nix_look_camera quando a pessoa perguntar o que você está vendo ou pedir para ler algo na câmera.");
          }
          const currentWeather = nixWeather();
          if (currentWeather && nixWeatherEnabled()) {
            context.push(`Clima atual disponível: ${formatNixWeatherVoiceSummary(currentWeather, effectiveLocale())}`);
          }
          context.push("Use nix_get_weather quando a pessoa perguntar sobre o clima ou previsão do tempo em alguma cidade.");
          context.push("Use nix_schedule_reminder para criar lembretes com notificação e nix_list_reminders para consultar lembretes pendentes.");
          const calCfg = nixGoogleCalendarConfig();
          if (calCfg.enabled && calCfg.calendarId) {
            context.push(`Google Agenda vinculado (${calCfg.calendarName || calCfg.accountName}). Eventos marcados via nix_schedule_agenda_event são sincronizados com o Google Agenda; só confirme sincronização se syncedToGoogle for true.`);
          }
          context.push("Use nix_schedule_agenda_event para marcar eventos em uma data (YYYY-MM-DD) na agenda do NIX e nix_list_agenda_events para consultar próximos compromissos.");
          if (googleHomePhase() === "devices") {
            context.push(`${formatNixGoogleHomeSummary(googleHomeDevices(), effectiveLocale())}. Use nix_google_home_list e nix_google_home_control para consultar ou ligar/desligar dispositivos do Google Home, confirmando apenas após retorno ok=true.`);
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
          {
            name: "nix_get_weather",
            description: "Consulta o clima atual e máxima/mínima do dia. Use city se a pessoa informar outra cidade, ou omita para usar a cidade configurada no NIX.",
            parametersJsonSchema: {
              type: "object",
              properties: {
                city: { type: "string" },
              },
              additionalProperties: false,
            },
            execute: async ({ city }: Record<string, unknown>, context?: { signal?: AbortSignal }) => {
              const snapshot = await refreshNixWeather(typeof city === "string" && city.trim() ? city : undefined, {
                signal: context?.signal,
              });
              const presentation = describeWmoWeather(snapshot.weatherCode, snapshot.isDay, effectiveLocale());
              return {
                city: snapshot.city,
                temperatureC: Math.round(snapshot.temperatureC),
                apparentC: Math.round(snapshot.apparentC),
                condition: presentation.label,
                highC: snapshot.highC !== undefined ? Math.round(snapshot.highC) : undefined,
                lowC: snapshot.lowC !== undefined ? Math.round(snapshot.lowC) : undefined,
                precipitationChance: snapshot.precipitationChance,
                summary: formatNixWeatherVoiceSummary(snapshot, effectiveLocale()),
              };
            },
          },
          {
            name: "nix_schedule_reminder",
            description: "Agenda um lembrete com notificação no aparelho. Informe title e delay_minutes (em minutos a partir de agora) ou iso_time (data/hora ISO futura).",
            parametersJsonSchema: {
              type: "object",
              properties: {
                title: { type: "string" },
                delay_minutes: { type: "number" },
                iso_time: { type: "string" },
              },
              required: ["title"],
              additionalProperties: false,
            },
            execute: async ({ title, delay_minutes, iso_time }: Record<string, unknown>) => {
              const result = await scheduleNixReminder({
                title: typeof title === "string" ? title : "",
                delayMinutes: typeof delay_minutes === "number" ? delay_minutes : undefined,
                isoTime: typeof iso_time === "string" ? iso_time : undefined,
              });
              return {
                scheduled: true,
                id: result.reminder.id,
                title: result.reminder.title,
                dueAt: new Date(result.reminder.dueAt).toISOString(),
                clock: formatNixReminderClock(result.reminder.dueAt, effectiveLocale()),
                androidNotification: result.androidNotification,
                permission: result.permission,
              };
            },
          },
          {
            name: "nix_list_reminders",
            description: "Lista os lembretes pendentes salvos no NIX.",
            parametersJsonSchema: { type: "object", properties: {}, additionalProperties: false },
            execute: async () => {
              const items = await nixReminders.load();
              const pending = items.filter((item) => !item.delivered);
              return {
                count: pending.length,
                reminders: pending.map((item) => ({
                  id: item.id,
                  title: item.title,
                  clock: formatNixReminderClock(item.dueAt, effectiveLocale()),
                  dueAt: new Date(item.dueAt).toISOString(),
                })),
              };
            },
          },
          {
            name: "nix_schedule_agenda_event",
            description: "Marca um evento em uma data específica (day no formato YYYY-MM-DD) na agenda do NIX e sincroniza automaticamente com o Google Agenda se estiver vinculado.",
            parametersJsonSchema: {
              type: "object",
              properties: {
                day: { type: "string" },
                title: { type: "string" },
              },
              required: ["day", "title"],
              additionalProperties: false,
            },
            execute: async ({ day, title }: Record<string, unknown>) => {
              const targetDay = typeof day === "string" ? day.trim() : "";
              const targetTitle = typeof title === "string" ? title.trim() : "";
              if (!isNixDayKey(targetDay) || !targetTitle) {
                throw new Error("Agenda do NIX [stage=agenda.input code=ERR_INVALID_ARGS]: informe data YYYY-MM-DD válida e nome do evento.");
              }
              const result = await addNixAgendaEvent(targetDay, targetTitle);
              return {
                saved: true,
                day: targetDay,
                title: result.event?.title ?? targetTitle,
                syncedToGoogle: result.syncedToGoogle,
                calendarName: result.calendarName || undefined,
                syncError: result.syncError || undefined,
              };
            },
          },
          {
            name: "nix_list_agenda_events",
            description: "Lista os próximos eventos marcados na agenda do NIX e informa se estão sincronizados com o Google Agenda.",
            parametersJsonSchema: {
              type: "object",
              properties: {
                from_day: { type: "string" },
              },
              additionalProperties: false,
            },
            execute: async ({ from_day }: Record<string, unknown>) => {
              const startDay = typeof from_day === "string" && isNixDayKey(from_day.trim())
                ? from_day.trim()
                : nixDayKey(new Date());
              const upcoming = await nixAgenda.upcoming(startDay, 12);
              const cfg = nixGoogleCalendarConfig();
              return {
                fromDay: startDay,
                googleCalendarLinked: cfg.enabled && Boolean(cfg.calendarId),
                calendarName: cfg.calendarName || cfg.accountName || undefined,
                count: upcoming.length,
                events: upcoming.map((item) => ({
                  id: item.id,
                  day: item.day,
                  title: item.title,
                  syncedToGoogle: Boolean(item.googleEventId && (!cfg.calendarId || item.googleCalendarId === cfg.calendarId)),
                })),
              };
            },
          },
          ...(googleHomeSupported ? [
            {
              name: "nix_google_home_list",
              description: "Lista os dispositivos conectados na casa vinculada do Google Home.",
              parametersJsonSchema: { type: "object", properties: {}, additionalProperties: false },
              execute: async () => {
                const res = googleHomePhase() === "devices" && googleHomeDevices().length > 0
                  ? { phase: "devices" as const, devices: googleHomeDevices() }
                  : await refreshGoogleHome(false);
                if (res.phase !== "devices") {
                  return {
                    linked: false,
                    phase: res.phase,
                    error: res.phase === "error" ? res.error : undefined,
                  };
                }
                return {
                  linked: true,
                  count: res.devices.length,
                  devices: res.devices.map((item) => ({
                    id: item.id,
                    name: item.name,
                    room: item.room,
                    home: item.home,
                    kind: item.kind,
                    canToggle: item.canToggle,
                    isOn: item.isOn,
                  })),
                };
              },
            },
            {
              name: "nix_google_home_control",
              description: "Liga ou desliga um dispositivo compatível no Google Home pelo nome (ou device_id). Só informe sucesso se ok=true.",
              parametersJsonSchema: {
                type: "object",
                properties: {
                  device_id: { type: "string" },
                  name: { type: "string" },
                  room: { type: "string" },
                  turn_on: { type: "boolean" },
                },
                required: ["turn_on"],
                additionalProperties: false,
              },
              execute: async ({ device_id, name, room, turn_on }: Record<string, unknown>) => {
                if (typeof turn_on !== "boolean") {
                  throw new Error("Google Home [stage=home.control code=ERR_INVALID_ARGS]: informe turn_on (true ou false).");
                }
                if (googleHomePhase() !== "devices" && googleSession()?.email) {
                  await refreshGoogleHome(false);
                }
                const list = googleHomeDevices();
                let target = typeof device_id === "string" && device_id.trim()
                  ? list.find((item) => item.id === device_id.trim())
                  : undefined;
                if (!target && typeof name === "string" && name.trim()) {
                  const matched = matchNixGoogleHomeDevice(list, name, typeof room === "string" ? room : undefined);
                  if (matched.kind === "ambiguous") {
                    return {
                      ok: false,
                      needsSelection: true,
                      candidates: matched.candidates.map((item) => ({ id: item.id, name: item.name, room: item.room })),
                    };
                  }
                  if (matched.kind === "matched") target = matched.device;
                }
                if (!target) {
                  return {
                    ok: false,
                    error: "Google Home [stage=home.control code=ERR_NOT_FOUND]: dispositivo não encontrado na casa vinculada.",
                  };
                }
                return controlGoogleHomeDevice(target.id, turn_on);
              },
            },
          ] : []),
          ...(voiceProviderId() === "google" || Boolean(readGeminiKey?.()) ? [{
            name: "nix_look_camera",
            description: "Observa a câmera do telefone para identificar objetos, descrever a cena ou ler texto visível quando a pessoa pedir.",
            parametersJsonSchema: {
              type: "object",
              properties: {
                facing: { type: "string", enum: ["front", "back"] },
                mode: { type: "string", enum: ["describe", "read_text", "question"] },
                question: { type: "string" },
              },
              additionalProperties: false,
            },
            execute: async ({ facing, mode, question }: Record<string, unknown>, context?: { signal?: AbortSignal }) =>
              lookWithNixCamera({
                facing: facing === "back" ? "back" : "front",
                mode: mode === "read_text" || mode === "question" ? mode : "describe",
                question: typeof question === "string" ? question : undefined,
                signal: context?.signal,
              }),
          }] : []),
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
    stopNixCamera();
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
    googleSessionExpired,
    setGoogleSession,
    nixProfile,
    nixProfileUseInGemini,
    nixProfileSyncError,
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
    nixAgendaEvents,
    // A agenda Duo compartilha a persistência e a sincronização, sem abrir outra tela.
    async scheduleDuoEvent(day: string, title: string) {
      if (!ready() || nixAgendaSaving()) throw new Error("Agenda ocupada");
      nixAgendaSaving.set(true);
      try { return await addNixAgendaEvent(day, title); }
      finally { if (alive) nixAgendaSaving.set(false); }
    },
    async saveNixAgendaEvent(day: string, title: string) {
      if (!nixAgendaOpen() || nixAgendaSaving()) throw new Error("NIX agenda is not ready to save");
      nixAgendaSaving.set(true);
      try {
        const result = await addNixAgendaEvent(day, title);
        if (alive && nixAgendaOpen()) playNixScene("cheer");
        return result.events;
      } finally {
        if (alive) nixAgendaSaving.set(false);
      }
    },
    deleteNixAgendaEvent,
    nixAndroidCalendarPermission,
    nixGoogleCalendars,
    nixGoogleCalendarConfig,
    nixGoogleCalendarBusy,
    nixGoogleCalendarError,
    nixGoogleCalendarStatus,
    nixGoogleCalendarPendingCount,
    requestNixCalendarPermission,
    refreshNixGoogleCalendars,
    selectNixGoogleCalendar,
    setNixGoogleCalendarEnabled,
    syncNixAgendaToGoogle,
    async openNixGoogleCalendarApp() {
      nixGoogleCalendarError.set("");
      if (platform.os !== "android") {
        await openUrl("https://calendar.google.com/");
        return;
      }
      const res = await sendNativeCompanionCommand("openCalendarApp");
      if (!res.ok) {
        if (alive) nixGoogleCalendarError.set(res.error);
        await openUrl("https://calendar.google.com/").catch(() => {});
      }
    },
    googleHomeSupported: () => googleHomeSupported,
    googleHomePhase,
    googleHomeDevices,
    googleHomeBusy,
    googleHomeGranting,
    googleHomeControlBusyId,
    googleHomeError,
    googleHomeNotice,
    googleHomeCommand,
    receiveGoogleHomeResult,
    refreshGoogleHome,
    controlGoogleHomeDevice,
    nixInteractionAvailable,
    playNixInteraction(side?: -1 | 1) {
      if (!nixInteractionAvailable() || nixMotionResting()) return;
      if (touchReactions++ % 5 === 4) {
        const scene = tapScenes[tapSceneIndex++ % tapScenes.length];
        playNixScene(scene, side === -1);
        playLocalSound(scene === "wink" || scene === "cheer" || scene === "heart" ? "happy_pop" : "curious_chirp", "touch");
      } else {
        const performance = performEyes("touch");
        playNixScene("thinking", side === -1, performance);
        playLocalSound(selectNixSoundForGesture(performance.gesture), "touch");
      }
    },
    nixBattery,
    receiveNixBattery(sample: NixBatterySample) {
      if (!alive || !Number.isFinite(sample.level) || !Number.isFinite(sample.ms) || sample.ms < 0) return;
      nixBattery.set(sample);
      if (!ready() || lifecycle() !== "active" || welcomeVisible()) return;
      const reaction = batteryResponder.update(sample);
      if (!reaction) return;
      const canAnimateOnFace = activeSpace() === "face" &&
        !busy() && !activeStage() && !nixAgendaOpen() && !nixMotionResting() &&
        !["connecting", "listening", "speaking"].includes(voicePhase());
      if (canAnimateOnFace) {
        if (!reduceMotion() && nixScene()?.kind !== "photo") {
          playNixScene(reaction.scene, false);
        }
        playLocalSound(reaction.sound, "battery");
      }
      if (!nixMotionResting()) {
        notify(describeNixBatteryReaction(reaction.event, reaction.level, effectiveLocale()));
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
      if (movement.reaction && !reduceMotion() && nixScene()?.kind !== "photo") {
        playNixScene(movement.reaction, movement.gaze.x < 0);
        playLocalSound(selectNixSoundForMotion(movement.reaction), "motion");
      } else if (movement.continuousShake && !reduceMotion()) {
        const activeScene = nixScene();
        if (activeScene && (activeScene.kind === "dizzy" || activeScene.kind === "grumpy")) {
          // Estende a recuperação da mesma reação enquanto o celular continua balançando.
          if (sceneTimer) clearTimeout(sceneTimer);
          sceneTimer = setTimeout(() => nixScene.set(null), 1600);
        }
      }
    },
    resetNixMotion() {
      motion = new NixMotion();
      nixMotionGaze.set(centeredNixGaze);
      nixMotionResting.set(false);
      const current = nixScene();
      if (current && isMotionScene(current.kind)) clearNixScene();
    },
    nixPersonality,
    amberPersonality,
    nixCameraActive,
    nixCameraBusy,
    nixCameraError,
    nixCameraGaze,
    nixVisionSummary,
    nixContinuousVision,
    setNixContinuousVision(enabled: boolean) {
      continuousVisionTouched = true;
      nixContinuousVision.set(enabled);
      if (!enabled) {
        continuousVisionAbort?.abort();
        continuousVisionAbort = undefined;
      } else if (ready() && !readGeminiKey?.()) {
        notify(t("nixCameraNeedsGemini"));
      }
      return savePreference(NIX_CONTINUOUS_VISION_KEY, String(enabled));
    },
    nixJournal,
    nixWeatherCity,
    nixWeatherEnabled,
    nixWeather,
    nixWeatherBusy,
    nixWeatherError,
    nixFaceWeatherText,
    refreshNixWeather,
    setNixWeatherCity,
    setNixWeatherEnabled,
    nixReminderItems,
    nixReminderBusy,
    nixReminderError,
    scheduleNixReminder,
    removeNixReminder,
    nixNotificationReadEnabled,
    nixNotificationSpeakEnabled,
    nixLastNotification,
    nixNotificationError,
    nixAndroidNotificationPermission,
    nixAndroidNotificationAccess,
    nixSystemConfig,
    nixSystemCommand,
    effectiveLocale,
    receiveNixSystemStatus,
    receiveNixSystemCommandResult,
    receiveNixNotification,
    setNixNotificationReadEnabled(enabled: boolean) {
      notifyReadTouched = true;
      nixNotificationError.set("");
      nixNotificationReadEnabled.set(enabled);
      if (!enabled) {
        notificationFilter.reset();
      } else if (platform.os === "android" && !nixAndroidNotificationAccess()) {
        notify(t("nixNotifyAccessMissing"));
      }
      return savePreference(NIX_NOTIFY_READ_KEY, String(enabled));
    },
    setNixNotificationSpeakEnabled(enabled: boolean) {
      notifySpeakTouched = true;
      nixNotificationSpeakEnabled.set(enabled);
      return savePreference(NIX_NOTIFY_SPEAK_KEY, String(enabled));
    },
    async requestNixNotificationPermission() {
      nixReminderError.set("");
      const result = await sendNativeCompanionCommand("requestNotificationPermission", {});
      if (!result.ok && alive) {
        nixReminderError.set(result.error || "Permissão Android [stage=android.permission code=ERR_REQUEST]: não foi possível solicitar permissão.");
      }
      return result;
    },
    async openNixNotificationAccess() {
      nixNotificationError.set("");
      const result = await sendNativeCompanionCommand("openNotificationAccess", {});
      if (!result.ok && alive) {
        nixNotificationError.set(result.error || "Acesso a notificações [stage=android.settings code=ERR_OPEN_SETTINGS]: não foi possível abrir as configurações.");
      }
      return result;
    },
    takeNixPhoto,
    captureSingleNixCameraFrame,
    lookWithNixCamera,
    startNixCamera,
    stopNixCamera,
    setAmberPersonality(value: NixPersonality) {
      amberPersonalityEdited = true;
      amberPersonality.set(value);
      return savePreference(AMBER_PERSONALITY_KEY, value);
    },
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
      setColorScheme(platform.os === "android" ? "dark" : mode);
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
    selectVoiceProvider(providerId: string, autoStandby = true, modelId?: string) {
      if (!voice) {
        voiceProviderId.set(providerId);
        return;
      }
      const nextCfg = voice.selectProvider(providerId, autoStandby, modelId);
      voiceProviderId.set(nextCfg.providerId);
      voiceConfigured.set(nextCfg.hasKey);
      voiceConfiguredProviders.set(nextCfg.configuredProviders);
      voiceKeyHint.set(nextCfg.keyHint ?? "");
      voiceId.set(nextCfg.voiceId);
      voiceState.set(voice.snapshot());
    },
    setVoiceContextNote(note: string, syncActiveSession = true) {
      voice?.setContextNote(note, syncActiveSession);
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
    async sendLocal(complete: () => Promise<string>, cancel: (background: boolean) => void) {
      if (busy() || !ready()) return false;
      stopLocal = cancel;
      api.dismissWakeGuide();
      busy.set(true);
      shellOutput.set(undefined);
      message.set("");
      status.set("Nora está pensando no aparelho…");
      try {
        const answer = await complete();
        if (alive) {
          message.set(answer);
          status.set("@looi:runtimeStandingBy");
        }
        return true;
      } catch (error) {
        if (alive) fail(error);
        return false;
      } finally {
        stopLocal = undefined;
        if (alive) busy.set(false);
      }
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
