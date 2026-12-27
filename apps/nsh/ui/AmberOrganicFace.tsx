/**
 * AmberOrganicFace — Renderizador Skia nativo (NSH Canvas) da Amber e do NIX.
 * Adapta apps/nix-code/Electron/ui/amber-art.mjs e amber-hand.mjs sem depender de
 * Path2D/DOMMatrix exclusivos de browser, preservando a geometria 412 × 232,
 * as pontas externas características da Amber, a boca pequena luminosa e a luz suave.
 *
 * Inclui deslocamento anti-burn-in OLED (`pixelShiftX`/`pixelShiftY`) e redução
 * de luminosidade noturna para o Modo Dock / Echo Show.
 * Licença: GNU GPL-3.0-only.
 */

import {
  Canvas,
  cleanup,
  effect,
  lifecycle,
  reduceMotion,
  signal,
  type CanvasRenderingContext2D,
} from "nsh";
import type { AmberEyePose, AmberExpressionPlayer, AmberFrame } from "../amber-face-engine";

// Contornos SVG cúbicos da mão no NIX Amber Animation Lab V2.
const AMBER_HAND_SVG_PATHS = [
  "M 450.54 404.06 C 442.78 402.57 433.42 404.47 426.58 408.94 C 417.70 414.74 413.06 424.86 411.28 435.07 C 409.27 446.68 410.97 458.41 412.49 469.94 C 414.13 482.42 415.56 494.66 417.33 506.98 C 419.67 523.25 422.59 539.65 426.54 555.81 C 427.07 557.98 427.62 560.16 427.73 562.41 C 427.85 564.99 427.39 567.67 425.75 568.53 C 424.91 568.97 423.76 568.93 422.67 568.58 C 418.93 567.41 415.88 562.68 413.19 558.42 C 409.53 552.62 406.54 547.68 403.13 542.82 C 394.39 530.37 382.91 518.44 373.44 505.39 C 363.56 491.80 355.87 477.00 343.19 465.92 C 333.88 457.79 321.89 451.65 310.27 453.79 C 302.11 455.29 294.14 460.86 288.97 468.10 C 285.83 472.48 283.73 477.47 282.95 482.42 C 281.06 494.43 286.98 506.20 294.25 516.71 C 303.81 530.54 315.69 542.21 326.87 553.92 C 331.23 558.49 335.49 563.07 339.57 568.22 C 348.43 579.37 356.50 593.21 369.08 597.94 C 376.57 600.76 385.66 600.36 392.86 604.38 C 397.28 606.84 400.98 610.98 406.08 612.16 C 408.41 612.69 411.02 612.62 412.89 611.64 C 415.31 610.38 416.48 607.62 417.74 604.84 C 420.77 598.16 424.30 591.42 429.98 587.10 C 432.66 585.06 435.81 583.56 438.78 581.76 C 446.09 577.34 452.31 571.14 460.79 569.92 C 467.31 568.99 475.15 570.99 480.29 568.08 C 483.67 566.17 485.88 562.13 487.05 558.02 C 489.14 550.69 487.92 543.14 487.28 535.64 C 486.23 523.36 486.73 511.22 485.80 499.18 C 485.02 489.13 483.25 479.16 482.26 469.20 C 481.18 458.26 481.06 447.34 478.05 436.26 C 474.10 421.70 465.16 406.87 450.54 404.06",
  "M 498.12 585.35 C 489.05 582.09 478.93 581.22 469.14 582.53 C 461.21 583.60 453.50 586.09 446.82 590.58 C 429.15 602.44 418.70 628.21 430.70 645.33 C 437.16 654.53 450.10 661.23 460.98 659.10 C 462.39 658.82 463.76 658.40 465.11 657.93 C 472.43 655.42 478.95 651.75 486.98 648.36 C 490.23 646.99 493.72 645.66 496.13 646.66 C 498.75 647.75 500.10 651.59 498.99 654.54 C 497.73 657.89 493.32 660.08 489.29 661.88 C 479.85 666.09 472.48 668.15 463.30 671.22 C 460.38 672.20 457.27 673.28 454.74 674.95 C 450.78 677.56 448.27 681.61 446.67 685.86 C 444.36 692.01 443.96 698.57 441.95 704.87 C 437.76 718.00 426.55 729.96 414.92 736.92 C 411.60 738.90 408.26 740.48 403.86 741.57 C 400.51 742.41 396.55 742.96 394.56 744.61 C 391.53 747.13 393.08 752.21 396.03 755.71 C 400.98 761.61 409.85 763.06 417.84 764.54 C 424.00 765.68 429.63 766.84 435.37 767.39 C 470.84 770.78 510.21 750.92 530.85 719.94 C 539.36 707.18 544.68 692.53 546.52 677.65 C 548.03 665.51 547.21 653.23 543.90 641.08 C 537.36 617.06 521.09 593.58 498.12 585.35",
  "M 360.61 615.42 C 334.53 622.02 317.11 652.69 320.80 680.10 C 324.47 707.40 349.07 731.47 376.28 733.75 C 388.03 734.73 400.27 731.66 410.01 724.90 C 419.24 718.49 426.22 708.77 429.66 698.17 C 433.19 687.28 432.96 675.45 429.91 664.11 C 424.17 642.80 408.45 623.19 387.78 616.53 C 379.00 613.71 369.32 613.22 360.61 615.42",
] as const;

type ParsedPathCmd =
  | { readonly op: "M"; readonly x: number; readonly y: number }
  | {
      readonly op: "C";
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
      readonly x: number;
      readonly y: number;
    };

export function parseSvgCubicPath(d: string): readonly ParsedPathCmd[] {
  const tokens = d.match(/[MC]|-?\d+(?:\.\d+)?/g) ?? [];
  const out: ParsedPathCmd[] = [];
  let i = 0;
  let op = "M";
  while (i < tokens.length) {
    const t = tokens[i];
    if (t === "M" || t === "C") {
      op = t;
      i++;
      continue;
    }
    if (op === "M" && i + 1 < tokens.length) {
      out.push({ op: "M", x: Number(tokens[i]), y: Number(tokens[i + 1]) });
      i += 2;
    } else if (op === "C" && i + 5 < tokens.length) {
      out.push({
        op: "C",
        x1: Number(tokens[i]),
        y1: Number(tokens[i + 1]),
        x2: Number(tokens[i + 2]),
        y2: Number(tokens[i + 3]),
        x: Number(tokens[i + 4]),
        y: Number(tokens[i + 5]),
      });
      i += 6;
    } else {
      break;
    }
  }
  return out;
}

const PARSED_HAND_PATHS = AMBER_HAND_SVG_PATHS.map(parseSvgCubicPath);

const AMBER_COLORS = ["#fff7fa", "#ffdfeb", "#f8b3c9", "#e8789f", "#f384ac"] as const;
const LAVENDER_COLORS = ["#faf9ff", "#e5dfff", "#baaaff", "#7c5ce0", "#9e86ff"] as const;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

function mixHex(from: string, to: string, progress: number): string {
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  const r = Math.round(mix(Number.parseInt(from.slice(1, 3), 16), Number.parseInt(to.slice(1, 3), 16), progress));
  const g = Math.round(mix(Number.parseInt(from.slice(3, 5), 16), Number.parseInt(to.slice(3, 5), 16), progress));
  const b = Math.round(mix(Number.parseInt(from.slice(5, 7), 16), Number.parseInt(to.slice(5, 7), 16), progress));
  return `rgb(${r}, ${g}, ${b})`;
}

function hexToRgba(hexOrRgb: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  if (hexOrRgb.startsWith("#") && hexOrRgb.length === 7) {
    const r = Number.parseInt(hexOrRgb.slice(1, 3), 16);
    const g = Number.parseInt(hexOrRgb.slice(3, 5), 16);
    const b = Number.parseInt(hexOrRgb.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
  }
  const m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(hexOrRgb);
  if (m) return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${a.toFixed(3)})`;
  return hexOrRgb;
}

function traceAmberEye(cx: CanvasRenderingContext2D, width: number, height: number, liner: number): void {
  const x = Math.max(2, width) / 2;
  const y = Math.max(2, height) / 2;
  const radius = Math.min(width * 0.35, y);
  const extension = Math.min(width * 0.34, 22);
  const depth = Math.min(radius * 0.98, 20);
  cx.beginPath();
  cx.moveTo(0, -y);
  cx.lineTo(-x + radius, -y);
  cx.quadraticCurveTo(
    -x + mix((radius * 2) / 3, 2, liner),
    -y,
    -x + mix((radius * 4) / 9, -extension, liner),
    -y + mix(radius / 9, -1.2, liner),
  );
  cx.quadraticCurveTo(
    -x + mix((radius * 2) / 9, -extension * 0.68, liner),
    -y + mix((radius * 2) / 9, depth * 0.48, liner),
    -x + mix(radius / 9, -1.5, liner),
    -y + mix((radius * 4) / 9, depth * 0.89, liner),
  );
  cx.quadraticCurveTo(-x, -y + mix((radius * 2) / 3, depth, liner), -x, -y + radius);
  cx.lineTo(-x, y - radius);
  cx.quadraticCurveTo(-x, y, -x + radius, y);
  cx.lineTo(x - radius, y);
  cx.quadraticCurveTo(x, y, x, y - radius);
  cx.lineTo(x, -y + radius);
  cx.quadraticCurveTo(x, -y, x - radius, -y);
  cx.closePath();
}

function traceAmberMouth(cx: CanvasRenderingContext2D, width: number, height: number, tip: number): void {
  const x = Math.max(2, width) / 2;
  const y = Math.max(2, height) / 2;
  const point = Math.min(1, Math.max(0, tip));
  const center = mix(x * 0.68, x * 0.08, point);
  const lower = mix(x * 0.95, x * 0.48, point);
  cx.beginPath();
  cx.moveTo(-x * 0.72, -y);
  cx.lineTo(x * 0.72, -y);
  cx.bezierCurveTo(x * 1.04, -y, x * 1.07, -y * 0.35, x * 0.82, y * 0.15);
  cx.bezierCurveTo(lower, y * 0.86, center, y, 0, y);
  cx.bezierCurveTo(-center, y, -lower, y * 0.86, -x * 0.82, y * 0.15);
  cx.bezierCurveTo(-x * 1.07, -y * 0.35, -x * 1.04, -y, -x * 0.72, -y);
  cx.closePath();
}

function traceSparkle(cx: CanvasRenderingContext2D, r: number): void {
  const q = r * 0.2;
  cx.beginPath();
  cx.moveTo(0, -r);
  cx.quadraticCurveTo(q, -q, r, 0);
  cx.quadraticCurveTo(q, q, 0, r);
  cx.quadraticCurveTo(-q, q, -r, 0);
  cx.quadraticCurveTo(-q, -q, 0, -r);
  cx.closePath();
}

function traceSweatDrop(cx: CanvasRenderingContext2D, r: number): void {
  cx.beginPath();
  cx.moveTo(0, -r * 1.45);
  cx.bezierCurveTo(r * 0.45, -r * 0.5, r * 0.95, r * 0.15, r * 0.82, r * 0.68);
  cx.bezierCurveTo(r * 0.68, r * 1.18, -r * 0.68, r * 1.18, -r * 0.82, r * 0.68);
  cx.bezierCurveTo(-r * 0.95, r * 0.15, -r * 0.45, -r * 0.5, 0, -r * 1.45);
  cx.closePath();
}

function drawSoftHalo(
  cx: CanvasRenderingContext2D,
  w: number,
  h: number,
  color: string,
  intensity: number,
): void {
  if (intensity <= 0.02) return;
  const radius = Math.max(w, h) * 0.95;
  cx.save();
  const maxDim = Math.max(w, h, 1);
  cx.scale(Math.max(0.25, w / maxDim), Math.max(0.25, h / maxDim));
  const grad = cx.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius);
  grad.addColorStop(0, hexToRgba(color, 0.34 * intensity));
  grad.addColorStop(0.55, hexToRgba(color, 0.12 * intensity));
  grad.addColorStop(1, hexToRgba(color, 0));
  cx.fillStyle = grad;
  cx.fillRect(-radius, -radius, radius * 2, radius * 2);
  cx.restore();
}

function fillGradient(
  cx: CanvasRenderingContext2D,
  colors: readonly string[],
  top: number,
  bottom: number,
): void {
  const g = cx.createLinearGradient(0, top, 0, Math.max(top + 1, bottom));
  g.addColorStop(0, colors[0]);
  g.addColorStop(0.48, colors[1]);
  g.addColorStop(1, colors[2]);
  cx.fillStyle = g;
  cx.fill();
}

export interface DrawAmberFaceOptions {
  readonly eyeScale?: number;
  readonly glowIntensity?: number;
  /** 0 = Amber rosé com pontas externas; 1 = NIX lilás com olhos verticais arredondados. */
  readonly aiMix?: number;
  readonly showStars?: boolean;
  /** Deslocamento anti-burn-in OLED em pixels de tela. */
  readonly pixelShiftX?: number;
  readonly pixelShiftY?: number;
  /** Fator 0.25..1.0 de opacidade para modo noturno OLED. */
  readonly nightDimAlpha?: number;
}

export function drawAmberFaceArt(
  cx: CanvasRenderingContext2D,
  size: { readonly width: number; readonly height: number },
  frame: AmberFrame,
  options: DrawAmberFaceOptions = {},
): void {
  if (size.width <= 8 || size.height <= 8) return;
  const eyeScale = options.eyeScale ?? 1.0;
  const glowIntensity = options.glowIntensity ?? 0.72;
  const aiMix = Math.max(0, Math.min(1, options.aiMix ?? 0));
  const liner = 1 - aiMix;
  const nightDimAlpha = Math.max(0.25, Math.min(1, options.nightDimAlpha ?? 1));

  cx.clearRect(0, 0, size.width, size.height);

  const unit = Math.max(0.42, Math.min(size.width / 235, size.height / 195, 1.85)) * eyeScale;
  const scale = Math.min(unit, size.width / mix(215, 315, frame.hand));
  const baseColors = AMBER_COLORS.map((color, idx) => mixHex(color, LAVENDER_COLORS[idx], aiMix));
  const colors =
    frame.tint && frame.tintMix > 0.005
      ? baseColors.map((color, idx) => mixHex(color, frame.tint![idx] ?? color, frame.tintMix))
      : baseColors;

  cx.save();
  cx.globalAlpha = nightDimAlpha;
  cx.translate(
    size.width / 2 + (options.pixelShiftX ?? 0),
    size.height * 0.44 + (options.pixelShiftY ?? 0),
  );
  cx.scale(scale, scale);
  cx.translate(-216 + frame.offsetX, -87.5 + frame.rise);
  cx.translate(217, 116);
  cx.rotate((frame.tilt * Math.PI) / 180);
  cx.translate(-217, -116);

  const drawEye = (spec: AmberEyePose, side: 1 | -1) => {
    const height = Math.max(2, spec.h * (spec.h < 35 ? 1 : frame.blink));
    cx.save();
    cx.translate(spec.x, spec.y);
    if (Math.abs(spec.angle) > 0.01) cx.rotate((spec.angle * Math.PI) / 180);
    cx.scale(side, 1);
    drawSoftHalo(cx, spec.w, height, colors[4], glowIntensity);
    traceAmberEye(cx, spec.w, height, liner);
    fillGradient(cx, colors, -height / 2 - 1.2 * liner, height / 2);
    cx.restore();
  };

  drawEye(frame.l, 1);
  drawEye(frame.r, -1);

  // Boca pequena e luminosa
  cx.save();
  cx.translate(frame.mouth.x, frame.mouth.y);
  drawSoftHalo(cx, frame.mouth.w, Math.max(12, frame.mouth.h), colors[4], glowIntensity * 0.8);
  traceAmberMouth(cx, frame.mouth.w, frame.mouth.h, frame.mouth.tip);
  fillGradient(cx, colors, -frame.mouth.h / 2, frame.mouth.h / 2);
  cx.restore();

  // Mão flutuante somente quando ativa na expressão aprovada
  if (frame.hand > 0.01) {
    cx.save();
    cx.globalAlpha *= frame.hand;
    cx.translate(103, 147 + (1 - frame.hand) * 12);
    cx.rotate((frame.wave * Math.PI) / 180);
    cx.scale(frame.hand * 0.25, frame.hand * 0.25);
    cx.translate(-412, -588);
    for (const cmds of PARSED_HAND_PATHS) {
      cx.beginPath();
      for (const cmd of cmds) {
        if (cmd.op === "M") cx.moveTo(cmd.x, cmd.y);
        else cx.bezierCurveTo(cmd.x1, cmd.y1, cmd.x2, cmd.y2, cmd.x, cmd.y);
      }
      cx.closePath();
      fillGradient(cx, colors, 404, 770);
    }
    cx.restore();
  }

  // Estrelinhas sutis nas expressões alegres/wink ou quando `fx === "sparkles"`
  const fxSparkles = frame.fx === "sparkles" ? frame.fxAlpha : 0;
  if (options.showStars || frame.stars > 0.05 || fxSparkles > 0.02) {
    const stars = Math.max(
      (frame.id === "original" ? 1 : Math.max(options.showStars ? 0.35 : 0, frame.stars)) * frame.shine,
      fxSparkles * (0.78 + 0.22 * frame.shine),
    );
    if (stars > 0.02) {
      const points: readonly (readonly [number, number, number])[] =
        fxSparkles > 0.05
          ? [
              [96, 38, 12],
              [326, 43, 9],
              [308, 126, 7],
            ]
          : [
              [96, 38, 10],
              [326, 43, 7],
            ];
      for (const [sx, sy, sr] of points) {
        cx.save();
        cx.globalAlpha *= stars;
        cx.translate(sx, sy);
        traceSparkle(cx, sr);
        fillGradient(cx, colors, -sr, sr);
        cx.restore();
      }
    }
  }

  // Gotinha anime discreta na têmpora quando `fx === "sweat_drop"` (erros / constrangimento)
  if (frame.fx === "sweat_drop" && frame.fxAlpha > 0.02) {
    const dropBob = (1 - frame.shine) * 4;
    cx.save();
    cx.globalAlpha *= frame.fxAlpha * 0.92;
    cx.translate(324, 48 + dropBob);
    drawSoftHalo(cx, 18, 24, "#86d8ff", glowIntensity * 0.7);
    traceSweatDrop(cx, 11);
    const dropGrad = cx.createLinearGradient(0, -16, 0, 14);
    dropGrad.addColorStop(0, "#eefaff");
    dropGrad.addColorStop(0.55, "#9ee0ff");
    dropGrad.addColorStop(1, "#55b6f5");
    cx.fillStyle = dropGrad;
    cx.fill();
    cx.restore();
  }

  cx.restore();
}

export interface AmberOrganicFaceProps {
  readonly active: boolean;
  readonly player: AmberExpressionPlayer;
  readonly eyeScale?: number;
  readonly glowIntensity?: number;
  readonly aiMix?: number;
  readonly showStars?: boolean;
  readonly pixelShiftX?: number;
  readonly pixelShiftY?: number;
  readonly nightDimAlpha?: number;
  readonly testID?: string;
}

export function AmberOrganicFace(props: AmberOrganicFaceProps) {
  const tick = signal(0);
  let lastNowMs = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;
  let latestFrame: AmberFrame = props.player.advance(0, reduceMotion());

  const stopLoop = () => {
    running = false;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  effect(() => {
    const fg = lifecycle() === "active";
    const shouldRun = props.active && fg;
    stopLoop();
    if (!shouldRun) return;
    running = true;
    lastNowMs = Date.now();
    const pump = () => {
      if (!running) return;
      const now = Date.now();
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastNowMs) / 1000));
      lastNowMs = now;
      latestFrame = props.player.advance(dtSec, reduceMotion());
      tick.set((tick() + 1) & 0x3fffffff);
      const intervalMs = reduceMotion() ? 48 : latestFrame.id === "sleepy" && !latestFrame.talkingActive ? 34 : 16;
      timer = setTimeout(pump, intervalMs);
    };
    timer = setTimeout(pump, 16);
    return stopLoop;
  });

  cleanup(stopLoop);

  return (
    <Canvas
      testID={props.testID ?? "amber-face"}
      accessibilityLabel="Rosto orgânico da Amber"
      style={{ flex: 1, width: "100%", height: "100%" }}
      draw={(cx: CanvasRenderingContext2D, size: { width: number; height: number }) => {
        void tick();
        drawAmberFaceArt(cx, size, latestFrame, {
          eyeScale: props.eyeScale,
          glowIntensity: props.glowIntensity,
          aiMix: props.aiMix,
          showStars: props.showStars,
          pixelShiftX: props.pixelShiftX,
          pixelShiftY: props.pixelShiftY,
          nightDimAlpha: props.nightDimAlpha,
        });
      }}
    />
  );
}
