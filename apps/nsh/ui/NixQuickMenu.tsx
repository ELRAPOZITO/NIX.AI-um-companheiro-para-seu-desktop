import { Scroll, signal, Text, View, windowSize } from "nsh";
import { Button, Input } from "nsh/base";
import {
  INTERNET_SEARCH_PROVIDERS,
  type InternetSearchProviderId,
} from "../nix-internet-engine";
import {
  nixInternetConfig,
  nixInternetEngine,
  nixPermissionPolicy,
  setUserPermissionLevel,
  updateInternetSearchConfig,
} from "../nix-agent-runtime";
import type { PermissionAccessLevel } from "../nix-permission-manager";
import type { VoiceState } from "../runtime/voice";
import {
  formatBackendShort,
  resolveModelForTier,
  type NixResolvedTier,
} from "../nix-intelligence-router";
import { planVisionExecution, type NixCameraFacing } from "../nix-local-vision";
import {
  CONVERSATION_MODE_CATALOG,
  planMultimodalMemoryBudget,
  VOICE_PREVIEW_SAMPLE_PTBR,
  type NixConversationMode,
} from "../nix-hearing-voice";
import {
  evaluateLiveStartGuard,
  ONLINE_LIVE_PROVIDERS,
} from "../nix-live-config";
import {
  attachedVisionImage,
  customTierOverrides,
  dispatchLocalAiControl,
  dispatchLocalAudioCommand,
  localAiStatus,
  nixAudioNotice,
  nixAudioStatus,
  nixConversationMode,
  nixHearingConfig,
  nixLiveBackendMode,
  nixLiveConfig,
  nixLiveSessionActive,
  nixPrivacyControls,
  nixVoiceProfile,
  resolvedIntelligenceTier,
  routerNotice,
  selectedIntelligenceLevel,
  setNixConversationMode,
  setNixLiveBackendMode,
  setNixPrivacyControls,
  sharedTelemetrySummary,
  visionCameraBusy,
  visionCameraFacing,
  visionNotice,
  visionPendingSwitchReturnTier,
} from "../nix-local-ai-state";
import {
  NIX_MENU_SETTINGS_BORDER,
  NIX_MENU_SETTINGS_CARD,
  NIX_MENU_SETTINGS_FG,
  NIX_MENU_SETTINGS_INPUT_BG,
  NIX_MENU_SETTINGS_INPUT_BORDER,
  NIX_MENU_SETTINGS_MUTED,
  NIX_MENU_SETTINGS_SELECTED_BG,
  NIX_MENU_SETTINGS_SELECTED_BORDER,
  NIX_MENU_SETTINGS_SUBTLE,
  NIX_MENU_SETTINGS_SURFACE,
  NixSoftGlowChipButton,
  NixSoftGlowDivider,
  NixSoftGlowIcon,
  NixSoftGlowMenuItem,
  NixSoftGlowSurface,
  resolveSoftGlowPalette,
  useSoftGlowTransition,
} from "./NixSoftGlow";

type QuickSubmenu = null | "nivel" | "visao" | "voz" | "live" | "internet";

const TIER_ITEMS: readonly { id: NixResolvedTier; label: string; hint: string }[] = [
  { id: "baixa", label: "Baixo", hint: "Qwen3 0.6B · instantâneo" },
  { id: "media", label: "Médio", hint: "Qwen3 4B · equilibrado" },
  { id: "alta", label: "Alto", hint: "Gemma 4 E4B · multimodal" },
];

export interface NixQuickMenuProps {
  readonly busy: boolean;
  readonly accentColor?: string;
  readonly safeTop?: number;
  readonly safeLeft?: number;
  readonly safeRight?: number;
  readonly safeBottom?: number;
  readonly voiceState: VoiceState;
  readonly voiceProviderLabel: string;
  readonly onlineLiveKeyConfigured?: boolean;
  readonly onSelectLevel: (level: NixResolvedTier) => void;
  readonly onRollbackPrevious?: () => void;
  readonly onCapturePhoto: (facing: NixCameraFacing) => void;
  readonly onPickGalleryImage: () => void;
  readonly onAskVision: () => void;
  readonly onClearImage: () => void;
  readonly onSwitchToMultimodalTemp: (modelName: string) => void;
  readonly onRestorePreviousTier: () => void;
  readonly onInterruptOfflineSpeech: () => void;
  readonly onStartOnlineLive: () => void;
  readonly onToggleOnlineLive: () => void;
  readonly onOpenVoiceSettings?: () => void;
  readonly onOpenInternetSettings?: () => void;
  readonly onUserActivity?: () => void;
}

/**
 * NIX Compact Unified Quick Menu (canto superior esquerdo):
 * - Mantém o layout flutuante compacto (Ícone -> Categoria -> Valor selecionado -> ›),
 *   sem nunca virar barra lateral grande nem deslocar o rosto do NIX.
 * - Adota a mesma identidade visual das Configurações (#1f1a2d, borda #3d344f, raio 16px,
 *   destaque ativo na cor de acento e valores inativos em cinza neutro), sem Soft Glow.
 * - Categorias: Nível, Visão, Voz, Live e Internet.
 */
export function NixQuickMenu(props: NixQuickMenuProps) {
  const open = signal(false);
  const submenu = signal<QuickSubmenu>(null);
  const pttHolding = signal(false);
  const cityDraft = signal(nixInternetConfig().defaultWeatherCity ?? "");
  const connTestStatus = signal<string | null>(null);
  const connTesting = signal(false);
  const anim = useSoftGlowTransition(() => open(), 210);

  const internetLevel = () => nixPermissionPolicy().internet;
  const internetBadge = () => {
    const lvl = internetLevel();
    if (lvl === "deny") return "OFF";
    if (lvl === "allow_all") return "Automático";
    return "Perguntar";
  };
  const activeSearchProviderInfo = () =>
    INTERNET_SEARCH_PROVIDERS.find((p) => p.id === nixInternetConfig().provider) ??
    INTERNET_SEARCH_PROVIDERS[0];

  const runQuickConnectionTest = async () => {
    if (connTesting()) return;
    connTesting.set(true);
    connTestStatus.set("Testando conexão…");
    try {
      const res = await nixInternetEngine.testConnection();
      connTestStatus.set(res.message);
    } finally {
      connTesting.set(false);
    }
  };

  const palette = () => resolveSoftGlowPalette(props.accentColor);
  const st = () => localAiStatus();
  const audio = () => nixAudioStatus();
  const privacy = () => nixPrivacyControls();
  const voice = () => nixVoiceProfile();
  const hearing = () => nixHearingConfig();
  const mode = () => nixConversationMode();
  const liveBackend = () => nixLiveBackendMode();
  const img = () => attachedVisionImage();
  const camBusy = () => visionCameraBusy();
  const facing = () => visionCameraFacing();

  const onlineLiveActive = () =>
    props.voiceState.phase === "connecting" ||
    props.voiceState.phase === "listening" ||
    props.voiceState.phase === "speaking";

  const localLiveActive = () =>
    audio().listening || audio().micActive || audio().speaking;

  const anyLiveActive = () => onlineLiveActive() || localLiveActive();

  const closeAll = () => {
    open.set(false);
    submenu.set(null);
  };

  const toggleMenu = () => {
    props.onUserActivity?.();
    if (open()) {
      closeAll();
    } else {
      submenu.set(null);
      open.set(true);
      // Reescanear pacotes locais de forma leve ao abrir para refletir imediatamente arquivos recém-adicionados
      dispatchLocalAudioCommand({ action: "status" });
      dispatchLocalAiControl({ action: "status" });
    }
  };

  const activeTierLabel = () => {
    const sel = selectedIntelligenceLevel();
    const tier: NixResolvedTier = sel === "baixa" || sel === "alta" ? sel : "media";
    if (tier === "baixa") return "Baixo";
    if (tier === "alta") return "Alto";
    return "Médio";
  };

  const statusDotColor = () => {
    if (audio().micActive || audio().listening || pttHolding()) return "#ff6b6b";
    if (camBusy()) return "#ffa94d";
    if (audio().speaking || onlineLiveActive()) return "#63e6be";
    if (st().switching) return "#f7c948";
    return palette().highlightHex;
  };

  const visionPlan = () =>
    planVisionExecution({
      activeModel: st().activeModel,
      resident: st().resident,
      visionSupported: st().visionSupported,
      visionActive: st().visionActive,
      mmprojFile: st().mmprojFile,
      visionAvailableModels: st().visionAvailableModels,
      availableModels: st().availableModels,
    });

  const ramPlan = () =>
    planMultimodalMemoryBudget({
      activeTier: resolvedIntelligenceTier(),
      activeModel: st().activeModel,
      ramAvailMb: sharedTelemetrySummary().ramAvailMb,
      visionActive: st().visionActive,
      preferredTts: voice().engine,
      preferredStt: hearing().sttEngine,
      micAllowed: privacy().micAllowed,
      wakeWordEnabled: mode() === "wake_word",
      cameraAllowed: privacy().cameraAllowed,
    });

  const togglePushToTalk = () => {
    if (!privacy().micAllowed) {
      nixAudioNotice.set("Libere o Microfone abaixo para usar Pressionar para falar.");
      return;
    }
    if (pttHolding()) {
      pttHolding.set(false);
      dispatchLocalAudioCommand({ action: "finishPushToTalk" });
      nixAudioNotice.set("Transcrevendo fala localmente (Whisper INT8)…");
    } else {
      if (audio().speaking) props.onInterruptOfflineSpeech();
      pttHolding.set(true);
      dispatchLocalAudioCommand({ action: "startPushToTalk", micAllowed: true });
      nixAudioNotice.set("Fale agora e toque novamente para enviar ao NIX.");
    }
  };

  const toggleLocalLive = () => {
    if (localLiveActive() || nixLiveSessionActive()) {
      nixLiveSessionActive.set(false);
      setNixConversationMode("text");
      dispatchLocalAudioCommand({ action: "stopListening" });
      props.onInterruptOfflineSpeech();
      nixAudioNotice.set("NIX Live (Local) encerrado.");
      return;
    }
    const cfg = { ...nixLiveConfig(), mode: "local" as const };
    const guard = evaluateLiveStartGuard({
      config: cfg,
      micAllowed: privacy().micAllowed,
      localEngineReady: st().enabled,
      onlineKeyConfigured: Boolean(props.onlineLiveKeyConfigured),
    });
    if (!guard.allowed) {
      nixAudioNotice.set(guard.reason);
      return;
    }
    // Live contínuo mãos-livres (estilo ChatGPT Voice / Gemini Live), sem pressionar microfone a cada turno
    if (!privacy().continuousModeAuthorized) {
      setNixPrivacyControls({ continuousModeAuthorized: true });
    }
    nixLiveSessionActive.set(true);
    setNixConversationMode("continuous");
    dispatchLocalAudioCommand({ action: "startListening", micAllowed: true });
    nixAudioNotice.set("NIX Live Local ativo — fale livremente (100% offline).");
    if (guard.shouldCollapseMenu) closeAll();
  };

  const toggleOnlineLiveGuarded = () => {
    if (onlineLiveActive()) {
      props.onToggleOnlineLive();
      return;
    }
    const cfg = { ...nixLiveConfig(), mode: "online" as const };
    const guard = evaluateLiveStartGuard({
      config: cfg,
      micAllowed: privacy().micAllowed,
      localEngineReady: st().enabled,
      onlineKeyConfigured: Boolean(props.onlineLiveKeyConfigured),
    });
    if (!guard.allowed) {
      nixAudioNotice.set(guard.reason);
      return;
    }
    props.onStartOnlineLive();
    if (guard.shouldCollapseMenu) closeAll();
  };

  const selectMode = (next: NixConversationMode) => {
    const res = setNixConversationMode(next);
    if (res.ok) {
      nixAudioNotice.set(`Modo ativo: ${CONVERSATION_MODE_CATALOG.find((m) => m.id === next)?.label ?? next}.`);
    }
  };

  const maxPanelHeight = () => {
    const h = windowSize().height;
    const top = props.safeTop ?? 10;
    const bottom = props.safeBottom ?? 26;
    // Altura máxima responsiva (retrato e paisagem) deixando espaço limpo sob o botão superior (44px + 8px)
    const available = h - top - bottom - 64;
    return Math.max(176, Math.min(390, available));
  };

  const maxSubmenuScrollHeight = () => Math.max(120, maxPanelHeight() - 44);

  const panelWidth = () => {
    const w = windowSize().width - (props.safeLeft ?? 16) - (props.safeRight ?? 16);
    const isSub = submenu() !== null;
    const desired = isSub ? 268 : 214;
    return Math.min(desired, Math.max(192, w - 16));
  };

  const shortModel = (name: string | null) => {
    if (!name) return "aguardando";
    const clean = name.replace(/\.gguf$/i, "");
    return clean.length > 22 ? `${clean.slice(0, 20)}…` : clean;
  };

  const anchorTop = () => props.safeTop ?? 20;
  const anchorLeft = () => props.safeLeft ?? 16;

  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        pointerEvents: "box-none",
      }}
    >
      {/* Capturador transparente de toque fora do menu em tela cheia (sem deslocar olhos nem barra inferior) */}
      <If when={open()}>
        <Button
          testID="nix-quick-menu-backdrop"
          accessibilityLabel="Fechar menu rápido do NIX"
          onPress={closeAll}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "transparent",
            pointerEvents: "auto",
          }}
        >
          <View />
        </Button>
      </If>

      {/* Botão circular minimalista no canto superior esquerdo (alinhado com Microfone e Configurações) */}
      <View
        class="flex-row items-center gap-2"
        style={{
          position: "absolute",
          top: anchorTop(),
          left: anchorLeft(),
          pointerEvents: "box-none",
        }}
      >
        <Button
          testID="nix-quick-menu-trigger"
          accessibilityLabel="Menu rápido do NIX"
          onPress={toggleMenu}
          class="w-11 h-11 rounded-full border items-center justify-center active:opacity-75"
          style={{
            backgroundColor: open() ? NIX_MENU_SETTINGS_SELECTED_BG : NIX_MENU_SETTINGS_SURFACE,
            borderColor: open() ? NIX_MENU_SETTINGS_SELECTED_BORDER : NIX_MENU_SETTINGS_BORDER,
            pointerEvents: "auto",
          }}
        >
          <NixSoftGlowIcon
            kind="grid"
            color={open() ? palette().highlightHex : NIX_MENU_SETTINGS_FG}
            size={18}
          />
          <If when={anyLiveActive() || camBusy() || st().switching}>
            <View
              style={{
                position: "absolute",
                top: 7,
                right: 7,
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: statusDotColor(),
              }}
            />
          </If>
        </Button>

        {/* Pílula discreta de status Live / atividade quando o menu está recolhido */}
        <If when={!open() && (audio().speaking || audio().micActive || nixLiveSessionActive() || camBusy() || st().switching || onlineLiveActive())}>
          <NixSoftGlowSurface palette={palette()} radius={22}>
            <View class="flex-row items-center gap-1.5 px-3 py-1.5">
              <Button
                testID="nix-quick-status-pill"
                onPress={() => {
                  if (audio().speaking) {
                    props.onInterruptOfflineSpeech();
                  } else if (onlineLiveActive()) {
                    props.onToggleOnlineLive();
                  } else {
                    toggleMenu();
                  }
                }}
                class="min-h-7 flex-row items-center gap-1.5 active:opacity-80"
              >
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: statusDotColor() }} />
                <Text class="text-xs font-semibold" style={{ color: palette().textHex, numberOfLines: 1 }}>
                  {audio().speaking
                    ? "Falando · Parar"
                    : audio().phase === "transcribing"
                      ? "Transcrevendo…"
                      : st().switching
                        ? "Trocando modelo…"
                        : camBusy()
                          ? "Observando…"
                          : onlineLiveActive()
                            ? `Live Online · ${props.voiceState.phase === "speaking" ? "Falando" : "Ouvindo"}`
                            : "Ouvindo…"}
                </Text>
              </Button>
              <If when={(nixLiveSessionActive() || onlineLiveActive()) && privacy().cameraAllowed && !camBusy()}>
                <Button
                  testID="nix-live-ondemand-vision"
                  accessibilityLabel="Capturar visão sob demanda durante o Live"
                  onPress={() => props.onCapturePhoto(facing())}
                  class="min-h-7 px-1.5 rounded-lg items-center justify-center active:opacity-75"
                  style={{ backgroundColor: "rgba(242, 237, 255, 0.08)" }}
                >
                  <NixSoftGlowIcon
                    kind="vision"
                    color={palette().highlightHex}
                    size={15}
                  />
                </Button>
              </If>
              <If when={nixLiveSessionActive() || onlineLiveActive()}>
                <Button
                  testID="nix-live-quick-stop"
                  onPress={() => {
                    if (nixLiveSessionActive()) toggleLocalLive();
                    if (onlineLiveActive()) props.onToggleOnlineLive();
                  }}
                  class="min-h-7 px-2 rounded-lg items-center justify-center active:opacity-75"
                  style={{ backgroundColor: "rgba(255, 107, 107, 0.18)" }}
                >
                  <Text class="text-xs font-semibold" style={{ color: "#ffa8a8" }}>Sair</Text>
                </Button>
              </If>
            </View>
          </NixSoftGlowSurface>
        </If>
      </View>

      {/* Menu flutuante minimalista e discreto (sem brilho externo), ancorado sob o botão circular */}
      <If when={anim.mounted()}>
        <View
          style={{
            position: "absolute",
            top: anchorTop() + 44 + 8,
            left: anchorLeft(),
            opacity: anim.progress(),
            transform: [
              { translateY: (1 - anim.progress()) * -4 },
              { scale: 0.96 + anim.progress() * 0.04 },
            ],
            pointerEvents: open() ? "auto" : "none",
          }}
        >
          <NixSoftGlowSurface
            testID="nix-quick-menu-panel"
            palette={palette()}
            width={panelWidth()}
            maxHeight={maxPanelHeight()}
            radius={16}
          >
            {/* MENU PRINCIPAL: 5 opções compactas (Nível, Visão, Voz, Live, Internet) */}
            <If when={submenu() === null}>
              <Scroll
                class="w-full"
                style={{ maxHeight: maxPanelHeight() }}
                contentClass="py-1"
              >
                <NixSoftGlowMenuItem
                  testID="nix-menu-item-nivel"
                  icon="level"
                  label="Nível"
                  badge={st().switching ? "…" : activeTierLabel()}
                  badgeHighlight={true}
                  active={st().switching}
                  palette={palette()}
                  onPress={() => submenu.set("nivel")}
                />
                <NixSoftGlowDivider palette={palette()} />
                <NixSoftGlowMenuItem
                  testID="nix-menu-item-visao"
                  icon="vision"
                  label="Visão"
                  badge={camBusy() ? "Ativa" : img() ? "Pronta" : st().visionActive ? "Offline" : "OFF"}
                  badgeHighlight={camBusy() || Boolean(img()) || st().visionActive}
                  active={Boolean(img()) || camBusy()}
                  palette={palette()}
                  onPress={() => submenu.set("visao")}
                />
                <NixSoftGlowDivider palette={palette()} />
                <NixSoftGlowMenuItem
                  testID="nix-menu-item-voz"
                  icon="voice"
                  label="Voz"
                  badge={CONVERSATION_MODE_CATALOG.find((m) => m.id === mode())?.shortLabel ?? "Texto"}
                  badgeHighlight={mode() !== "text" && mode() !== "silent"}
                  active={audio().listening || audio().speaking}
                  palette={palette()}
                  onPress={() => submenu.set("voz")}
                />
                <NixSoftGlowDivider palette={palette()} />
                <NixSoftGlowMenuItem
                  testID="nix-menu-item-live"
                  icon="live"
                  label="Live"
                  badge={anyLiveActive() ? "Ativo" : liveBackend() === "local" ? "Local" : "Online"}
                  badgeHighlight={anyLiveActive()}
                  active={anyLiveActive()}
                  palette={palette()}
                  onPress={() => submenu.set("live")}
                />
                <NixSoftGlowDivider palette={palette()} />
                <NixSoftGlowMenuItem
                  testID="nix-menu-item-internet"
                  icon="internet"
                  label="Internet"
                  badge={internetBadge()}
                  badgeHighlight={internetLevel() !== "deny"}
                  active={internetLevel() === "allow_all"}
                  palette={palette()}
                  onPress={() => {
                    cityDraft.set(nixInternetConfig().defaultWeatherCity ?? "");
                    submenu.set("internet");
                  }}
                />
              </Scroll>
            </If>

            {/* SUBMENU 1: NÍVEL (altura adaptada ao conteúdo + rolagem se necessário) */}
            <If when={submenu() === "nivel"}>
              <View style={{ maxHeight: maxPanelHeight(), pointerEvents: "auto" }} class="flex-col">
                <Button
                  testID="nix-submenu-back"
                  onPress={() => submenu.set(null)}
                  class="shrink-0 flex-row items-center justify-between px-3 py-2.5 active:opacity-75"
                >
                  <View class="flex-row items-center gap-1.5">
                    <NixSoftGlowIcon kind="back" color={palette().highlightHex} size={16} />
                    <Text class="text-xs font-bold" style={{ color: NIX_MENU_SETTINGS_FG }}>Nível do NIX</Text>
                  </View>
                  <Text class="text-xs" style={{ color: NIX_MENU_SETTINGS_SUBTLE }}>
                    {formatBackendShort(st().activeBackendLabel ?? st().activeBackend)}
                  </Text>
                </Button>
                <NixSoftGlowDivider palette={palette()} />
                <Scroll
                  testID="nix-submenu-scroll-nivel"
                  class="w-full"
                  scrollbar={true}
                  style={{ maxHeight: maxSubmenuScrollHeight() }}
                  contentClass="p-3 pt-2.5 pb-3 gap-2"
                >

                <Each of={TIER_ITEMS} key={(t) => t.id}>{(item) => {
                  const sel = () => selectedIntelligenceLevel() === item().id;
                  const resolvedModel = () => resolveModelForTier(item().id, st().availableModels, customTierOverrides());
                  return (
                    <Button
                      testID={`nix-level-option-${item().id}`}
                      disabled={props.busy || st().switching}
                      onPress={() => {
                        props.onSelectLevel(item().id);
                        closeAll();
                      }}
                      class="rounded-xl border px-3 py-2 flex-row items-center justify-between active:opacity-80 disabled:opacity-45"
                      style={{
                        backgroundColor: sel() ? NIX_MENU_SETTINGS_SELECTED_BG : NIX_MENU_SETTINGS_CARD,
                        borderColor: sel() ? palette().activeBorderRgba : NIX_MENU_SETTINGS_BORDER,
                      }}
                    >
                      <View class="gap-0.5 shrink min-w-0">
                        <Text class="text-xs font-semibold" style={{ color: sel() ? palette().highlightHex : NIX_MENU_SETTINGS_FG }}>
                          {item().label}
                        </Text>
                        <Text class="text-xs" style={{ color: NIX_MENU_SETTINGS_MUTED, numberOfLines: 1 }}>
                          {resolvedModel().model ? shortModel(resolvedModel().model) : item().hint}
                        </Text>
                      </View>
                      <If when={sel()}>
                        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: palette().highlightHex }} />
                      </If>
                    </Button>
                  );
                }}</Each>

                <If when={Boolean(st().lastError || routerNotice())}>
                  <Text class="text-xs" style={{ color: st().lastError ? "#ff8787" : palette().highlightHex }}>
                    {st().lastError ?? routerNotice()}
                  </Text>
                </If>
                <If when={Boolean(st().lastError && st().previousModel && props.onRollbackPrevious)}>
                  <NixSoftGlowChipButton
                    testID="nix-level-rollback"
                    label={`Voltar p/ ${shortModel(st().previousModel)}`}
                    palette={palette()}
                    onPress={() => {
                      props.onRollbackPrevious?.();
                      closeAll();
                    }}
                  />
                </If>
                <Text class="text-xs pt-1" style={{ color: palette().mutedHex, numberOfLines: 1 }}>
                  {`Ativo: ${shortModel(st().activeModel)}${st().noHostActive ? " · --no-host" : ""}`}
                </Text>
                </Scroll>
              </View>
            </If>

            {/* SUBMENU 2: VISÃO (altura adaptada ao conteúdo + rolagem vertical) */}
            <If when={submenu() === "visao"}>
              <View style={{ maxHeight: maxPanelHeight(), pointerEvents: "auto" }} class="flex-col">
                <Button
                  testID="nix-submenu-back"
                  onPress={() => submenu.set(null)}
                  class="shrink-0 flex-row items-center justify-between px-3 py-2.5 active:opacity-75"
                >
                  <View class="flex-row items-center gap-1.5">
                    <NixSoftGlowIcon kind="back" color={palette().highlightHex} size={16} />
                    <Text class="text-xs font-bold" style={{ color: NIX_MENU_SETTINGS_FG }}>NIX Vision (Offline)</Text>
                  </View>
                  <Text class="text-xs" style={{ color: camBusy() ? "#ff8787" : NIX_MENU_SETTINGS_SUBTLE }}>
                    {camBusy() ? "câmera ativa" : "câmera off"}
                  </Text>
                </Button>
                <NixSoftGlowDivider palette={palette()} />
                <Scroll
                  testID="nix-submenu-scroll-visao"
                  class="w-full"
                  scrollbar={true}
                  style={{ maxHeight: maxSubmenuScrollHeight() }}
                  contentClass="p-3 pt-2.5 pb-3.5 gap-2"
                >

                <If when={!privacy().cameraAllowed}>
                  <View class="gap-1.5 rounded-xl border p-2" style={{ backgroundColor: NIX_MENU_SETTINGS_CARD, borderColor: NIX_MENU_SETTINGS_BORDER }}>
                    <Text class="text-xs" style={{ color: NIX_MENU_SETTINGS_MUTED }}>
                      Câmera desligada por padrão (privacidade 100% offline).
                    </Text>
                    <NixSoftGlowChipButton
                      testID="nix-vision-allow-camera"
                      label="Autorizar câmera (offline)"
                      active={true}
                      palette={palette()}
                      onPress={() => setNixPrivacyControls({ cameraAllowed: true })}
                    />
                  </View>
                </If>

                <View class="flex-row gap-1.5">
                  <View class="flex-1">
                    <NixSoftGlowChipButton
                      testID="nix-vision-lens-back"
                      label="Traseira"
                      active={facing() === "back"}
                      disabled={camBusy()}
                      palette={palette()}
                      onPress={() => visionCameraFacing.set("back")}
                    />
                  </View>
                  <View class="flex-1">
                    <NixSoftGlowChipButton
                      testID="nix-vision-lens-front"
                      label="Frontal"
                      active={facing() === "front"}
                      disabled={camBusy()}
                      palette={palette()}
                      onPress={() => visionCameraFacing.set("front")}
                    />
                  </View>
                </View>

                <View class="flex-row gap-1.5">
                  <View class="flex-1">
                    <NixSoftGlowChipButton
                      testID="nix-vision-capture"
                      label="Capturar foto"
                      active={privacy().cameraAllowed}
                      disabled={props.busy || camBusy() || st().switching || !privacy().cameraAllowed}
                      palette={palette()}
                      onPress={() => {
                        props.onCapturePhoto(facing());
                        closeAll();
                      }}
                    />
                  </View>
                  <View class="flex-1">
                    <NixSoftGlowChipButton
                      testID="nix-vision-gallery"
                      label="Galeria"
                      disabled={props.busy || camBusy() || st().switching}
                      palette={palette()}
                      onPress={() => {
                        props.onPickGalleryImage();
                        closeAll();
                      }}
                    />
                  </View>
                </View>

                <If when={Boolean(img())}>
                  <View class="rounded-xl p-2 gap-1.5" style={{ backgroundColor: "rgba(99, 230, 190, 0.10)" }}>
                    <Text class="text-xs font-semibold" style={{ color: "#96f2d7", numberOfLines: 1 }}>
                      {`Anexada: ${img()!.label}`}
                    </Text>
                    <View class="flex-row gap-1.5">
                      <View class="flex-1">
                        <NixSoftGlowChipButton
                          testID="nix-vision-ask-now"
                          label="O que você vê?"
                          active={true}
                          disabled={props.busy || st().switching || !visionPlan().canRunNow}
                          palette={palette()}
                          onPress={() => {
                            props.onAskVision();
                            closeAll();
                          }}
                        />
                      </View>
                      <NixSoftGlowChipButton
                        testID="nix-vision-clear"
                        label="Limpar"
                        palette={palette()}
                        onPress={() => props.onClearImage()}
                      />
                    </View>
                  </View>
                </If>

                <If when={visionPlan().needsTemporarySwitch && Boolean(visionPlan().targetVisionModel)}>
                  <NixSoftGlowChipButton
                    testID="nix-vision-temp-switch"
                    label="Usar Gemma 4 E4B (visão)"
                    active={true}
                    disabled={props.busy || st().switching}
                    palette={palette()}
                    onPress={() => {
                      props.onSwitchToMultimodalTemp(visionPlan().targetVisionModel!);
                      closeAll();
                    }}
                  />
                </If>

                <If when={Boolean(visionPendingSwitchReturnTier())}>
                  <NixSoftGlowChipButton
                    testID="nix-vision-restore-tier"
                    label={`Voltar ao nível ${visionPendingSwitchReturnTier()!.toUpperCase()}`}
                    palette={palette()}
                    onPress={() => {
                      props.onRestorePreviousTier();
                      closeAll();
                    }}
                  />
                </If>

                <If when={privacy().cameraAllowed}>
                  <NixSoftGlowChipButton
                    testID="nix-vision-lock-camera"
                    label="Bloquear câmera"
                    danger={true}
                    palette={palette()}
                    onPress={() => setNixPrivacyControls({ cameraAllowed: false })}
                  />
                </If>

                <If when={Boolean(visionNotice() || visionPlan().userNotice)}>
                  <Text class="text-xs" style={{ color: palette().mutedHex }}>
                    {visionNotice() ?? visionPlan().userNotice}
                  </Text>
                </If>
                <Text class="text-xs" style={{ color: palette().mutedHex, numberOfLines: 1 }}>
                  {st().visionActive ? `mmproj ativo (${st().mmprojFile ?? "CPU Kryo"})` : "Aguardando mmproj-gemma-4-E4B-it-Q8_0.gguf"}
                </Text>
                </Scroll>
              </View>
            </If>

            {/* SUBMENU 3: VOZ (altura adaptada ao conteúdo + rolagem vertical) */}
            <If when={submenu() === "voz"}>
              <View style={{ maxHeight: maxPanelHeight(), pointerEvents: "auto" }} class="flex-col">
                <Button
                  testID="nix-submenu-back"
                  onPress={() => submenu.set(null)}
                  class="shrink-0 flex-row items-center justify-between px-3 py-2.5 active:opacity-75"
                >
                  <View class="flex-row items-center gap-1.5">
                    <NixSoftGlowIcon kind="back" color={palette().highlightHex} size={16} />
                    <Text class="text-xs font-bold" style={{ color: NIX_MENU_SETTINGS_FG }}>Voz & Modos (Offline)</Text>
                  </View>
                  <Text class="text-xs" style={{ color: NIX_MENU_SETTINGS_SUBTLE }}>
                    {audio().jniLoaded ? "JNI OK" : "Offline"}
                  </Text>
                </Button>
                <NixSoftGlowDivider palette={palette()} />
                <Scroll
                  testID="nix-submenu-scroll-voz"
                  class="w-full"
                  scrollbar={true}
                  style={{ maxHeight: maxSubmenuScrollHeight() }}
                  contentClass="p-3 pt-2.5 pb-3.5 gap-2"
                >

                <View class="flex-row flex-wrap gap-1.5">
                  <Each of={CONVERSATION_MODE_CATALOG} key={(m) => m.id}>{(item) => (
                    <NixSoftGlowChipButton
                      testID={`nix-stage-mode-${item().id}`}
                      label={item().shortLabel}
                      active={mode() === item().id}
                      palette={palette()}
                      onPress={() => selectMode(item().id)}
                    />
                  )}</Each>
                </View>

                <View class="flex-row gap-1.5">
                  <View class="flex-1">
                    <NixSoftGlowChipButton
                      testID="nix-privacy-mic-toggle"
                      label={privacy().micAllowed ? "Mic: Liberado" : "Mic: Desligado"}
                      danger={privacy().micAllowed}
                      palette={palette()}
                      onPress={() => setNixPrivacyControls({ micAllowed: !privacy().micAllowed })}
                    />
                  </View>
                  <View class="flex-1">
                    <NixSoftGlowChipButton
                      testID="nix-hearing-ptt-toggle"
                      label={pttHolding() ? "Enviar fala" : "Falar agora"}
                      active={pttHolding()}
                      disabled={!privacy().micAllowed || mode() === "silent"}
                      palette={palette()}
                      onPress={togglePushToTalk}
                    />
                  </View>
                </View>

                <View class="flex-row gap-1.5">
                  <View class="flex-1">
                    <NixSoftGlowChipButton
                      testID="nix-voice-speak-toggle"
                      label={audio().speaking ? "Parar fala" : "Ouvir voz"}
                      active={audio().speaking}
                      disabled={mode() === "silent" && !audio().speaking}
                      palette={palette()}
                      onPress={() => {
                        if (audio().speaking) {
                          props.onInterruptOfflineSpeech();
                        } else {
                          dispatchLocalAudioCommand({
                            action: "previewVoice",
                            text: VOICE_PREVIEW_SAMPLE_PTBR,
                            engine: voice().engine,
                            voiceId: voice().voiceId,
                            speed: voice().speed,
                            pitch: voice().pitch,
                            volume: voice().volume,
                            quality: voice().quality,
                          });
                        }
                      }}
                    />
                  </View>
                  <If when={Boolean(props.onOpenVoiceSettings)}>
                    <View class="flex-1">
                      <NixSoftGlowChipButton
                        testID="nix-open-voice-settings"
                        label="Voz do NIX…"
                        palette={palette()}
                        onPress={() => {
                          closeAll();
                          props.onOpenVoiceSettings?.();
                        }}
                      />
                    </View>
                  </If>
                </View>

                <If when={Boolean(nixAudioNotice() || audio().lastError)}>
                  <Text class="text-xs" style={{ color: audio().lastError ? "#ff8787" : palette().highlightHex }}>
                    {audio().lastError ?? nixAudioNotice()}
                  </Text>
                </If>
                <Text class="text-xs" style={{ color: palette().mutedHex, numberOfLines: 1 }}>
                  {`Voz fixa: ${voice().voiceId} · ${voice().speed.toFixed(2)}x · ~${ramPlan().estimatedAudioOverheadMb} MB`}
                </Text>
                </Scroll>
              </View>
            </If>

            {/* SUBMENU 4: NIX LIVE (altura adaptada ao conteúdo + rolagem vertical) */}
            <If when={submenu() === "live"}>
              <View style={{ maxHeight: maxPanelHeight(), pointerEvents: "auto" }} class="flex-col">
                <Button
                  testID="nix-submenu-back"
                  onPress={() => submenu.set(null)}
                  class="shrink-0 flex-row items-center justify-between px-3 py-2.5 active:opacity-75"
                >
                  <View class="flex-row items-center gap-1.5">
                    <NixSoftGlowIcon kind="back" color={palette().highlightHex} size={16} />
                    <Text class="text-xs font-bold" style={{ color: NIX_MENU_SETTINGS_FG }}>NIX Live</Text>
                  </View>
                  <Text class="text-xs" style={{ color: anyLiveActive() ? "#63e6be" : NIX_MENU_SETTINGS_SUBTLE }}>
                    {anyLiveActive() ? "ao vivo" : "em espera"}
                  </Text>
                </Button>
                <NixSoftGlowDivider palette={palette()} />
                <Scroll
                  testID="nix-submenu-scroll-live"
                  class="w-full"
                  scrollbar={true}
                  style={{ maxHeight: maxSubmenuScrollHeight() }}
                  contentClass="p-3 pt-2.5 pb-3.5 gap-2"
                >

                <Text class="text-xs" style={{ color: palette().mutedHex }}>
                  Escolha o motor do NIX Live: totalmente offline no S23 Ultra (NPU) ou conectado à IA online.
                </Text>

                <View class="flex-row gap-1.5">
                  <View class="flex-1">
                    <NixSoftGlowChipButton
                      testID="nix-live-backend-local"
                      label="IA Local (Offline)"
                      active={liveBackend() === "local"}
                      palette={palette()}
                      onPress={() => setNixLiveBackendMode("local")}
                    />
                  </View>
                  <View class="flex-1">
                    <NixSoftGlowChipButton
                      testID="nix-live-backend-online"
                      label="IA Online"
                      active={liveBackend() === "online"}
                      palette={palette()}
                      onPress={() => setNixLiveBackendMode("online")}
                    />
                  </View>
                </View>

                <If when={liveBackend() === "local"}>
                  <View class="gap-1.5">
                    <If when={!privacy().micAllowed}>
                      <NixSoftGlowChipButton
                        testID="nix-live-allow-mic"
                        label="Autorizar microfone (offline)"
                        active={true}
                        palette={palette()}
                        onPress={() => setNixPrivacyControls({ micAllowed: true })}
                      />
                    </If>
                    <NixSoftGlowChipButton
                      testID="nix-live-start-local"
                      label={localLiveActive() || nixLiveSessionActive() ? "Encerrar NIX Live Local" : "Iniciar NIX Live Local"}
                      active={!(localLiveActive() || nixLiveSessionActive())}
                      danger={localLiveActive() || nixLiveSessionActive()}
                      disabled={!privacy().micAllowed && !(localLiveActive() || nixLiveSessionActive())}
                      palette={palette()}
                      onPress={toggleLocalLive}
                    />
                    <Text class="text-xs" style={{ color: palette().mutedHex }}>
                      {`100% offline · Whisper INT8 → ${shortModel(st().activeModel)} (HTP0) → ${voice().voiceId}`}
                    </Text>
                  </View>
                </If>

                <If when={liveBackend() === "online"}>
                  <View class="gap-1.5">
                    <NixSoftGlowChipButton
                      testID="nix-live-start-online"
                      label={onlineLiveActive() ? "Encerrar NIX Live Online" : "Iniciar NIX Live Online"}
                      active={!onlineLiveActive()}
                      danger={onlineLiveActive()}
                      palette={palette()}
                      onPress={toggleOnlineLiveGuarded}
                    />
                    <Text class="text-xs" style={{ color: palette().mutedHex }}>
                      {`${ONLINE_LIVE_PROVIDERS.find((p) => p.id === nixLiveConfig().online.providerId)?.label ?? "Online"} · ${nixLiveConfig().online.modelId} · ${nixLiveConfig().online.onlineAuthorized ? "autorizado" : "requer autorização"}`}
                    </Text>
                    <If when={Boolean(props.onOpenVoiceSettings)}>
                      <NixSoftGlowChipButton
                        testID="nix-live-open-settings"
                        label="Configurar NIX Live / Chaves…"
                        palette={palette()}
                        onPress={() => {
                          closeAll();
                          props.onOpenVoiceSettings?.();
                        }}
                      />
                    </If>
                  </View>
                </If>
                <If when={Boolean(nixAudioNotice())}>
                  <Text class="text-xs" style={{ color: palette().highlightHex }}>
                    {nixAudioNotice()}
                  </Text>
                </If>

                <If when={audio().speaking || props.voiceState.phase === "speaking"}>
                  <NixSoftGlowChipButton
                    testID="nix-live-bargein"
                    label="Interromper fala agora"
                    danger={true}
                    palette={palette()}
                    onPress={() => {
                      if (audio().speaking) props.onInterruptOfflineSpeech();
                      if (props.voiceState.phase === "speaking") props.onToggleOnlineLive();
                    }}
                  />
                </If>
                </Scroll>
              </View>
            </If>

            {/* SUBMENU 5: INTERNET (mesma fonte de verdade de Configurações -> Inteligência Artificial) */}
            <If when={submenu() === "internet"}>
              <View style={{ maxHeight: maxPanelHeight(), pointerEvents: "auto" }} class="flex-col">
                <Button
                  testID="nix-submenu-back"
                  onPress={() => submenu.set(null)}
                  class="shrink-0 flex-row items-center justify-between px-3 py-2.5 active:opacity-75"
                >
                  <View class="flex-row items-center gap-1.5">
                    <NixSoftGlowIcon kind="back" color={palette().highlightHex} size={16} />
                    <Text class="text-xs font-bold" style={{ color: NIX_MENU_SETTINGS_FG }}>Internet do NIX</Text>
                  </View>
                  <Text
                    class="text-[11px] font-medium"
                    style={{ color: internetLevel() !== "deny" ? palette().highlightHex : NIX_MENU_SETTINGS_SUBTLE }}
                  >
                    {internetBadge()}
                  </Text>
                </Button>
                <NixSoftGlowDivider palette={palette()} />
                <Scroll
                  testID="nix-submenu-scroll-internet"
                  class="w-full"
                  scrollbar={true}
                  style={{ maxHeight: maxSubmenuScrollHeight() }}
                  contentClass="p-3 pt-2.5 pb-3.5 gap-2.5"
                >
                  <View class="gap-1">
                    <Text class="text-[11px] font-semibold" style={{ color: NIX_MENU_SETTINGS_SUBTLE }}>
                      ACESSO À INTERNET
                    </Text>
                    <View class="gap-1.5">
                      {(
                        [
                          { id: "deny", label: "Não acessar" },
                          { id: "ask", label: "Perguntar sempre" },
                          { id: "allow_all", label: "Acesso a tudo" },
                        ] as const satisfies readonly { id: PermissionAccessLevel; label: string }[]
                      ).map((opt) => (
                        <NixSoftGlowChipButton
                          testID={`nix-quick-internet-${opt.id}`}
                          label={opt.label}
                          active={internetLevel() === opt.id}
                          palette={palette()}
                          onPress={() => setUserPermissionLevel("internet", opt.id)}
                        />
                      ))}
                    </View>
                  </View>

                  <NixSoftGlowDivider palette={palette()} />

                  <View class="gap-1">
                    <Text class="text-[11px] font-semibold" style={{ color: NIX_MENU_SETTINGS_SUBTLE }}>
                      PROVEDOR DE PESQUISA ATIVO
                    </Text>
                    <Text class="text-xs font-medium" style={{ color: NIX_MENU_SETTINGS_FG }}>
                      {activeSearchProviderInfo().name}
                    </Text>
                    <Text class="text-[11px]" style={{ color: NIX_MENU_SETTINGS_MUTED }}>
                      {activeSearchProviderInfo().isFullWebSearch
                        ? "Busca web completa (além de Clima Open-Meteo e Notícias RSS)."
                        : "Clima (Open-Meteo) e Notícias já funcionam grátis; para preços/busca web completa configure Tavily, Brave ou SearXNG."}
                    </Text>
                    <View class="flex-row flex-wrap gap-1 pt-0.5">
                      {INTERNET_SEARCH_PROVIDERS.map((p) => (
                        <NixSoftGlowChipButton
                          testID={`nix-quick-provider-${p.id}`}
                          label={p.id === "wikipedia_duckduckgo" ? "Básico" : p.id === "tavily" ? "Tavily" : p.id === "brave" ? "Brave" : "SearXNG"}
                          active={nixInternetConfig().provider === p.id}
                          palette={palette()}
                          onPress={() => updateInternetSearchConfig({ provider: p.id as InternetSearchProviderId })}
                        />
                      ))}
                    </View>
                  </View>

                  <NixSoftGlowDivider palette={palette()} />

                  <View class="gap-1">
                    <Text class="text-[11px] font-semibold" style={{ color: NIX_MENU_SETTINGS_SUBTLE }}>
                      CIDADE PADRÃO (PREVISÃO DO TEMPO)
                    </Text>
                    <Input
                      testID="nix-quick-weather-city"
                      value={cityDraft()}
                      placeholder="Ex.: São Paulo, Curitiba…"
                      onChange={(ev) => cityDraft.set(ev.value)}
                      class="h-9 rounded-xl border px-2.5 text-xs placeholder:text-stage-pill-muted"
                      style={{
                        color: NIX_MENU_SETTINGS_FG,
                        borderColor: NIX_MENU_SETTINGS_INPUT_BORDER,
                        backgroundColor: NIX_MENU_SETTINGS_INPUT_BG,
                      }}
                    />
                    <NixSoftGlowChipButton
                      testID="nix-quick-save-city"
                      label={nixInternetConfig().defaultWeatherCity ? `Salvar cidade (atual: ${nixInternetConfig().defaultWeatherCity})` : "Salvar cidade padrão"}
                      palette={palette()}
                      onPress={() => {
                        updateInternetSearchConfig({ defaultWeatherCity: cityDraft().trim() });
                        connTestStatus.set(
                          cityDraft().trim()
                            ? `Cidade padrão salva: ${cityDraft().trim()}.`
                            : "Cidade padrão limpa.",
                        );
                      }}
                    />
                  </View>

                  <NixSoftGlowDivider palette={palette()} />

                  <View class="gap-1.5">
                    <NixSoftGlowChipButton
                      testID="nix-quick-test-connection"
                      label={connTesting() ? "Testando conexão…" : "Testar conexão"}
                      disabled={connTesting()}
                      palette={palette()}
                      onPress={() => void runQuickConnectionTest()}
                    />
                    <If when={Boolean(connTestStatus())}>
                      <Text class="text-[11px]" style={{ color: palette().highlightHex }}>
                        {connTestStatus()}
                      </Text>
                    </If>
                    <If when={Boolean(props.onOpenInternetSettings)}>
                      <NixSoftGlowChipButton
                        testID="nix-quick-open-advanced-internet"
                        label="Configurar provedor / Avançado…"
                        palette={palette()}
                        onPress={() => {
                          closeAll();
                          props.onOpenInternetSettings?.();
                        }}
                      />
                    </If>
                  </View>
                </Scroll>
              </View>
            </If>
            </NixSoftGlowSurface>
        </View>
      </If>
    </View>
  );
}
