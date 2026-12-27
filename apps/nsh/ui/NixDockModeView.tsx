/**
 * AmberDex — Modo Mesa / Smart Display com HUD simétrico nas bordas.
 *
 * Arquitetura espacial:
 * - Borda superior discreta e simétrica: Relógio + Data à esquerda; Status + Bateria + botão Sair (40 px) à direita.
 * - Centro 100% livre para o rosto vivo (`AmberOrganicFace`) com Ambient Glow e fundo animado suave.
 * - Borda inferior limpa e centralizada: seletor compacto `Amber | NIX` + único botão primário `Falar`.
 * - Timers ativos, legendas e próximo compromisso aparecem apenas quando existem, sem poluir o palco.
 *
 * Licença: GNU GPL-3.0-only (100% local-first, zero telemetria).
 */

import { Canvas, cleanup, computed, effect, reduceMotion, safeArea, signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import type { AmberExpressionPlayer } from "../amber-face-engine";
import type { NixEyeColor } from "../nix-eye-style";
import type { NixFaceConfig, NixOrganicFaceEngine } from "../nix-organic-face-physics";
import {
  computeOledPixelShift,
  isNightModeWindow,
  type NextAgendaDisplayItem,
  type SmartDisplayConfig,
} from "../nix-smart-display";
import {
  connectedPillRadius,
  lerpHexColor,
  rgbaHex,
} from "../nix-theme-tokens";
import { nixAnimatedBgStyle, nixPureBlackOled } from "../nix-theme-runtime";
import type { NixTimerSnapshot } from "../nix-timers";
import type { VoicePackCharacter } from "../nix-voicepack-manager";
import { AmberOrganicFace } from "./AmberOrganicFace";
import { NixAnimatedBackground } from "./NixAnimatedBackground";

const PT_WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
const PT_MONTHS_SHORT = [
  "jan", "fev", "mar", "abr", "mai", "jun",
  "jul", "ago", "set", "out", "nov", "dez",
] as const;

export interface NixDockModeViewProps {
  readonly active: boolean;
  readonly config: SmartDisplayConfig;
  readonly organicFaceEngine: NixOrganicFaceEngine;
  readonly amberFacePlayer: AmberExpressionPlayer;
  readonly faceConfig: NixFaceConfig;
  readonly eyeColor?: NixEyeColor;
  readonly eyeTint?: string;
  readonly timers: readonly NixTimerSnapshot[];
  readonly nextEvent: NextAgendaDisplayItem | null;
  readonly wakeListening: boolean;
  readonly wakeStatusText: string;
  readonly batteryPercent: number | null;
  readonly charging: boolean;
  readonly lastCaption?: string;
  readonly onSwitchCharacter: (next: VoicePackCharacter) => void;
  readonly onCancelTimer: (id: number) => void;
  readonly onPressMic: () => void;
  readonly onExitDock: () => void;
}

export function NixDockModeView(props: NixDockModeViewProps) {
  const nowMs = signal(Date.now());
  const charMix = signal(props.config.activeCharacter === "nix" ? 1 : 0);
  let mixTimer: ReturnType<typeof setInterval> | null = null;

  const stopMixAnim = () => {
    if (mixTimer !== null) {
      clearInterval(mixTimer);
      mixTimer = null;
    }
  };

  effect(() => {
    const target = props.config.activeCharacter === "nix" ? 1 : 0;
    stopMixAnim();
    if (reduceMotion() || Math.abs(charMix() - target) < 0.005) {
      charMix.set(target);
      return;
    }
    const startVal = charMix();
    const startAt = Date.now();
    const duration = 320;
    mixTimer = setInterval(() => {
      const p = Math.min(1, (Date.now() - startAt) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      charMix.set(startVal + (target - startVal) * eased);
      if (p >= 1) stopMixAnim();
    }, 16);
    return stopMixAnim;
  });

  effect(() => {
    if (!props.active) return;
    nowMs.set(Date.now());
    const interval = setInterval(() => nowMs.set(Date.now()), 1000);
    return () => clearInterval(interval);
  });

  const nowDate = computed(() => new Date(nowMs()));
  const clockText = computed(() => {
    const d = nowDate();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });
  const dateText = computed(() => {
    const d = nowDate();
    return `${PT_WEEKDAYS_SHORT[d.getDay()]}, ${d.getDate()} ${PT_MONTHS_SHORT[d.getMonth()]}`;
  });

  const nightActive = computed(
    () =>
      props.config.nightModeEnabled &&
      isNightModeWindow(nowDate(), props.config.nightStartHour, props.config.nightEndHour),
  );

  const pureBlack = () => nixPureBlackOled() || nightActive();

  const shift = computed(() =>
    props.config.oledPixelShiftEnabled
      ? computeOledPixelShift(
          nowMs(),
          props.config.oledPixelShiftIntervalSec,
          props.config.oledPixelShiftRadiusPx,
        )
      : { x: 0, y: 0 },
  );

  effect(() => {
    const sleepy = props.active && nightActive();
    props.amberFacePlayer.setForcedSleepy(sleepy);
    props.organicFaceEngine.setForcedNightSleep(sleepy);
  });
  cleanup(() => {
    stopMixAnim();
    props.amberFacePlayer.setForcedSleepy(false);
    props.organicFaceEngine.setForcedNightSleep(false);
  });

  const dimAlpha = () => (nightActive() ? props.config.nightDimAlpha : 1);
  const isAmber = () => props.config.activeCharacter !== "nix";

  const accentColor = () => lerpHexColor("#f7c3d6", "#cabaff", charMix());
  const accentTextColor = () => lerpHexColor("#2f1120", "#1d1236", charMix());
  const glowTint = () => lerpHexColor("#f384ac", "#9e86ff", charMix());
  const tertiaryTint = () => lerpHexColor("#e5a8d8", "#88b8ff", charMix());
  const pageBgColor = () => (pureBlack() ? "#000000" : lerpHexColor("#0a060b", "#080711", charMix()));
  const pillSurface = () =>
    pureBlack()
      ? (isAmber() ? "rgba(22, 15, 22, 0.90)" : "rgba(18, 15, 28, 0.90)")
      : (isAmber() ? "rgba(32, 21, 35, 0.72)" : "rgba(26, 20, 44, 0.74)");
  const insetSurface = () =>
    pureBlack() ? "rgba(10, 9, 14, 0.92)" : "rgba(12, 10, 20, 0.62)";

  return (
    <View
      testID="nix-dock-mode"
      class="flex-1 relative justify-between"
      style={{
        backgroundColor: pageBgColor(),
        paddingTop: Math.max(16, safeArea().top + 10),
        paddingBottom: Math.max(20, safeArea().bottom + 14),
        paddingLeft: Math.max(16, safeArea().left + 16),
        paddingRight: Math.max(16, safeArea().right + 16),
      }}
    >
      {/* Fundo animado suave apenas no AmberDex (fora do modo noturno) */}
      <NixAnimatedBackground
        style={nixAnimatedBgStyle()}
        palette={[accentColor(), glowTint(), tertiaryTint()]}
        active={props.active && !nightActive()}
        intensity={pureBlack() ? 0.30 : 0.72}
      />

      {/* Ambient Glow centralizado atrás do rosto */}
      <Canvas
        class="absolute inset-0"
        style={{ pointerEvents: "none" }}
        draw={(cx, { width, height }) => {
          if (width < 8 || height < 8) return;
          cx.clearRect(0, 0, width, height);
          const color = glowTint();
          const strength = (nightActive() ? 0.16 : pureBlack() ? 0.28 : 0.54) * dimAlpha();
          const r = Math.max(width, height);
          const g = cx.createRadialGradient(width * 0.5, height * 0.48, 0, width * 0.5, height * 0.48, r * 0.46);
          g.addColorStop(0, color);
          g.addColorStop(1, "rgba(0,0,0,0)");
          cx.globalAlpha = 0.34 * strength;
          cx.fillStyle = g;
          cx.fillRect(0, 0, width, height);
          cx.globalAlpha = 1;
        }}
      />

      {/* BORDA SUPERIOR — Simétrica e discreta (Relógio à esquerda, Status + Sair à direita) */}
      <View
        class="flex-row items-center justify-between shrink-0"
        style={{
          minHeight: 56,
          opacity: dimAlpha(),
          transform: [{ translateX: shift().x * 0.4 }, { translateY: shift().y * 0.4 }],
        }}
      >
        <View style={{ gap: 2 }}>
          <Text
            testID="dock-clock"
            style={{
              color: "#FAF6FF",
              fontSize: 34,
              fontWeight: "700",
              letterSpacing: -0.8,
              lineHeight: 38,
            }}
          >
            {clockText()}
          </Text>
          <Text style={{ fontSize: 12.5, color: "#C2B9D6" }}>
            {dateText()}{nightActive() ? " · Noite" : ""}
          </Text>
        </View>

        <View class="flex-row items-center" style={{ gap: 8 }}>
          <View
            class="flex-row items-center rounded-full border"
            style={{
              height: 40,
              paddingHorizontal: 12,
              gap: 7,
              backgroundColor: pillSurface(),
              borderColor: rgbaHex(accentColor(), 0.20),
            }}
          >
            <View
              class="w-2 h-2 rounded-full"
              style={{ backgroundColor: props.wakeListening ? "#8ce8ae" : "#8d84a6" }}
            />
            <Text
              style={{
                fontSize: 12,
                fontWeight: "600",
                color: props.wakeListening ? "#9BE6BA" : "#BFB6D4",
                numberOfLines: 1,
              }}
            >
              {props.wakeListening ? "Ouvindo" : "Em espera"}
            </Text>
            <If when={props.batteryPercent !== null}>
              <Text style={{ fontSize: 12, color: "#BFB6D4" }}>
                {`· ${props.charging ? "⚡" : ""}${props.batteryPercent}%`}
              </Text>
            </If>
          </View>

          <Button
            testID="amberdex-exit-btn"
            accessibilityLabel="Sair do AmberDex"
            onPress={props.onExitDock}
            class="rounded-full border items-center justify-center active:opacity-75"
            style={{
              width: 40,
              height: 40,
              backgroundColor: pillSurface(),
              borderColor: rgbaHex(accentColor(), 0.22),
            }}
          >
            <Text style={{ fontSize: 18, fontWeight: "600", color: "#F6F1FF" }}>
              ×
            </Text>
          </Button>
        </View>
      </View>

      {/* CENTRO 100% LIVRE — Rosto vivo protagonista */}
      <View class="flex-1 relative items-center justify-center" style={{ minHeight: 200 }}>
        <AmberOrganicFace
          active={props.active}
          player={props.amberFacePlayer}
          eyeScale={props.faceConfig.eyeScale}
          glowIntensity={
            nightActive()
              ? Math.min(0.36, props.faceConfig.glowIntensity)
              : Math.max(0.76, props.faceConfig.glowIntensity)
          }
          aiMix={charMix()}
          pixelShiftX={shift().x}
          pixelShiftY={shift().y}
          nightDimAlpha={dimAlpha()}
          testID={isAmber() ? "dock-amber-face" : "dock-nix-face"}
        />
      </View>

      {/* BORDA INFERIOR — Limpa, simétrica e centralizada */}
      <View
        class="items-center shrink-0"
        style={{
          gap: 10,
          opacity: dimAlpha(),
          transform: [{ translateX: shift().x * 0.35 }, { translateY: shift().y * 0.35 }],
        }}
      >
        {/* Legenda ao vivo (só aparece quando houver fala ou resposta) */}
        <If when={Boolean(props.lastCaption)}>
          <View
            class="rounded-full border px-4 py-2"
            style={{
              maxWidth: 420,
              backgroundColor: pillSurface(),
              borderColor: rgbaHex(accentColor(), 0.24),
            }}
          >
            <Text style={{ fontSize: 13, color: "#FAF6FF", textAlign: "center", numberOfLines: 2 }}>
              {props.lastCaption}
            </Text>
          </View>
        </If>

        {/* Timer ativo ou próximo compromisso (só aparece quando existir!) */}
        <If when={props.timers.length > 0}>
          <View class="flex-row flex-wrap justify-center" style={{ gap: 8, maxWidth: 420 }}>
            <Each of={props.timers.slice(0, 2)} key={(item: NixTimerSnapshot) => item.id}>
              {(item: () => NixTimerSnapshot) => (
                <Button
                  onPress={() => props.onCancelTimer(item().id)}
                  class="flex-row items-center rounded-full border px-4 py-2 active:opacity-75"
                  style={{
                    gap: 8,
                    backgroundColor: pillSurface(),
                    borderColor: rgbaHex(accentColor(), 0.32),
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: "700", color: accentColor() }}>
                    {item().formattedRemaining}
                  </Text>
                  <Text style={{ fontSize: 12.5, color: "#E6DEF6", numberOfLines: 1 }}>
                    {item().label} · ×
                  </Text>
                </Button>
              )}
            </Each>
          </View>
        </If>

        <If when={props.timers.length === 0 && Boolean(props.nextEvent)}>
          <View
            class="rounded-full border px-4 py-1.5"
            style={{
              maxWidth: 420,
              backgroundColor: pillSurface(),
              borderColor: rgbaHex(accentColor(), 0.18),
            }}
          >
            <Text style={{ fontSize: 12.5, color: "#D6CEE8", numberOfLines: 1 }}>
              {`${props.nextEvent?.title} · ${props.nextEvent?.dayLabel}`}
            </Text>
          </View>
        </If>

        {/* Barra inferior simétrica centralizada: Seletor compacto Amber | NIX + único botão primário Falar */}
        <View
          class="flex-row items-center rounded-full border w-full"
          style={{
            maxWidth: 400,
            padding: 6,
            gap: 8,
            backgroundColor: pillSurface(),
            borderColor: rgbaHex(accentColor(), 0.20),
          }}
        >
          <View class="flex-row flex-1" style={{ gap: 2 }}>
            {(["amber", "nix"] as const).map((id, idx) => {
              const selected = () => (id === "amber" ? isAmber() : !isAmber());
              const r = () => connectedPillRadius(idx, 2, selected());
              return (
                <Button
                  testID={id === "amber" ? "amberdex-select-amber" : "amberdex-select-nix"}
                  onPress={() => props.onSwitchCharacter(id)}
                  class="flex-1 items-center justify-center active:opacity-80"
                  style={{
                    height: 48,
                    backgroundColor: selected() ? rgbaHex(accentColor(), 0.22) : insetSurface(),
                    borderWidth: 1,
                    borderColor: selected() ? rgbaHex(accentColor(), 0.45) : "rgba(255,255,255,0.06)",
                    borderTopLeftRadius: r().topLeft,
                    borderTopRightRadius: r().topRight,
                    borderBottomLeftRadius: r().bottomLeft,
                    borderBottomRightRadius: r().bottomRight,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "500",
                      color: selected() ? accentColor() : "#BFB6D4",
                      numberOfLines: 1,
                    }}
                  >
                    {id === "amber" ? "Amber" : "NIX"}
                  </Text>
                </Button>
              );
            })}
          </View>

          {/* Único botão primário preenchido do AmberDex */}
          <Button
            testID="amberdex-speak-btn"
            onPress={props.onPressMic}
            class="rounded-full items-center justify-center active:opacity-80"
            style={{
              height: 48,
              paddingHorizontal: 20,
              backgroundColor: accentColor(),
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: "500", color: accentTextColor() }}>
              Falar
            </Text>
          </Button>
        </View>
      </View>
    </View>
  );
}
