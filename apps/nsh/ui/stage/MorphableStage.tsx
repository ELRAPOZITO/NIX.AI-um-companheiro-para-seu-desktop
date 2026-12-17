import {
  Animated,
  Canvas,
  cleanup,
  computed,
  createAnimatedValue,
  createMotion,
  effect,
  ErrorBoundary,
  keyboardFrame,
  lifecycle,
  reduceMotion,
  safeArea,
  signal,
  Text,
  token,
  View,
  windowSize,
  type JSX,
} from "nsh";
import { Button, Input } from "nsh/base";
import { formatDate, localized, t } from "../../i18n";
import { isEyeAnimation, isNixIdleScene, nixSmoothstep, sampleNixScene, type NixScenePlayback } from "../../nix-interactions";
import { blendNixEyeMotion, neutralNixBlendedEyeMotion, type NixBlendedEyeMotion } from "../../nix-eye-animation";
import { centeredNixGaze, followNixGaze, type NixGaze } from "../../nix-motion";
import type { NixEyeColor, NixOpeningFrame } from "../../nix-eye-style";
import type { VoiceState } from "../../generated/looi-runtime.js";
import type {
  FaceStagePosture,
  PluginStagePresentation,
  ResumableStageView,
  StageDrawerDetent,
} from "../../runtime/plugins/shared-types";
import {
  LightToast,
  LiveVoiceButton,
  WakeGuideBar,
} from "../Controls";
import { getPluginUiModule } from "../plugins/registry";
import type { PluginViewContext } from "../plugins/ui-contracts";
import { RobotFace, type FaceVisualState } from "../RobotFace";
import {
  computeStageLayout,
  nextCycledDrawerDetent,
  resolveSnapDrawerDetent,
  STAGE_BASE_PILL_HEIGHT,
  STAGE_BASE_PILL_WIDTH,
} from "./posture-geometry";

export type StageSlotName = "StageCanvas" | "StageCompanion" | "StageCapsule" | "StageDrawer";

export interface ActiveStageLeaseView {
  readonly pluginId: string;
  readonly revision?: number;
  readonly presentation: PluginStagePresentation;
}

import { NixScene } from "../NixScene";
import { NixAgendaView, type NixAgendaViewProps } from "../NixAgendaView";
import { ActionIcon } from "../HomeIcons";
import { drawNixStageBackdrop, NixBrandBadge, nixStageAccent, nixStageInk, nixStageMuted, nixStageOutline, nixStagePill } from "../NixStageChrome";
import { NixQuickMenu } from "../NixQuickMenu";
import { NixOrganicFace } from "../NixOrganicFace";
import { NixCompactSideChat } from "../NixCompactSideChat";
import type { NixChatTurn } from "../NixChatView";
import { NixSoftGlowIcon, NixSoftGlowSurface, resolveSoftGlowPalette } from "../NixSoftGlow";
import type { NixResolvedTier } from "../../nix-intelligence-router";
import type { NixCameraFacing } from "../../nix-local-vision";
import { computeTopBarCornerInsets, type NormalMicPhase } from "../../nix-normal-mic";
import {
  computeCompactChatLayout,
  resolveConversationVisibility,
} from "../../nix-compact-chat";
import type { NixFaceConfig, NixOrganicFaceEngine } from "../../nix-organic-face-physics";

interface FaceComposer {
  readonly draft: string;
  readonly placeholder?: string;
  readonly maxLength?: number;
  readonly onChange: (value: string) => void;
  readonly onSend: () => void;
  readonly onStop: () => void;
  readonly onVoice: () => void;
}

export interface MorphableStageProps {
  readonly active: boolean;
  readonly ready: boolean;
  readonly busy: boolean;
  readonly cutoutInsets?: { readonly left: number; readonly right: number };
  readonly faceState: FaceVisualState;
  readonly agenda?: NixAgendaViewProps;
  readonly nixScene?: NixScenePlayback | null;
  readonly nixClock?: boolean;
  readonly nixWeather?: string;
  readonly nixMotionGaze?: NixGaze;
  readonly eyeColor?: NixEyeColor;
  readonly eyeTint?: string;
  readonly themeAccent?: string;
  readonly background?: string;
  readonly companionName?: string;
  readonly opening?: NixOpeningFrame;
  readonly onNixInteraction?: (side?: -1 | 1) => void;
  readonly organicFaceEngine?: NixOrganicFaceEngine;
  readonly faceConfig?: NixFaceConfig;
  readonly statusText: string;
  readonly toastText: string;
  readonly voiceState: VoiceState;
  readonly voiceAudioLevel: number;
  readonly voiceProviderLabel: string;
  readonly wakeGuideDismissed: boolean;
  readonly responseText: string;
  readonly composer?: FaceComposer;
  readonly chatTurns?: readonly NixChatTurn[];
  readonly showConversationBar?: boolean;
  readonly activityBanner?: string | null;
  readonly onToggleConversationBar?: () => void;
  readonly normalMicPhase?: NormalMicPhase;
  readonly onPressNormalMic?: () => void;
  readonly showLevelSelector?: boolean;
  readonly onSelectIntelligenceLevel?: (level: NixResolvedTier) => void;
  readonly onRollbackIntelligenceModel?: () => void;
  readonly onCaptureVisionPhoto?: (facing: NixCameraFacing) => void;
  readonly onPickGalleryImage?: () => void;
  readonly onAskVision?: () => void;
  readonly onClearVisionImage?: () => void;
  readonly onSwitchToMultimodalTemp?: (modelName: string) => void;
  readonly onRestoreVisionPreviousTier?: () => void;
  readonly onInterruptOfflineSpeech?: () => void;
  readonly onStartOnlineLive?: () => void;
  readonly onlineLiveKeyConfigured?: boolean;
  readonly onOpenVoiceSettings?: () => void;
  readonly onOpenInternetSettings?: () => void;
  readonly composeOpen?: boolean;
  readonly composeDraft?: string;
  readonly activeStage: ActiveStageLeaseView | null;
  readonly resumableStage?: ResumableStageView | null;
  readonly getPluginViewContext: (pluginId: string) => PluginViewContext<any, any>;
  readonly onToggleVoice: () => void;
  readonly onToggleCompose: () => void;
  readonly onOpenAgenda?: () => void;
  readonly onOpenSketch?: () => void;
  readonly onChangeDraft?: (value: string) => void;
  readonly onSubmitDraft?: () => void;
  readonly onOpenSettings: () => void;
  readonly toolsOpen?: boolean;
  readonly onToggleTools?: () => void;
  readonly onOpenResponse: () => void;
  readonly onExitStage: (pluginId?: string) => void;
  readonly onResumeStage?: (pluginId: string) => void;
  readonly registerBackInterceptor?: (fn: (() => boolean) | null) => void;
  readonly onReportStageCrash: (
    pluginId: string,
    slot: StageSlotName,
    error: unknown,
  ) => void;
}

const FULL_POSTURE: FaceStagePosture = { kind: "full" };
const AGENDA_POSTURE: FaceStagePosture = { kind: "split_left", widthRatio: 0.35 };

function HomeHeaderIcon(props: {
  kind: "chat" | "pen" | "calendar" | "settings" | "exit" | "chevronDown" | "send";
  active?: boolean;
  floating?: boolean;
}) {
  return (
    <Canvas
      class="w-5 h-5"
      style={{ pointerEvents: "none" }}
      draw={(cx, size) => {
        cx.clearRect(0, 0, size.width, size.height);
        cx.save();
        cx.scale(size.width / 24, size.height / 24);
        cx.strokeStyle = props.floating ? nixStageInk : token(props.active ? "stage-pill-fg" : "stage-muted");
        cx.lineWidth = 1.85;
        cx.lineCap = "round";
        cx.lineJoin = "round";

        if (props.kind === "send") {
          cx.strokeStyle = "#2c1a44";
          cx.beginPath();
          cx.moveTo(12, 19);
          cx.lineTo(12, 5);
          cx.moveTo(6, 11);
          cx.lineTo(12, 5);
          cx.lineTo(18, 11);
          cx.stroke();
        } else if (props.kind === "chat") {
          cx.beginPath();
          cx.moveTo(7, 4.5);
          cx.lineTo(17, 4.5);
          cx.quadraticCurveTo(20.5, 4.5, 20.5, 8);
          cx.lineTo(20.5, 14.5);
          cx.quadraticCurveTo(20.5, 18, 17, 18);
          cx.lineTo(10, 18);
          cx.lineTo(5, 21);
          cx.lineTo(5, 17.5);
          cx.quadraticCurveTo(3.5, 16.5, 3.5, 14.5);
          cx.lineTo(3.5, 8);
          cx.quadraticCurveTo(3.5, 4.5, 7, 4.5);
          cx.closePath();
          cx.stroke();
          cx.beginPath();
          cx.moveTo(8, 10);
          cx.lineTo(16, 10);
          cx.moveTo(8, 13.5);
          cx.lineTo(13.5, 13.5);
          cx.stroke();
        } else if (props.kind === "calendar") {
          cx.strokeRect(4, 6, 16, 14);
          cx.beginPath();
          cx.moveTo(4, 10);
          cx.lineTo(20, 10);
          cx.moveTo(8, 4);
          cx.lineTo(8, 7);
          cx.moveTo(16, 4);
          cx.lineTo(16, 7);
          cx.stroke();
        } else if (props.kind === "pen") {
          cx.beginPath();
          cx.moveTo(4, 20);
          cx.lineTo(6, 14.5);
          cx.lineTo(16.6, 3.9);
          cx.quadraticCurveTo(18, 2.5, 19.4, 3.9);
          cx.lineTo(20.1, 4.6);
          cx.quadraticCurveTo(21.5, 6, 20.1, 7.4);
          cx.lineTo(9.5, 18);
          cx.closePath();
          cx.moveTo(14.7, 5.8);
          cx.lineTo(18.2, 9.3);
          cx.stroke();
        } else if (props.kind === "settings") {
          cx.beginPath();
          for (let tooth = 0; tooth < 8; tooth++) {
            for (let edge = 0; edge < 4; edge++) {
              const angle = ((tooth * 4 + edge) * Math.PI) / 16 - Math.PI / 2;
              const radius = edge === 1 || edge === 2 ? 10 : 7.7;
              const x = 12 + Math.cos(angle) * radius;
              const y = 12 + Math.sin(angle) * radius;
              if (tooth === 0 && edge === 0) cx.moveTo(x, y);
              else cx.lineTo(x, y);
            }
          }
          cx.closePath();
          cx.stroke();
          cx.beginPath();
          cx.arc(12, 12, 3, 0, Math.PI * 2);
          cx.stroke();
        } else if (props.kind === "exit") {
          cx.strokeStyle = token("stage-pill-fg");
          cx.beginPath();
          cx.moveTo(7.5, 7.5);
          cx.lineTo(16.5, 16.5);
          cx.moveTo(16.5, 7.5);
          cx.lineTo(7.5, 16.5);
          cx.stroke();
        } else {
          cx.beginPath();
          cx.moveTo(6.5, 9.5);
          cx.lineTo(12, 15);
          cx.lineTo(17.5, 9.5);
          cx.stroke();
        }
        cx.restore();
      }}
    />
  );
}

function PluginStageSlotBoundary(props: {
  pluginId: string;
  slot: StageSlotName;
  onCrash: (pluginId: string, slot: StageSlotName, error: unknown) => void;
  children: JSX.Element;
}) {
  let reported = false;
  return (
    <ErrorBoundary
      fallback={(error) => {
        if (!reported) {
          reported = true;
          const id = props.pluginId;
          const slot = props.slot;
          void Promise.resolve().then(() => {
            props.onCrash(id, slot, error);
          });
        }
        return <View style={{ pointerEvents: "none" }} />;
      }}
    >
      {props.children}
    </ErrorBoundary>
  );
}

/** Somente os espaços da extensão ativa, sem a interface do rosto de fundo. */
export function DuoPluginSurface(props: Pick<MorphableStageProps, "activeStage" | "getPluginViewContext" | "onExitStage" | "onReportStageCrash">) {
  const ids = computed(() => props.activeStage ? [props.activeStage.pluginId] : []);
  return (
    <View class="flex-1 min-h-0 px-3" style={{paddingTop:safeArea().top+12,paddingBottom:safeArea().bottom+12, backgroundColor:"#090916"}}>
      <Each of={ids()} key={id=>id}>{id=>{
        const pluginId=id();
        const ctx=props.getPluginViewContext(pluginId);
        const ui=getPluginUiModule(pluginId);
        const capsule=ui?.StageCapsule;
        const body=ui?.StageCanvas;
        const drawer=ui?.StageDrawer;
        const size=signal<StageDrawerDetent>("medium");
        return (
          <View class="flex-1 min-h-0 gap-2">
            <View class="flex-row items-center justify-between">
              <Button onPress={()=>props.onExitStage(pluginId)} class="min-h-11 rounded-full bg-manager-glass px-4 justify-center">
                <Text class="text-foreground font-bold">Voltar</Text>
              </Button>
              <If when={Boolean(capsule)}>{()=>{
                const Comp=capsule!;
                return <PluginStageSlotBoundary pluginId={pluginId} slot="StageCapsule" onCrash={props.onReportStageCrash}><Comp ctx={ctx}/></PluginStageSlotBoundary>;
              }}</If>
              <If when={Boolean(drawer)}>
                <Button onPress={()=>size.set(size()==="closed"?"medium":"closed")} class="min-h-11 rounded-full bg-manager-glass px-4 justify-center">
                  <Text class="text-foreground">Ações</Text>
                </Button>
              </If>
            </View>
            <If when={Boolean(body) && size()!=="large"}>{()=>{
              const Comp=body!;
              return <View class="flex-1 min-h-0"><PluginStageSlotBoundary pluginId={pluginId} slot="StageCanvas" onCrash={props.onReportStageCrash}><Comp ctx={ctx}/></PluginStageSlotBoundary></View>;
            }}</If>
            <If when={Boolean(drawer) && size()!=="closed"}>{()=>{
              const Comp=drawer!;
              return <View class="flex-1 min-h-0 rounded-2xl bg-manager-glass p-2"><PluginStageSlotBoundary pluginId={pluginId} slot="StageDrawer" onCrash={props.onReportStageCrash}><Comp ctx={ctx} detent={size} requestDetent={value=>size.set(value)}/></PluginStageSlotBoundary></View>;
            }}</If>
          </View>
        );
      }}</Each>
    </View>
  );
}

function serializeStageLeaseIdentity(stage: ActiveStageLeaseView | null): string {
  if (!stage) return "";
  if (stage.revision !== undefined) {
    return `${stage.pluginId}#rev:${stage.revision}`;
  }
  const p = stage.presentation;
  return `${stage.pluginId}#${p.active ? "1" : "0"}:${p.drawerDetent}:${
    p.capsulePlacement ?? "below_top"
  }:${p.allowUserSwipeCollapse === false ? "0" : "1"}:${
    p.hideDefaultDock ? "1" : "0"
  }:${JSON.stringify(p.facePosture)}`;
}

/**
 * Landscape Morphable First-Screen Stage Compositor:
 * Keeps a single persistent `<RobotFace />` mounted across all 5 `FaceStagePosture`s,
 * hosts isolated plugin `StageCanvas` / `StageCapsule` / 4-detent `StageDrawer` slots,
 * and enforces an unblockable top-right host safety & exit bar.
 */
export function MorphableStage(props: MorphableStageProps) {
  // User-driven drawer detent override; resets only when plugin pushes a new presentation revision or exits stage.
  const userDetentOverride = signal<StageDrawerDetent | null>(null);
  let lastStageIdentity = "";

  const DETENT_RANK: Record<StageDrawerDetent, number> = {
    closed: 0,
    peek: 1,
    medium: 2,
    large: 3,
  };

  effect(() => {
    const nextIdentity = serializeStageLeaseIdentity(props.activeStage);
    if (nextIdentity !== lastStageIdentity) {
      lastStageIdentity = nextIdentity;
      userDetentOverride.set(null);
    }
  });

  const effectiveInsets = computed(() => {
    const sa = safeArea();
    const cutout = props.cutoutInsets;
    return {
      top: sa.top,
      bottom: sa.bottom,
      left: sa.left + (cutout?.left ?? 0),
      right: sa.right + (cutout?.right ?? 0),
    };
  });

  // Alinhamento simétrico dos botões circulares dos cantos superiores:
  // Em paisagem a câmera frontal fica centralizada verticalmente na lateral, não nos cantos superiores;
  // `computeTopBarCornerInsets` elimina o deslocamento assimétrico do botão superior esquerdo.
  const topCornerInsets = computed(() => {
    const sa = safeArea();
    const ws = windowSize();
    return computeTopBarCornerInsets({
      width: ws.width,
      height: ws.height,
      safeLeft: sa.left,
      safeRight: sa.right,
      baseMargin: 16,
    });
  });
  const topCornerLeft = computed(() => topCornerInsets().left);
  const topCornerRight = computed(() => topCornerInsets().right);

  const activePluginIds = computed(() => {
    const stage = props.activeStage;
    return stage && stage.presentation.active ? [stage.pluginId] : [];
  });

  const activeUiModule = computed(() => {
    const stage = props.activeStage;
    if (!stage || !stage.presentation.active) return undefined;
    return getPluginUiModule(stage.pluginId);
  });

  const hasStageDrawer = computed(() =>
    Boolean(activeUiModule()?.StageDrawer),
  );

  const hasStageCapsule = computed(() =>
    Boolean(activeUiModule()?.StageCapsule),
  );

  const hasStageCompanion = computed(() =>
    Boolean(activeUiModule()?.StageCompanion),
  );

  const portraitAgenda = () => Boolean(props.agenda) && !props.activeStage &&
    windowSize().height >= windowSize().width;
  const agendaTop = () => effectiveInsets().top + Math.round(windowSize().height * (keyboardFrame().height > 0 ? .17 : .30));
  const effectivePosture = computed<FaceStagePosture>(() => {
    const stage = props.activeStage;
    if (!stage || !stage.presentation.active) return props.agenda && !portraitAgenda() ? AGENDA_POSTURE : FULL_POSTURE;
    return stage.presentation.facePosture;
  });

  const capsulePlacement = computed<"below_top" | "top_bar">(() =>
    props.activeStage?.presentation.capsulePlacement ?? "below_top",
  );

  const effectiveDrawerDetent = computed<StageDrawerDetent>(() => {
    const stage = props.activeStage;
    if (!stage || !stage.presentation.active || !hasStageDrawer()) {
      return "closed";
    }
    return userDetentOverride() ?? stage.presentation.drawerDetent;
  });

  const allowUserSwipeCollapse = computed(() => {
    const stage = props.activeStage;
    if (!stage) return true;
    return stage.presentation.allowUserSwipeCollapse !== false;
  });

  props.registerBackInterceptor?.(() => {
    const stage = props.activeStage;
    if (!stage || !stage.presentation.active || !hasStageDrawer()) {
      return false;
    }
    const current = effectiveDrawerDetent();
    const baseline = stage.presentation.drawerDetent;
    if (DETENT_RANK[current] > DETENT_RANK[baseline]) {
      userDetentOverride.set(null);
      return true;
    }
    return false;
  });
  cleanup(() => props.registerBackInterceptor?.(null));

  const layout = computed(() => {
    const metrics = computeStageLayout({
      viewport: windowSize(),
      insets: effectiveInsets(),
      posture: effectivePosture(),
      drawerDetent: effectiveDrawerDetent(),
      hasDrawer: hasStageDrawer(),
      hasCapsule: hasStageCapsule(),
      capsulePlacement: capsulePlacement(),
      hasCompanion: hasStageCompanion(),
    });
    if (!portraitAgenda()) return metrics;
    const centerY = (effectiveInsets().top + agendaTop()) / 2;
    return { ...metrics, face: { ...metrics.face, scale: .68,
      translateY: metrics.face.translateY + centerY - metrics.face.targetCenterY, targetCenterY: centerY } };
  });

  // Prevent glass-on-glass text ghosting when StageDrawer rises across the StageCapsule band
  const capsuleOccludedByDrawer = computed(() => {
    const m = layout();
    if (m.drawer.visibleHeight <= 0) return false;
    const drawerTopY = windowSize().height - m.drawer.visibleHeight;
    return drawerTopY <= m.capsule.top + 36;
  });

  // Persistent native animated channels for single-instance RobotFace & Pill Chrome
  const faceTx = createAnimatedValue(0);
  const faceTy = createAnimatedValue(0);
  const faceScale = createAnimatedValue(1);
  const pillTx = createAnimatedValue(0);
  const pillTy = createAnimatedValue(0);
  const pillScale = createAnimatedValue(1);
  const pillOpacity = createAnimatedValue(0);

  let faceInitialized = false;
  let lastFaceTarget = {
    tx: 0,
    ty: 0,
    scale: 1,
    pillTx: 0,
    pillTy: 0,
    pillScale: 1,
    pillOpacity: 0,
  };

  effect(() => {
    const m = layout().face;
    const instant = !faceInitialized || !props.active || reduceMotion();
    const changed =
      !faceInitialized ||
      Math.abs(m.translateX - lastFaceTarget.tx) > 0.25 ||
      Math.abs(m.translateY - lastFaceTarget.ty) > 0.25 ||
      Math.abs(m.scale - lastFaceTarget.scale) > 0.002 ||
      Math.abs(m.pillTranslateX - lastFaceTarget.pillTx) > 0.25 ||
      Math.abs(m.pillTranslateY - lastFaceTarget.pillTy) > 0.25 ||
      Math.abs(m.pillScale - lastFaceTarget.pillScale) > 0.002 ||
      Math.abs(m.pillOpacity - lastFaceTarget.pillOpacity) > 0.01;

    if (!changed) return;
    lastFaceTarget = {
      tx: m.translateX,
      ty: m.translateY,
      scale: m.scale,
      pillTx: m.pillTranslateX,
      pillTy: m.pillTranslateY,
      pillScale: m.pillScale,
      pillOpacity: m.pillOpacity,
    };
    faceInitialized = true;

    if (instant) {
      faceTx.set(m.translateX);
      faceTy.set(m.translateY);
      faceScale.set(m.scale);
      pillTx.set(m.pillTranslateX);
      pillTy.set(m.pillTranslateY);
      pillScale.set(m.pillScale);
      pillOpacity.set(m.pillOpacity);
      return;
    }

    const springCfg = { stiffness: 280, damping: 30, mass: 1 };
    void faceTx.spring(m.translateX, springCfg);
    void faceTy.spring(m.translateY, springCfg);
    void faceScale.spring(m.scale, springCfg);
    void pillTx.spring(m.pillTranslateX, springCfg);
    void pillTy.spring(m.pillTranslateY, springCfg);
    void pillScale.spring(m.pillScale, springCfg);
    void pillOpacity.timing(m.pillOpacity, { duration: 180, easing: "easeOut" });
  });

  // 4-detent drawer FLIP animated Y & gesture pan channel:
  // Layout sets exact resting height once per detent change (keeping native & headless hit-test bounds exact),
  // while FLIP delta + pan animate purely via GPU translateY -> 0 with zero per-frame layout passes.
  const drawerFlipTy = createAnimatedValue(0);
  const drawerPanY = createAnimatedValue(0);
  const drawerVisualTy = Animated.add(drawerFlipTy, drawerPanY);

  let drawerInitialized = false;
  let lastVisibleDrawerHeight = 0;
  let panStartDetent: StageDrawerDetent = "peek";
  let pendingInitialFlipTy: number | undefined;
  let pendingPanVelocityY: number | undefined;

  effect(() => {
    const nextHeight = layout().drawer.visibleHeight;
    const instant = !drawerInitialized || !props.active || reduceMotion();
    if (
      Math.abs(nextHeight - lastVisibleDrawerHeight) <= 0.5 &&
      pendingInitialFlipTy === undefined &&
      drawerInitialized
    ) {
      pendingPanVelocityY = undefined;
      return;
    }
    const deltaFromPrevious =
      pendingInitialFlipTy ?? nextHeight - lastVisibleDrawerHeight;
    pendingInitialFlipTy = undefined;
    lastVisibleDrawerHeight = nextHeight;
    drawerInitialized = true;
    drawerPanY.set(0);

    if (instant || nextHeight === 0) {
      pendingPanVelocityY = undefined;
      drawerFlipTy.set(0);
    } else {
      // Invert: start from previous visual top edge and spring smoothly to 0
      drawerFlipTy.set(deltaFromPrevious);
      const velocity = pendingPanVelocityY;
      pendingPanVelocityY = undefined;
      void drawerFlipTy.spring(0, {
        stiffness: 320,
        damping: 32,
        mass: 1,
        ...(velocity !== undefined ? { velocity } : {}),
      });
    }
  });

  const voiceActive = () =>
    ["connecting", "listening", "speaking"].includes(props.voiceState.phase);

  const canPlayScene = () => props.active && props.ready && !props.activeStage && !props.opening &&
    !props.composeOpen && lifecycle() === "active" && !reduceMotion();
  const canTouchFace = () => canPlayScene() && !props.agenda && !voiceActive() && !props.busy && Boolean(props.onNixInteraction);
  const finger = signal<{ x: number; y: number } | null>(null);
  const releasedAt = signal<number | null>(null);
  let touchStart: { x: number; y: number } | undefined;
  let touchSide: -1 | 1 | undefined;
  let suppressPressUntil = 0;
  const releaseMs = 380;

  function trackFinger(pageX: number, pageY: number) {
    if (!touchStart) return;
    if (!finger() && Math.hypot(pageX - touchStart.x, pageY - touchStart.y) < 10) return;
    touchSide = undefined;
    const { width, height } = windowSize();
    finger.set({
      x: Math.max(-1, Math.min(1, (pageX - width / 2) / (width * 0.34))),
      y: Math.max(-1, Math.min(1, (height / 2 - pageY) / (height * 0.23))),
    });
  }

  function releaseFinger() {
    touchStart = undefined;
    if (finger() && releasedAt() === null) {
      const now = Date.now();
      suppressPressUntil = now + 180;
      releasedAt.set(now);
    }
  }

  effect(() => {
    if (!canTouchFace()) {
      touchStart = undefined;
      touchSide = undefined;
      finger.set(null);
      releasedAt.set(null);
    }
  });

  const conversationActive = () => voiceActive() || props.busy;
  const scene = computed(() => {
    const current = props.nixScene;
    if (!current || !canPlayScene() || (props.agenda && current.kind !== "cheer")) return null;
    if (current.eyes) return current.eyes.conversation === conversationActive() ? current : null;
    if (isNixIdleScene(current.kind) && conversationActive()) return null;
    return current;
  });
  const sceneClock = signal(Date.now());
  effect(() => {
    const release = releasedAt();
    if (!scene() && release === null) return;
    const tick = () => {
      const now = Date.now();
      sceneClock.set(now);
      if (release !== null && now - release >= releaseMs) {
        finger.set(null);
        releasedAt.set(null);
      }
    };
    tick();
    const timer = setInterval(tick, 24);
    return () => clearInterval(timer);
  });
  const sceneFrame = computed(() => {
    const current = scene();
    return current ? sampleNixScene(current.kind, sceneClock() - current.startedAt, current.mirror, current.eyes) : null;
  });
  const tiltAvailable = computed(() => canPlayScene() && !props.agenda && props.nixMotionGaze !== undefined);
  const displayedTilt = signal(centeredNixGaze);
  let shownTilt = centeredNixGaze;
  let targetTilt = centeredNixGaze;
  let tiltTimer: ReturnType<typeof setInterval> | undefined;
  const stopTilt = () => {
    if (tiltTimer !== undefined) clearInterval(tiltTimer);
    tiltTimer = undefined;
  };
  cleanup(stopTilt);
  effect(() => {
    if (!tiltAvailable()) {
      stopTilt();
      displayedTilt.set(shownTilt = centeredNixGaze);
      return;
    }
    const target = props.nixMotionGaze ?? centeredNixGaze;
    targetTilt = target;
    if (tiltTimer !== undefined || (shownTilt.x === target.x && shownTilt.y === target.y)) return;
    let lastTick = Date.now();
    tiltTimer = setInterval(() => {
      const now = Date.now();
      const step = followNixGaze(shownTilt, targetTilt, now - lastTick);
      lastTick = now;
      if (step !== shownTilt) displayedTilt.set(shownTilt = step);
      if (step.x === targetTilt.x && step.y === targetTilt.y) stopTilt();
    }, 16);
  });
  const rawSceneMotion = computed<NixBlendedEyeMotion | null>(() => {
    if (conversationActive() && !scene()?.eyes?.conversation) return null;
    const frame = sceneFrame();
    const tracked = tiltAvailable();
    const tilt = displayedTilt();
    const visual = frame && tracked ? {
      x: tilt.x + (frame.gaze.x - tilt.x) * frame.weight,
      y: tilt.y + (frame.gaze.y - tilt.y) * frame.weight,
    } : frame?.gaze ?? tilt;
    const weight = tracked ? 1 : frame?.weight ?? 0;
    const target = canTouchFace() ? finger() : null;
    const openness: [number, number] = frame?.eyes ? [frame.eyes.openness[0], frame.eyes.openness[1]] : [1, 1];
    const eyeTilt = frame?.eyes?.tilt ?? 0;
    const eyesWeight = frame?.eyes ? frame.weight : 0;
    if (!target) {
      if (!frame && !tracked) return null;
      return {
        focus: visual,
        weight,
        blink: frame?.blink ?? 0,
        lift: frame?.lift ?? 0,
        openness,
        tilt: eyeTilt,
        eyesWeight,
      };
    }
    const release = releasedAt();
    const hold = release === null ? 1 : 1 - nixSmoothstep((sceneClock() - release) / releaseMs);
    return {
      focus: {
        x: visual.x + (target.x - visual.x) * hold,
        y: visual.y + (target.y - visual.y) * hold,
      },
      weight: Math.max(hold, weight),
      blink: frame?.blink ?? 0,
      lift: frame?.lift ?? 0,
      openness,
      tilt: eyeTilt,
      eyesWeight: eyesWeight * (1 - hold),
    };
  });

  const blendedMotion = signal<NixBlendedEyeMotion>(neutralNixBlendedEyeMotion);
  let shownMotion: NixBlendedEyeMotion = neutralNixBlendedEyeMotion;
  let targetMotion: NixBlendedEyeMotion = neutralNixBlendedEyeMotion;
  let motionBlendTimer: ReturnType<typeof setInterval> | undefined;
  const stopMotionBlend = () => {
    if (motionBlendTimer !== undefined) clearInterval(motionBlendTimer);
    motionBlendTimer = undefined;
  };
  cleanup(stopMotionBlend);

  const motionEqual = (a: NixBlendedEyeMotion, b: NixBlendedEyeMotion) =>
    a.focus.x === b.focus.x && a.focus.y === b.focus.y &&
    a.weight === b.weight && a.blink === b.blink && a.lift === b.lift &&
    a.openness[0] === b.openness[0] && a.openness[1] === b.openness[1] &&
    a.tilt === b.tilt && a.eyesWeight === b.eyesWeight;

  effect(() => {
    const raw = rawSceneMotion();
    if (!canPlayScene()) {
      stopMotionBlend();
      shownMotion = neutralNixBlendedEyeMotion;
      targetMotion = neutralNixBlendedEyeMotion;
      blendedMotion.set(neutralNixBlendedEyeMotion);
      return;
    }
    targetMotion = raw ?? neutralNixBlendedEyeMotion;
    if (motionBlendTimer !== undefined || motionEqual(shownMotion, targetMotion)) return;
    let lastTick = Date.now();
    motionBlendTimer = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(64, Math.max(1, now - lastTick));
      lastTick = now;
      const tau = targetMotion.weight === 0 && targetMotion.eyesWeight === 0 ? 115 : 72;
      const next = blendNixEyeMotion(shownMotion, targetMotion, dt, tau);
      shownMotion = next;
      blendedMotion.set(next);
      if (motionEqual(next, targetMotion)) stopMotionBlend();
    }, 16);
  });

  const sceneMotion = computed(() => {
    const m = blendedMotion();
    if (m.weight <= 0.001 && m.eyesWeight <= 0.001 && m.blink <= 0.001 && Math.abs(m.lift) <= 0.01) {
      return null;
    }
    return {
      focus: m.focus,
      weight: m.weight,
      blink: m.blink,
      lift: m.lift,
      eyes: m.eyesWeight > 0.001 ? { openness: m.openness, tilt: m.tilt, weight: m.eyesWeight } : undefined,
    };
  });

  const showClock = () => props.active && props.ready && props.nixClock &&
    !props.busy && !props.agenda && !props.activeStage && !props.composeOpen && !voiceActive();
  const showWeather = () => Boolean(props.nixWeather) && props.active && props.ready &&
    !props.busy && !props.agenda && !props.activeStage && !props.composeOpen && !voiceActive();
  const time = signal(Date.now());
  effect(() => {
    if (!showClock() || lifecycle() !== "active") return;
    time.set(Date.now());
    const timer = setInterval(() => time.set(Date.now()), 1000);
    return () => clearInterval(timer);
  });

  const showWakeGuide = () => {
    if (props.composeOpen || props.wakeGuideDismissed || voiceActive()) {
      return false;
    }
    const stage = props.activeStage;
    if (stage && stage.presentation.active) {
      if (stage.presentation.hideDefaultDock) return false;
      if (effectiveDrawerDetent() !== "closed") return false;
    }
    return Boolean(props.toolsOpen || props.activeStage || props.resumableStage);
  };
  const floatingChrome = () => !props.activeStage && !props.resumableStage;
  const conversationVisibility = () =>
    resolveConversationVisibility({
      showConversationBar: props.showConversationBar,
      activeStagePresent: Boolean(props.activeStage),
      composeOpen: Boolean(props.composeOpen),
      hasComposer: Boolean(props.composer),
      responseText: props.responseText,
      isListening: props.normalMicPhase === "listening" || props.voiceState.phase === "listening",
      isThinking: props.busy,
      isSpeakingTts: props.normalMicPhase === "speaking" || props.voiceState.phase === "speaking",
    });
  const showComposer = () => conversationVisibility().showCompactSideChat;
  const compactChatLayout = computed(() => {
    const ws = windowSize();
    const ins = effectiveInsets();
    return computeCompactChatLayout({
      width: ws.width,
      height: ws.height,
      open: showComposer(),
      safeTop: ins.top,
      safeBottom: ins.bottom,
      safeLeft: topCornerLeft(),
      safeRight: topCornerRight(),
      keyboardHeight: keyboardFrame().height,
    });
  });
  const voiceButton = (floating: boolean, microphone = false) => (
    <LiveVoiceButton
      phase={props.voiceState.phase}
      idleStyle={floating ? nixStagePill : undefined}
      muted={props.voiceState.muted}
      audioLevel={props.voiceAudioLevel}
      accessibilityLabel={
        props.voiceState.phase === "speaking"
          ? t("interruptPlayback")
          : voiceActive()
            ? t("endLiveVoice")
            : microphone
              ? localized("与 NIX 语音对话", "Talk to NIX live", "Falar com o NIX ao vivo")
              : t("startProviderVoice", { provider: props.voiceProviderLabel })
      }
      disabled={!props.ready}
      showMicrophone={microphone}
      onPress={microphone ? () => props.composer?.onVoice() : props.onToggleVoice}
    />
  );

  const faceControls = (floating: boolean) => (
    <>
      <If when={!showComposer()}>{voiceButton(floating)}</If>
      <If when={props.onOpenSketch}>
        <Button
          testID="nix-sketch-open"
          style={floating ? nixStagePill : undefined}
          accessibilityLabel={localized("用 S Pen 画画", "Draw with S Pen", "Desenhar com a S Pen")}
          onPress={() => props.onOpenSketch?.()}
          class="w-11 h-11 rounded-full border border-stage-pill-border bg-stage-pill-bg items-center justify-center active:opacity-75 focus:border-stage-pill-fg"
        >
          <HomeHeaderIcon kind="pen" floating={floating} />
        </Button>
      </If>
      <If when={props.onOpenAgenda && !props.activeStage}>
        <Button
          testID="nix-open-agenda"
          style={floating ? nixStagePill : undefined}
          accessibilityLabel={localized("打开日程", "Open agenda", "Abrir agenda")}
          onPress={() => props.onOpenAgenda?.()}
          disabled={!props.ready || props.busy}
          class="w-11 h-11 rounded-full border border-stage-pill-border bg-stage-pill-bg items-center justify-center active:opacity-75 focus:border-stage-pill-fg disabled:opacity-40"
        >
          <HomeHeaderIcon kind="calendar" floating={floating} />
        </Button>
      </If>
      <Button
        testID="compose"
        style={floating && !props.composeOpen ? nixStagePill : undefined}
        accessibilityLabel={t("sendAMessageToLooi")}
        selected={props.composeOpen}
        onPress={props.onToggleCompose}
        class="w-11 h-11 rounded-full border border-stage-pill-border bg-stage-pill-bg items-center justify-center active:opacity-75 focus:border-stage-pill-fg"
      >
        <HomeHeaderIcon kind="chat" active={props.composeOpen} floating={floating} />
      </Button>
    </>
  );

  return (
    <View
      testID="morphable-stage"
      accessibilityDescription={`posture:${effectivePosture().kind};detent:${effectiveDrawerDetent()}`}
      class="flex-1 relative overflow-hidden"
    >
      {/* Layer 0: Shared NIX backdrop edge-to-edge (sem moldura externa artificial) */}
      <Canvas
        testID="stage-backdrop"
        class="absolute inset-0"
        style={{ zIndex: 0, pointerEvents: "none" }}
        draw={(cx, size) => {
          cx.clearRect(0, 0, size.width, size.height);
          if (!props.active) return;
          drawNixStageBackdrop(cx, size, props.background);
        }}
      />

      {/* Layer 10: Plugin StageCanvas (isolated per active pluginId) */}
      <Each of={activePluginIds()} key={(id) => id}>
        {(pluginIdAccessor) => {
          const pluginId = pluginIdAccessor();
          const viewCtx = props.getPluginViewContext(pluginId);
          const CanvasSlot = computed(
            () => getPluginUiModule(pluginId)?.StageCanvas,
          );
          return (
            <If when={Boolean(CanvasSlot())}>
              {() => {
                const Comp = CanvasSlot()!;
                const canvasMotion = createMotion(
                  reduceMotion() ? {} : { enter: "fadeIn", duration: 180 },
                );
                return (
                  <View
                    testID="stage-canvas-region"
                    class="absolute"
                    style={{
                      zIndex: 10,
                      top: layout().canvas.top,
                      right: layout().canvas.right,
                      bottom: layout().canvas.bottom,
                      left: layout().canvas.left,
                      opacity: canvasMotion.opacity,
                      pointerEvents: layout().canvasOccludedByDrawer
                        ? "none"
                        : "box-none",
                    }}
                  >
                    <View
                      class="flex-1 min-h-0"
                      style={{
                        opacity: layout().canvasOccludedByDrawer ? 0 : 1,
                        pointerEvents: layout().canvasOccludedByDrawer
                          ? "none"
                          : "box-none",
                      }}
                    >
                      <PluginStageSlotBoundary
                        pluginId={pluginId}
                        slot="StageCanvas"
                        onCrash={props.onReportStageCrash}
                      >
                        <Comp ctx={viewCtx} />
                      </PluginStageSlotBoundary>
                    </View>
                  </View>
                );
              }}
            </If>
          );
        }}
      </Each>

      {/* Layer 14: Optional Pill Chrome Frame synchronized 1:1 with morphed RobotFace */}
      <View
        class="absolute inset-0 items-center justify-center"
        style={{ zIndex: 14, pointerEvents: "none" }}
      >
        <View
          testID="stage-face-pill"
          class="rounded-full border border-stage-pill-border bg-elevated-glass"
          style={{
            width: STAGE_BASE_PILL_WIDTH,
            height: STAGE_BASE_PILL_HEIGHT,
            opacity: pillOpacity,
            pointerEvents: "none",
            transform: [
              { translateX: pillTx },
              { translateY: pillTy },
              { scale: pillScale },
            ],
          }}
        />
      </View>

      {/* Layer 15: Single persistent Organic Face instance (fallback para RobotFace preservado) */}
      <View
        testID="stage-face-layer"
        class="absolute inset-0"
        style={{
          zIndex: 15,
          opacity: props.opening?.opacity ?? 1,
          pointerEvents: "none",
          transform: [
            { translateX: faceTx },
            { translateY: faceTy },
            { scale: faceScale },
          ],
        }}
      >
        <If
          when={Boolean(props.organicFaceEngine && props.faceConfig)}
          else={
            <RobotFace
              active={props.active}
              state={props.faceState}
              eyeColor={props.eyeColor}
              eyeTint={props.eyeTint}
              compactEyeSpacing={floatingChrome()}
              opening={props.opening}
              sceneMotion={sceneMotion()}
              shift={{ dx: 0, dy: 0 }}
              skipBackdrop={true}
              insets={effectiveInsets()}
            />
          }
        >
          <NixOrganicFace
            active={props.active}
            engine={props.organicFaceEngine!}
            config={props.faceConfig!}
            eyeColor={props.eyeColor}
            eyeTint={props.eyeTint}
            opening={props.opening}
            stageOffsetX={compactChatLayout().faceOffsetX}
            stageOffsetY={compactChatLayout().faceOffsetY}
            stageScale={compactChatLayout().faceScale}
            leftObstacleWidth={
              compactChatLayout().mode === "side" && showComposer()
                ? compactChatLayout().panelWidth + topCornerLeft() + 14
                : topCornerLeft() + 48
            }
            topChromeInset={effectiveInsets().top + 62}
            rightSafeInset={topCornerRight() + 12}
          />
        </If>
      </View>

      {/* Layer 16: Split-left Companion slot below RobotFace */}
      <If when={Boolean(sceneFrame() && !isEyeAnimation(sceneFrame()!.kind))}>
        <NixScene frame={sceneFrame()!} cheerOrigin={props.agenda ? {
          x: layout().face.targetCenterX, y: layout().face.targetCenterY,
        } : undefined} />
      </If>
      <If when={Boolean(props.agenda) && !props.activeStage}>
        <View class="absolute" style={{
          zIndex: 28,
          top: portraitAgenda() ? agendaTop() : effectiveInsets().top + 10,
          right: effectiveInsets().right + 12,
          bottom: Math.max(effectiveInsets().bottom, keyboardFrame().height) + 10,
          left: portraitAgenda() ? effectiveInsets().left + 12 : layout().splitLeftBoundaryX + 4,
        }}>
          <NixAgendaView load={props.agenda!.load} saving={props.agenda!.saving}
            onSave={props.agenda!.onSave} onClose={props.agenda!.onClose} />
        </View>
      </If>
      <If when={canTouchFace()}>
        <View class="absolute inset-0 items-center justify-center" style={{ zIndex: 18, pointerEvents: "box-none" }}>
          <View testID="nix-face-interaction"
            role="button"
            accessibilityLabel={localized("与 NIX 互动", "Interact with NIX", "Interagir com o NIX")}
            panActivation={{ activeOffsetX: 8, activeOffsetY: 8 }}
            onResponderGrant={() => true}
            onTouchStart={(event) => {
              touchStart = { x: event.pageX, y: event.pageY };
              touchSide = event.pageX < windowSize().width / 2 ? -1 : 1;
              finger.set(null);
              releasedAt.set(null);
            }}
            onTouchMove={(event) => trackFinger(event.pageX, event.pageY)}
            onTouchEnd={releaseFinger}
            onTouchCancel={() => { touchSide = undefined; releaseFinger(); }}
            onPress={() => {
              if (Date.now() >= suppressPressUntil && (releasedAt() !== null || !finger())) props.onNixInteraction?.(touchSide);
              touchSide = undefined;
            }}
            class="rounded-full border border-transparent focus:border-stage-pill-fg"
            style={{ width: Math.min(560, windowSize().width * 0.68), height: 160 }} />
        </View>
      </If>
      <Each of={activePluginIds()} key={(id) => id}>
        {(pluginIdAccessor) => {
          const pluginId = pluginIdAccessor();
          const viewCtx = props.getPluginViewContext(pluginId);
          const CompanionSlot = computed(
            () => getPluginUiModule(pluginId)?.StageCompanion,
          );
          return (
            <If
              when={
                Boolean(CompanionSlot()) &&
                Boolean(layout().leftCompanion) &&
                !layout().canvasOccludedByDrawer
              }
            >
              {() => {
                const Comp = CompanionSlot()!;
                const companionMotion = createMotion(
                  reduceMotion() ? {} : { enter: "fadeIn", duration: 180 },
                );
                return (
                  <View
                    testID="stage-companion-region"
                    class="absolute items-center justify-start"
                    style={{
                      zIndex: 16,
                      top: layout().leftCompanion?.top ?? 0,
                      right: layout().leftCompanion?.right ?? 0,
                      bottom: layout().leftCompanion?.bottom ?? 0,
                      left: layout().leftCompanion?.left ?? 0,
                      opacity: companionMotion.opacity,
                      pointerEvents: "box-none",
                    }}
                  >
                    <PluginStageSlotBoundary
                      pluginId={pluginId}
                      slot="StageCompanion"
                      onCrash={props.onReportStageCrash}
                    >
                      <Comp ctx={viewCtx} />
                    </PluginStageSlotBoundary>
                  </View>
                );
              }}
            </If>
          );
        }}
      </Each>

      {/* Layer 25: Plugin StageCapsule & 4-Detent StageDrawer */}
      <Each of={activePluginIds()} key={(id) => id}>
        {(pluginIdAccessor) => {
          const pluginId = pluginIdAccessor();
          const viewCtx = props.getPluginViewContext(pluginId);
          const CapsuleSlot = computed(
            () => getPluginUiModule(pluginId)?.StageCapsule,
          );
          const DrawerSlot = computed(
            () => getPluginUiModule(pluginId)?.StageDrawer,
          );
          return (
            <View
              class="absolute inset-0"
              style={{ zIndex: 25, pointerEvents: "box-none" }}
            >
              <If
                when={
                  Boolean(CapsuleSlot()) &&
                  capsulePlacement() !== "top_bar" &&
                  !capsuleOccludedByDrawer()
                }
              >
                {() => {
                  const Comp = CapsuleSlot()!;
                  const capsuleMotion = createMotion(
                    reduceMotion() ? {} : { enter: "fadeIn", duration: 180 },
                  );
                  return (
                    <View
                      testID="stage-capsule-region"
                      class="absolute items-center"
                      style={{
                        top: layout().capsule.top,
                        left: layout().capsule.left,
                        right: layout().capsule.right,
                        opacity: capsuleMotion.opacity,
                        pointerEvents: "box-none",
                      }}
                    >
                      <PluginStageSlotBoundary
                        pluginId={pluginId}
                        slot="StageCapsule"
                        onCrash={props.onReportStageCrash}
                      >
                        <View
                          class="rounded-full border border-stage-pill-border bg-elevated-glass px-3.5 py-1.5"
                          style={{ pointerEvents: "auto" }}
                        >
                          <Comp ctx={viewCtx} />
                        </View>
                      </PluginStageSlotBoundary>
                    </View>
                  );
                }}
              </If>

              <If when={Boolean(DrawerSlot()) && effectiveDrawerDetent() !== "closed"}>
                {() => {
                  const Comp = DrawerSlot()!;
                  return (
                    <View
                      testID="stage-drawer"
                      accessibilityDescription={`detent:${effectiveDrawerDetent()}`}
                      class="absolute bottom-0 rounded-t-3xl border-t border-x border-stage-pill-border bg-ask-bar-bg"
                      style={{
                        left: effectiveInsets().left + 12,
                        right: effectiveInsets().right + 12,
                        height: layout().drawer.visibleHeight,
                        pointerEvents: "auto",
                        transform: [{ translateY: drawerVisualTy }],
                      }}
                    >
                      {/* Seamless bottom continuation skirt: anchors drawer bottom edge to screen bottom during upward drags & large->peek FLIP springs */}
                      <View
                        class="absolute bg-ask-bar-bg border-x border-stage-pill-border"
                        style={{
                          left: -1,
                          right: -1,
                          top: Math.max(0, layout().drawer.visibleHeight - 2),
                          height: layout().drawer.maxHeight + 96,
                          pointerEvents: "none",
                        }}
                      />

                      <View
                        class="flex-1 min-h-0 rounded-t-3xl overflow-hidden"
                        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
                      >
                        {/* Grabber Header Bar (pan across full header; semantic Button for keyboard/accessibility) */}
                        <View
                          pan={{ y: drawerPanY }}
                          onPanStart={() => {
                            panStartDetent = effectiveDrawerDetent();
                          }}
                          onPanEnd={(ev) => {
                            if (ev.cancelled) {
                              drawerPanY.set(0);
                              if (!reduceMotion() && Math.abs(ev.translation.y) > 0.5) {
                                drawerFlipTy.set(ev.translation.y);
                                void drawerFlipTy.spring(0, {
                                  stiffness: 320,
                                  damping: 32,
                                  mass: 1,
                                  velocity: ev.velocity.y,
                                });
                              }
                              return;
                            }
                            const metrics = layout().drawer;
                            const oldHeight = metrics.visibleHeight;
                            const snapped = resolveSnapDrawerDetent({
                              startDetent: panStartDetent,
                              translationY: ev.translation.y,
                              velocityY: ev.velocity.y,
                              drawer: metrics,
                              allowUserSwipeCollapse: allowUserSwipeCollapse(),
                            });
                            const newHeight =
                              snapped === "large"
                                ? metrics.largeHeight
                                : snapped === "medium"
                                  ? metrics.mediumHeight
                                  : snapped === "peek"
                                    ? metrics.peekHeight
                                    : 0;
                            drawerPanY.set(0);
                            if (snapped === effectiveDrawerDetent()) {
                              if (reduceMotion()) {
                                drawerFlipTy.set(0);
                              } else {
                                drawerFlipTy.set(ev.translation.y);
                                void drawerFlipTy.spring(0, {
                                  stiffness: 320,
                                  damping: 32,
                                  mass: 1,
                                  velocity: ev.velocity.y,
                                });
                              }
                              return;
                            }
                            if (newHeight === 0) {
                              pendingInitialFlipTy = undefined;
                              pendingPanVelocityY = undefined;
                              drawerFlipTy.set(0);
                            } else {
                              pendingInitialFlipTy =
                                newHeight - oldHeight + ev.translation.y;
                              pendingPanVelocityY = ev.velocity.y;
                            }
                            userDetentOverride.set(snapped);
                          }}
                          class="flex-row items-center justify-between px-3 h-9 border-b border-stage-pill-border shrink-0"
                        >
                          <View class="w-11 h-9" style={{ pointerEvents: "none" }} />
                          <Button
                            testID="stage-drawer-grabber"
                            accessibilityLabel={t("pluginStageDrawerHandle")}
                            hitSlop={{ top: 8, bottom: 8, left: 16, right: 16 }}
                            onPress={() => {
                              userDetentOverride.set(
                                nextCycledDrawerDetent(
                                  effectiveDrawerDetent(),
                                  allowUserSwipeCollapse(),
                                ),
                              );
                            }}
                            class="flex-1 h-9 rounded-lg border border-transparent items-center justify-center active:opacity-75 focus:border-stage-pill-fg"
                          >
                            <View class="w-10 h-1.5 rounded-full bg-stage-pill-border" />
                          </Button>
                          <View class="w-11 items-end justify-center">
                            <If when={allowUserSwipeCollapse()}>
                              <Button
                                testID="stage-drawer-collapse"
                                accessibilityLabel={t("pluginStageDrawerCollapse")}
                                hitSlop={8}
                                onPress={() => userDetentOverride.set("closed")}
                                class="w-9 h-8 rounded-full border border-transparent items-center justify-center active:opacity-75 focus:border-stage-pill-fg"
                              >
                                <HomeHeaderIcon kind="chevronDown" />
                              </Button>
                            </If>
                          </View>
                        </View>

                        <View class="flex-1 min-h-0 px-3.5 py-1.5">
                          <PluginStageSlotBoundary
                            pluginId={pluginId}
                            slot="StageDrawer"
                            onCrash={props.onReportStageCrash}
                          >
                            <Comp
                              ctx={viewCtx}
                              detent={effectiveDrawerDetent}
                              requestDetent={(detent) => userDetentOverride.set(detent)}
                            />
                          </PluginStageSlotBoundary>
                        </View>
                      </View>
                    </View>
                  );
                }}
              </If>

              <If
                when={
                  Boolean(DrawerSlot()) &&
                  Boolean(props.activeStage?.presentation.active) &&
                  props.activeStage?.presentation.drawerDetent !== "closed" &&
                  effectiveDrawerDetent() === "closed"
                }
              >
                <View
                  class="absolute left-0 right-0 items-center"
                  style={{
                    bottom:
                      effectiveInsets().bottom +
                      (props.composeOpen || showWakeGuide() ? 66 : 14),
                    pointerEvents: "box-none",
                  }}
                >
                  <Button
                    testID="stage-drawer-reopen"
                    accessibilityLabel={t("pluginStageDrawerExpand")}
                    onPress={() => userDetentOverride.set(null)}
                    class="min-h-11 px-4 rounded-full border border-stage-pill-border bg-elevated-glass flex-row items-center justify-center active:opacity-75 focus:border-stage-pill-fg"
                    style={{ pointerEvents: "auto" }}
                  >
                    <Text class="text-stage-pill-fg text-xs font-semibold">
                      {t("pluginStageDrawerExpand")}
                    </Text>
                  </Button>
                </View>
              </If>
            </View>
          );
        }}
      </Each>

      {/* Layer 40: Unblockable Host Safety Top Bar & Bottom Ambient/Compose Dock */}
      <View
        class="absolute inset-0 flex-col justify-between"
        style={{
          zIndex: 40,
          display: props.opening || props.agenda ? "none" : "flex",
          pointerEvents: "box-none",
          paddingTop: effectiveInsets().top + 10,
          paddingBottom: Math.max(effectiveInsets().bottom, keyboardFrame().height, 14) + 12,
          paddingLeft: topCornerLeft(),
          paddingRight: topCornerRight(),
        }}
      >
        <View class="w-full shrink-0 gap-2" style={{ pointerEvents: "box-none" }}>
          <View
            class="flex-row items-center justify-between gap-3"
            style={{ pointerEvents: "box-none" }}
          >
            <If
              when={Boolean(
                props.activeStage?.presentation.active &&
                  capsulePlacement() === "top_bar" &&
                  hasStageCapsule(),
              )}
              else={
                <If
                  when={!props.activeStage && Boolean(props.resumableStage)}
                  else={
                    <If when={floatingChrome()} else={
                      <View
                        class="flex-1 min-w-0 flex-row items-center gap-2 px-2 py-1"
                        style={{
                          opacity: 0.85,
                          minHeight: 38,
                          flexShrink: 1,
                          pointerEvents: "none",
                        }}
                      >
                        <View
                          class={
                            voiceActive()
                              ? "w-1.5 h-1.5 rounded-full bg-verified"
                              : "w-1.5 h-1.5 rounded-full bg-eye-core"
                          }
                        />
                        <Text
                          class="text-stage-muted text-xs font-medium"
                          style={{ letterSpacing: 1, flexShrink: 1, numberOfLines: 1 }}
                        >
                          {props.companionName || props.statusText}
                        </Text>
                        <If when={showClock()}>
                          <Text testID="nix-standby-clock" class="text-stage-pill-fg text-sm font-semibold">
                            {formatDate(time(), { hour: "2-digit", minute: "2-digit" })}
                          </Text>
                        </If>
                        <If when={showWeather()}>
                          <Text testID="nix-standby-weather" class="text-stage-muted text-xs font-medium" style={{ flexShrink: 1, numberOfLines: 1 }}>
                            {props.nixWeather}
                          </Text>
                        </If>
                      </View>
                    }>
                      {/* Espaço limpo no canto superior esquerdo reservado ao botão circular do menu rápido */}
                      <View class="flex-1 min-w-0 h-11" style={{ pointerEvents: "none" }} />
                    </If>
                  }
                >
                  <View
                    class="flex-1 min-w-0 flex-row items-center"
                    style={{ pointerEvents: "box-none" }}
                  >
                    <Button
                      testID="stage-resumable-pill"
                      accessibilityLabel={
                        props.resumableStage?.subtitle
                          ? `${props.resumableStage.title} ${props.resumableStage.subtitle}`
                          : (props.resumableStage?.title ?? "")
                      }
                      onPress={() => {
                        const target = props.resumableStage;
                        if (target) props.onResumeStage?.(target.pluginId);
                      }}
                      class="min-h-11 max-w-full px-3.5 rounded-full border border-stage-pill-border bg-elevated-glass flex-row items-center gap-2 active:opacity-75 focus:border-stage-pill-fg"
                      style={{ pointerEvents: "auto" }}
                    >
                      <View class="w-2 h-2 rounded-full bg-verified shrink-0" />
                      <Text
                        class="text-stage-pill-fg text-xs font-semibold shrink"
                        style={{ numberOfLines: 1 }}
                      >
                        {props.resumableStage?.subtitle
                          ? `${props.resumableStage.title} · ${props.resumableStage.subtitle}`
                          : (props.resumableStage?.title ?? "")}
                      </Text>
                      <Text class="text-eye-core text-xs font-bold shrink-0">
                        {props.resumableStage?.badgeText ?? t("pluginStageResumeCta")}
                      </Text>
                    </Button>
                  </View>
                </If>
              }
            >
              <View
                testID="stage-topbar-capsule-region"
                class="flex-1 min-w-0 flex-row items-center"
                style={{
                  maxWidth: layout().topBarCapsuleMaxWidth ?? undefined,
                  minHeight: 40,
                  pointerEvents: "box-none",
                }}
              >
                <Each of={activePluginIds()} key={(id) => id}>
                  {(pluginIdAccessor) => {
                    const pluginId = pluginIdAccessor();
                    const viewCtx = props.getPluginViewContext(pluginId);
                    const CapsuleSlot = computed(
                      () => getPluginUiModule(pluginId)?.StageCapsule,
                    );
                    return (
                      <If when={Boolean(CapsuleSlot())}>
                        {() => {
                          const Comp = CapsuleSlot()!;
                          return (
                            <PluginStageSlotBoundary
                              pluginId={pluginId}
                              slot="StageCapsule"
                              onCrash={props.onReportStageCrash}
                            >
                              <View
                                class="max-w-full"
                                style={{ pointerEvents: "auto" }}
                              >
                                <Comp ctx={viewCtx} />
                              </View>
                            </PluginStageSlotBoundary>
                          );
                        }}
                      </If>
                    );
                  }}
                </Each>
              </View>
            </If>

            <View
              class="flex-row items-center gap-2"
              style={{ pointerEvents: "auto" }}
            >
              <If
                when={Boolean(
                  props.activeStage && props.activeStage.presentation.active,
                )}
              >
                <Button
                  testID="exit-plugin-stage"
                  accessibilityLabel={t("pluginExitStageLabel")}
                  onPress={() => props.onExitStage(props.activeStage?.pluginId)}
                  class="h-11 px-3.5 rounded-full border border-stage-pill-border bg-elevated-glass flex-row items-center gap-1.5 active:opacity-75 focus:border-stage-pill-fg"
                >
                  <HomeHeaderIcon kind="exit" active={true} />
                  <Text class="text-stage-pill-fg text-xs font-semibold">
                    {t("pluginExitStage")}
                  </Text>
                </Button>
              </If>

              <If when={!floatingChrome()}>{faceControls(false)}</If>

              {/* Novo botão circular Chat ON/OFF (à esquerda do Microfone — ordem: Chat ON/OFF -> Microfone -> Configurações) */}
              <If when={floatingChrome() && props.ready && Boolean(props.onToggleConversationBar)}>
                {() => {
                  const chatOn = () => Boolean(props.showConversationBar);
                  const pal = () => resolveSoftGlowPalette(props.themeAccent ?? props.eyeTint);
                  return (
                    <Button
                      testID="nix-chat-toggle-button"
                      accessibilityLabel={chatOn() ? "Ocultar barra de conversa" : "Exibir barra de conversa"}
                      selected={chatOn()}
                      onPress={() => {
                        props.organicFaceEngine?.recordUserInteraction("screen_tap");
                        props.onToggleConversationBar?.();
                      }}
                      class="w-11 h-11 rounded-full border items-center justify-center active:opacity-75"
                      style={{
                        backgroundColor: chatOn() ? pal().activeFillRgba : nixStagePill.backgroundColor,
                        borderColor: chatOn() ? pal().activeBorderRgba : nixStageOutline,
                      }}
                    >
                      <NixSoftGlowIcon
                        kind="chat"
                        color={chatOn() ? pal().highlightHex : nixStageInk}
                        size={18}
                        glow={chatOn()}
                      />
                      <If when={chatOn()}>
                        <View
                          style={{
                            position: "absolute",
                            top: 7,
                            right: 7,
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: pal().highlightHex,
                          }}
                        />
                      </If>
                    </Button>
                  );
                }}
              </If>

              {/* Novo botão circular de microfone (conversa normal com o NIX — NUNCA inicia NIX Live) */}
              <If when={floatingChrome() && props.ready && Boolean(props.onPressNormalMic)}>
                {() => {
                  const phase = () => props.normalMicPhase ?? "idle";
                  const borderCol = () =>
                    phase() === "listening"
                      ? "rgba(255, 107, 107, 0.72)"
                      : phase() === "speaking"
                        ? "rgba(99, 230, 190, 0.72)"
                        : phase() === "processing"
                          ? "rgba(184, 156, 255, 0.68)"
                          : nixStageOutline;
                  const bgCol = () =>
                    phase() === "listening"
                      ? "rgba(255, 107, 107, 0.16)"
                      : phase() === "speaking"
                        ? "rgba(99, 230, 190, 0.15)"
                        : phase() === "processing"
                          ? "rgba(184, 156, 255, 0.14)"
                          : nixStagePill.backgroundColor;
                  const iconCol = () =>
                    phase() === "listening"
                      ? "#ff8787"
                      : phase() === "speaking"
                        ? "#63e6be"
                        : phase() === "processing"
                          ? "#B89CFF"
                          : nixStageInk;
                  const dotCol = () =>
                    phase() === "listening"
                      ? "#ff6b6b"
                      : phase() === "speaking"
                        ? "#63e6be"
                        : phase() === "processing"
                          ? "#B89CFF"
                          : null;
                  return (
                    <Button
                      testID="nix-normal-mic-button"
                      accessibilityLabel={
                        phase() === "listening"
                          ? "Parar captura e enviar fala ao NIX"
                          : phase() === "speaking"
                            ? "Interromper fala do NIX"
                            : phase() === "processing"
                              ? "Processando mensagem de voz"
                              : "Falar com o NIX (conversa normal)"
                      }
                      onPress={() => props.onPressNormalMic?.()}
                      class="w-11 h-11 rounded-full border items-center justify-center active:opacity-75"
                      style={{
                        backgroundColor: bgCol(),
                        borderColor: borderCol(),
                      }}
                    >
                      <NixSoftGlowIcon kind="voice" color={iconCol()} size={18} />
                      <If when={dotCol() !== null}>
                        <View
                          style={{
                            position: "absolute",
                            top: 7,
                            right: 7,
                            width: 6,
                            height: 6,
                            borderRadius: 3,
                            backgroundColor: dotCol() ?? "#B89CFF",
                          }}
                        />
                      </If>
                    </Button>
                  );
                }}
              </If>

              <If when={props.ready}>
                <View testID="connection-settings" role="button" accessibilityLabel={t("openConnectionsAndSettings")}
                  accessibilityDescription={floatingChrome()
                    ? localized("长按打开 NIX 操作", "Press and hold for NIX actions", "Segure para abrir as ações do NIX")
                    : undefined}
                  onPress={() => {
                    props.organicFaceEngine?.recordUserInteraction("settings");
                    props.onOpenSettings();
                  }}
                  onLongPress={floatingChrome() ? () => {
                    props.organicFaceEngine?.recordUserInteraction("screen_tap");
                    props.onToggleTools?.();
                  } : undefined}
                  class="w-11 h-11 rounded-full border border-stage-pill-border bg-stage-pill-bg items-center justify-center active:opacity-75 focus:border-stage-pill-fg"
                  style={floatingChrome() ? nixStagePill : undefined}>
                  <HomeHeaderIcon kind="settings" floating={floatingChrome()} />
                </View>
              </If>
            </View>
          </View>

          <If when={props.toastText}>
            <View class="items-center" style={{ pointerEvents: "none" }}>
              <LightToast text={props.toastText} stage={true} />
            </View>
          </If>
        </View>

        <View
          class="w-full shrink-0 items-center gap-2"
          style={{
            pointerEvents: "box-none",
          }}
        >
          <If when={showWakeGuide()}>
            <View style={{ pointerEvents: "auto" }}>
              <WakeGuideBar
                active={props.voiceState.phase === "standby"}
                onPress={props.onToggleVoice}
              />
            </View>
          </If>

          <If when={floatingChrome()}>
            <If when={props.toolsOpen || (voiceActive() && !showComposer())}>
              <NixSoftGlowSurface
                testID="nix-face-dock"
                palette={resolveSoftGlowPalette(props.themeAccent ?? props.eyeTint)}
                radius={24}
              >
                <View class="flex-row flex-wrap items-center justify-center gap-2 p-1.5" style={{ pointerEvents: "box-none" }}>
                  {faceControls(true)}
                </View>
              </NixSoftGlowSurface>
            </If>
          </If>

          <If when={props.composeOpen}>
            <View
              class="w-full rounded-2xl border border-stage-pill-border bg-ask-bar-bg px-3 py-1.5 flex-row items-center gap-2"
              style={{ pointerEvents: "auto" }}
            >
              <Input
                testID="message-input"
                accessibilityLabel={t("sendAMessageToLooi")}
                value={props.composeDraft}
                onChange={(event) => props.onChangeDraft?.(event.value)}
                onSubmit={props.onSubmitDraft}
                autoFocus={props.active}
                autoCorrect={false}
                autoCapitalize="none"
                maxLength={8192}
                placeholder={t("askLooiEgListFilesOrWrite")}
                class="flex-1 h-10 rounded-xl border border-transparent bg-transparent px-2 text-stage-fg text-sm placeholder:text-stage-pill-muted focus:border-ring"
              />
              <Button
                testID="send-message"
                disabled={!props.composeDraft?.trim() || !props.ready || props.busy}
                onPress={props.onSubmitDraft}
                class="rounded-full bg-eye-core px-4 items-center justify-center active:opacity-75 disabled:opacity-40"
                style={{ minHeight: 44 }}
              >
                <Text class="text-stage-bg text-xs font-bold">{t("send")}</Text>
              </Button>
            </View>
          </If>
        </View>
      </View>

      {/* Layer 48: NIX Compact Side Chat (lateral esquerdo em paisagem ~27%, inferior adaptativo em retrato) */}
      <If when={Boolean(props.composer) && floatingChrome() && !props.agenda && !props.opening && !props.composeOpen}>
        <View
          class="absolute inset-0"
          style={{ zIndex: 48, pointerEvents: "box-none" }}
        >
          <NixCompactSideChat
            open={showComposer()}
            layout={compactChatLayout()}
            turns={props.chatTurns ?? []}
            draft={props.composer!.draft}
            ready={props.ready}
            busy={props.busy}
            activityBanner={props.activityBanner}
            maxLength={props.composer!.maxLength}
            accentColor={props.themeAccent ?? props.eyeTint}
            onChangeDraft={props.composer!.onChange}
            onSend={props.composer!.onSend}
            onStop={props.composer!.onStop}
            onClose={() => props.onToggleConversationBar?.()}
          />
        </View>
      </If>

      {/* Layer 55: Overlay independente do Menu Rápido minimalista (alinhado horizontalmente no canto superior esquerdo) */}
      <If when={Boolean(props.showLevelSelector && props.onSelectIntelligenceLevel) && floatingChrome() && !props.agenda && !props.opening}>
        <View
          class="absolute inset-0"
          style={{ zIndex: 55, pointerEvents: "box-none" }}
        >
          <NixQuickMenu
            busy={props.busy}
            accentColor={props.themeAccent ?? props.eyeTint}
            safeTop={effectiveInsets().top + 10}
            safeLeft={topCornerLeft()}
            safeRight={topCornerRight()}
            safeBottom={Math.max(effectiveInsets().bottom, keyboardFrame().height, 14) + 12}
            voiceState={props.voiceState}
            voiceProviderLabel={props.voiceProviderLabel}
            onSelectLevel={props.onSelectIntelligenceLevel!}
            onRollbackPrevious={props.onRollbackIntelligenceModel}
            onCapturePhoto={props.onCaptureVisionPhoto ?? (() => {})}
            onPickGalleryImage={props.onPickGalleryImage ?? (() => {})}
            onAskVision={props.onAskVision ?? (() => {})}
            onClearImage={props.onClearVisionImage ?? (() => {})}
            onSwitchToMultimodalTemp={props.onSwitchToMultimodalTemp ?? (() => {})}
            onRestorePreviousTier={props.onRestoreVisionPreviousTier ?? (() => {})}
            onInterruptOfflineSpeech={props.onInterruptOfflineSpeech ?? (() => {})}
            onStartOnlineLive={props.onStartOnlineLive ?? props.onToggleVoice}
            onlineLiveKeyConfigured={props.onlineLiveKeyConfigured}
            onToggleOnlineLive={props.onToggleVoice}
            onOpenVoiceSettings={props.onOpenVoiceSettings}
            onOpenInternetSettings={props.onOpenInternetSettings}
            onUserActivity={() => props.organicFaceEngine?.recordUserInteraction("quick_menu")}
          />
        </View>
      </If>
    </View>
  );
}
