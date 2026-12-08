import { Canvas, effect, reduceMotion, signal, Text, View, type CanvasRenderingContext2D, type JSX } from "nsh";
import { Button } from "nsh/base";
import {
  DEFAULT_SOFT_GLOW_HIGHLIGHT,
  DEFAULT_SOFT_GLOW_MUTED,
  DEFAULT_SOFT_GLOW_PRIMARY,
  DEFAULT_SOFT_GLOW_SURFACE,
  DEFAULT_SOFT_GLOW_TEXT,
  resolveSoftGlowPalette,
  rgba,
  type SoftGlowPalette,
} from "../nix-soft-glow-theme";

export {
  DEFAULT_SOFT_GLOW_HIGHLIGHT,
  DEFAULT_SOFT_GLOW_MUTED,
  DEFAULT_SOFT_GLOW_PRIMARY,
  DEFAULT_SOFT_GLOW_SURFACE,
  DEFAULT_SOFT_GLOW_TEXT,
  resolveSoftGlowPalette,
  rgba,
  type SoftGlowPalette,
};

function traceRoundedRect(
  cx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  cx.beginPath();
  cx.moveTo(x + radius, y);
  cx.lineTo(x + w - radius, y);
  cx.quadraticCurveTo(x + w, y, x + w, y + radius);
  cx.lineTo(x + w, y + h - radius);
  cx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  cx.lineTo(x + radius, y + h);
  cx.quadraticCurveTo(x, y + h, x, y + h - radius);
  cx.lineTo(x, y + radius);
  cx.quadraticCurveTo(x, y, x + radius, y);
  cx.closePath();
}

/**
 * Desenha a superfície NIX Soft Glow em múltiplas camadas via Skia/Canvas (baixo custo de GPU):
 * - Halo externo difuso concentrado no canto inferior esquerdo (fonte de luz sutil)
 * - Corpo escuro translúcido de vidro fosco (#151321)
 * - Reflexo luminoso suave na superfície interna vindo do canto inferior esquerdo
 * - Contorno fino e delicado com brilho assimétrico que se dissipa até o canto superior direito
 */
export function drawSoftGlowSurface(
  cx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  palette: SoftGlowPalette,
  options?: { radius?: number; inset?: number; intensity?: number },
): void {
  const { width, height } = size;
  if (width <= 4 || height <= 4) return;
  const inset = options?.inset ?? 6;
  const radius = options?.radius ?? 18;
  const intensity = options?.intensity ?? 1.0;

  const x = inset;
  const y = inset;
  const w = Math.max(4, width - inset * 2);
  const h = Math.max(4, height - inset * 2);
  const maxDim = Math.max(w, h);
  const lightX = x + 3;
  const lightY = y + h - 3;

  cx.clearRect(0, 0, width, height);

  // 1. Sombra externa escura difusa (profundidade flutuante)
  cx.save();
  const shadowGrad = cx.createRadialGradient(
    x + w * 0.5, y + h * 0.58, Math.min(w, h) * 0.2,
    x + w * 0.5, y + h * 0.58, maxDim * 0.72,
  );
  shadowGrad.addColorStop(0, "rgba(6, 4, 14, 0.56)");
  shadowGrad.addColorStop(0.7, "rgba(6, 4, 14, 0.22)");
  shadowGrad.addColorStop(1, "rgba(6, 4, 14, 0)");
  cx.fillStyle = shadowGrad;
  cx.fillRect(0, 0, width, height);
  cx.restore();

  // 2. Halo luminoso externo assimétrico (concentrado no canto inferior esquerdo)
  cx.save();
  const outerGlow = cx.createRadialGradient(
    lightX, lightY, 1,
    lightX, lightY, maxDim * 0.68,
  );
  outerGlow.addColorStop(0, rgba(palette.glowRgb, 0.36 * intensity));
  outerGlow.addColorStop(0.28, rgba(palette.glowRgb, 0.16 * intensity));
  outerGlow.addColorStop(0.62, rgba(palette.glowRgb, 0.04 * intensity));
  outerGlow.addColorStop(1, rgba(palette.glowRgb, 0));
  cx.fillStyle = outerGlow;
  cx.fillRect(0, 0, width, height);
  cx.restore();

  // 3. Corpo de vidro fosco escuro translúcido (#151321) + reflexo luminoso interno
  cx.save();
  traceRoundedRect(cx, x, y, w, h, radius);
  cx.clip();

  const glassGrad = cx.createLinearGradient(x, y, x + w * 0.35, y + h);
  glassGrad.addColorStop(0, "rgba(28, 24, 44, 0.88)");
  glassGrad.addColorStop(0.55, "rgba(21, 19, 33, 0.91)");
  glassGrad.addColorStop(1, "rgba(18, 15, 30, 0.94)");
  cx.fillStyle = glassGrad;
  cx.fillRect(x, y, w, h);

  // Reflexo luminoso suave sobre a superfície interna emanando do canto inferior esquerdo
  const innerBloom = cx.createRadialGradient(
    lightX, lightY, 2,
    lightX, lightY, maxDim * 0.86,
  );
  innerBloom.addColorStop(0, rgba(palette.highlightRgb, 0.28 * intensity));
  innerBloom.addColorStop(0.24, rgba(palette.glowRgb, 0.14 * intensity));
  innerBloom.addColorStop(0.56, rgba(palette.glowRgb, 0.04 * intensity));
  innerBloom.addColorStop(1, rgba(palette.glowRgb, 0));
  cx.fillStyle = innerBloom;
  cx.fillRect(x, y, w, h);

  // Micro reflexo especular superior (efeito vidro fosco)
  const frostHighlight = cx.createLinearGradient(x, y, x, y + Math.min(28, h * 0.35));
  frostHighlight.addColorStop(0, "rgba(242, 237, 255, 0.065)");
  frostHighlight.addColorStop(1, "rgba(242, 237, 255, 0)");
  cx.fillStyle = frostHighlight;
  cx.fillRect(x, y, w, Math.min(28, h * 0.35));
  cx.restore();

  // 4. Borda fina assimétrica (brilho máximo no canto inferior esquerdo, dissipando até o topo direito)
  cx.save();
  traceRoundedRect(cx, x + 0.6, y + 0.6, w - 1.2, h - 1.2, radius - 0.5);
  const borderGrad = cx.createRadialGradient(
    lightX, lightY, 1,
    lightX, lightY, maxDim * 0.98,
  );
  borderGrad.addColorStop(0, rgba(palette.highlightRgb, 0.96 * intensity));
  borderGrad.addColorStop(0.22, rgba(palette.glowRgb, 0.72 * intensity));
  borderGrad.addColorStop(0.54, rgba(palette.glowRgb, 0.24 * intensity));
  borderGrad.addColorStop(1, "rgba(242, 237, 255, 0.08)");
  cx.strokeStyle = borderGrad;
  cx.lineWidth = 1.25;
  cx.stroke();
  cx.restore();
}

/**
 * Hook de animação leve de 210 ms (`transform` + `opacity`) que encerra o timer assim que estabiliza,
 * garantindo ~0% de consumo contínuo de GPU quando o menu está estático.
 */
export function useSoftGlowTransition(visible: () => boolean, durationMs = 210) {
  const progress = signal(visible() ? 1 : 0);
  let timer: ReturnType<typeof setInterval> | null = null;

  const stopTimer = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  effect(() => {
    const target = visible() ? 1 : 0;
    stopTimer();
    if (reduceMotion()) {
      progress.set(target);
      return;
    }
    const startVal = progress();
    if (Math.abs(startVal - target) < 0.001) {
      progress.set(target);
      return;
    }
    const began = Date.now();
    timer = setInterval(() => {
      const raw = Math.min(1, (Date.now() - began) / durationMs);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - raw, 3);
      progress.set(startVal + (target - startVal) * eased);
      if (raw >= 1) {
        progress.set(target);
        stopTimer();
      }
    }, 16);
    return stopTimer;
  });

  return {
    progress,
    mounted: () => visible() || progress() > 0.02,
  };
}

export type SoftGlowIconKind = "sliders" | "level" | "vision" | "voice" | "live" | "chevron" | "back";

export function NixSoftGlowIcon(props: {
  kind: SoftGlowIconKind;
  color: string;
  size?: number;
  rotated?: boolean;
}) {
  const sz = props.size ?? 18;
  return (
    <Canvas
      style={{ width: sz, height: sz }}
      draw={(cx, { width, height }) => {
        if (width <= 0 || height <= 0) return;
        cx.clearRect(0, 0, width, height);
        cx.save();
        cx.scale(width / 24, height / 24);
        cx.strokeStyle = props.color;
        cx.fillStyle = props.color;
        cx.lineWidth = 1.75;
        cx.lineCap = "round";
        cx.lineJoin = "round";

        if (props.kind === "sliders") {
          // 3 linhas minimalistas de ajustes deslizantes
          cx.beginPath();
          cx.moveTo(4, 7); cx.lineTo(9, 7);
          cx.moveTo(13, 7); cx.lineTo(20, 7);
          cx.moveTo(4, 12); cx.lineTo(14, 12);
          cx.moveTo(18, 12); cx.lineTo(20, 12);
          cx.moveTo(4, 17); cx.lineTo(7, 17);
          cx.moveTo(11, 17); cx.lineTo(20, 17);
          cx.stroke();
          cx.beginPath(); cx.arc(11, 7, 2.1, 0, Math.PI * 2); cx.stroke();
          cx.beginPath(); cx.arc(16, 12, 2.1, 0, Math.PI * 2); cx.stroke();
          cx.beginPath(); cx.arc(9, 17, 2.1, 0, Math.PI * 2); cx.stroke();
        } else if (props.kind === "level") {
          // Camadas minimalistas de inteligência
          cx.beginPath();
          cx.moveTo(12, 4.5); cx.lineTo(19.5, 8.8); cx.lineTo(12, 13.1); cx.lineTo(4.5, 8.8); cx.closePath();
          cx.stroke();
          cx.beginPath();
          cx.moveTo(5, 13); cx.lineTo(12, 17); cx.lineTo(19, 13);
          cx.moveTo(5, 16.8); cx.lineTo(12, 20.5); cx.lineTo(19, 16.8);
          cx.stroke();
        } else if (props.kind === "vision") {
          // Olho minimalista elegante
          cx.beginPath();
          cx.moveTo(2.8, 12);
          cx.quadraticCurveTo(12, 4.5, 21.2, 12);
          cx.quadraticCurveTo(12, 19.5, 2.8, 12);
          cx.closePath();
          cx.stroke();
          cx.beginPath();
          cx.arc(12, 12, 2.9, 0, Math.PI * 2);
          cx.stroke();
        } else if (props.kind === "voice") {
          // Microfone cápsula minimalista
          cx.beginPath();
          cx.moveTo(9.2, 7.2);
          cx.arc(12, 7.2, 2.8, Math.PI, 0, false);
          cx.lineTo(14.8, 12);
          cx.arc(12, 12, 2.8, 0, Math.PI, false);
          cx.closePath();
          cx.stroke();
          cx.beginPath();
          cx.arc(12, 12, 5.6, 0.15 * Math.PI, 0.85 * Math.PI, false);
          cx.moveTo(12, 17.6); cx.lineTo(12, 20.5);
          cx.moveTo(9.2, 20.5); cx.lineTo(14.8, 20.5);
          cx.stroke();
        } else if (props.kind === "live") {
          // Onda sonora minimalista (NIX Live)
          cx.beginPath();
          cx.moveTo(4.5, 10); cx.lineTo(4.5, 14);
          cx.moveTo(8.2, 7); cx.lineTo(8.2, 17);
          cx.moveTo(12, 4.5); cx.lineTo(12, 19.5);
          cx.moveTo(15.8, 7.5); cx.lineTo(15.8, 16.5);
          cx.moveTo(19.5, 10); cx.lineTo(19.5, 14);
          cx.stroke();
        } else if (props.kind === "chevron") {
          if (props.rotated) {
            cx.translate(12, 12);
            cx.rotate(Math.PI / 2);
            cx.translate(-12, -12);
          }
          cx.beginPath();
          cx.moveTo(9.5, 6.5);
          cx.lineTo(15, 12);
          cx.lineTo(9.5, 17.5);
          cx.stroke();
        } else if (props.kind === "back") {
          cx.beginPath();
          cx.moveTo(14.5, 6.5);
          cx.lineTo(9, 12);
          cx.lineTo(14.5, 17.5);
          cx.stroke();
        }
        cx.restore();
      }}
    />
  );
}

/**
 * Superfície reutilizável NIX Soft Glow para menus flutuantes, submenus, popovers e caixas de seleção.
 */
export function NixSoftGlowSurface(props: {
  palette: SoftGlowPalette;
  width?: number;
  maxHeight?: number;
  radius?: number;
  inset?: number;
  intensity?: number;
  testID?: string;
  children: JSX.Element;
}) {
  const inset = props.inset ?? 6;
  const radius = props.radius ?? 18;
  return (
    <View
      testID={props.testID}
      style={{
        position: "relative",
        width: props.width,
        maxHeight: props.maxHeight,
        padding: inset,
        pointerEvents: "auto",
      }}
    >
      <Canvas
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          pointerEvents: "none",
        }}
        draw={(cx, size) =>
          drawSoftGlowSurface(cx, size, props.palette, {
            radius,
            inset,
            intensity: props.intensity ?? 1.0,
          })
        }
      />
      <View
        style={{
          borderRadius: radius,
          overflow: "hidden",
          maxHeight: props.maxHeight ? Math.max(120, props.maxHeight - inset * 2) : undefined,
        }}
      >
        {props.children}
      </View>
    </View>
  );
}

export function NixSoftGlowDivider(props: { palette: SoftGlowPalette }) {
  return (
    <View
      style={{
        height: 1,
        marginHorizontal: 12,
        backgroundColor: props.palette.dividerRgba,
      }}
    />
  );
}

export function NixSoftGlowMenuItem(props: {
  testID?: string;
  icon: SoftGlowIconKind;
  label: string;
  badge?: string;
  active?: boolean;
  expanded?: boolean;
  palette: SoftGlowPalette;
  onPress: () => void;
}) {
  return (
    <Button
      testID={props.testID}
      accessibilityLabel={props.label}
      onPress={props.onPress}
      class="min-h-11 px-3.5 py-2 flex-row items-center justify-between gap-2.5 active:opacity-80"
      style={{
        backgroundColor: props.active ? props.palette.activeFillRgba : "transparent",
      }}
    >
      <View class="flex-row items-center gap-3 min-w-0 shrink">
        <NixSoftGlowIcon
          kind={props.icon}
          color={props.active ? props.palette.highlightHex : props.palette.textHex}
          size={18}
        />
        <Text
          class="text-sm font-medium"
          style={{
            color: props.active ? props.palette.highlightHex : props.palette.textHex,
            numberOfLines: 1,
          }}
        >
          {props.label}
        </Text>
      </View>
      <View class="flex-row items-center gap-1.5 shrink-0">
        <If when={Boolean(props.badge)}>
          <Text
            class="text-xs"
            style={{
              color: props.active ? props.palette.highlightHex : props.palette.mutedHex,
              numberOfLines: 1,
            }}
          >
            {props.badge}
          </Text>
        </If>
        <NixSoftGlowIcon
          kind="chevron"
          color={props.active ? props.palette.highlightHex : props.palette.mutedHex}
          size={15}
          rotated={props.expanded}
        />
      </View>
    </Button>
  );
}

export function NixSoftGlowChipButton(props: {
  testID?: string;
  label: string;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  palette: SoftGlowPalette;
  onPress: () => void;
}) {
  const bg = props.danger
    ? "rgba(255, 107, 107, 0.16)"
    : props.active
      ? props.palette.activeFillRgba
      : "rgba(242, 237, 255, 0.045)";
  const border = props.danger
    ? "rgba(255, 135, 135, 0.55)"
    : props.active
      ? props.palette.activeBorderRgba
      : "rgba(242, 237, 255, 0.09)";
  const fg = props.danger
    ? "#ffa8a8"
    : props.active
      ? props.palette.highlightHex
      : props.palette.textHex;

  return (
    <Button
      testID={props.testID}
      disabled={props.disabled}
      onPress={props.onPress}
      class="min-h-8 px-2.5 py-1 rounded-xl border items-center justify-center active:opacity-75 disabled:opacity-45"
      style={{ backgroundColor: bg, borderColor: border }}
    >
      <Text class="text-xs font-semibold" style={{ color: fg, numberOfLines: 1 }}>
        {props.label}
      </Text>
    </Button>
  );
}
