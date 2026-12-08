import { Canvas, effect, reduceMotion, signal, Text, View, type CanvasRenderingContext2D, type JSX } from "nsh";
import { Button } from "nsh/base";
import {
  computeSoftGlowOuterRings,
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
 * Desenha a superfície NIX Soft Glow com separação estrita entre brilho externo e interno:
 *
 * 1. BRILHO EXTERNO & SOMBRA DIFUSA (zero recorte quadrado!):
 *    - NUNCA preenche `fillRect(0, 0, width, height)` com gradiente grande.
 *    - Desenha anéis concêntricos seguindo EXATAMENTE o contorno arredondado (`radius + d`)
 *      com atenuação suave até alpha = 0 ANTES de atingir a borda do `<Canvas>` (`d <= inset - 2`).
 *    - Cada anel usa gradiente radial ancorado no canto inferior esquerdo, concentrando a luz
 *      ali e dissipando suavemente pelas bordas inferior e esquerda até zerar no topo direito.
 *
 * 2. VIDRO ESCURO TRANSLÚCIDO & ILUMINAÇÃO INTERNA (100% recortada pelos cantos arredondados):
 *    - Clipped via `traceRoundedRect` + `cx.clip()`.
 *    - Fundo escuro elegante `#151321` + reflexo interno sutil e delicado (sem lavar o menu).
 *
 * 3. CONTORNO FINO ASSIMÉTRICO (`1.15 px`):
 *    - Destaque lilás `#B89CFF` -> `#9D6CFF` no canto inferior esquerdo dissipando suavemente.
 */
export function drawSoftGlowSurface(
  cx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  palette: SoftGlowPalette,
  options?: { radius?: number; inset?: number; intensity?: number },
): void {
  const { width, height } = size;
  if (width <= 8 || height <= 8) return;
  const inset = Math.max(10, options?.inset ?? 14);
  const radius = options?.radius ?? 18;
  const intensity = Math.max(0.4, Math.min(1.2, options?.intensity ?? 1.0));

  const x = inset;
  const y = inset;
  const w = Math.max(4, width - inset * 2);
  const h = Math.max(4, height - inset * 2);
  const maxDim = Math.max(w, h);
  const lightX = x + Math.min(8, radius * 0.45);
  const lightY = y + h - Math.min(8, radius * 0.45);

  cx.clearRect(0, 0, width, height);

  // 1A. Sombra externa escura difusa seguindo estritamente os cantos arredondados (d <= inset - 3)
  const maxSpread = Math.max(4, inset - 3);
  const shadowRings = 6;
  for (let i = shadowRings; i >= 1; i--) {
    const t = i / shadowRings; // 1 (mais externo) -> 0 (mais interno)
    const expand = t * maxSpread;
    const alpha = 0.072 * Math.pow(1 - t, 1.9);
    if (alpha < 0.002) continue;
    cx.save();
    traceRoundedRect(cx, x - expand * 0.7, y - expand * 0.4 + 2.2, w + expand * 1.4, h + expand * 1.15, radius + expand * 0.7);
    cx.fillStyle = `rgba(5, 3, 12, ${alpha.toFixed(4)})`;
    cx.fill();
    cx.restore();
  }

  // 1B. Brilho externo difuso assimétrico (anéis arredondados que zeram estritamente antes da borda do Canvas)
  const outerRings = computeSoftGlowOuterRings(inset, intensity, 12);
  for (const ring of outerRings) {
    cx.save();
    traceRoundedRect(
      cx,
      x - ring.expand,
      y - ring.expand,
      w + ring.expand * 2,
      h + ring.expand * 2,
      radius + ring.expand,
    );
    const outerGrad = cx.createRadialGradient(
      lightX, lightY, 1,
      lightX, lightY, maxDim * 0.86 + ring.expand,
    );
    outerGrad.addColorStop(0, rgba(palette.highlightRgb, ring.alpha));
    outerGrad.addColorStop(0.26, rgba(palette.glowRgb, ring.alpha * 0.66));
    outerGrad.addColorStop(0.58, rgba(palette.glowRgb, ring.alpha * 0.16));
    outerGrad.addColorStop(1, rgba(palette.glowRgb, 0));
    cx.strokeStyle = outerGrad;
    cx.lineWidth = ring.lineWidth;
    cx.stroke();
    cx.restore();
  }

  // 2. Corpo de vidro fosco escuro translúcido (#151321) + iluminação interna delicada (100% clipped!)
  cx.save();
  traceRoundedRect(cx, x, y, w, h, radius);
  cx.clip();

  const glassGrad = cx.createLinearGradient(x, y, x + w * 0.28, y + h);
  glassGrad.addColorStop(0, "rgba(25, 22, 39, 0.89)");
  glassGrad.addColorStop(0.52, "rgba(21, 19, 33, 0.92)");
  glassGrad.addColorStop(1, "rgba(17, 15, 27, 0.95)");
  cx.fillStyle = glassGrad;
  cx.fillRect(x, y, w, h);

  // Reflexo luminoso suave e contido na superfície interna (respeita integralmente os cantos arredondados)
  const innerBloom = cx.createRadialGradient(
    lightX - 2, lightY + 2, 1,
    lightX - 2, lightY + 2, maxDim * 0.72,
  );
  innerBloom.addColorStop(0, rgba(palette.highlightRgb, 0.145 * intensity));
  innerBloom.addColorStop(0.24, rgba(palette.glowRgb, 0.072 * intensity));
  innerBloom.addColorStop(0.54, rgba(palette.glowRgb, 0.018 * intensity));
  innerBloom.addColorStop(1, rgba(palette.glowRgb, 0));
  cx.fillStyle = innerBloom;
  cx.fillRect(x, y, w, h);

  // Micro brilho especular superior de vidro fosco
  const frostHighlight = cx.createLinearGradient(x, y, x, y + Math.min(22, h * 0.30));
  frostHighlight.addColorStop(0, "rgba(242, 237, 255, 0.042)");
  frostHighlight.addColorStop(1, "rgba(242, 237, 255, 0)");
  cx.fillStyle = frostHighlight;
  cx.fillRect(x, y, w, Math.min(22, h * 0.30));
  cx.restore();

  // 3. Contorno fino e delicado com distribuição assimétrica da luz
  cx.save();
  traceRoundedRect(cx, x + 0.55, y + 0.55, w - 1.1, h - 1.1, Math.max(2, radius - 0.5));
  const borderGrad = cx.createRadialGradient(
    lightX, lightY, 1,
    lightX, lightY, maxDim * 0.96,
  );
  borderGrad.addColorStop(0, rgba(palette.highlightRgb, 0.94 * intensity));
  borderGrad.addColorStop(0.20, rgba(palette.glowRgb, 0.64 * intensity));
  borderGrad.addColorStop(0.50, rgba(palette.glowRgb, 0.19 * intensity));
  borderGrad.addColorStop(1, "rgba(242, 237, 255, 0.075)");
  cx.strokeStyle = borderGrad;
  cx.lineWidth = 1.15;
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
        cx.lineWidth = 1.65;
        cx.lineCap = "round";
        cx.lineJoin = "round";

        if (props.kind === "sliders") {
          cx.beginPath();
          cx.moveTo(4, 7); cx.lineTo(9, 7);
          cx.moveTo(13, 7); cx.lineTo(20, 7);
          cx.moveTo(4, 12); cx.lineTo(14, 12);
          cx.moveTo(18, 12); cx.lineTo(20, 12);
          cx.moveTo(4, 17); cx.lineTo(7, 17);
          cx.moveTo(11, 17); cx.lineTo(20, 17);
          cx.stroke();
          cx.beginPath(); cx.arc(11, 7, 2.0, 0, Math.PI * 2); cx.stroke();
          cx.beginPath(); cx.arc(16, 12, 2.0, 0, Math.PI * 2); cx.stroke();
          cx.beginPath(); cx.arc(9, 17, 2.0, 0, Math.PI * 2); cx.stroke();
        } else if (props.kind === "level") {
          cx.beginPath();
          cx.moveTo(12, 4.5); cx.lineTo(19.5, 8.8); cx.lineTo(12, 13.1); cx.lineTo(4.5, 8.8); cx.closePath();
          cx.stroke();
          cx.beginPath();
          cx.moveTo(5, 13); cx.lineTo(12, 17); cx.lineTo(19, 13);
          cx.moveTo(5, 16.8); cx.lineTo(12, 20.5); cx.lineTo(19, 16.8);
          cx.stroke();
        } else if (props.kind === "vision") {
          cx.beginPath();
          cx.moveTo(2.8, 12);
          cx.quadraticCurveTo(12, 4.5, 21.2, 12);
          cx.quadraticCurveTo(12, 19.5, 2.8, 12);
          cx.closePath();
          cx.stroke();
          cx.beginPath();
          cx.arc(12, 12, 2.8, 0, Math.PI * 2);
          cx.stroke();
        } else if (props.kind === "voice") {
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
 * Superfície reutilizável NIX Soft Glow.
 * Usa `inset` generoso (12–16 px) + compensação visual para que o brilho externo arredondado
 * nunca seja recortado em quadrado nas bordas do Canvas.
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
  const inset = Math.max(10, props.inset ?? 14);
  const radius = props.radius ?? 18;
  return (
    <View
      testID={props.testID}
      style={{
        position: "relative",
        width: props.width !== undefined ? props.width + inset * 2 : undefined,
        maxHeight: props.maxHeight !== undefined ? props.maxHeight + inset * 2 : undefined,
        padding: inset,
        pointerEvents: "box-none",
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
          maxHeight: props.maxHeight,
          pointerEvents: "auto",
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
        marginHorizontal: 14,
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
          size={17}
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
          size={14}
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
      : "rgba(242, 237, 255, 0.04)";
  const border = props.danger
    ? "rgba(255, 135, 135, 0.50)"
    : props.active
      ? props.palette.activeBorderRgba
      : "rgba(242, 237, 255, 0.08)";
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
