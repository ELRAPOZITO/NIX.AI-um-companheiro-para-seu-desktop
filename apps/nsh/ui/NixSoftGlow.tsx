import { Canvas, effect, reduceMotion, signal, Text, View, type CanvasRenderingContext2D, type JSX } from "nsh";
import { Button } from "nsh/base";
import {
  computeSoftGlowCornerBloom,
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
 * Desenha a superfície NIX Soft Glow com separação estrita entre halo externo orgânico e vidro interno:
 *
 * 1. SOMBRA CONTIDA + HALO EXTERNO CIRCULAR PURO (zero vazamento horizontal ou recorte quadrado!):
 *    - NUNCA usa `fillRect` nem anéis retangulares expandidos para o brilho externo.
 *    - O halo externo é um único círculo radial suave (`cx.arc`) ancorado estritamente na curva
 *      do canto inferior esquerdo, com opacidade zerando (`0,000`) a >= 4 px de distância antes
 *      de qualquer borda do `<Canvas>` e sem formar faixa horizontal sob a base do menu.
 *
 * 2. VIDRO ESCURO TRANSLÚCIDO & ILUMINAÇÃO INTERNA (100% recortada pelos cantos arredondados):
 *    - Clipped via `traceRoundedRect` + `cx.clip()`.
 *    - Fundo escuro elegante `#151321` + reflexo interno sutil e contido (sem lavar o menu).
 *
 * 3. CONTORNO FINO ASSIMÉTRICO (`1.2 px`):
 *    - Destaque lilás `#B89CFF` -> `#9D6CFF` acompanhando a curvatura do canto inferior esquerdo.
 */
export function drawSoftGlowSurface(
  cx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  palette: SoftGlowPalette,
  options?: { radius?: number; inset?: number; intensity?: number },
): void {
  const { width, height } = size;
  if (width <= 8 || height <= 8) return;
  const inset = Math.max(12, options?.inset ?? 18);
  const radius = options?.radius ?? 18;
  const intensity = Math.max(0.4, Math.min(1.15, options?.intensity ?? 1.0));

  const x = inset;
  const y = inset;
  const w = Math.max(4, width - inset * 2);
  const h = Math.max(4, height - inset * 2);
  const r = Math.max(2, Math.min(radius, w / 2, h / 2));
  const maxDim = Math.max(w, h);
  const lightX = x + r * 0.36;
  const lightY = y + h - r * 0.36;

  cx.clearRect(0, 0, width, height);

  // 1A. Sombra externa escura muito discreta e contida (longe da borda do Canvas)
  const maxShadowSpread = Math.max(3, Math.min(6, inset - 8));
  const shadowRings = 4;
  for (let i = shadowRings; i >= 1; i--) {
    const t = i / shadowRings;
    const expand = t * maxShadowSpread;
    const alpha = 0.055 * Math.pow(1 - t, 2.0);
    if (alpha < 0.002) continue;
    cx.save();
    traceRoundedRect(cx, x - expand * 0.65, y - expand * 0.35 + 1.5, w + expand * 1.3, h + expand * 1.0, r + expand * 0.65);
    cx.fillStyle = `rgba(5, 3, 12, ${alpha.toFixed(4)})`;
    cx.fill();
    cx.restore();
  }

  // 1B. Halo externo circular puro ancorado apenas na curva do canto inferior esquerdo
  //     (ZERO retângulo, ZERO faixa horizontal sob a base, alpha = 0 a >= 4 px da borda do Canvas)
  const bloom = computeSoftGlowCornerBloom(width, height, inset, r);
  cx.save();
  cx.beginPath();
  cx.arc(bloom.cx, bloom.cy, bloom.radius, 0, Math.PI * 2);
  cx.closePath();
  const cornerHalo = cx.createRadialGradient(
    bloom.cx, bloom.cy, 0,
    bloom.cx, bloom.cy, bloom.radius,
  );
  cornerHalo.addColorStop(0.00, rgba(palette.highlightRgb, 0.24 * intensity));
  cornerHalo.addColorStop(0.38, rgba(palette.highlightRgb, 0.18 * intensity));
  cornerHalo.addColorStop(0.56, rgba(palette.glowRgb, 0.088 * intensity));
  cornerHalo.addColorStop(0.74, rgba(palette.glowRgb, 0.026 * intensity));
  cornerHalo.addColorStop(0.88, rgba(palette.glowRgb, 0.005 * intensity));
  cornerHalo.addColorStop(1.00, rgba(palette.glowRgb, 0));
  cx.fillStyle = cornerHalo;
  cx.fill();
  cx.restore();

  // 2. Corpo de vidro fosco escuro translúcido (#151321) + iluminação interna delicada (100% clipped!)
  cx.save();
  traceRoundedRect(cx, x, y, w, h, r);
  cx.clip();

  const glassGrad = cx.createLinearGradient(x, y, x + w * 0.28, y + h);
  glassGrad.addColorStop(0, "rgba(24, 21, 38, 0.92)");
  glassGrad.addColorStop(0.52, "rgba(21, 19, 33, 0.94)");
  glassGrad.addColorStop(1, "rgba(17, 15, 27, 0.96)");
  cx.fillStyle = glassGrad;
  cx.fillRect(x, y, w, h);

  // Reflexo luminoso suave e contido na superfície interna (respeita integralmente os cantos arredondados)
  const innerBloom = cx.createRadialGradient(
    lightX, lightY, 1,
    lightX, lightY, Math.min(maxDim * 0.62, 165),
  );
  innerBloom.addColorStop(0, rgba(palette.highlightRgb, 0.135 * intensity));
  innerBloom.addColorStop(0.24, rgba(palette.glowRgb, 0.060 * intensity));
  innerBloom.addColorStop(0.52, rgba(palette.glowRgb, 0.014 * intensity));
  innerBloom.addColorStop(1, rgba(palette.glowRgb, 0));
  cx.fillStyle = innerBloom;
  cx.fillRect(x, y, w, h);

  // Micro brilho especular superior de vidro fosco
  const frostHighlight = cx.createLinearGradient(x, y, x, y + Math.min(20, h * 0.28));
  frostHighlight.addColorStop(0, "rgba(242, 237, 255, 0.038)");
  frostHighlight.addColorStop(1, "rgba(242, 237, 255, 0)");
  cx.fillStyle = frostHighlight;
  cx.fillRect(x, y, w, Math.min(20, h * 0.28));
  cx.restore();

  // 3. Contorno fino e delicado com distribuição assimétrica da luz acompanhando a curva do canto
  cx.save();
  traceRoundedRect(cx, x + 0.6, y + 0.6, w - 1.2, h - 1.2, Math.max(2, r - 0.55));
  const borderGrad = cx.createRadialGradient(
    lightX, lightY, 1,
    lightX, lightY, Math.min(maxDim * 0.85, 195),
  );
  borderGrad.addColorStop(0.00, rgba(palette.highlightRgb, 0.95 * intensity));
  borderGrad.addColorStop(0.18, rgba(palette.glowRgb, 0.64 * intensity));
  borderGrad.addColorStop(0.46, rgba(palette.glowRgb, 0.16 * intensity));
  borderGrad.addColorStop(1.00, "rgba(242, 237, 255, 0.075)");
  cx.strokeStyle = borderGrad;
  cx.lineWidth = 1.2;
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

export type SoftGlowIconKind = "grid" | "chat" | "send" | "sliders" | "level" | "vision" | "voice" | "live" | "internet" | "chevron" | "back";

export function NixSoftGlowIcon(props: {
  kind: SoftGlowIconKind;
  color: string;
  size?: number;
  rotated?: boolean;
  glow?: boolean;
  glowRgb?: readonly [number, number, number];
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
        cx.lineWidth = 1.6;
        cx.lineCap = "round";
        cx.lineJoin = "round";

        if (props.kind === "grid") {
          // 4 quadradinhos arredondados minimalistas (botão do menu principal)
          const squares: readonly [number, number][] = [
            [4.4, 4.4],
            [13.2, 4.4],
            [4.4, 13.2],
            [13.2, 13.2],
          ];
          cx.lineWidth = 1.55;
          for (const [qx, qy] of squares) {
            traceRoundedRect(cx, qx, qy, 6.4, 6.4, 1.9);
            cx.save();
            cx.globalAlpha = 0.08;
            cx.fill();
            cx.restore();
            cx.stroke();
          }
        } else if (props.kind === "chat") {
          // Balão de conversa minimalista, fofinho e arredondado (Chat ON/OFF)
          cx.lineWidth = 1.55;
          cx.beginPath();
          cx.moveTo(7.4, 16.6);
          cx.quadraticCurveTo(4.0, 16.6, 4.0, 12.8);
          cx.lineTo(4.0, 8.8);
          cx.quadraticCurveTo(4.0, 4.8, 8.2, 4.8);
          cx.lineTo(15.8, 4.8);
          cx.quadraticCurveTo(20.0, 4.8, 20.0, 8.8);
          cx.lineTo(20.0, 12.6);
          cx.quadraticCurveTo(20.0, 16.6, 15.8, 16.6);
          cx.lineTo(10.6, 16.6);
          cx.quadraticCurveTo(8.5, 18.7, 6.0, 19.3);
          cx.quadraticCurveTo(6.8, 17.8, 7.4, 16.6);
          cx.closePath();
          cx.save();
          cx.globalAlpha = props.glow ? 0.16 : 0.06;
          cx.fill();
          cx.restore();
          cx.stroke();

          // Três micro-pontinhos arredondados discretos no centro do balão
          for (const dx of [9.0, 12.0, 15.0]) {
            cx.beginPath();
            cx.arc(dx, 10.7, 0.9, 0, Math.PI * 2);
            cx.fill();
          }
        } else if (props.kind === "send") {
          // Aviãozinho de papel minimalista no estilo Lucide Send (centralizado opticamente no círculo)
          cx.save();
          cx.translate(-0.55, 0.55);
          cx.lineWidth = 1.65;
          cx.beginPath();
          cx.moveTo(21.0, 3.0);
          cx.lineTo(14.5, 21.0);
          cx.lineTo(11.1, 12.9);
          cx.lineTo(3.0, 9.5);
          cx.closePath();
          cx.save();
          cx.globalAlpha = 0.14;
          cx.fill();
          cx.restore();
          cx.stroke();
          cx.beginPath();
          cx.moveTo(21.0, 3.0);
          cx.lineTo(11.1, 12.9);
          cx.stroke();
          cx.restore();
        } else if (props.kind === "internet") {
          // Globo minimalista, delicado e arredondado (consistente com os ícones fofinhos do NIX)
          cx.lineWidth = 1.5;
          cx.beginPath();
          cx.arc(12, 12, 8.2, 0, Math.PI * 2);
          cx.save();
          cx.globalAlpha = props.glow ? 0.14 : 0.07;
          cx.fill();
          cx.restore();
          cx.stroke();

          // Meridiano central suave (duas curvas quadráticas formando elipse delicada)
          cx.beginPath();
          cx.moveTo(12, 3.8);
          cx.quadraticCurveTo(16.2, 12, 12, 20.2);
          cx.moveTo(12, 3.8);
          cx.quadraticCurveTo(7.8, 12, 12, 20.2);
          cx.stroke();

          // Linha do equador e paralelos sutis
          cx.beginPath();
          cx.moveTo(4.0, 12);
          cx.lineTo(20.0, 12);
          cx.moveTo(5.6, 8.2);
          cx.quadraticCurveTo(12, 9.6, 18.4, 8.2);
          cx.moveTo(5.6, 15.8);
          cx.quadraticCurveTo(12, 14.4, 18.4, 15.8);
          cx.stroke();
        } else if (props.kind === "sliders") {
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
          // 3 cápsulas verticais arredondadas com alturas crescentes (Baixa · Média · Alta)
          const capsules: readonly [number, number, number, number][] = [
            [4.2, 13.6, 3.6, 5.6],
            [10.2, 9.2, 3.6, 10.0],
            [16.2, 4.8, 3.6, 14.4],
          ];
          cx.lineWidth = 1.55;
          for (const [bx, by, bw, bh] of capsules) {
            traceRoundedRect(cx, bx, by, bw, bh, bw / 2);
            cx.save();
            cx.globalAlpha = props.glow ? 0.24 : 0.12;
            cx.fill();
            cx.restore();
            cx.stroke();
          }
        } else if (props.kind === "vision") {
          // Olhinho minimalista macio + íris/pupila redondinha + estrelinha (sparkle) integrada
          cx.lineWidth = 1.55;
          cx.beginPath();
          cx.moveTo(2.8, 13.2);
          cx.bezierCurveTo(5.6, 7.5, 16.4, 7.5, 19.2, 13.2);
          cx.bezierCurveTo(16.4, 18.9, 5.6, 18.9, 2.8, 13.2);
          cx.closePath();
          cx.save();
          cx.globalAlpha = props.glow ? 0.14 : 0.06;
          cx.fill();
          cx.restore();
          cx.stroke();

          // Íris redondinha suave
          cx.beginPath();
          cx.arc(11.0, 13.2, 3.15, 0, Math.PI * 2);
          cx.save();
          cx.globalAlpha = props.glow ? 0.28 : 0.15;
          cx.fill();
          cx.restore();
          cx.lineWidth = 1.45;
          cx.stroke();

          // Pupila redondinha central
          cx.beginPath();
          cx.arc(11.0, 13.2, 1.4, 0, Math.PI * 2);
          cx.fill();

          // Estrelinha / sparkle delicada integrada ao canto superior direito
          const sx = 18.6;
          const sy = 5.6;
          const sr = 3.0;
          cx.beginPath();
          cx.moveTo(sx, sy - sr);
          cx.quadraticCurveTo(sx, sy, sx + sr, sy);
          cx.quadraticCurveTo(sx, sy, sx, sy + sr);
          cx.quadraticCurveTo(sx, sy, sx - sr, sy);
          cx.quadraticCurveTo(sx, sy, sx, sy - sr);
          cx.closePath();
          cx.fill();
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
 * Tokens visuais compartilhados com a tela de Configurações (modo escuro) para
 * unificar o Compact Quick Menu à mesma identidade visual do NIX sem perder
 * o formato compacto flutuante nem reintroduzir Soft Glow.
 */
export const NIX_MENU_SETTINGS_SURFACE = "#1f1a2d";
export const NIX_MENU_SETTINGS_CARD = "#242032";
export const NIX_MENU_SETTINGS_INPUT_BG = "#171521";
export const NIX_MENU_SETTINGS_BORDER = "#3d344f";
export const NIX_MENU_SETTINGS_INPUT_BORDER = "#6a597e";
export const NIX_MENU_SETTINGS_DIVIDER = "rgba(61, 52, 79, 0.58)";
export const NIX_MENU_SETTINGS_SELECTED_BG = "#3c2c53";
export const NIX_MENU_SETTINGS_SELECTED_BORDER = "#9b76c6";
export const NIX_MENU_SETTINGS_FG = "#fbf5ff";
export const NIX_MENU_SETTINGS_MUTED = "#c5b8d6";
export const NIX_MENU_SETTINGS_SUBTLE = "#ad9cbd";

/**
 * Superfície minimalista compacta para menus flutuantes do NIX:
 * adota exatamente a paleta, borda e arredondamento das Configurações (#1f1a2d / #3d344f / 16px),
 * sem brilho externo (sem NIX Soft Glow) e sem transparência excessiva que vaze texto atrás.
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
  const radius = props.radius ?? 16;
  return (
    <View
      testID={props.testID}
      style={{
        position: "relative",
        width: props.width,
        maxHeight: props.maxHeight,
        borderRadius: radius,
        borderWidth: 1,
        borderColor: NIX_MENU_SETTINGS_BORDER,
        backgroundColor: NIX_MENU_SETTINGS_SURFACE,
        overflow: "hidden",
        pointerEvents: "auto",
      }}
    >
      {props.children}
    </View>
  );
}

export function NixSoftGlowDivider(_props: { palette: SoftGlowPalette }) {
  return (
    <View
      style={{
        height: 1,
        marginHorizontal: 12,
        backgroundColor: NIX_MENU_SETTINGS_DIVIDER,
      }}
    />
  );
}

export function NixSoftGlowMenuItem(props: {
  testID?: string;
  icon: SoftGlowIconKind;
  label: string;
  badge?: string;
  badgeHighlight?: boolean;
  active?: boolean;
  expanded?: boolean;
  palette: SoftGlowPalette;
  onPress: () => void;
}) {
  const highlightBadge = props.active || props.badgeHighlight;
  return (
    <Button
      testID={props.testID}
      accessibilityLabel={props.label}
      onPress={props.onPress}
      class="min-h-10 mx-1.5 my-0.5 px-2.5 py-1.5 rounded-xl flex-row items-center justify-between gap-2 active:opacity-80"
      style={{
        backgroundColor: props.active ? NIX_MENU_SETTINGS_SELECTED_BG : "transparent",
      }}
    >
      <View class="flex-row items-center gap-2.5 min-w-0 shrink">
        <NixSoftGlowIcon
          kind={props.icon}
          color={props.active ? props.palette.highlightHex : NIX_MENU_SETTINGS_FG}
          size={17}
        />
        <Text
          class="text-sm font-medium"
          style={{
            color: props.active ? props.palette.highlightHex : NIX_MENU_SETTINGS_FG,
            numberOfLines: 1,
          }}
        >
          {props.label}
        </Text>
      </View>
      <View class="flex-row items-center gap-1 shrink-0">
        <If when={Boolean(props.badge)}>
          <Text
            class="text-xs font-medium"
            style={{
              color: highlightBadge ? props.palette.highlightHex : NIX_MENU_SETTINGS_SUBTLE,
              numberOfLines: 1,
            }}
          >
            {props.badge}
          </Text>
        </If>
        <NixSoftGlowIcon
          kind="chevron"
          color={props.active ? props.palette.highlightHex : NIX_MENU_SETTINGS_SUBTLE}
          size={13}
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
      ? NIX_MENU_SETTINGS_SELECTED_BG
      : NIX_MENU_SETTINGS_CARD;
  const border = props.danger
    ? "rgba(255, 135, 135, 0.50)"
    : props.active
      ? props.palette.activeBorderRgba
      : NIX_MENU_SETTINGS_BORDER;
  const fg = props.danger
    ? "#ffa8a8"
    : props.active
      ? props.palette.highlightHex
      : NIX_MENU_SETTINGS_FG;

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
