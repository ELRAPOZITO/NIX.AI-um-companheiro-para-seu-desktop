import { t } from "./i18n";
import { openUrl, computed, effect, host, Keyboard, keyboardFrame, lifecycle, mount, nativeComponent, platform, reduceMotion, safeArea, signal, Storage, Text, View, windowSize } from "nsh";
import { BackHandler } from "nsh/mobile";
import { createAppStore, nixChatBrands } from "./store";
import type { MotionSample } from "./nix-motion";
import type { NixBatterySample } from "./nix-battery-sound";
import type { NixIncomingNotification } from "./nix-notifications";
import type { NixGoogleHomeRequest, NixGoogleHomeResult } from "./nix-google-home";
import { nixOpeningDuration, sampleNixOpening } from "./nix-eye-style";
import { nixLookFrom } from "./nix-look";
import {
  attachedVisionImage,
  customTierOverrides,
  dispatchLocalAiControl,
  dispatchLocalAudioCommand,
  formatLocalModelBadge,
  intelligenceStorageReady,
  lastModelSwitchAtMs,
  localAiMetrics,
  localAiStatus,
  nixAudioNotice,
  nixAudioStatus,
  nixConversationMode,
  nixHearingConfig,
  nixLiveConfig,
  nixPrivacyControls,
  nixVoiceProfile,
  registerLocalAiControlSender,
  registerLocalAiDirectRunner,
  registerLocalAudioCommandSender,
  resolvedIntelligenceTier,
  routerNotice,
  selectedIntelligenceLevel,
  setNixPrivacyControls,
  setSelectedIntelligenceLevel,
  nixLiveSessionActive,
  sharedTelemetrySummary,
  updateLocalAiMetrics,
  updateLocalAiStatus,
  updateNixAudioStatus,
  visionCameraBusy,
  visionNotice,
  visionPendingSwitchReturnTier,
  type LocalAiEngineStatus,
} from "./nix-local-ai-state";
import {
  NixAudioEchoGuard,
  planMultimodalMemoryBudget,
  prepareSpeechSegment,
  shouldSpeakResponseInMode,
  StreamingSentenceBuffer,
  type NixAudioNativeStatus,
} from "./nix-hearing-voice";
import { buildCloudLiveContextNote } from "./nix-live-config";
import {
  checkOfflineTtsAvailability,
  decideNormalMicTap,
  deriveNormalMicPhase,
  detectInstalledVoicePacks,
  hasInstalledWhisperPack,
} from "./nix-normal-mic";
import { NixOrganicFaceEngine } from "./nix-organic-face-physics";
import { appendStreamChunk, sanitizeStreamDelta } from "./nix-compact-chat";
import { registerOrganicFaceDemoRunner, type NixFaceDemoCommand } from "./nix-face-demo-bridge";
import {
  analyzeSocialContext,
  applyPersonalityPreset,
  DEFAULT_NIX_PERSONALITY_CONFIG,
  mapLegacyMoodToProfile,
  resolvePersonalitySamplingParams,
  type SocialContextAnalysis,
} from "./nix-personality-engine";
import {
  CONTEXTUAL_EXPRESSION_CATALOG,
  inferResponseExpressionFromClause,
  NixExpressiveStreamFilter,
  stripExpressiveControlTags,
} from "./nix-contextual-expressions";
import {
  hydrateNixPersonalityRuntime,
  nixConversationalMemory,
  nixExpressionCoordinator,
  nixExpressionSettings,
  nixPersonalityConfig,
  registerContextualExpressionPreviewHandler,
} from "./nix-personality-runtime";
import {
  hydrateNixFeedbackRuntime,
  registerNativeFeedbackHelpers,
  setFeedbackScreenshotPreview,
} from "./nix-feedback-runtime";
import {
  planAgentToolCalls,
  runNixAgentTurn,
  type ConversationContextTurn,
} from "./nix-agent-orchestrator";
import {
  beginAgentTaskAbortController,
  cancelActiveAgentTask,
  endAgentTaskAbortController,
  hydrateNixAgentRuntime,
  nixInternetConfig,
  nixLiveActivityBanner,
  nixOperationalMode,
  nixPendingPermissionPrompt,
  nixPermissionManager,
  nixPermissionPolicy,
  nixToolRegistry,
  requestUserPermissionInteractive,
  respondToPermissionPrompt,
  updateAgentHardwareSnapshot,
} from "./nix-agent-runtime";
import { INTERNET_SEARCH_PROVIDERS } from "./nix-internet-engine";
import { NixPermissionPrompt } from "./ui/NixPermissionPrompt";
import {
  handleNativeDownloadProgress,
  nativeDownloadCommand,
  type NativeDownloadProgressEvent,
} from "./nix-model-download-bridge";
import { NixOnboardingWizard } from "./ui/NixOnboardingWizard";
import {
  NIX_ONBOARDING_STORAGE_KEY,
  registerOnboardingOpener,
  shouldShowOnboardingWizard,
} from "./nix-onboarding";
import type { NativeHardwareTelemetrySnapshot } from "./ui/NixDiagnosticsView";
import {
  buildVisionSystemAddendum,
  planVisionExecution,
  type NixCameraFacing,
} from "./nix-local-vision";
import {
  buildUniversalNixSystemPrompt,
  classifyModelTier,
  reconstructConversationContext,
  resolveModelForTier,
  routeIntelligenceRequest,
  TIER_BUDGETS,
  type NixResolvedTier,
} from "./nix-intelligence-router";
import type { ComputeBackendId } from "./nix-ai-engine";
import { ActionButton, Panel, TextField } from "./ui/Controls";
import { ManagementShell } from "./ui/ManagementShell";
import { settingsAvailableWidth, settingsWorkspaceWidth } from "./ui/SettingsSpaceView";
import { RetainedPage } from "./ui/RetainedPage";
import { nixPersonalities } from "./nix-interactions";
import { duoUpdates } from "./ui/NixUpdateSettings";
import { MorphableStage, DuoPluginSurface } from "./ui/stage/MorphableStage";
import { NixChatView, type NixChatTurn } from "./ui/NixChatView";
import { NixSketchView, SketchPad } from "./ui/NixSketchView";
import { NixWelcomeView } from "./ui/NixWelcomeView";
import { NixDockModeView } from "./ui/NixDockModeView";
import { sanitizeBackgroundStyle } from "./nix-theme-tokens";
import {
  hydrateNixThemePrefs,
  nixAnimatedBgStyle,
  nixPureBlackOled,
  setNixAnimatedBgStyle,
  setNixPureBlackOled,
} from "./nix-theme-runtime";
import { createAmberExpressionPlayer, type AmberExpressionId } from "./amber-face-engine";
import { classifyMicroReaction } from "./nix-micro-ai";
import { routeFastPathIntent, type FastPathMatchedResult } from "./nix-fast-path";
import {
  VoicePackLipSyncDriver,
  type LipSyncFaceTarget,
  type StitchedPlaybackPlan,
  type VoicePackCharacter,
} from "./nix-voicepack-manager";
import {
  buildSherpaKeywordsText,
  isNightModeWindow,
  selectNextAgendaEvent,
  shouldRunContinuousWakeWord,
} from "./nix-smart-display";
import {
  buildSatelliteChatPayload,
  resolveSatelliteChatUrl,
  type DiscoveredLanHost,
  type SatelliteChatMessage,
} from "./nix-satellite-provider";
import {
  activeTimerSnapshots,
  deviceActionCommand,
  discoveredSatelliteHosts,
  dispatchDeviceAction,
  dispatchLanSatelliteCommand,
  dispatchVoicePackCommand,
  dispatchWakeControllerCommand,
  dockModeActive,
  hydrateAlexaRuntime,
  lanSatelliteCommand,
  localWebhookRules,
  nixTimerManager,
  nixVoicePackManager,
  refreshTimerSnapshots,
  satelliteConfig,
  satellitePingStatus,
  setActiveCharacter,
  smartDisplayConfig,
  voicePackCommand,
  voicePackLoadedSummary,
  wakeControllerCommand,
  wakeServiceStatus,
} from "./nix-alexa-runtime";

const MotionSensor = nativeComponent<Record<never, never>, { sample: MotionSample }>(
  "nix.MotionSensor", { props: [], events: ["sample"] },
);
const NativeModelDownloader = nativeComponent<
  { command: string },
  { progress: NativeDownloadProgressEvent }
>("nix.ModelDownloader", { props: ["command"], events: ["progress"] });
const BatteryMonitor = nativeComponent<Record<never, never>, { change: NixBatterySample }>(
  "nix.BatteryMonitor", { props: [], events: ["change"] },
);
const LiveHardwareTelemetry = nativeComponent<
  { intervalMs: number; refresh: number },
  { snapshot: NativeHardwareTelemetrySnapshot }
>("nix.HardwareTelemetry", { props: ["intervalMs", "refresh"], events: ["snapshot"] });
const DisplayMode = nativeComponent<{ immersive: boolean; brightness?: number; pureBlack?: boolean }, Record<never, never>>(
  "nix.DisplayMode",
  { props: ["immersive", "brightness", "pureBlack"], events: [] },
);
const DeviceActions = nativeComponent<
  { command: string },
  { result: { reqId?: string; ok?: boolean; message?: string; data?: string } }
>("nix.DeviceActions", { props: ["command"], events: ["result"] });
const VoicePackPlayer = nativeComponent<
  { command: string },
  {
    manifest: { character?: string; manifestJson?: string };
    progress: { playbackId?: string; active?: boolean; kind?: string; positionMs?: number; durationMs?: number; expression?: string };
  }
>("nix.VoicePackPlayer", { props: ["command"], events: ["manifest", "progress"] });
const WakeWordController = nativeComponent<
  { command: string },
  {
    status: { running?: boolean; listening?: boolean; micPermissionGranted?: boolean; reason?: string };
    wake: { keyword?: string; character?: string; timestampMs?: number };
    dock: { dockMode?: boolean };
  }
>("nix.WakeWordController", { props: ["command"], events: ["status", "wake", "dock"] });
const LanSatellite = nativeComponent<
  { command: string },
  {
    discovered: DiscoveredLanHost;
    ping: { reqId?: string; ok?: boolean; latencyMs?: number; message?: string };
    token: { reqId?: string; delta?: string };
    result: { reqId?: string; ok?: boolean; text?: string; model?: string; error?: string };
  }
>("nix.LanSatellite", { props: ["command"], events: ["discovered", "ping", "token", "result"] });
const SystemCompanion = nativeComponent<
  { config: string; command: string },
  {
    status: { postPermission?: string; listenerGranted?: boolean; calendarPermission?: string };
    commandResult: { reqId?: string; ok?: boolean; status?: string; error?: string; data?: string };
    notification: NixIncomingNotification;
  }
>(
  "nix.SystemCompanion",
  { props: ["config", "command"], events: ["status", "commandResult", "notification"] },
);
const GoogleHomeBridge = nativeComponent<
  { request: NixGoogleHomeRequest | null },
  { result: NixGoogleHomeResult }
>(
  "nix.GoogleHome",
  { props: ["request"], events: ["result"] },
);
const Duo = nativeComponent<{ packet: string; photo: string; shown: boolean; nixTone: string; amberTone: string }, { command: { data: string } }>(
  "nix.Duo", { props: ["packet","photo","shown","nixTone","amberTone"], events: ["command"] },
);
const WelcomeSpeech = nativeComponent<{ caption: string }, { installation: { fresh: boolean } }>(
  "nix.WelcomeSpeech", { props: ["caption"], events: ["installation"] },
);
const Nora = nativeComponent<
  { request: string },
  {
    available: {
      enabled: boolean;
      residentSupported?: boolean;
      activeModel?: string | null;
      preferredBackend?: LocalAiEngineStatus["preferredBackend"];
      availableModels?: string[];
    };
    status: Partial<LocalAiEngineStatus>;
    result: {
      id: number;
      answer?: string;
      error?: string;
      model?: string;
      backend?: ComputeBackendId;
      backendLabel?: string;
      resident?: boolean;
      tokensPerSecond?: number;
      ttftMs?: number;
      latencyMs?: number;
      swapMs?: number;
      contextUsed?: number;
      contextLimit?: number;
      fallbackReason?: string | null;
    };
    visionImage: {
      purpose?: string;
      dataUrl?: string;
      label?: string;
      error?: string;
    };
    token: {
      id: number;
      delta: string;
    };
  }
>("nix.Nora", { props: ["request"], events: ["available", "status", "result", "visionImage", "token"] });
const AudioPipeline = nativeComponent<
  { command: string },
  {
    status: Partial<NixAudioNativeStatus>;
    audioLevel: { level: number; phase: string };
    vad: { kind: string; vadProbability: number; rms: number; aecActive: boolean; timestampMs: number };
    wakeWord: { keyword: string; timestampMs: number };
    transcript: { text: string; engine: string; latencyMs: number; timestampMs: number };
    tts: { kind: string; utteranceId: string; timestampMs: number };
  }
>("nix.AudioPipeline", { props: ["command"], events: ["status", "audioLevel", "vad", "wakeWord", "transcript", "tts"] });

function App() {
  const missingCutout = signal({ left: 0, right: 0 });
  const landscape = signal(windowSize().width > windowSize().height);
  let previousWidth = windowSize().width;
  effect(() => {
    const { width, height } = windowSize();
    if (!keyboardFrame().height) landscape.set(width > height);
    else if (width !== previousWidth) landscape.set(width > previousWidth);
    previousWidth = width;
  });
  const store = createAppStore(() => settingsWorkspaceWidth(settingsAvailableWidth(safeArea(), missingCutout()), landscape()));
  const welcomeCaption = signal("");
  const openingDone = signal(platform.os === "android");
  const openingTime = signal(0);
  const opening = computed(() => openingDone() || reduceMotion() ? undefined : sampleNixOpening(openingTime()));
  let openingStarted = false;

  effect(() => {
    if (openingDone()) return;
    if (store.welcomeVisible()) {
      openingDone.set(true);
      return;
    }
    if (reduceMotion()) {
      openingDone.set(true);
      return;
    }
    if (!store.ready() || lifecycle() !== "active") return;
    if (openingStarted) {
      openingDone.set(true);
      return;
    }
    openingStarted = true;
    const began = Date.now();
    const timer = setInterval(() => {
      const elapsed = Date.now() - began;
      if (elapsed >= nixOpeningDuration) openingDone.set(true);
      else openingTime.set(elapsed);
    }, 16);
    return () => clearInterval(timer);
  });
  host.on<{ left: number; right: number }>("super-looi/display-cutout", (insets) => {
    if (missingCutout().left !== insets.left || missingCutout().right !== insets.right)
      missingCutout.set(insets);
  });
  const compose = signal(false),
    draft = signal("");
  const questionAnswers = signal<Record<string, string>>({});
  const responseOpen = signal(false);
  const sketchAvailable = signal(false);
  const sketchOpen = signal(false);
  const faceToolsOpen = signal(false);
  const useFaceTools = () => !store.activeStage() && !store.resumableStage();
  const closeAgenda = () => {
    if (store.nixAgendaSaving()) return;
    Keyboard.dismiss();
    store.closeNixAgenda();
  };
  effect(() => {
    if (!store.nixAgendaOpen()) return;
    faceToolsOpen.set(false);
    openingDone.set(true);
    compose.set(false);
    sketchOpen.set(false);
    responseOpen.set(false);
  });
  const faceVisible = () => store.activeSpace() === "face" && (platform.os === "android" || !store.welcomeVisible()) && !compose() && !sketchOpen();
  const turns = signal<NixChatTurn[]>([]);
  const recentAgentTurns: ConversationContextTurn[] = [];
  let nextTurnId = 0;
  const noraAvailable = signal(false);
  const noraRequest = signal("");
  const noraInferenceBusy = signal(false);
  const organicFaceEngine = new NixOrganicFaceEngine(store.nixLook().face);
  const amberFacePlayer = createAmberExpressionPlayer();
  const voicePackLipSyncDriver = new VoicePackLipSyncDriver();
  let lastDuoLipSyncEmitMs = 0;
  let lastDuoLipSyncActive = false;
  const voicePackFaceTarget: LipSyncFaceTarget = {
    setVoicePackLipSync(active, amp, expr, restore, fx) {
      amberFacePlayer.setTalkingLipSync(active, amp, {
        clipExpression: (expr ?? undefined) as AmberExpressionId | undefined,
        restoreOnEnd: restore,
        fx: fx ?? null,
      });
      organicFaceEngine.setExternalLipSync(active, amp, expr, fx ?? null);
      if (platform.os === "android" && duoReady() && !dockModeActive()) {
        const now = Date.now();
        if (active !== lastDuoLipSyncActive || now - lastDuoLipSyncEmitMs >= 40) {
          lastDuoLipSyncEmitMs = now;
          lastDuoLipSyncActive = active;
          replyDuo({
            type: "voiceFx",
            talking: active,
            level: Number(amp.toFixed(3)),
            expression: expr ?? undefined,
            restore: restore !== false,
            fx: fx ?? null,
          });
        }
      }
    },
  };
  let activeVoicePackPlaybackId: string | null = null;
  let activeVoicePackDurationMs = 1500;
  let activeVoicePackTimer: ReturnType<typeof setInterval> | null = null;
  let wakeTurnActive = false;
  let pendingCaptureAfterPlaybackId: string | null = null;
  let pendingCaptureFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingResumeAfterPlaybackId: string | null = null;
  let pendingResumeFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  const dockLastCaption = signal("");
  const managementMounted = signal(false);
  effect(() => {
    if (store.activeSpace() !== "face") managementMounted.set(true);
  });
  const latestBatteryState = signal<{ percent: number | null; charging: boolean }>({
    percent: null,
    charging: false,
  });
  const pendingSatelliteRequests = new Map<
    string,
    { resolve: (answer: string) => void; reject: (err: Error) => void }
  >();
  void hydrateAlexaRuntime();
  void hydrateNixThemePrefs();
  void hydrateNixAgentRuntime();
  void hydrateNixPersonalityRuntime();
  void hydrateNixFeedbackRuntime();
  registerNativeFeedbackHelpers({
    shareText: (title, text) => dispatchLocalAiControl({ action: "shareText", title, text }),
    pickScreenshot: () => dispatchLocalAiControl({ action: "pickFeedbackScreenshot" }),
  });
  const expressiveStreamFilter = new NixExpressiveStreamFilter();
  let activeTurnSocialContext: SocialContextAnalysis | null = null;
  let activeTurnModelTagSeen = false;
  let activeTurnClauseBuffer = "";
  let activeTurnIsVoice = false;
  registerContextualExpressionPreviewHandler((type) => {
    clearOrganicFaceDemo();
    const cmd = nixExpressionCoordinator.buildPreviewCommand(type);
    const label = CONTEXTUAL_EXPRESSION_CATALOG[type].labelPt;
    store.openSpace("face");
    organicFaceEngine.applyContextualExpression(cmd);
    showStageNotice(`Prévia expressiva: ${label}`);
  });
  const streamingReplyText = signal("");
  const demoSpeechRms = signal(0);
  const demoSpeechActive = signal(false);
  let activeOnlineTurnId: number | null = null;
  let demoTimers: ReturnType<typeof setTimeout>[] = [];
  let demoSpeechInterval: ReturnType<typeof setInterval> | null = null;
  let demoTurnSeq = 900_000;
  const clearOrganicFaceDemo = () => {
    for (const timer of demoTimers) clearTimeout(timer);
    demoTimers = [];
    if (demoSpeechInterval !== null) {
      clearInterval(demoSpeechInterval);
      demoSpeechInterval = null;
    }
    demoSpeechActive.set(false);
    demoSpeechRms.set(0);
  };
  effect(() => {
    organicFaceEngine.setConfig(store.nixLook().face);
  });
  effect(() => {
    const audio = nixAudioStatus();
    const voice = store.voiceState();
    const isSpeaking = audio.speaking || voice.phase === "speaking" || demoSpeechActive();
    const rms = isSpeaking ? Math.max(store.voiceAudioLevel(), audio.audioLevel, demoSpeechRms()) : 0;
    organicFaceEngine.setSpeakingAudio(isSpeaking, rms);

    // Sincroniza todas as atividades funcionais reais com o controlador de inatividade (prioridade > sono)
    const liveOnline =
      voice.phase === "connecting" ||
      voice.phase === "listening" ||
      voice.phase === "speaking";
    const liveLocal = nixLiveSessionActive();
    organicFaceEngine.setActivityFlags({
      listening: audio.listening || audio.micActive || voice.phase === "listening",
      recording: normalMicHolding() || audio.micActive,
      transcribing: audio.phase === "transcribing",
      processing: store.busy() || normalVoiceTurnBusy() || noraInferenceBusy(),
      speaking: isSpeaking,
      liveActive: liveOnline || liveLocal,
      analyzingMedia: visionCameraBusy(),
    });
  });
  effect(() => {
    if (activeOnlineTurnId === null) return;
    const msg = store.message();
    if (msg) {
      organicFaceEngine.onFirstPresentableChunk(activeOnlineTurnId, msg);
    }
  });
  registerOrganicFaceDemoRunner((command: NixFaceDemoCommand) => {
    clearOrganicFaceDemo();
    streamingReplyText.set("");
    const schedule = (ms: number, fn: () => void) => {
      demoTimers.push(setTimeout(fn, ms));
    };
    if (command === "rest") {
      organicFaceEngine.onRequestCancelled();
      showStageNotice("Demo: retorno suave ao repouso natural.");
      return;
    }
    if (command === "blink") {
      organicFaceEngine.onRequestCancelled();
      showStageNotice("Demo: piscada natural.");
      schedule(380, () => organicFaceEngine.triggerBlinkNow());
      schedule(1450, () => organicFaceEngine.triggerBlinkNow());
      return;
    }
    if (command === "glance") {
      organicFaceEngine.onRequestCancelled();
      showStageNotice("Demo: olhar ocasional retornando ao centro.");
      schedule(350, () => organicFaceEngine.triggerGlanceNow(1));
      schedule(2600, () => organicFaceEngine.triggerGlanceNow(-1));
      return;
    }
    if (command === "jiggle") {
      organicFaceEngine.onRequestCancelled();
      showStageNotice("Demo: física orgânica e chacoalhadinha.");
      schedule(320, () => {
        organicFaceEngine.triggerGlanceNow(1);
        organicFaceEngine.triggerTouchReaction(1);
      });
      schedule(1050, () => {
        organicFaceEngine.triggerGlanceNow(-1);
        organicFaceEngine.triggerTouchReaction(-1);
      });
      return;
    }
    if (command === "thinking") {
      const demoId = ++demoTurnSeq;
      showStageNotice("Demo: Thinking Mode 3.0 (linguinha + 3 pontinhos).");
      schedule(260, () => organicFaceEngine.onRequestSent(demoId));
      schedule(6500, () => organicFaceEngine.onRequestCancelled(demoId));
      return;
    }
    if (command === "discovery") {
      const demoId = ++demoTurnSeq;
      showStageNotice('Demo: expressão "Tive uma ideia!"');
      schedule(220, () => organicFaceEngine.onRequestSent(demoId));
      schedule(1050, () => organicFaceEngine.onFirstPresentableChunk(demoId, "Tive uma ideia!"));
      schedule(2000, () => organicFaceEngine.onResponseComplete(demoId));
      return;
    }
    if (command === "speech") {
      organicFaceEngine.onRequestCancelled();
      showStageNotice("Demo: boca sincronizada com fala (RMS simulado).");
      schedule(280, () => {
        demoSpeechActive.set(true);
        const started = Date.now();
        demoSpeechInterval = setInterval(() => {
          const t = (Date.now() - started) / 1000;
          if (t >= 4.2) {
            clearOrganicFaceDemo();
            return;
          }
          const env = Math.max(0.08, Math.min(0.88, 0.42 + 0.32 * Math.sin(t * 11.5) + 0.18 * Math.sin(t * 21.0)));
          demoSpeechRms.set(env);
        }, 32);
      });
      return;
    }
    if (command === "online_transition") {
      const demoId = ++demoTurnSeq;
      organicFaceEngine.onRequestCancelled();
      showStageNotice("Demo simulada: transição Online Awareness (azul-bebê → descoberta → cor original).");
      schedule(450, () => organicFaceEngine.setAgentState("internet_research", { turnId: demoId, internetActive: true }));
      schedule(3200, () => organicFaceEngine.setAgentState("discovery", { turnId: demoId, internetActive: false }));
      schedule(4100, () => organicFaceEngine.setAgentState("idle", { turnId: demoId, internetActive: false }));
      return;
    }
    if (
      command === "sleep_drowsy" ||
      command === "sleep_falling" ||
      command === "sleep_sleeping" ||
      command === "sleep_wakeup" ||
      command === "sleep_full"
    ) {
      // Prévia visual isolada: nunca interrompe atividades reais de IA, áudio ou ferramentas
      if (store.busy() || normalVoiceTurnBusy() || noraInferenceBusy()) {
        showStageNotice("Atividade em andamento — prévia de sono disponível em repouso.");
        return;
      }
      if (command === "sleep_drowsy") {
        organicFaceEngine.setSleepPreviewPhase("drowsy");
        showStageNotice("Prévia visual: NIX sonolento (piscadas lentas e tentativas de ficar acordado).");
        schedule(7200, () => organicFaceEngine.setSleepPreviewPhase(null));
        return;
      }
      if (command === "sleep_falling") {
        organicFaceEngine.setSleepPreviewPhase("falling_asleep");
        showStageNotice("Prévia visual: NIX adormecendo progressivamente.");
        schedule(5400, () => organicFaceEngine.setSleepPreviewPhase(null));
        return;
      }
      if (command === "sleep_sleeping") {
        organicFaceEngine.setSleepPreviewPhase("sleeping");
        showStageNotice("Prévia visual: NIX dormindo (respiração na pílula original + Zzz).");
        schedule(8500, () => organicFaceEngine.setSleepPreviewPhase(null));
        return;
      }
      if (command === "sleep_wakeup") {
        organicFaceEngine.setSleepPreviewPhase("sleeping");
        showStageNotice("Prévia visual: despertar orgânico suave.");
        schedule(900, () => organicFaceEngine.setSleepPreviewPhase("waking_up"));
        return;
      }
      // sleep_full: Acordado -> Sonolento -> Adormecendo -> Dormindo (respiração + Zzz) -> Despertar
      organicFaceEngine.setSleepPreviewPhase("awake");
      showStageNotice("Prévia completa (tempos acelerados): Acordado → Sonolento → Adormecendo → Dormindo → Despertar.");
      schedule(900, () => organicFaceEngine.setSleepPreviewPhase("drowsy"));
      schedule(4200, () => organicFaceEngine.setSleepPreviewPhase("falling_asleep"));
      schedule(8200, () => organicFaceEngine.setSleepPreviewPhase("sleeping"));
      schedule(14200, () => organicFaceEngine.setSleepPreviewPhase("waking_up"));
      return;
    }
    // full_sequence: Repouso -> Thinking 3.0 -> Descoberta -> Resposta progressiva simulada -> Repouso
    const demoId = ++demoTurnSeq;
    organicFaceEngine.onRequestCancelled();
    showStageNotice("Demo completa: Repouso → Thinking 3.0 → Descoberta → Streaming.");
    schedule(750, () => organicFaceEngine.onRequestSent(demoId));
    schedule(3600, () => {
      organicFaceEngine.onFirstPresentableChunk(demoId, "Pronto!");
    });
    const simWords = "Pronto! Essa é uma demonstração simulada do NIX Organic Face Physics, Thinking Mode 3.0 e resposta progressiva sem acionar a IA.".split(" ");
    let acc = "";
    simWords.forEach((word, idx) => {
      schedule(3850 + idx * 105, () => {
        acc = acc ? `${acc} ${word}` : word;
        streamingReplyText.set(acc);
      });
    });
    schedule(3850 + simWords.length * 105 + 450, () => {
      organicFaceEngine.onResponseComplete(demoId);
    });
    schedule(3850 + simWords.length * 105 + 2800, () => {
      streamingReplyText.set("");
    });
  });
  const onboardingOpen = signal(false);
  let onboardingChecked = false;
  registerOnboardingOpener(() => onboardingOpen.set(true));
  effect(() => {
    if (platform.os === "android" || onboardingChecked || !store.ready()) return;
    onboardingChecked = true;
    void Storage.getItem(NIX_ONBOARDING_STORAGE_KEY)
      .then((val) => {
        const shouldOpen = shouldShowOnboardingWizard({
          completedFlagStored: val === "1",
          hasInstalledModels: localAiStatus().availableModels.length > 0,
          hasExistingConversations: turns().length > 0,
          hasCustomLookNameOrPrefs: Boolean(store.nixLook().name || store.nixLook().showConversationBar),
        });
        if (shouldOpen) {
          onboardingOpen.set(true);
        } else if (val !== "1") {
          void Storage.setItem(NIX_ONBOARDING_STORAGE_KEY, "1").catch(() => {});
        }
      })
      .catch(() => {});
  });
  const completeOnboarding = () => {
    onboardingOpen.set(false);
    void Storage.setItem(NIX_ONBOARDING_STORAGE_KEY, "1").catch(() => {});
  };

  const audioCommand = signal("");
  const normalMicHolding = signal(false);
  const normalVoiceTurnBusy = signal(false);
  const speakNormalTurn = signal(false);
  const stageNotice = signal("");
  let stageNoticeTimer: ReturnType<typeof setTimeout> | undefined;
  const showStageNotice = (msg: string) => {
    stageNotice.set(msg);
    if (stageNoticeTimer !== undefined) clearTimeout(stageNoticeTimer);
    stageNoticeTimer = setTimeout(() => {
      if (stageNotice() === msg) stageNotice.set("");
    }, 4500);
  };
  const streamingSentenceBuffer = new StreamingSentenceBuffer();
  const audioEchoGuard = new NixAudioEchoGuard();
  registerLocalAudioCommandSender((payload) => {
    audioCommand.set(JSON.stringify(payload));
  });
  const shouldSpeakCurrentTurn = () =>
    speakNormalTurn() || shouldSpeakResponseInMode(nixConversationMode(), nixVoiceProfile());
  const speakNormalResponseText = (rawText: string) => {
    const audio = nixAudioStatus();
    const voicePacks = detectInstalledVoicePacks(audio.installedVoiceModels);
    const ttsCheck = checkOfflineTtsAvailability({
      preferredEngine: nixVoiceProfile().engine,
      piperInstalled: voicePacks.piperInstalled,
      kokoroInstalled: voicePacks.kokoroInstalled,
      ttsReady: audio.ttsReady,
    });
    if (!ttsCheck.available) {
      if (ttsCheck.missingNotice) {
        nixAudioNotice.set(ttsCheck.missingNotice);
        showStageNotice(ttsCheck.missingNotice);
      }
      return;
    }
    const prepared = prepareSpeechSegment(rawText);
    if (!prepared) return;
    audioEchoGuard.onTtsStarted(prepared.text, Date.now());
    dispatchLocalAudioCommand({
      action: "speak",
      text: prepared.text,
      pauseAfterMs: prepared.pauseAfterMs,
      queue: true,
    });
  };
  const handleInterruptOfflineSpeech = () => {
    streamingSentenceBuffer.reset();
    normalMicHolding.set(false);
    normalVoiceTurnBusy.set(false);
    speakNormalTurn.set(false);
    audioEchoGuard.onBargeInAcknowledged(Date.now());
    dispatchLocalAudioCommand({ action: "stopSpeaking" });
    cancelNora(false);
    nixAudioNotice.set("Fala interrompida (barge-in).");
  };
  const normalMicPhase = () =>
    deriveNormalMicPhase({
      pttHolding: normalMicHolding(),
      audioPhase: nixAudioStatus().phase,
      audioListening: nixAudioStatus().listening,
      audioSpeaking: nixAudioStatus().speaking,
      normalVoiceTurnBusy: normalVoiceTurnBusy(),
    });
  const handleNormalMicPress = () => {
    organicFaceEngine.recordUserInteraction("mic");
    const audio = nixAudioStatus();
    const decision = decideNormalMicTap({
      phase: normalMicPhase(),
      whisperInstalled: hasInstalledWhisperPack(audio.installedHearingModels),
      micAllowed: nixPrivacyControls().micAllowed,
      localEngineEnabled: noraAvailable(),
      hasActiveChatModel: Boolean(activeModel()),
    });
    if (decision.action === "interrupt_speech") {
      handleInterruptOfflineSpeech();
      showStageNotice(decision.notice);
      return;
    }
    if (decision.action === "finish_capture") {
      normalMicHolding.set(false);
      normalVoiceTurnBusy.set(true);
      dispatchLocalAudioCommand({ action: "finishPushToTalk" });
      showStageNotice(decision.notice);
      return;
    }
    if (decision.action === "cancel_processing") {
      normalMicHolding.set(false);
      normalVoiceTurnBusy.set(false);
      speakNormalTurn.set(false);
      organicFaceEngine.onRequestCancelled();
      dispatchLocalAudioCommand({ action: "stopListening" });
      cancelNora(false);
      void store.stop();
      showStageNotice(decision.notice);
      return;
    }
    if (decision.action === "missing_pack_notice") {
      dispatchLocalAudioCommand({ action: "status" });
      nixAudioNotice.set(decision.notice);
      showStageNotice(decision.notice);
      return;
    }
    // start_capture (conversa normal via audição do NIX — NUNCA inicia NIX Live)
    if (decision.shouldEnableLocalMic) {
      setNixPrivacyControls({ micAllowed: true });
    }
    normalMicHolding.set(true);
    dispatchLocalAudioCommand({ action: "startPushToTalk", micAllowed: true });
    showStageNotice(decision.notice);
  };
  let pendingNora: {
    id: number;
    resolve: (res: {
      answer: string;
      model?: string;
      backend?: ComputeBackendId;
      backendLabel?: string;
      tokensPerSecond?: number;
      ttftMs?: number;
      latencyMs?: number;
      swapMs?: number;
    }) => void;
    reject: (error: Error) => void;
  } | undefined;
  let noraCancelSequence = 0;
  let nextCompareReqId = 100_000;
  const completeNora = (res: {
    id: number;
    answer?: string;
    error?: string;
    model?: string;
    backend?: ComputeBackendId;
    backendLabel?: string;
    resident?: boolean;
    tokensPerSecond?: number;
    ttftMs?: number;
    latencyMs?: number;
    swapMs?: number;
    contextUsed?: number;
    contextLimit?: number;
    fallbackReason?: string | null;
  }) => {
    if (res.model || res.backend) {
      if (typeof res.swapMs === "number" && res.swapMs > 0) {
        lastModelSwitchAtMs.set(Date.now());
      }
      if (res.model) {
        resolvedIntelligenceTier.set(classifyModelTier(res.model));
      }
      updateLocalAiStatus({
        resident: res.resident ?? localAiStatus().resident,
        activeModel: res.model ?? localAiStatus().activeModel,
        activeBackend: res.backend ?? localAiStatus().activeBackend,
        activeBackendLabel: res.backendLabel ?? localAiStatus().activeBackendLabel,
        fallbackReason: res.fallbackReason ?? null,
        lastSwapMs: typeof res.swapMs === "number" ? res.swapMs : localAiStatus().lastSwapMs,
      });
      updateLocalAiMetrics({
        activeModelId: res.model ?? localAiStatus().activeModel,
        activeBackend: res.backend ?? localAiStatus().activeBackend,
        tokensPerSecond: typeof res.tokensPerSecond === "number" ? res.tokensPerSecond : null,
        ttftMs: typeof res.ttftMs === "number" ? res.ttftMs : null,
        lastLatencyMs: typeof res.latencyMs === "number" ? res.latencyMs : null,
        contextUsed: typeof res.contextUsed === "number" ? res.contextUsed : null,
        contextLimit: typeof res.contextLimit === "number" ? res.contextLimit : null,
      });
    }
    const pending = pendingNora;
    if (!pending || pending.id !== res.id) return;
    pendingNora = undefined;
    noraInferenceBusy.set(false);
    if (res.answer) {
      pending.resolve({
        answer: res.answer,
        model: res.model,
        backend: res.backend,
        backendLabel: res.backendLabel,
        tokensPerSecond: res.tokensPerSecond,
        ttftMs: res.ttftMs,
        latencyMs: res.latencyMs,
        swapMs: res.swapMs,
      });
    } else {
      pending.reject(new Error(res.error || "O motor local do NIX não retornou uma resposta."));
    }
  };
  registerLocalAiControlSender((payload) => {
    noraRequest.set(JSON.stringify(payload));
  });
  registerLocalAiDirectRunner((params) => new Promise((resolve, reject) => {
    const id = ++nextCompareReqId;
    pendingNora = { id, resolve, reject };
    noraInferenceBusy.set(true);
    noraRequest.set(JSON.stringify({
      id,
      text: params.prompt,
      model: params.model,
      history: [],
      systemPrompt: params.systemPrompt,
      maxTokens: params.maxTokens,
      contextLimit: params.contextLimit,
      temperature: params.temperature,
    }));
  }));
  let initialTierLoaded = false;
  const switchToTier = (tier: NixResolvedTier, forceReload = false) => {
    setSelectedIntelligenceLevel(tier);
    const st = localAiStatus();
    const resolved = resolveModelForTier(tier, st.availableModels, customTierOverrides());
    const budget = TIER_BUDGETS[resolved.actualTier];
    resolvedIntelligenceTier.set(resolved.actualTier);

    if (!resolved.model) {
      routerNotice.set(`Nenhum modelo GGUF encontrado para o nível ${budget.labelPt}.`);
      return;
    }

    const alreadyLoaded = st.resident && st.activeModel === resolved.model && !forceReload;
    if (alreadyLoaded) {
      routerNotice.set(`Nível ${budget.labelPt} ativo (${resolved.model.replace(/\.gguf$/i, "")}).`);
      return;
    }

    routerNotice.set(`Trocando para ${budget.labelPt} (${resolved.model.replace(/\.gguf$/i, "")})…`);
    updateLocalAiStatus({
      switching: true,
      switchingTarget: resolved.model,
      lastError: null,
    });
    noraRequest.set(JSON.stringify({
      action: "switchModel",
      model: resolved.model,
      contextLimit: budget.contextLimit,
      sequence: ++noraCancelSequence,
    }));
  };

  const handleSelectIntelligenceLevel = (level: NixResolvedTier) => {
    switchToTier(level, false);
  };

  const handleRollbackIntelligenceModel = () => {
    const prev = localAiStatus().previousModel;
    if (!prev) return;
    const prevTier = classifyModelTier(prev);
    setSelectedIntelligenceLevel(prevTier);
    resolvedIntelligenceTier.set(prevTier);
    routerNotice.set(`Restaurando modelo anterior (${prev.replace(/\.gguf$/i, "")})…`);
    updateLocalAiStatus({ switching: true, switchingTarget: prev, lastError: null });
    noraRequest.set(JSON.stringify({
      action: "rollbackPrevious",
      sequence: ++noraCancelSequence,
    }));
  };

  const handleCaptureVisionPhoto = (facing: NixCameraFacing) => {
    if (!nixPrivacyControls().cameraAllowed) {
      visionNotice.set("Câmera bloqueada pela privacidade. Autorize no controle Visão ou Voz & Privacidade.");
      return;
    }
    if (visionCameraBusy() || store.busy()) return;
    visionCameraBusy.set(true);
    visionNotice.set(facing === "back" ? "Capturando foto (câmera traseira)…" : "Capturando foto (câmera frontal)…");
    void store.captureSingleNixCameraFrame(facing).then((res) => {
      visionCameraBusy.set(false);
      if (res.ok) {
        attachedVisionImage.set({
          dataUrl: res.imageDataUrl,
          source: facing === "back" ? "camera-back" : "camera-front",
          capturedAtMs: Date.now(),
          label: facing === "back" ? "Foto (câmera traseira)" : "Foto (câmera frontal)",
        });
        visionNotice.set("Foto capturada localmente (câmera desligada). Pergunte o que quiser ao NIX.");
      } else {
        visionNotice.set(res.error);
      }
    }).catch((err) => {
      visionCameraBusy.set(false);
      visionNotice.set(err instanceof Error ? err.message : "Falha na captura local da câmera.");
    });
  };

  const handlePickGalleryImage = () => {
    visionNotice.set("Selecionando imagem da galeria (processamento 100% offline)…");
    noraRequest.set(JSON.stringify({ action: "pickVisionImage", sequence: ++noraCancelSequence }));
  };

  const handleSwitchToMultimodalTemp = (modelName: string) => {
    const currentSel = selectedIntelligenceLevel();
    const currentTier: NixResolvedTier = currentSel === "baixa" || currentSel === "alta" ? currentSel : "media";
    if (currentTier !== "alta") {
      visionPendingSwitchReturnTier.set(currentTier);
    }
    resolvedIntelligenceTier.set("alta");
    visionNotice.set(`Carregando ${modelName.replace(/\.gguf$/i, "")} (NPU) + visão (CPU) preservando conversa…`);
    updateLocalAiStatus({ switching: true, switchingTarget: modelName, lastError: null });
    noraRequest.set(JSON.stringify({
      action: "switchModel",
      model: modelName,
      contextLimit: TIER_BUDGETS.alta.contextLimit,
      sequence: ++noraCancelSequence,
    }));
  };

  const handleRestoreVisionPreviousTier = () => {
    const ret = visionPendingSwitchReturnTier();
    visionPendingSwitchReturnTier.set(null);
    if (ret) {
      visionNotice.set(`Retornando ao nível ${TIER_BUDGETS[ret].labelPt}…`);
      switchToTier(ret, false);
    }
  };

  const handleAskVision = () => {
    if (!attachedVisionImage() || store.busy() || !store.ready()) return;
    if (!draft().trim()) {
      draft.set("O que você está vendo nesta imagem?");
    }
    void send();
  };

  const handleClearVisionImage = () => {
    attachedVisionImage.set(null);
    visionNotice.set(null);
  };

  let audioPrefsSynced = false;
  effect(() => {
    if (audioPrefsSynced || !intelligenceStorageReady() || platform.os !== "android") return;
    audioPrefsSynced = true;
    const priv = nixPrivacyControls();
    const vp = nixVoiceProfile();
    const hc = nixHearingConfig();
    const mode = nixConversationMode();
    dispatchLocalAudioCommand({ action: "setPrivacy", micAllowed: priv.micAllowed });
    dispatchLocalAudioCommand({
      action: "configureVoice",
      engine: vp.engine,
      voiceId: vp.voiceId,
      speed: vp.speed,
      pitch: vp.pitch,
      volume: vp.volume,
      quality: vp.quality,
    });
    dispatchLocalAudioCommand({
      action: "configureHearing",
      vadSpeechThreshold: hc.vadSpeechThreshold,
      vadSilenceEndMs: hc.vadSilenceEndMs,
      wakeWordPhrase: hc.wakeWordPhrase,
      unloadSttImmediately: true,
      unloadTtsWhenIdle: false,
    });
    dispatchLocalAudioCommand({ action: "setMode", mode });
  });

  // Ao reiniciar o app, restaura o nível salvo e carrega efetivamente o modelo correspondente na NPU
  effect(() => {
    if (initialTierLoaded) return;
    if (!noraAvailable() || !intelligenceStorageReady()) return;
    const st = localAiStatus();
    if (st.availableModels.length === 0) return;
    initialTierLoaded = true;
    const saved = selectedIntelligenceLevel();
    const tier: NixResolvedTier = saved === "baixa" || saved === "alta" ? saved : "media";
    switchToTier(tier, false);
  });
  const voicePersonality = (who: VoicePackCharacter) => who === "amber"
    ? applyPersonalityPreset(DEFAULT_NIX_PERSONALITY_CONFIG, mapLegacyMoodToProfile(store.amberPersonality()))
    : nixPersonalityConfig();
  const askNora = (id: number, text: string, options?: { readonly bypassDirectShortcut?: boolean; readonly character?: VoicePackCharacter }) => new Promise<string>((resolve, reject) => {
    const st = localAiStatus();
    const telem = sharedTelemetrySummary();
    const decision = routeIntelligenceRequest(
      selectedIntelligenceLevel(),
      text,
      {
        availableModels: st.availableModels,
        loadedModel: st.activeModel,
        loadedTier: st.activeModel ? classifyModelTier(st.activeModel) : null,
        lastSwitchAtMs: lastModelSwitchAtMs(),
        nowMs: Date.now(),
        ramAvailMb: telem.ramAvailMb,
        thermalState: telem.thermalState,
        batteryPercent: telem.batteryPercent,
        preferredBackend: st.preferredBackend,
        customTierOverrides: customTierOverrides(),
      },
      telem.direct
    );
    resolvedIntelligenceTier.set(decision.resolvedTier);
    routerNotice.set(decision.notice);

    const pendingImg = attachedVisionImage();
    if (pendingImg) {
      const vPlan = planVisionExecution({
        activeModel: st.activeModel,
        resident: st.resident,
        visionSupported: st.visionSupported,
        visionActive: st.visionActive,
        mmprojFile: st.mmprojFile,
        visionAvailableModels: st.visionAvailableModels,
        availableModels: st.availableModels,
      });
      if (!vPlan.canRunNow) {
        visionNotice.set(vPlan.userNotice);
        resolve(vPlan.userNotice ?? "O modelo ativo não possui visão offline. Use o menu Visão para alternar para o Gemma 4 E4B.");
        return;
      }
    }

    if (decision.directAnswer && !pendingImg && !options?.bypassDirectShortcut) {
      organicFaceEngine.onFirstPresentableChunk(id, decision.directAnswer);
      if (shouldSpeakCurrentTurn()) {
        speakNormalResponseText(decision.directAnswer);
      }
      resolve(decision.directAnswer);
      return;
    }

    const rawTurns = turns()
      .filter((turn) => turn.result?.ok)
      .map((turn) => ({ user: turn.prompt, assistant: turn.result!.text }));
    const effectiveTier: NixResolvedTier = pendingImg ? "alta" : decision.resolvedTier;
    const character = options?.character ?? "nix";
    const personalityCfg = voicePersonality(character);
    const socialCtx =
      activeTurnSocialContext ?? analyzeSocialContext(text, rawTurns.slice(-6), personalityCfg);
    const sampling = resolvePersonalitySamplingParams({
      modelName: decision.selectedModel ?? st.activeModel,
      tier: effectiveTier,
      social: socialCtx,
      personality: personalityCfg,
      hasToolResults: Boolean(options?.bypassDirectShortcut && text.includes("Resultados reais")),
      hasVisionImage: Boolean(pendingImg),
    });
    const history = reconstructConversationContext(rawTurns, effectiveTier);
    const olderTurns = rawTurns.length > history.length
      ? rawTurns.slice(0, rawTurns.length - history.length)
      : [];
    const rollingSummary = nixConversationalMemory.updateRollingSummary(olderTurns);
    const convMemories = nixConversationalMemory.retrieveRelevant(
      text,
      socialCtx,
      effectiveTier === "baixa" ? 1 : 2,
    );
    const permPol = nixPermissionPolicy();
    const netCfg = nixInternetConfig();
    const provInfo = INTERNET_SEARCH_PROVIDERS.find((p) => p.id === netCfg.provider) ?? INTERNET_SEARCH_PROVIDERS[0];
    const exprCfg = nixExpressionSettings();
    const baseSystemPrompt = buildUniversalNixSystemPrompt({
      nixName: character === "amber" ? "Amber" : store.nixLook().name,
      personality: character === "amber" ? store.amberPersonality() : store.nixPersonality(),
      characterTone: character === "amber" ? tone(character) : undefined,
      userName: store.nixProfile().name,
      currentPrompt: text,
      memoryNote: store.nixJournal.memory().note,
      tier: effectiveTier,
      organicPersonality: personalityCfg,
      socialContext: socialCtx,
      conversationalMemories: convMemories,
      rollingSummary,
      includeExpressiveTagGuide: !pendingImg && exprCfg.enabled && exprCfg.expressiveEnabled,
      capabilities: {
        internetLevel: permPol.internet,
        deviceLevel: permPol.device,
        filesLevel: permPol.files,
        searchProviderLabel: provInfo.name,
        fullWebSearchReady: provInfo.isFullWebSearch,
        weatherToolReady: true,
        newsToolReady: true,
        defaultWeatherCity: netCfg.defaultWeatherCity,
        includeToolCallSyntax: !pendingImg,
      },
    });
    const systemPrompt = pendingImg
      ? `${baseSystemPrompt}\n\n${buildVisionSystemAddendum()}`
      : baseSystemPrompt;

    const targetModelForReq = pendingImg && st.visionActive && st.activeModel
      ? st.activeModel
      : (decision.selectedModel ?? undefined);

    if (pendingImg) {
      // Remove da memória JS após despachar ao motor local (nunca persiste imagem sem autorização)
      attachedVisionImage.set(null);
      visionNotice.set(null);
    }

    const streamForVoice = shouldSpeakCurrentTurn();
    const voicePacksNow = detectInstalledVoicePacks(nixAudioStatus().installedVoiceModels);
    const ttsAvailability = streamForVoice
      ? checkOfflineTtsAvailability({
          preferredEngine: nixVoiceProfile().engine,
          piperInstalled: voicePacksNow.piperInstalled,
          kokoroInstalled: voicePacksNow.kokoroInstalled,
          ttsReady: nixAudioStatus().ttsReady,
        })
      : { available: false, missingNotice: null };
    const canStreamTts = streamForVoice && ttsAvailability.available;
    if (streamForVoice && !ttsAvailability.available && ttsAvailability.missingNotice) {
      nixAudioNotice.set(ttsAvailability.missingNotice);
      showStageNotice(ttsAvailability.missingNotice);
    }
    if (canStreamTts) {
      streamingSentenceBuffer.reset();
      dispatchLocalAudioCommand({ action: "stopSpeaking" });
      const memPlan = planMultimodalMemoryBudget({
        activeTier: effectiveTier,
        activeModel: targetModelForReq ?? st.activeModel,
        ramAvailMb: telem.ramAvailMb,
        visionActive: st.visionActive,
        preferredTts: nixVoiceProfile().engine,
        preferredStt: nixHearingConfig().sttEngine,
        micAllowed: nixPrivacyControls().micAllowed,
        wakeWordEnabled: nixConversationMode() === "wake_word",
        cameraAllowed: nixPrivacyControls().cameraAllowed,
      });
      dispatchLocalAudioCommand({
        action: "configureHearing",
        unloadSttImmediately: memPlan.unloadSttImmediately,
        unloadTtsWhenIdle: memPlan.unloadTtsWhenIdle,
      });
    }
    expressiveStreamFilter.reset();
    activeTurnModelTagSeen = false;
    activeTurnClauseBuffer = "";
    noraInferenceBusy.set(true);
    pendingNora = {
      id,
      resolve: (res) => {
        const flushedTail = expressiveStreamFilter.flush();
        const cleanFinalAnswer = stripExpressiveControlTags(res.answer);
        if (canStreamTts) {
          if (flushedTail) streamingSentenceBuffer.push(flushedTail);
          const tail = streamingSentenceBuffer.flush();
          for (const sentence of tail) {
            const prepared = prepareSpeechSegment(sentence);
            if (!prepared) continue;
            audioEchoGuard.onTtsStarted(prepared.text, Date.now());
            dispatchLocalAudioCommand({
              action: "speak",
              text: prepared.text,
              pauseAfterMs: prepared.pauseAfterMs,
              queue: true,
            });
          }
        }
        resolve(cleanFinalAnswer);
      },
      reject,
    };
    noraRequest.set(JSON.stringify({
      id,
      text,
      history,
      historyTurns: sampling.historyTurns,
      systemPrompt,
      model: targetModelForReq,
      imageDataUrl: pendingImg ? pendingImg.dataUrl : undefined,
      // Streaming sempre ativo no motor local para entrega progressiva (ChatGPT-style)
      // e disparo imediato da Descoberta ("Tive uma ideia!") no primeiro trecho válido.
      stream: true,
      maxTokens: sampling.maxTokens,
      contextLimit: pendingImg ? TIER_BUDGETS.alta.contextLimit : decision.budget.contextLimit,
      temperature: sampling.temperature,
      topP: sampling.topP,
      topK: sampling.topK,
      repeatPenalty: sampling.repeatPenalty,
    }));
  });
  const cancelNora = (background: boolean) => {
    if (pendingNora) {
      organicFaceEngine.onRequestCancelled(pendingNora.id);
      noraRequest.set(JSON.stringify({ cancel: pendingNora.id, background, sequence: ++noraCancelSequence }));
    }
    streamingReplyText.set("");
  };
  const activeModel = () => store.llm().active ?? undefined;
  const sketchModel = computed(() => {
    const model = activeModel();
    return model && nixChatBrands.has(model.brandId) ? model : undefined;
  });
  let conversationModel = "";
  effect(() => {
    const model = activeModel();
    const selected = model ? `${model.providerId}/${model.modelId}` : "";
    if (selected === conversationModel) return;
    conversationModel = selected;
    turns.set([]);
  });
  const chatVisible = () => store.activeSpace() === "face" && compose();
  const openChat = () => {
    if (platform.os === "android") { replyDuo({type:"route", page:"chat"}); return; }
    store.stopNixCamera();
    faceToolsOpen.set(false);
    compose.set(true);
  };
  const startConversation = () => {
    if (!store.newConversation()) return;
    store.latestVoiceTextReply.set("");
    turns.set([]);
    draft.set("");
    store.backToFace();
    if (platform.os === "android") replyDuo({type:"newChat"}); else openChat();
  };
  const duoPacket = signal("");
  let duoSeq = 0;
  const duoReady = signal(false);
  const duoAccent = signal("#f7c3d6");
  const duoName = signal("Amber");
  const duoTint = signal("#f384ac");
  const duoGroup = signal("");
  const duoHeaderMode = signal<"gradient" | "transparent">("gradient");
  const duoGlow = signal(66);
  const duoTheme = signal<"rose" | "gold" | "ai" | "ai-blue">("rose");
  const duoActive = () => platform.os === "android" && store.activeSpace() === "face" &&
    !dockModeActive() && !store.interaction() && !nixPendingPermissionPrompt() && !responseOpen() && !store.activeStage();
  // O host agrupa mudanças de propriedades no mesmo quadro. Uma fila preserva os recibos
  // de gravação da agenda mesmo quando o modelo envia outro status nesse quadro.
  const outgoing: Record<string, unknown>[] = [];
  const flushDuo = () => {
    if (outgoing.length) duoPacket.set(JSON.stringify(outgoing[0]));
  };
  const replyDuo = (data: Record<string, unknown>) => {
    if (!duoReady()) return;
    outgoing.push({ ...data, sequence: ++duoSeq });
    if (outgoing.length === 1) flushDuo();
  };
  const backDuoDetail = () => {
    const space = store.activeSpace();
    if (space === "settings" && duoGroup() === "camera") store.stopNixCamera();
    if ((space === "plugins" && store.inspectedPluginId() !== null) ||
        (space === "home" && (store.homeInspectedApplianceId() !== null || store.homeSubView() !== "devices")) ||
        (space === "tasks" && store.task() !== undefined && windowSize().width < 630)) {
      store.goBack();
    } else { store.backToFace(); replyDuo({type:"detailClosed"}); }
  };
  const sendDuoModel = () => {
    const state = localAiStatus();
    const metrics = localAiMetrics();
    const model = state.activeModel || state.configuredModel;
    replyDuo({
      type: "model",
      backend: state.resident ? state.activeBackendLabel : null,
      resident: Boolean(state.resident),
      switching: Boolean(state.switching),
      hasModel: Boolean(model),
      modelName: model || "",
      contextUsed: typeof metrics.contextUsed === "number" ? metrics.contextUsed : null,
      contextLimit: typeof metrics.contextLimit === "number" ? metrics.contextLimit : null,
      tokensPerSecond: typeof metrics.tokensPerSecond === "number" ? metrics.tokensPerSecond : null,
      otherProvidersConfigured: Boolean(activeModel()),
      name: state.switching ? "Carregando modelo…" :
        state.lastError || (model ? "Modelo local · " + model : ""),
    });
  };
  const sendAccount = () => {
    const sess = store.googleSession();
    const profile = store.nixProfile();
    const calCfg = store.nixGoogleCalendarConfig();
    replyDuo({
      type: "account",
      signedIn: Boolean(sess),
      name: sess?.name || profile?.name || "",
      email: sess?.email || "",
      hasPhoto: Boolean(sess?.photoUrl),
      expired: store.googleSessionExpired(),
      calendarPermission: store.nixAndroidCalendarPermission(),
      calendarLinked: Boolean(calCfg.enabled && calCfg.calendarId),
    });
  };
  const sendHome = () => {
    const cfg = store.homeConfiguration();
    const dash = store.homeDashboard();
    const conn = store.homeConnection();
    const gDevices = store.googleHomeDevices();
    const appliances = dash.allAppliances.slice(0, 24).map((item) => {
      const power = item.capabilities.power;
      const entityId = power?.entityId || "";
      const domain = entityId.includes(".") ? entityId.split(".")[0] : "switch";
      return {
        id: item.id,
        name: item.name,
        room: item.room,
        icon: item.icon,
        entityId,
        domain,
        controllable: Boolean(power?.controllable && entityId),
        isOn: Boolean(power?.isOn),
        online: item.statusBadge !== "offline",
      };
    });
    const rooms = dash.rooms.slice(0, 12).map((room) => ({
      name: room.name,
      total: room.appliances.length,
      active: room.appliances.filter((a) => Boolean(a.capabilities.power?.isOn)).length,
    }));
    replyDuo({
      type: "homeStatus",
      mode: cfg.mode,
      configured: cfg.mode !== "disabled",
      healthy: Boolean(conn?.healthy),
      totalAppliances: dash.totalAppliances,
      activeAppliances: dash.activeAppliances,
      refreshing: store.homeRefreshing(),
      googleHomeSupported: store.googleHomeSupported(),
      googleHomePhase: store.googleHomePhase(),
      googleHomeCount: gDevices.length,
      rooms,
      appliances,
    });
  };
  const sendReminders = () => {
    const pending = store.nixReminderItems()
      .filter((item) => !item.delivered)
      .slice(0, 12)
      .map((item) => ({ id: item.id, title: item.title, dueAt: item.dueAt }));
    replyDuo({ type: "reminders", items: pending });
  };
  const sendWeather = () => {
    const w = store.nixWeather();
    if (!w) {
      replyDuo({ type: "weather", available: false });
      return;
    }
    replyDuo({
      type: "weather",
      available: true,
      tempC: Math.round(w.temperatureC),
      city: w.city,
    });
  };
  const sendAgenda = (receipt: Record<string,unknown> = {}) =>
    replyDuo({type:"events", ...receipt, items:store.nixAgendaEvents().map(e => ({
      id:e.id, day:e.day, text:e.title, linked:Boolean(e.googleEventId),
    }))});
  const tone = (who: VoicePackCharacter) =>
    nixPersonalities[who === "amber" ? store.amberPersonality() : store.nixPersonality()].instruction;
  const localPrompt = (who: VoicePackCharacter) => (who === "amber"
    ? "Você é Amber. Ajude em português com planejamento diário, tarefas, movimento e hábitos. Não faça diagnósticos nem prescrições. Não invente registros."
    : "Você é NIX. Converse em português e ajude com pesquisa geral. Você está offline. Não invente fontes ou consultas à web.") + " " + tone(who);
  const sendUpdateStatus = () => replyDuo({
    type: "updateStatus", version: duoUpdates.latest(), build: duoUpdates.apk()?.versionCode ?? 0,
    checking: duoUpdates.checking(),
  });
  effect(() => {
    if (duoReady()) sendUpdateStatus();
  });
  effect(() => {
    if (platform.os !== "android" || !duoReady() || lifecycle() !== "active") return;
    const check = () => { void duoUpdates.refresh(true); };
    const start = setTimeout(check, 2200);
    const timer = setInterval(check, 15 * 60_000);
    return () => { clearTimeout(start); clearInterval(timer); };
  });
  const sendPersonalities = () => replyDuo({type:"personalities", ai:store.nixPersonality(), amber:store.amberPersonality()});
  effect(() => {
    if (duoReady()) sendPersonalities();
  });
  let lastMotion = 0;
  effect(() => {
    if (duoReady()) replyDuo({type:"clock",enabled:store.nixJournal.clockEnabled()});
  });
  effect(() => {
    if (duoReady() && !store.nixMotionEnabled()) replyDuo({type:"motion",x:0,y:0});
  });
  effect(() => {
    if (platform.os !== "android" || !duoReady()) return;
    store.googleSession();
    store.googleSessionExpired();
    store.nixProfile();
    store.nixAndroidCalendarPermission();
    store.nixGoogleCalendarConfig();
    sendAccount();
  });
  effect(() => {
    if (platform.os !== "android" || !duoReady()) return;
    store.homeConfiguration();
    store.homeDashboard();
    store.homeConnection();
    store.homeRefreshing();
    store.googleHomePhase();
    store.googleHomeDevices();
    sendHome();
  });
  effect(() => {
    if (platform.os !== "android" || !duoReady()) return;
    store.nixReminderItems();
    sendReminders();
  });
  effect(() => {
    if (platform.os !== "android" || !duoReady()) return;
    store.nixWeather();
    sendWeather();
  });
  effect(() => {
    if (platform.os !== "android" || !duoReady()) return;
    localAiStatus();
    localAiMetrics();
    activeModel();
    sendDuoModel();
  });
  let duoPendingLocalId: number | null = null;
  let duoPendingNoraReqId: number | null = null;
  let duoCancelCooldownUntil = 0;
  const applyDuoThemeMeta = (action: Record<string, unknown>) => {
    const isAi = action.agent === "ai";
    const alt = Boolean(action.alt);
    duoName.set(isAi ? "NIX" : "Amber");
    duoAccent.set(isAi ? (alt ? "#9fd7ff" : "#cabaff") : (alt ? "#efd39a" : "#f7c3d6"));
    duoTheme.set(isAi ? (alt ? "ai-blue" : "ai") : (alt ? "gold" : "rose"));
    if (typeof action.tint === "string" && /^#[0-9a-f]{6}$/i.test(action.tint)) duoTint.set(action.tint);
    if (typeof action.glow === "number" && Number.isFinite(action.glow)) duoGlow.set(Math.max(0, Math.min(100, action.glow)));
    if (action.headerMode === "transparent" || action.headerMode === "gradient") duoHeaderMode.set(action.headerMode);
    if (typeof action.oled === "boolean") setNixPureBlackOled(action.oled);
    if (action.bgStyle !== undefined) setNixAnimatedBgStyle(sanitizeBackgroundStyle(action.bgStyle));
  };
  effect(() => {
    if (platform.os !== "android" || !duoReady()) return;
    replyDuo({
      type: "themePrefs",
      oled: nixPureBlackOled(),
      bgStyle: nixAnimatedBgStyle(),
    });
  });

  // --- Módulos 1–4 (Fast Path, VoicePack Lip-Sync, Smart Display / AmberDex & Satélite LAN) ---
  const rearmWakeWordAfterTurn = (reason = "turn_done") => {
    wakeTurnActive = false;
    pendingCaptureAfterPlaybackId = null;
    pendingResumeAfterPlaybackId = null;
    if (pendingCaptureFallbackTimer !== null) {
      clearTimeout(pendingCaptureFallbackTimer);
      pendingCaptureFallbackTimer = null;
    }
    if (pendingResumeFallbackTimer !== null) {
      clearTimeout(pendingResumeFallbackTimer);
      pendingResumeFallbackTimer = null;
    }
    if (platform.os === "android" && smartDisplayConfig().alexaModeEnabled) {
      dispatchWakeControllerCommand({ action: "resume", reason });
    }
  };

  const startHandsFreeUtterance = () => {
    if (pendingCaptureFallbackTimer !== null) {
      clearTimeout(pendingCaptureFallbackTimer);
      pendingCaptureFallbackTimer = null;
    }
    pendingCaptureAfterPlaybackId = null;
    if (!nixPrivacyControls().micAllowed) {
      setNixPrivacyControls({ micAllowed: true });
    }
    normalMicHolding.set(true);
    dockLastCaption.set("Ouvindo você…");
    if (platform.os === "android" && duoReady() && !dockModeActive()) {
      replyDuo({ type: "wakeNotice", character: smartDisplayConfig().activeCharacter, statusText: "Ouvindo você…" });
    }
    dispatchLocalAudioCommand({ action: "captureSingleUtterance", micAllowed: true });
  };

  const stopVoicePackPlayback = () => {
    if (activeVoicePackTimer !== null) {
      clearInterval(activeVoicePackTimer);
      activeVoicePackTimer = null;
    }
    activeVoicePackPlaybackId = null;
    voicePackLipSyncDriver.end(voicePackFaceTarget);
    if (platform.os === "android") {
      dispatchVoicePackCommand({ action: "stop" });
    }
  };

  const playVoicePackPlan = (plan: StitchedPlaybackPlan | null, restoreOnEnd = true): boolean => {
    if (!plan || plan.files.length === 0) return false;
    stopVoicePackPlayback();
    activeVoicePackDurationMs = Math.max(400, plan.totalDurationMs || 1500);
    voicePackLipSyncDriver.begin(plan, voicePackFaceTarget, restoreOnEnd);
    const startedAt = Date.now();
    if (platform.os === "android") {
      activeVoicePackPlaybackId = dispatchVoicePackCommand({
        action: "play",
        files: plan.files,
        crossfadeMs: plan.crossfadeMs,
        expression: plan.expression,
      });
    }
    activeVoicePackTimer = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      if (!voicePackLipSyncDriver.updatePosition(elapsed, voicePackFaceTarget)) {
        if (activeVoicePackTimer !== null) {
          clearInterval(activeVoicePackTimer);
          activeVoicePackTimer = null;
        }
      }
    }, 38);
    return true;
  };

  const playVoicePackCategory = (
    category: string,
    character: VoicePackCharacter = smartDisplayConfig().activeCharacter,
    restoreOnEnd = true,
  ): boolean => {
    const clip = nixVoicePackManager.pickByCategory(category, character);
    if (!clip) return false;
    return playVoicePackPlan(nixVoicePackManager.buildSingleClipPlan(clip, character), restoreOnEnd);
  };

  const executeFastPathMatch = (
    matched: FastPathMatchedResult,
    character: VoicePackCharacter = smartDisplayConfig().activeCharacter,
  ): string => {
    const act = matched.action;
    let reply = matched.replyText;
    if (act.kind === "set_alarm" && platform.os === "android") {
      dispatchDeviceAction({
        action: "setAlarm",
        hour: act.hour,
        minute: act.minute,
        message: act.message,
      });
    } else if (act.kind === "set_timer") {
      nixTimerManager.createTimer(act.durationSeconds, act.label, (done) => {
        refreshTimerSnapshots();
        const who = smartDisplayConfig().activeCharacter;
        dockLastCaption.set(`Timer encerrado: ${done.label}`);
        showStageNotice(`Timer encerrado: ${done.label}`);
        if (!playVoicePackCategory("timer_done", who, true)) {
          playVoicePackCategory("alarm", who, true);
        }
        if (duoReady()) {
          replyDuo({ type: "notice", message: `Timer encerrado: ${done.label}` });
        }
      });
      refreshTimerSnapshots();
    } else if (act.kind === "cancel_timers") {
      const n = nixTimerManager.cancelAll();
      refreshTimerSnapshots();
      reply = n > 0 ? `${n} timer(s) cancelado(s).` : "Não há timers ativos para cancelar.";
    } else if (act.kind === "media_control" && platform.os === "android") {
      dispatchDeviceAction({
        action: "mediaControl",
        command: act.command,
        percent: act.percent,
      });
    } else if (act.kind === "flashlight" && platform.os === "android") {
      dispatchDeviceAction({ action: "flashlight", enabled: act.enabled });
    } else if (act.kind === "open_app" && platform.os === "android") {
      dispatchDeviceAction({ action: "openApp", query: act.appQuery });
    } else if (act.kind === "open_agenda") {
      if (platform.os === "android" && duoReady() && !dockModeActive()) {
        replyDuo({ type: "route", page: "calendar" });
      } else {
        store.openNixAgenda();
      }
    } else if (act.kind === "local_webhook" && platform.os === "android") {
      dispatchDeviceAction({
        action: "localWebhook",
        url: act.url,
        method: act.method,
        headers: act.headers,
        bodyJson: act.bodyJson,
      });
    }

    amberFacePlayer.setExpression(matched.expression, { preview: true });
    dockLastCaption.set(reply);

    const vp = matched.voicePlan;
    let spokeViaPack = false;
    if (vp.kind === "time") {
      spokeViaPack = playVoicePackPlan(
        nixVoicePackManager.buildTimeStitchPlan(vp.hours, vp.minutes, character),
        true,
      );
    } else if (vp.kind === "timer_set") {
      spokeViaPack = playVoicePackPlan(
        nixVoicePackManager.buildDurationStitchPlan(vp.durationSeconds, "timer_set", character),
        true,
      );
    } else if (vp.kind === "timer_remaining") {
      spokeViaPack = playVoicePackPlan(
        nixVoicePackManager.buildDurationStitchPlan(vp.remainingSeconds, "timer_remaining", character),
        true,
      );
    } else if (vp.kind === "category") {
      spokeViaPack = playVoicePackCategory(vp.category, character, true);
    }
    if (!spokeViaPack && shouldSpeakCurrentTurn()) {
      speakNormalResponseText(reply);
    }
    return reply;
  };

  const shouldUseSatelliteNow = () => {
    const cfg = satelliteConfig();
    const url = resolveSatelliteChatUrl(cfg);
    if (cfg.mode === "off" || !url) {
      return { useSatellite: false, allowLocalFallback: true };
    }
    return {
      useSatellite: true,
      allowLocalFallback: cfg.mode === "prefer_lan",
    };
  };

  const askSatelliteLan = (
    prompt: string,
    character: VoicePackCharacter,
    history: ReadonlyArray<{ user: string; assistant: string }>,
  ): Promise<string> =>
    new Promise((resolve, reject) => {
      const cfg = satelliteConfig();
      const url = resolveSatelliteChatUrl(cfg);
      if (!url) {
        reject(new Error("Endpoint Satélite LAN inválido ou fora da rede privada."));
        return;
      }
      const chatHistory: SatelliteChatMessage[] = [];
      for (const h of history) {
        chatHistory.push({ role: "user", content: h.user });
        chatHistory.push({ role: "assistant", content: h.assistant });
      }
      const systemPrompt =
        character === "amber"
          ? "Você é Amber. Responda em português de forma natural, calorosa e objetiva."
          : "Você é NIX. Responda em português de forma natural, criativa e direta.";
      const reqId = `sat-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const payloadObj = buildSatelliteChatPayload(cfg, {
        requestId: reqId,
        character,
        prompt,
        systemPrompt: systemPrompt + " " + tone(character),
        history: chatHistory,
      });
      dispatchLanSatelliteCommand({
        action: "chat",
        reqId,
        url,
        token: cfg.lanToken,
        timeoutMs: cfg.connectTimeoutMs,
        payloadJson: JSON.stringify(payloadObj),
      });
      pendingSatelliteRequests.set(reqId, { resolve, reject });
      setTimeout(() => {
        const pending = pendingSatelliteRequests.get(reqId);
        if (pending) {
          pendingSatelliteRequests.delete(reqId);
          pending.reject(new Error("Tempo esgotado ao aguardar resposta do PC Satélite LAN."));
        }
      }, cfg.connectTimeoutMs + 45_000);
    });

  // Política inteligente de Wake Word vs Bateria / Carregador (Módulo 3)
  let lastWakePolicyKey = "";
  effect(() => {
    if (platform.os !== "android") return;
    const cfg = smartDisplayConfig();
    const bat = latestBatteryState();
    const policy = shouldRunContinuousWakeWord(cfg, {
      charging: bat.charging,
      plugged: bat.charging ? "ac" : "none",
      level: bat.percent ?? 100,
    });
    const key = `${cfg.alexaModeEnabled}|${cfg.wakeWordOnlyWhileCharging}|${cfg.allowWakeWordOnBattery}|${policy.active}|${cfg.wakeWordPhrases.join(",")}`;
    if (key === lastWakePolicyKey) return;
    lastWakePolicyKey = key;
    if (cfg.alexaModeEnabled) {
      dispatchWakeControllerCommand({
        action: "start",
        onlyWhileCharging: cfg.wakeWordOnlyWhileCharging,
        allowOnBattery: cfg.allowWakeWordOnBattery,
        keywordsBuf: buildSherpaKeywordsText(cfg.wakeWordPhrases),
      });
    } else {
      dispatchWakeControllerCommand({ action: "stop" });
    }
  });

  const dockNightBrightness = () => {
    if (!dockModeActive()) return -1;
    const cfg = smartDisplayConfig();
    const isNight =
      cfg.nightModeEnabled && isNightModeWindow(new Date(), cfg.nightStartHour, cfg.nightEndHour);
    return isNight ? cfg.nightBrightness : -1;
  };
  let writingAgenda = false;
  const writeAgenda = async (day:string, title:string, removeId?:number) => {
    if (writingAgenda) return;
    writingAgenda = true;
    try {
      if (removeId != null) {
        if (!store.nixAgendaEvents().some(e=>e.id===removeId)) throw new Error("not_found");
        await store.deleteNixAgendaEvent(removeId);
        sendAgenda({saved:true,message:"Compromisso removido."});
      } else {
        const date = new Date(day+"T12:00:00Z");
        if (!title.trim() || title.length>120 || !Number.isFinite(date.getTime()) ||
            date.toISOString().slice(0,10)!==day) throw new Error("invalid");
        const result = await store.scheduleDuoEvent(day,title.trim());
        sendAgenda({saved:true,message:result.syncedToGoogle?"Sincronizado com o Google Agenda.":
          result.syncError?"Salvo no celular. Sincronização pendente.":"Salvo no celular."});
      }
    } catch {
      sendAgenda({saved:false,message:"A operação não foi confirmada. Confira a agenda e tente novamente."});
    } finally { writingAgenda = false; }
  };
  effect(() => {
    if (platform.os !== "android" || !store.ready() || !duoReady()) return;
    sendAgenda();
  });
  effect(() => {
    if (!duoReady() || !store.nixAgendaOpen()) return;
    store.closeNixAgenda();
    replyDuo({type:"route",page:"calendar"});
  });
  effect(() => {
    if (duoReady() && stageNotice()) replyDuo({type:"notice",message:stageNotice()});
  });
  effect(() => {
    if (duoReady()) replyDuo({type:"mic", recording:normalMicHolding(), processing:normalVoiceTurnBusy()});
  });
  // A interface recebe apenas metadados. Credenciais ficam com o serviço de provedores.
  let gemPending = false;
  const gemHasKey = () => Boolean(store.llm().brands.find(b => b.brandId === "google")?.channels[0]?.hasApiKey);
  const gemStatus = (error = "") => {
    const current = store.llm().active;
    const active = current?.providerId === "google";
    replyDuo({type:"gemState",configured:gemHasKey(),active,pending:gemPending,
      model:active ? current?.modelId : "",error});
  };
  const changeGemini = async (remove:boolean,secret:string) => {
    if (gemPending) return;
    if (!remove && ((!secret && !gemHasKey()) || secret.length > 512)) {
      gemStatus("Confira a chave do Google AI Studio."); return;
    }
    gemPending = true;
    let problem = "";
    try {
      if (remove) await store.removeProviderCredential("google");
      else await store.saveProviderApiKey({providerId:"google",apiKey:secret});
      const channel = store.llm().brands.find(b => b.brandId === "google")?.channels[0];
      if (!remove && channel?.modelsError) problem = "Não foi possível consultar os modelos. Confira a chave e sua conexão.";
      else if (gemHasKey() === remove) problem = "Não foi possível confirmar a alteração.";
      else if (!remove && store.llm().active?.providerId !== "google")
        problem = "Chave salva. Confira os modelos disponíveis em Provedores de IA.";
    } catch {
      problem = "Não foi possível atualizar o Gemini. Confira a conexão e a chave.";
    } finally {
      gemPending = false;
      gemStatus(problem);
    }
  };
  const onDuo = (raw: string) => {
    const action = JSON.parse(raw);
    switch (action.action) {
      case "ready":
        outgoing.length=0;
        if (duoReady()) {
          sendPersonalities();
          sendUpdateStatus();
          sendAgenda();
          sendDuoModel();
          sendAccount();
          sendHome();
          sendReminders();
          sendWeather();
        } else {
          // Os effects reativos acima observam duoReady() e disparam uma única vez ao ficar pronto.
          duoReady.set(true);
        }
        break;
      case "ack":
        if (outgoing[0]?.sequence === action.sequence) { outgoing.shift(); flushDuo(); }
        break;
      case "appearance":
        applyDuoThemeMeta(action);
        break;
      case "events": sendAgenda(); break;
      case "schedule": void writeAgenda(String(action.day), String(action.title)); break;
      case "removeEvent": void writeAgenda("","",Number(action.id)); break;
      case "addReminder": {
        const title = String(action.title || "").trim();
        const delayMinutes = Number(action.delayMinutes);
        if (!title) { replyDuo({ type: "notice", message: "Informe o texto do lembrete." }); break; }
        void store.scheduleNixReminder({
          title,
          delayMinutes: Number.isFinite(delayMinutes) && delayMinutes > 0 ? delayMinutes : 15,
        }).then(() => {
          sendReminders();
          replyDuo({ type: "notice", message: "Lembrete agendado." });
        }).catch(() => {
          replyDuo({ type: "notice", message: store.nixReminderError() || "Não foi possível agendar o lembrete." });
        });
        break;
      }
      case "removeReminder": {
        const id = Number(action.id);
        if (!Number.isFinite(id)) break;
        void store.removeNixReminder(id).then(() => {
          sendReminders();
          replyDuo({ type: "notice", message: "Lembrete removido." });
        }).catch(() => {
          replyDuo({ type: "notice", message: store.nixReminderError() || "Não foi possível remover o lembrete." });
        });
        break;
      }
      case "homeRefresh":
        void store.refreshHomeDashboard().finally(() => sendHome());
        break;
      case "homeToggle": {
        const entityId = String(action.entityId || "");
        const domain = String(action.domain || "switch");
        const turnOn = Boolean(action.turnOn);
        if (!entityId) { replyDuo({ type: "homeResult", ok: false, message: "Dispositivo sem controle disponível." }); break; }
        void store.controlHomeAppliance({
          entity_id: entityId,
          domain,
          service: turnOn ? "turn_on" : "turn_off",
          service_data: {},
        }).then((res) => {
          sendHome();
          const receipt = res?.receipt;
          if (receipt?.status === "verified") {
            replyDuo({ type: "homeResult", ok: true, entityId, message: turnOn ? "Dispositivo ligado e confirmado." : "Dispositivo desligado e confirmado." });
          } else {
            const stage = receipt?.status || "unknown";
            const code = receipt?.reason_code || "unverified";
            const cause = receipt?.outcome || "A mudança não foi confirmada pelo dispositivo.";
            replyDuo({
              type: "homeResult",
              ok: false,
              entityId,
              status: stage,
              code,
              message: `Casa (${stage} · ${code}): ${cause}`,
            });
          }
        }).catch((err) => {
          sendHome();
          const detail = err instanceof Error ? err.message : String(err);
          replyDuo({ type: "homeResult", ok: false, entityId, message: `Casa (erro): ${detail}` });
        });
        break;
      }
      case "homeOpenServices":
        applyDuoThemeMeta(action);
        store.setHomeSubView("services");
        store.openSpace("home");
        break;
      case "homeEnableDemo":
        void store.configureHome({ mode: "simulation" }).then(() => {
          sendHome();
          replyDuo({ type: "notice", message: "Demonstração offline da casa ativada." });
        }).catch(() => {
          replyDuo({ type: "notice", message: "Não foi possível ativar a demonstração da casa." });
        });
        break;
      case "homeDisable":
        void store.configureHome({ mode: "disabled" }).then(() => {
          sendHome();
          replyDuo({ type: "notice", message: "Serviço da casa desativado." });
        }).catch(() => {
          replyDuo({ type: "notice", message: "Não foi possível desativar o serviço da casa." });
        });
        break;
      case "cancelLocal":
        if (pendingNora && duoPendingNoraReqId === pendingNora.id && (!action.id || duoPendingLocalId === action.id)) {
          const cancelledDuoId = duoPendingLocalId ?? action.id;
          duoPendingLocalId = null;
          duoPendingNoraReqId = null;
          duoCancelCooldownUntil = Date.now() + 90;
          cancelNora(false);
          pendingNora = undefined;
          noraInferenceBusy.set(false);
          replyDuo({ type: "answer", id: cancelledDuoId, error: true, cancelled: true, text: "Resposta cancelada." });
        }
        break;
      case "gemStatus": gemStatus(); break;
      case "gemSave": if(typeof action.secret==="string") void changeGemini(false,action.secret); break;
      case "gemRemove": void changeGemini(true,""); break;
      case "gemStudio":
        void openUrl("https://aistudio.google.com/apikey").then(({opened})=>{
          if(!opened) gemStatus("Não foi possível abrir o navegador.");
        }).catch(()=>gemStatus("Não foi possível abrir o navegador."));
        break;
      case "gemLive":
        applyDuoThemeMeta(action);
        store.openSpace("settings");
        store.openSettingsSection("nix_voice");
        break;
      case "model": sendDuoModel(); break;
      case "mic":
        if (pendingNora || noraInferenceBusy()) replyDuo({type:"notice",message:"Aguarde o modelo terminar de responder."});
        else if (platform.os === "android" && !hasInstalledWhisperPack(nixAudioStatus().installedHearingModels)) {
          startHandsFreeUtterance();
        } else handleNormalMicPress();
        break;
      case "stopMic":
        if(normalMicHolding() || normalVoiceTurnBusy()) {
          normalMicHolding.set(false); normalVoiceTurnBusy.set(false);
          dispatchLocalAudioCommand({action:"stopListening"});
          if (wakeTurnActive) rearmWakeWordAfterTurn("mic_stopped");
        }
        break;
      case "detail": {
        const to = action.page;
        if (to === "updates") void duoUpdates.refresh();
        applyDuoThemeMeta(action);
        duoGroup.set(action.group || "");
        switch(to) {
          case "home":
            if (action.subView === "services" || action.subView === "devices") store.setHomeSubView(action.subView);
            store.openSpace("home"); break;
          case "gemini": replyDuo({type:"route", page:"gemini"}); break;
          case "voice":
            store.openSpace("settings"); store.openSettingsSection("nix_voice"); break;
          case "models": case "tasks": case "plugins":
            store.openSpace(to); break;
          case "account": case "nix_agent": case "nix_voice": case "nix_alexa": case "interactions":
          case "advanced": case "feedback": case "updates": case "about": case "appearance":
            store.openSpace("settings");store.openSettingsSection(to);break;
        }
        break;
      }
      case "openDock":
        dockModeActive.set(true);
        break;
      case "import":
        if (!noraAvailable() || noraInferenceBusy()) {
          replyDuo({type: "error", message: "Motor local ocupado ou indisponível."});
        } else noraRequest.set(JSON.stringify({action: "importModel", sequence: ++noraCancelSequence}));
        break;
      case "local": {
        const respond = (text: string, error = false) => replyDuo({type: "answer", id: action.id, text, error});
        const duoChar: VoicePackCharacter = action.agent === "ai" ? "nix" : "amber";
        const fastRes = routeFastPathIntent(String(action.text || ""), {
          now: new Date(),
          agendaEvents: store.nixAgendaEvents(),
          activeTimers: activeTimerSnapshots(),
          webhooks: localWebhookRules(),
        });
        if (fastRes.matched) {
          const fastReply = executeFastPathMatch(fastRes, duoChar);
          respond(fastReply, false);
          break;
        }
        // Micro-IA instantânea + áudio de transição ("pensando") antes de acordar LLM / Satélite
        const micro = classifyMicroReaction({ text: String(action.text || ""), mode: duoChar === "nix" ? "ai" : "amber" });
        if (micro) {
          amberFacePlayer.setReaction(micro.id, { duration: micro.duration, intensity: micro.intensity });
          const microClip = nixVoicePackManager.pickByMicroReaction(micro.id, duoChar);
          if (microClip) {
            playVoicePackPlan(nixVoicePackManager.buildSingleClipPlan(microClip, duoChar), true);
          } else {
            playVoicePackCategory("thinking", duoChar, false);
          }
        } else {
          playVoicePackCategory("thinking", duoChar, false);
        }
        const history: Array<{ user: string; assistant: string }> = [];
        for (let i=0; i+1<action.history.length; i+=2)
          history.push({user: action.history[i].content, assistant: action.history[i+1].content});

        const satDecision = shouldUseSatelliteNow();
        if (satDecision.useSatellite) {
          void askSatelliteLan(String(action.text || ""), duoChar, history)
            .then((answer) => {
              dockLastCaption.set(answer);
              respond(answer, false);
            })
            .catch(() => {
              if (!satDecision.allowLocalFallback || !noraAvailable() || pendingNora || store.busy()) {
                playVoicePackCategory("offline", duoChar, true);
                respond("Não consegui falar com o PC Satélite na rede local agora.", true);
                return;
              }
              const id = ++nextCompareReqId;
              duoPendingLocalId = Number(action.id);
              duoPendingNoraReqId = id;
              pendingNora = {
                id,
                resolve: res => {
                  if (duoPendingNoraReqId === id) { duoPendingLocalId = null; duoPendingNoraReqId = null; }
                  respond(res.answer || "Resposta vazia do modelo.", !res.answer);
                },
                reject: err => {
                  if (duoPendingNoraReqId === id) { duoPendingLocalId = null; duoPendingNoraReqId = null; }
                  respond(err.message || "Falha no modelo local.", true);
                },
              };
              noraInferenceBusy.set(true);
              noraRequest.set(JSON.stringify({id, text:action.text, history, maxTokens:512,
                systemPrompt:localPrompt(duoChar)}));
            });
          break;
        }
        if (!noraAvailable() || pendingNora || store.busy()) {
          playVoicePackCategory("error", duoChar, true);
          respond("O motor local ainda não está disponível. Tente de novo ou importe um GGUF em Inteligência.", true);
          break;
        }
        const id = ++nextCompareReqId;
        duoPendingLocalId = Number(action.id);
        duoPendingNoraReqId = id;
        pendingNora = {
          id,
          resolve: res => {
            if (duoPendingNoraReqId === id) { duoPendingLocalId = null; duoPendingNoraReqId = null; }
            respond(res.answer || "Resposta vazia do modelo.", !res.answer);
          },
          reject: err => {
            if (duoPendingNoraReqId === id) { duoPendingLocalId = null; duoPendingNoraReqId = null; }
            respond(err.message || "Falha no modelo local.", true);
          },
        };
        noraInferenceBusy.set(true);
        const payload = JSON.stringify({id, text:action.text, history, maxTokens:512,
          systemPrompt:localPrompt(duoChar)});
        const waitMs = Math.max(0, duoCancelCooldownUntil - Date.now());
        if (waitMs > 0) {
          setTimeout(() => { if (pendingNora?.id === id) noraRequest.set(payload); }, waitMs);
        } else {
          noraRequest.set(payload);
        }
        break;
      }
    }
  };
  BackHandler.on("press", () => {
    if (platform.os === "android") {
      if (dockModeActive()) { dockModeActive.set(false); return true; }
      if (store.interaction() || nixPendingPermissionPrompt()) return true;
      if (responseOpen()) { responseOpen.set(false); return true; }
      if (store.activeSpace() !== "face") { backDuoDetail(); return true; }
      if (store.activeStage()) { store.exitPluginStage(); return true; }
      if (duoReady()) { replyDuo({type:"back"}); return true; }
      return false;
    }
    if (store.welcomeVisible()) return true;
    if (opening()) {
      openingDone.set(true);
      return true;
    }
    if (store.interaction()) return true;
    if (store.nixAgendaOpen()) {
      closeAgenda();
      return true;
    }
    if (sketchOpen()) {
      sketchOpen.set(false);
      return true;
    }
    if (responseOpen()) {
      responseOpen.set(false);
      return true;
    }
    if (faceVisible() && useFaceTools() && faceToolsOpen()) {
      faceToolsOpen.set(false);
      return true;
    }
    if (chatVisible()) {
      compose.set(false);
      return true;
    }
    return store.goBack();
  });
  const motionActive = () => !opening() && platform.os === "android" && store.nixMotionEnabled() && store.nixInteractionAvailable() &&
    faceVisible() && !responseOpen() && !store.interaction();

  effect(() => {
    if (motionActive()) return () => store.resetNixMotion();
  });

  const responseText = () => {
    if (streamingReplyText()) return streamingReplyText();
    const state = store.voiceState();
    if (store.voiceTextReplies()) return store.latestVoiceTextReply() || store.message();
    return ["listening", "speaking"].includes(state.phase) && state.transcript ? state.transcript : store.message();
  };

  const approvalLabel = () => {
    const details = store.interaction()?.details;
    if (typeof details?.title === "string") return details.title;
    switch (details?.toolName) {
      case "edit":
      case "write":
      case "write_file":
        return details.willOverwrite ? t("overwriteFile") : t("createFile");
      case "read":
      case "read_file":
        return t("readFile");
      case "bash":
        return t("runALocalShellCommand");
      default:
        return t("executeAction", { action: String(details?.toolName ?? t("localAction")) });
    }
  };

  const questions = () => {
    const value = store.interaction()?.details.questions;
    return Array.isArray(value)
      ? value.filter(
          (
            item,
          ): item is {
            id: string;
            question: string;
            options?: Array<{ label: string }>;
          } =>
            Boolean(
              item &&
                typeof item.id === "string" &&
                typeof item.question === "string",
            ),
        )
      : [];
  };

  effect(() => {
    store.interaction()?.id;
    questionAnswers.set({});
  });

  const toggleLiveVoice = (fromComposer = false) => {
    store.dismissWakeGuide();
    if (!store.ready()) return;
    const phase = store.voiceState().phase;
    if (phase === "speaking") {
      store.interruptVoice();
      return;
    }
    if (phase === "listening" || phase === "connecting") {
      store.stopVoice();
      return;
    }
    const brand = activeModel()?.brandId;
    const modelVoice = fromComposer && (brand === "google" || brand === "openai") &&
      store.isVoiceProviderConfigured(brand) ? brand : undefined;
    if (store.voiceConfigured() || modelVoice) {
      void store.startVoice(modelVoice);
      return;
    }
    faceToolsOpen.set(false);
    store.openSpace("voice");
  };

  const handleStartOnlineLive = () => {
    const cfg = nixLiveConfig();
    const rawTurns = turns()
      .filter((turn) => turn.result?.ok)
      .map((turn) => ({ user: turn.prompt, assistant: turn.result!.text }));
    const character = platform.os === "android" ? smartDisplayConfig().activeCharacter : "nix";
    const cloudContext = buildCloudLiveContextNote({
      nixName: character === "amber" ? "Amber" : store.nixLook().name,
      personality: character === "amber" ? tone(character) : store.nixPersonality(),
      userName: store.nixProfile().name,
      recentTurns: rawTurns,
      currentTopic: rawTurns.at(-1)?.user,
      memoryNote: store.nixJournal.memory().note,
      sendPersonalMemoriesToCloud: cfg.sendPersonalMemoriesToCloud,
    });
    store.selectVoiceProvider(cfg.online.providerId, false, cfg.online.modelId);
    store.setVoiceContextNote(cloudContext, true);
    void store.startVoice(cfg.online.providerId);
  };

  const send = async (options?: { speakResponse?: boolean }) => {
    const text = draft().trim();
    if (!text) {
      normalVoiceTurnBusy.set(false);
      speakNormalTurn.set(false);
      return;
    }
    const activeChar = platform.os === "android" ? smartDisplayConfig().activeCharacter : "nix";
    const fastRes = routeFastPathIntent(text, {
      now: new Date(),
      agendaEvents: store.nixAgendaEvents(),
      activeTimers: activeTimerSnapshots(),
      webhooks: localWebhookRules(),
    });
    if (fastRes.matched) {
      const id = ++nextTurnId;
      draft.set("");
      const fastReply = executeFastPathMatch(fastRes, activeChar);
      turns.update((previous) => [...previous, { id, prompt: text, result: { text: fastReply, ok: true } }]);
      normalVoiceTurnBusy.set(false);
      speakNormalTurn.set(false);
      return;
    }

    const satDecision = shouldUseSatelliteNow();
    if (!store.busy() && store.ready() && satDecision.useSatellite) {
      const id = ++nextTurnId;
      draft.set("");
      turns.update((previous) => [...previous, { id, prompt: text }]);
      playVoicePackCategory("thinking", activeChar, false);
      organicFaceEngine.onRequestSent(id);
      try {
        const rawTurns = turns()
          .filter((tItem) => tItem.result?.ok)
          .slice(-6)
          .map((tItem) => ({ user: tItem.prompt, assistant: tItem.result!.text }));
        const satAnswer = await askSatelliteLan(text, activeChar, rawTurns);
        turns.update((previous) =>
          previous.map((turn) => (turn.id === id ? { ...turn, result: { text: satAnswer, ok: true } } : turn)),
        );
        dockLastCaption.set(satAnswer);
        organicFaceEngine.onFirstPresentableChunk(id, satAnswer);
        organicFaceEngine.onResponseComplete(id);
        if (options?.speakResponse) speakNormalResponseText(satAnswer);
        normalVoiceTurnBusy.set(false);
        speakNormalTurn.set(false);
        return;
      } catch {
        if (!satDecision.allowLocalFallback) {
          playVoicePackCategory("offline", activeChar, true);
          turns.update((previous) =>
            previous.map((turn) =>
              turn.id === id ? { ...turn, result: { text: "PC Satélite LAN indisponível.", ok: false } } : turn,
            ),
          );
          organicFaceEngine.onRequestError(id);
          normalVoiceTurnBusy.set(false);
          speakNormalTurn.set(false);
          return;
        }
      }
    }

    if (store.busy() || !store.ready() || !(noraAvailable() || activeModel())) {
      normalVoiceTurnBusy.set(false);
      speakNormalTurn.set(false);
      return;
    }
    const micro = classifyMicroReaction({ text, mode: activeChar === "nix" ? "ai" : "amber" });
    if (micro) {
      amberFacePlayer.setReaction(micro.id, { duration: micro.duration, intensity: micro.intensity });
      const microClip = nixVoicePackManager.pickByMicroReaction(micro.id, activeChar);
      if (microClip) {
        playVoicePackPlan(nixVoicePackManager.buildSingleClipPlan(microClip, activeChar), true);
      } else {
        playVoicePackCategory("thinking", activeChar, false);
      }
    } else {
      playVoicePackCategory("thinking", activeChar, false);
    }
    const speakThisTurn = Boolean(options?.speakResponse);
    if (speakThisTurn) {
      speakNormalTurn.set(true);
      normalVoiceTurnBusy.set(true);
    }
    const id = ++nextTurnId;
    store.latestVoiceTextReply.set("");
    streamingReplyText.set("");
    turns.update((previous) => [...previous, { id, prompt: text }]);
    draft.set("");

    // NIX Organic Personality Engine 1.0: interpreta contexto social (<1 ms, zero inferência extra)
    // e dispara reação facial receptiva contextual quando houver evidência suficiente.
    activeTurnIsVoice = speakThisTurn;
    const socialNow = analyzeSocialContext(text, recentAgentTurns.slice(-6), voicePersonality(activeChar));
    activeTurnSocialContext = socialNow;
    const receptiveCmd = nixExpressionCoordinator.decideReceptiveExpression({
      social: socialNow,
      turnId: id,
      activeModel: localAiStatus().activeModel,
    });
    if (receptiveCmd) {
      organicFaceEngine.applyContextualExpression(receptiveCmd);
    }
    // NIX Smart Automatic Routing: TODAS as mensagens (digitadas ou por microfone, exceto visão direta anexada)
    // passam pelo Agent Orchestrator com contexto da conversa, ferramentas especializadas e permissões reais.
    void planAgentToolCalls;
    if (!attachedVisionImage()) {
      const abortCtrl = beginAgentTaskAbortController();
      const taskId = `turn-${id}`;
      try {
        const agentResult = await runNixAgentTurn({
          taskId,
          userPrompt: text,
          recentTurns: recentAgentTurns.slice(-6),
          userName: store.nixProfile().name || undefined,
          localModelAvailable: noraAvailable(),
          cloudModelConfigured: Boolean(activeModel()),
          cloudModelExplicitlySelected: !noraAvailable() && Boolean(activeModel()),
          registry: nixToolRegistry,
          permissions: nixPermissionManager,
          promptUser: requestUserPermissionInteractive,
          signal: abortCtrl.signal,
          onEvent: (ev) => {
            nixOperationalMode.set(ev.operationalMode);
            nixLiveActivityBanner.set(ev.activityText);
            organicFaceEngine.setAgentState(ev.phase, {
              turnId: id,
              internetActive: ev.internetActive,
            });
          },
          invokeLocalModel: async (groundedPrompt) => {
            const ok = await store.sendLocal(
              () => askNora(id, groundedPrompt, { bypassDirectShortcut: true, character: activeChar }),
              cancelNora,
            );
            if (!ok) throw new Error(store.message() || "Falha na inferência local.");
            return stripExpressiveControlTags(sanitizeStreamDelta(store.message()));
          },
          invokeCloudModel: activeModel()
            ? async (groundedPrompt) => {
                const ok = await store.send(groundedPrompt);
                if (!ok) throw new Error(store.message() || "Falha no provedor online.");
                return sanitizeStreamDelta(store.message());
              }
            : undefined,
        });
        streamingReplyText.set("");
        turns.update((previous) =>
          previous.map((turn) =>
            turn.id === id
              ? { ...turn, result: { text: agentResult.text, ok: agentResult.ok } }
              : turn,
          ),
        );
        if (agentResult.ok) {
          recentAgentTurns.push({
            user: text,
            assistant: agentResult.text.slice(0, 320),
            toolsUsed: agentResult.toolResults.map((r) => r.toolId),
          });
          if (recentAgentTurns.length > 10) recentAgentTurns.shift();
        }
        if (agentResult.ok && agentResult.text && speakThisTurn) {
          speakNormalResponseText(agentResult.text);
        }
      } finally {
        endAgentTaskAbortController(abortCtrl);
        nixOperationalMode.set("offline");
        normalVoiceTurnBusy.set(false);
        speakNormalTurn.set(false);
      }
      return;
    }

    organicFaceEngine.onRequestSent(id);
    if (!noraAvailable()) {
      activeOnlineTurnId = id;
      nixOperationalMode.set("online");
      organicFaceEngine.setOnlineActivity(true);
    } else {
      nixOperationalMode.set("offline");
      organicFaceEngine.setOnlineActivity(false);
    }
    try {
      const sent = noraAvailable() ? await store.sendLocal(() => askNora(id, text, { character: activeChar }), cancelNora) : await store.send(text);
      const response = sanitizeStreamDelta(store.message());
      streamingReplyText.set("");
      turns.update((previous) => previous.map((turn) => turn.id === id
        ? { ...turn, result: { text: response, ok: sent } }
        : turn));
      if (sent && response) {
        organicFaceEngine.onFirstPresentableChunk(id, response);
        organicFaceEngine.onResponseComplete(id);
      } else {
        organicFaceEngine.onRequestError(id);
      }
      if (!noraAvailable() && speakThisTurn && sent && response) {
        speakNormalResponseText(response);
      }
    } catch {
      streamingReplyText.set("");
      organicFaceEngine.onRequestError(id);
    } finally {
      if (activeOnlineTurnId === id) {
        activeOnlineTurnId = null;
        nixOperationalMode.set("offline");
        organicFaceEngine.setOnlineActivity(false);
      }
      normalVoiceTurnBusy.set(false);
      speakNormalTurn.set(false);
    }
  };

  const handleToggleConversationBar = () => {
    const current = store.nixLook();
    const nextShow = !current.showConversationBar;
    if (!nextShow) Keyboard.dismiss();
    void store.setNixLook(nixLookFrom({ ...current, showConversationBar: nextShow }));
  };

  const sendFromFace = () => {
    if (!draft().trim() || store.busy() || !store.ready()) return;
    Keyboard.dismiss();
    if (!noraAvailable() && !activeModel()) {
      store.openSpace("models");
      return;
    }
    const phase = store.voiceState().phase;
    if (phase === "connecting" || phase === "listening" || phase === "speaking") store.stopVoice();
    void send();
  };

  return (
    <View
      style={{
        backgroundColor:
          platform.os === "android"
            ? nixPureBlackOled()
              ? "#000000"
              : "#07050a"
            : store.nixLook().colors.background,
      }}
      class={
        store.activeSpace() === "face"
          ? "flex-1 bg-stage-bg"
          : "flex-1 bg-background"
      }
    >
      <If when={platform.os === "android"}>
        <Nora
          request={noraRequest()}
          onAvailable={(event) => {
            noraAvailable.set(event.enabled);
            updateLocalAiStatus({
              enabled: event.enabled,
              configuredModel: event.activeModel ?? null,
              preferredBackend: event.preferredBackend ?? "auto",
              availableModels: event.availableModels ?? [],
            });
          }}
          onStatus={(event) => {
            updateLocalAiStatus(event);
            if(duoActive()) sendDuoModel();
            if (!event.switching && event.resident && event.activeModel) {
              lastModelSwitchAtMs.set(Date.now());
              routerNotice.set(event.fallbackReason ? event.fallbackReason : null);
            } else if (!event.switching && event.lastError) {
              routerNotice.set(event.lastError);
            }
          }}
          onResult={completeNora}
          onToken={(event) => {
            if (!pendingNora || pendingNora.id !== event.id) return;
            const rawDelta = sanitizeStreamDelta(event.delta);
            if (!rawDelta) return;
            // Separa estritamente metadados expressivos ([[nix_expr:...]]) do texto visível/falado
            const filtered = expressiveStreamFilter.push(rawDelta);
            for (const expr of filtered.expressions) {
              activeTurnModelTagSeen = true;
              if (activeTurnSocialContext) {
                const cmd = nixExpressionCoordinator.decideResponseExpression({
                  rawType: expr.type,
                  rawIntensity: expr.intensity,
                  rawDurationMs: expr.durationMs,
                  source: "model_tag",
                  social: activeTurnSocialContext,
                  isVoiceTurn: activeTurnIsVoice,
                  turnId: event.id,
                  activeModel: localAiStatus().activeModel,
                });
                if (cmd) organicFaceEngine.applyContextualExpression(cmd);
              }
            }
            const cleanDelta = filtered.cleanText;
            if (!cleanDelta) return;
            // Dispara Descoberta ("Tive uma ideia!") UMA única vez no primeiro trecho válido
            organicFaceEngine.onFirstPresentableChunk(event.id, cleanDelta);
            // Resposta progressiva blindada (nunca concatena "null" ou metadados expressivos)
            const nextAccum = appendStreamChunk(streamingReplyText(), cleanDelta);
            streamingReplyText.set(nextAccum);
            turns.update((previous) =>
              previous.map((turn) =>
                turn.id === event.id
                  ? { ...turn, result: { text: nextAccum, ok: true } }
                  : turn,
              ),
            );
            // Fallback contextual por cláusula completa (para modelos menores que não emitem [[nix_expr:...]])
            if (!activeTurnModelTagSeen && activeTurnSocialContext) {
              activeTurnClauseBuffer += cleanDelta;
              if (/[.!?\n]/.test(cleanDelta) && activeTurnClauseBuffer.trim().length >= 12) {
                const inferred = inferResponseExpressionFromClause(
                  activeTurnClauseBuffer,
                  activeTurnSocialContext,
                );
                activeTurnClauseBuffer = "";
                if (inferred) {
                  const cmd = nixExpressionCoordinator.decideResponseExpression({
                    rawType: inferred.type,
                    rawIntensity: inferred.intensity,
                    source: "clause_analyzer",
                    social: activeTurnSocialContext,
                    isVoiceTurn: activeTurnIsVoice,
                    turnId: event.id,
                    activeModel: localAiStatus().activeModel,
                  });
                  if (cmd) organicFaceEngine.applyContextualExpression(cmd);
                }
              }
            }
            if (!shouldSpeakCurrentTurn()) return;
            const voicePacksTok = detectInstalledVoicePacks(nixAudioStatus().installedVoiceModels);
            const ttsCheck = checkOfflineTtsAvailability({
              preferredEngine: nixVoiceProfile().engine,
              piperInstalled: voicePacksTok.piperInstalled,
              kokoroInstalled: voicePacksTok.kokoroInstalled,
              ttsReady: nixAudioStatus().ttsReady,
            });
            if (!ttsCheck.available) return;
            const readySentences = streamingSentenceBuffer.push(cleanDelta);
            for (const sentence of readySentences) {
              const prepared = prepareSpeechSegment(sentence);
              if (!prepared) continue;
              audioEchoGuard.onTtsStarted(prepared.text, Date.now());
              dispatchLocalAudioCommand({
                action: "speak",
                text: prepared.text,
                pauseAfterMs: prepared.pauseAfterMs,
                queue: true,
              });
            }
          }}
          onVisionImage={(event) => {
            if (event.purpose === "feedback") {
              if (event.dataUrl) {
                setFeedbackScreenshotPreview({
                  label: event.label || "Captura selecionada",
                  previewDataUrl: event.dataUrl,
                });
              }
              return;
            }
            if (event.dataUrl) {
              attachedVisionImage.set({
                dataUrl: event.dataUrl,
                source: "gallery",
                capturedAtMs: Date.now(),
                label: event.label || "Imagem da galeria",
              });
              visionNotice.set("Imagem da galeria pronta (100% offline). Pergunte ao NIX sobre ela.");
            } else if (event.error) {
              visionNotice.set(event.error);
            }
          }}
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }} />
        <WelcomeSpeech caption={store.welcomeVisible() ? JSON.stringify({ text: welcomeCaption(), locale: store.effectiveLocale() }) : ""}
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
          onInstallation={() => store.markFreshInstall(false)} />
        <AudioPipeline
          command={audioCommand()}
          onStatus={(event) => {
            updateNixAudioStatus(event);
            if (event.lastError && (normalMicHolding() || normalVoiceTurnBusy())) {
              normalMicHolding.set(false);
              normalVoiceTurnBusy.set(false);
              showStageNotice(event.lastError);
            } else if (!event.listening && event.phase === "off" && normalMicHolding()) {
              normalMicHolding.set(false);
            }
          }}
          onAudioLevel={(event) => {
            updateNixAudioStatus({ audioLevel: event.level });
          }}
          onVad={(event) => {
            const evalRes = audioEchoGuard.evaluateAudioFrame({
              nowMs: event.timestampMs || Date.now(),
              vadProbability: event.vadProbability,
              micRms: event.rms,
              hardwareAecActive: event.aecActive,
              normalVadThreshold: nixHearingConfig().vadSpeechThreshold,
            });
            if (evalRes.action === "trigger_barge_in" && nixHearingConfig().bargeInEnabled) {
              handleInterruptOfflineSpeech();
            }
          }}
          onWakeWord={(event) => {
            organicFaceEngine.recordUserInteraction("wake_word");
            const kwLower = (event.keyword ?? "").toLowerCase();
            const who: VoicePackCharacter = kwLower.includes("nix") ? "nix" : "amber";
            setActiveCharacter(who);
            playVoicePackCategory("wake", who, true);
            nixAudioNotice.set(`Palavra "${event.keyword}" detectada — pode falar.`);
          }}
          onTranscript={(event) => {
            organicFaceEngine.recordUserInteraction("mic");
            normalMicHolding.set(false);
            const tx = (event.text ?? "").trim();
            if (!tx) {
              normalVoiceTurnBusy.set(false);
              if (wakeTurnActive) {
                dockLastCaption.set("");
                rearmWakeWordAfterTurn(event.engine || "empty_transcript");
              }
              return;
            }
            const check = audioEchoGuard.evaluateTranscript(tx, event.timestampMs || Date.now());
            if (!check.accepted) {
              normalVoiceTurnBusy.set(false);
              nixAudioNotice.set(check.reason);
              if (wakeTurnActive) rearmWakeWordAfterTurn("echo_rejected");
              return;
            }
            updateNixAudioStatus({ lastTranscript: tx });
            nixAudioNotice.set(`Você disse (${Math.round(event.latencyMs ?? 0)} ms): "${tx}"`);
            // Módulo 1 — Fast Path intercepta comandos determinísticos em ms ANTES de acordar o LLM
            const fastRes = routeFastPathIntent(tx, {
              now: new Date(),
              agendaEvents: store.nixAgendaEvents(),
              activeTimers: activeTimerSnapshots(),
              webhooks: localWebhookRules(),
            });
            if (fastRes.matched) {
              normalVoiceTurnBusy.set(false);
              const reply = executeFastPathMatch(fastRes, smartDisplayConfig().activeCharacter);
              showStageNotice(reply);
              if (platform.os === "android" && duoReady() && !dockModeActive()) {
                replyDuo({ type: "notice", message: reply });
              }
              if (wakeTurnActive) {
                if (activeVoicePackPlaybackId) {
                  pendingResumeAfterPlaybackId = activeVoicePackPlaybackId;
                  if (pendingResumeFallbackTimer !== null) clearTimeout(pendingResumeFallbackTimer);
                  pendingResumeFallbackTimer = setTimeout(
                    () => rearmWakeWordAfterTurn("fast_path_timeout"),
                    Math.min(7000, activeVoicePackDurationMs + 500),
                  );
                } else {
                  setTimeout(() => rearmWakeWordAfterTurn("fast_path_done"), 400);
                }
              }
              return;
            }
            if (platform.os === "android" && !dockModeActive() && !wakeTurnActive) {
              normalVoiceTurnBusy.set(false);
              replyDuo({type:"transcript",text:tx});
              return;
            }
            if (!store.busy() && store.ready()) {
              draft.set(tx);
              void send({ speakResponse: true }).finally(() => {
                if (wakeTurnActive) rearmWakeWordAfterTurn("llm_turn_done");
              });
            } else {
              normalVoiceTurnBusy.set(false);
              if (wakeTurnActive) rearmWakeWordAfterTurn("busy_skip");
            }
          }}
          onTts={(event) => {
            if (event.kind === "done" || event.kind === "error") {
              audioEchoGuard.onTtsEnded(event.timestampMs || Date.now());
            } else if (event.kind === "interrupted") {
              audioEchoGuard.onBargeInAcknowledged(event.timestampMs || Date.now());
            }
          }}
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
        />
      </If>
      <If when={platform.os !== "android"}>
      <If when={store.welcomeVisible()}>
        <NixWelcomeView store={store} cutoutInsets={missingCutout()} onCaption={text => welcomeCaption.set(text)} />
      </If>
      <RetainedPage active={faceVisible()}>
        <MorphableStage
          active={faceVisible()}
          ready={store.ready()}
          busy={store.busy()}
          cutoutInsets={missingCutout()}
          faceState={store.face()}
          agenda={store.nixAgendaOpen() ? {
            load: store.nixAgenda.load,
            saving: store.nixAgendaSaving(),
            onSave: store.saveNixAgendaEvent,
            onClose: closeAgenda,
            googleCalendarLinked: store.nixGoogleCalendarConfig().enabled && Boolean(store.nixGoogleCalendarConfig().calendarId),
            googleCalendarId: store.nixGoogleCalendarConfig().calendarId,
            googleCalendarName: store.nixGoogleCalendarConfig().calendarName || store.nixGoogleCalendarConfig().accountName,
            onDelete: store.deleteNixAgendaEvent,
            onOpenCalendarSettings: () => {
              closeAgenda();
              store.openSpace("settings");
              store.openSettingsSection("account");
            },
          } : undefined}
          eyeColor={store.nixEyeColor()}
          eyeTint={store.nixLook().colors.eyes}
          themeAccent={store.nixLook().colors.accent}
          background={store.nixLook().colors.background}
          companionName={store.nixLook().name}
          opening={opening()}
          nixScene={store.nixScene()}
          nixClock={false}
          nixWeather=""
          nixMotionGaze={
            store.nixMotionResting()
              ? undefined
              : store.nixCameraActive()
                ? store.nixCameraGaze()
                : motionActive()
                  ? store.nixMotionGaze()
                  : undefined
          }
          onNixInteraction={
            !store.nixMotionResting()
              ? (side) => organicFaceEngine.triggerTouchReaction(side ?? 0)
              : undefined
          }
          organicFaceEngine={organicFaceEngine}
          faceConfig={store.nixLook().face}
          statusText={store.status()}
          toastText={store.toast() || stageNotice()}
          chatTurns={turns()}
          showConversationBar={store.nixLook().showConversationBar}
          activityBanner={nixLiveActivityBanner()}
          onToggleConversationBar={handleToggleConversationBar}
          normalMicPhase={normalMicPhase()}
          onPressNormalMic={handleNormalMicPress}
          voiceState={store.voiceState()}
          voiceAudioLevel={Math.max(store.voiceAudioLevel(), nixAudioStatus().audioLevel)}
          voiceProviderLabel={store.voiceProviderLabel()}
          wakeGuideDismissed={store.wakeGuideDismissed()}
          responseText={responseText()}
          showLevelSelector={noraAvailable()}
          onSelectIntelligenceLevel={handleSelectIntelligenceLevel}
          onRollbackIntelligenceModel={handleRollbackIntelligenceModel}
          onCaptureVisionPhoto={handleCaptureVisionPhoto}
          onPickGalleryImage={handlePickGalleryImage}
          onAskVision={handleAskVision}
          onClearVisionImage={handleClearVisionImage}
          onSwitchToMultimodalTemp={handleSwitchToMultimodalTemp}
          onRestoreVisionPreviousTier={handleRestoreVisionPreviousTier}
          onInterruptOfflineSpeech={handleInterruptOfflineSpeech}
          onStartOnlineLive={handleStartOnlineLive}
          onlineLiveKeyConfigured={store.isVoiceProviderConfigured(nixLiveConfig().online.providerId)}
          onOpenVoiceSettings={() => {
            faceToolsOpen.set(false);
            store.openSpace("settings");
            store.openSettingsSection("nix_voice");
          }}
          onOpenInternetSettings={() => {
            faceToolsOpen.set(false);
            store.openSpace("settings");
            store.openSettingsSection("nix_agent");
          }}
          composer={{
            draft: draft(),
            placeholder: noraAvailable()
              ? (attachedVisionImage() ? "Pergunte ao NIX sobre a imagem anexada…" : "Mensagem para o NIX (local)")
              : undefined,
            maxLength: noraAvailable() ? 1500 : undefined,
            onChange: value => {
              organicFaceEngine.onUserTyping();
              draft.set(value);
            },
            onSend: sendFromFace,
            onStop: () => {
              cancelActiveAgentTask();
              organicFaceEngine.onRequestCancelled();
              void store.stop();
            },
            onVoice: () => {
              Keyboard.dismiss();
              toggleLiveVoice(true);
            },
          }}
          activeStage={store.activeStage()}
          resumableStage={store.resumableStage()}
          getPluginViewContext={(id) => store.pluginViewContext(id)}
          onToggleVoice={() => toggleLiveVoice()}
          onToggleCompose={openChat}
          onOpenAgenda={() => { faceToolsOpen.set(false); store.openNixAgenda(); }}
          onOpenSketch={sketchAvailable() && store.ready() ? () => {
            store.stopNixCamera();
            faceToolsOpen.set(false);
            sketchOpen.set(true);
          } : undefined}
          onOpenSettings={() => { faceToolsOpen.set(false); store.openSpace("settings"); }}
          toolsOpen={faceToolsOpen()}
          onToggleTools={() => faceToolsOpen.update(open => !open)}
          onOpenResponse={() => responseOpen.set(true)}
          onExitStage={(id) => store.exitPluginStage(id)}
          onResumeStage={(id) => {
            void store.resumePluginStage(id);
          }}
          registerBackInterceptor={(fn) => store.registerStageBackInterceptor(fn)}
          onReportStageCrash={(id, slot, error) =>
            store.reportPluginStageCrash(id, slot, error)
          }
        />
      </RetainedPage>
      </If>
      <If when={platform.os === "android"}>
        <DisplayMode
          immersive={true}
          brightness={dockNightBrightness()}
          pureBlack={nixPureBlackOled() || dockNightBrightness() > 0}
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
        />
        <DeviceActions
          command={deviceActionCommand()}
          onResult={(ev) => {
            if (ev.ok === false) {
              playVoicePackCategory("error", smartDisplayConfig().activeCharacter, true);
              showStageNotice(ev.message || "Não foi possível executar a ação local.");
            } else if (ev.message) {
              showStageNotice(ev.message);
            }
          }}
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
        />
        <VoicePackPlayer
          command={voicePackCommand()}
          onManifest={(ev) => {
            if (ev.manifestJson) {
              try {
                const parsed = nixVoicePackManager.loadManifest(JSON.parse(ev.manifestJson));
                if (parsed) {
                  voicePackLoadedSummary.update((prev) => ({
                    amberClips: parsed.character === "amber" ? parsed.clips.length : prev.amberClips,
                    nixClips: parsed.character === "nix" ? parsed.clips.length : prev.nixClips,
                  }));
                }
              } catch {
                // Ignora manifesto inválido sem quebrar o app
              }
            }
          }}
          onProgress={(ev) => {
            if (ev.playbackId && activeVoicePackPlaybackId && ev.playbackId !== activeVoicePackPlaybackId) {
              return;
            }
            if (ev.active && typeof ev.positionMs === "number") {
              voicePackLipSyncDriver.updatePosition(ev.positionMs, voicePackFaceTarget);
            } else if (!ev.active || ev.kind === "done" || ev.kind === "stopped" || ev.kind === "error" || ev.kind === "interrupted") {
              if (activeVoicePackTimer !== null) {
                clearInterval(activeVoicePackTimer);
                activeVoicePackTimer = null;
              }
              const finishedId = ev.playbackId || activeVoicePackPlaybackId;
              activeVoicePackPlaybackId = null;
              voicePackLipSyncDriver.end(voicePackFaceTarget);
              if (finishedId && finishedId === pendingCaptureAfterPlaybackId) {
                pendingCaptureAfterPlaybackId = null;
                setTimeout(startHandsFreeUtterance, 120);
              } else if (finishedId && finishedId === pendingResumeAfterPlaybackId) {
                pendingResumeAfterPlaybackId = null;
                setTimeout(() => rearmWakeWordAfterTurn("voicepack_done"), 180);
              }
            }
          }}
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
        />
        <WakeWordController
          command={wakeControllerCommand()}
          onStatus={(ev) => {
            wakeServiceStatus.set({
              running: Boolean(ev.running),
              listening: Boolean(ev.listening),
              micPermissionGranted: ev.micPermissionGranted !== false,
              reason: ev.reason || wakeServiceStatus().reason,
            });
          }}
          onWake={(ev) => {
            organicFaceEngine.recordUserInteraction("wake_word");
            wakeTurnActive = true;
            const who: VoicePackCharacter = ev.character === "nix" ? "nix" : "amber";
            setActiveCharacter(who);
            const pretty = ev.keyword || (who === "nix" ? "Ei NIX" : "Oi Amber");
            dockLastCaption.set(`"${pretty}" — pode falar…`);
            showStageNotice(`${who === "nix" ? "NIX" : "Amber"} ouvindo…`);
            if (platform.os === "android" && duoReady() && !dockModeActive()) {
              replyDuo({ type: "wakeNotice", character: who, statusText: "Tô ouvindo!" });
            }
            const played = playVoicePackCategory("wake", who, true);
            if (played && activeVoicePackPlaybackId) {
              pendingCaptureAfterPlaybackId = activeVoicePackPlaybackId;
              if (pendingCaptureFallbackTimer !== null) clearTimeout(pendingCaptureFallbackTimer);
              pendingCaptureFallbackTimer = setTimeout(
                startHandsFreeUtterance,
                Math.min(3400, Math.max(900, activeVoicePackDurationMs + 260)),
              );
            } else {
              setTimeout(startHandsFreeUtterance, 140);
            }
          }}
          onDock={(ev) => {
            organicFaceEngine.recordUserInteraction("wake_word");
            if (ev.dockMode) {
              dockModeActive.set(true);
            }
          }}
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
        />
        <LanSatellite
          command={lanSatelliteCommand()}
          onDiscovered={(host) => {
            if (host?.url) {
              discoveredSatelliteHosts.update((prev) => [
                ...prev.filter((h) => h.url !== host.url),
                host,
              ]);
            }
          }}
          onPing={(ev) => {
            satellitePingStatus.set(
              ev.ok
                ? `PC Satélite online (${ev.latencyMs ?? 0} ms)${ev.message ? ` · ${ev.message}` : ""}`
                : `Sem resposta do PC Satélite: ${ev.message || "offline"}`,
            );
          }}
          onToken={() => {}}
          onResult={(ev) => {
            const reqId = ev.reqId;
            if (!reqId) return;
            const pending = pendingSatelliteRequests.get(reqId);
            if (!pending) return;
            pendingSatelliteRequests.delete(reqId);
            if (ev.ok && ev.text) {
              pending.resolve(ev.text);
            } else {
              pending.reject(new Error(ev.error || "Falha no PC Satélite LAN."));
            }
          }}
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
        />
        <SketchPad style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
          onSupport={event => sketchAvailable.set(event.available)} />
      </If>
      <If when={platform.os === "android" && store.ready()}>
        <SystemCompanion
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
          config={store.nixSystemConfig()}
          command={store.nixSystemCommand()}
          onStatus={(status) => store.receiveNixSystemStatus(status)}
          onCommandResult={(result) => store.receiveNixSystemCommandResult(result)}
          onNotification={(item) => store.receiveNixNotification(item)}
        />
      </If>
      <If when={platform.os === "android" && store.googleHomeSupported() && store.ready()}>
        <GoogleHomeBridge
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
          request={store.googleHomeCommand()}
          onResult={(result) => store.receiveGoogleHomeResult(result)}
        />
      </If>
      <If when={platform.os === "android" && store.ready() && lifecycle() === "active"}>
        <BatteryMonitor style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
          onChange={(sample) => {
            store.receiveNixBattery(sample);
            latestBatteryState.set({
              percent: typeof sample.level === "number" ? sample.level : null,
              charging: Boolean(sample.charging),
            });
            updateAgentHardwareSnapshot({
              androidBatteryPercent: typeof sample.level === "number" ? sample.level : undefined,
              batteryCharging: Boolean(sample.charging),
            });
          }} />
        <LiveHardwareTelemetry
          intervalMs={15000}
          refresh={0}
          onSnapshot={(snap) => updateAgentHardwareSnapshot(snap)}
          style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
        />
      </If>
      <If when={motionActive()}>
        <MotionSensor style={{ position: "absolute", top: 0, left: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
          onSample={(sample) => { if (motionActive()) {
            store.receiveNixMotion(sample);
            if (duoActive() && sample.ms - lastMotion >= 70 && !outgoing.length) {
              lastMotion=sample.ms;
              const point=store.nixMotionGaze();
              replyDuo({type:"motion",x:point.x,y:point.y});
            }
          } }} />
      </If>
      <If when={platform.os === "android" && store.activeSpace() === "face" && Boolean(store.activeStage())}>
        <DuoPluginSurface activeStage={store.activeStage()} getPluginViewContext={id=>store.pluginViewContext(id)}
          onExitStage={id=>store.exitPluginStage(id)} onReportStageCrash={(id,slot,error)=>store.reportPluginStageCrash(id,slot,error)} />
      </If>
      <If when={platform.os === "android" && managementMounted()}>
        <RetainedPage active={store.activeSpace() !== "face"}>
          <ManagementShell store={store} landscape={landscape()} cutoutInsets={missingCutout()}
            onNewConversation={startConversation} duoBack={backDuoDetail} duoName={duoName()}
            duoAccent={duoAccent()} duoTint={duoTint()} duoGroup={duoGroup()}
            duoTheme={duoTheme()} duoGlow={duoGlow()} duoHeaderMode={duoHeaderMode()} />
        </RetainedPage>
      </If>
      <If when={platform.os !== "android"}>
      <If when={faceVisible() && store.nixCameraActive() && !responseOpen() && !store.interaction()}>
        <View
          class="absolute flex-row flex-wrap justify-end gap-2"
          style={{
            zIndex: 90,
            top: safeArea().top + 62,
            left: safeArea().left + missingCutout().left + 12,
            right: safeArea().right + missingCutout().right + 12,
          }}
        >
          <ActionButton compact={true} label={t("nixSelfie")} disabled={store.nixCameraBusy()} onPress={() => void store.takeNixPhoto()} />
          <ActionButton compact={true} label={t("nixLookScene")} disabled={store.nixCameraBusy()} onPress={() => void store.lookWithNixCamera({ facing: "front", mode: "describe" })} />
          <ActionButton compact={true} label={t("nixStopGestures")} onPress={store.stopNixCamera} />
        </View>
      </If>
      <RetainedPage active={store.activeSpace() !== "face"}>
        <ManagementShell
          store={store}
          cutoutInsets={missingCutout()}
          landscape={landscape()}
          onNewConversation={startConversation}
          onOpenFaceTools={useFaceTools() ? () => { store.backToFace(); faceToolsOpen.set(true); } : undefined}
        />
      </RetainedPage>
      <If when={chatVisible()}>
        <NixChatView
          turns={turns()}
          draft={draft()}
          model={activeModel()}
          localModel={noraAvailable() ? formatLocalModelBadge(localAiStatus()) : undefined}
          busy={store.busy()}
          ready={store.ready()}
          status={store.status()}
          cutoutInsets={missingCutout()}
          onClose={() => compose.set(false)}
          onModels={() => {
            compose.set(false);
            store.openSpace("models");
          }}
          onNew={startConversation}
          onStop={() => void store.stop()}
          onChange={(value) => draft.set(value)}
          onSend={() => void send()}
        />
      </If>
      <If when={sketchOpen()}>
        <NixSketchView
          model={sketchModel()}
          eyeColor={store.nixEyeColor()}
          cutoutInsets={missingCutout()}
          analyze={store.analyzeNixSketch}
          onClose={() => sketchOpen.set(false)}
          onModels={() => {
            sketchOpen.set(false);
            store.openSpace("models");
          }}
        />
      </If>

      </If>
      {/* Global View Response Modal */}
      <NixPermissionPrompt
        prompt={nixPendingPermissionPrompt()}
        onRespond={respondToPermissionPrompt}
      />
      <Panel
        open={responseOpen()}
        title={t("looisReply")}
        onClose={() => responseOpen.set(false)}
        height={500}
      >
        <View selectable={true}>
          <Text class="text-foreground text-base">{responseText()}</Text>
        </View>
      </Panel>

      {/* Native Android in-app GGUF & multimodal pack downloader (persists across screens) */}
      <If when={platform.os === "android"}>
        <NativeModelDownloader
          command={nativeDownloadCommand()}
          style={{ width: 1, height: 1, opacity: 0 }}
          onProgress={(ev) => handleNativeDownloadProgress(ev)}
        />
      </If>

      <If when={platform.os === "android"}>
        <Duo shown={duoActive()} nixTone={tone("nix")} amberTone={tone("amber")} packet={duoPacket()} photo={store.googleSession()?.photoUrl || ""} onCommand={event => onDuo(event.data)}
          style={{ position:"absolute", top:0, left:0, right:0, bottom:keyboardFrame().height,
            pointerEvents: duoActive() ? "auto" : "none" }} />
      </If>
      {/* Módulo 3 — AmberDex (Modo Mesa / Smart Display com proteção OLED) */}
      <If when={dockModeActive()}>
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 120,
            backgroundColor: nixPureBlackOled() ? "#000000" : "#07050a",
          }}
        >
          <NixDockModeView
            active={dockModeActive()}
            config={smartDisplayConfig()}
            organicFaceEngine={organicFaceEngine}
            amberFacePlayer={amberFacePlayer}
            faceConfig={store.nixLook().face}
            eyeColor={store.nixEyeColor()}
            eyeTint={store.nixLook().colors.eyes}
            timers={activeTimerSnapshots()}
            nextEvent={selectNextAgendaEvent(store.nixAgendaEvents())}
            wakeListening={wakeServiceStatus().listening}
            wakeStatusText={wakeServiceStatus().reason}
            batteryPercent={latestBatteryState().percent}
            charging={latestBatteryState().charging}
            lastCaption={dockLastCaption()}
            onSwitchCharacter={(next) => setActiveCharacter(next)}
            onCancelTimer={(id) => {
              nixTimerManager.cancelTimer(id);
              refreshTimerSnapshots();
            }}
            onPressMic={() => {
              if (platform.os === "android" && !hasInstalledWhisperPack(nixAudioStatus().installedHearingModels)) {
                wakeTurnActive = smartDisplayConfig().alexaModeEnabled;
                startHandsFreeUtterance();
              } else {
                handleNormalMicPress();
              }
            }}
            onExitDock={() => dockModeActive.set(false)}
          />
        </View>
      </If>
      {/* Global Interactive Security & Question Modal */}
      <If when={platform.os !== "android"}>
      <NixOnboardingWizard
        open={onboardingOpen()}
        initialName={store.nixLook().name || "NIX"}
        initialEyeColor={store.nixEyeColor()}
        onApplyPersonalization={(name, eyeColor) => {
          void store.setNixLook({ ...store.nixLook(), name }).catch(() => {});
          void store.setNixEyeColor(eyeColor).catch(() => {});
        }}
        onSelectCpuFallback={() => {
          dispatchLocalAiControl({ action: "setBackend", backend: "CPU" });
        }}
        onComplete={completeOnboarding}
      />
      </If>

      <Panel
        open={Boolean(store.interaction())}
        title={
          store.interaction()?.kind === "approval"
            ? t("allowThisAction")
            : t("looiNeedsYourAnswer")
        }
        dismissible={false}
        onClose={() => {
          void store.stop();
        }}
      >
        <If
          when={store.interaction()?.kind === "approval"}
          else={
            <View>
              <View class="gap-4">
                <Each of={questions()} key={(question) => question.id}>
                  {(question) => (
                    <View class="gap-2">
                      <TextField
                        label={question().question}
                        value={questionAnswers()[question().id] ?? ""}
                        onChange={(value) =>
                          questionAnswers.update((previous) => ({
                            ...previous,
                            [question().id]: value,
                          }))
                        }
                      />
                      <If when={question().options?.length}>
                        <Text class="text-muted-foreground text-sm">
                          {question()
                            .options?.map((option) => option.label)
                            .join(" / ")}
                        </Text>
                      </If>
                    </View>
                  )}
                </Each>
              </View>
            </View>
          }
        >
          <Text class="text-foreground text-lg font-semibold">
            {approvalLabel()}
          </Text>
          <Text class="text-foreground text-base">
            {String(
              store.interaction()?.details.command ??
                store.interaction()?.details.message ??
                store.interaction()?.details.path ??
                store.interaction()?.details.toolName ??
                t("localAction"),
            )}
          </Text>
          <If when={store.interaction()?.details.operation === "write"}>
            <Text class="text-muted-foreground text-sm">{t("contentToWrite")}</Text>
            <View class="rounded-xl bg-background p-3" selectable={true}>
              <Text class="text-foreground text-sm font-mono">
                {String(store.interaction()?.details.content ?? "")}
              </Text>
            </View>
          </If>
          <Text class="text-muted-foreground text-sm">
            {t("allowThisActionOnceYouCanDecline")}</Text>
        </If>
        <View class="flex-row justify-end gap-3 pt-2">
          <ActionButton
            label={
              store.interaction()?.kind === "approval" ? t("decline") : t("stopTask")
            }
            onPress={() => {
              if (store.interaction()?.kind === "approval")
                store.approve(false);
              else void store.stop();
            }}
          />
          <ActionButton
            label={
              store.interaction()?.kind === "approval" ? t("allowOnce") : t("submitAnswer")
            }
            kind="primary"
            disabled={
              store.interaction()?.kind === "question" &&
              (!questions().length ||
                questions().some(
                  (question) => !questionAnswers()[question.id]?.trim(),
                ))
            }
            onPress={() => {
              if (store.interaction()?.kind === "approval") store.approve(true);
              else
                store.answer(
                  questions().map((question) => ({
                    id: question.id,
                    selected: [],
                    custom: questionAnswers()[question.id],
                  })),
                );
            }}
          />
        </View>
      </Panel>
    </View>
  );
}
mount(App);
