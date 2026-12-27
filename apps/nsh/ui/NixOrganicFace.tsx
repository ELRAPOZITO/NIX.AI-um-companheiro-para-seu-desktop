import {
  Canvas,
  cleanup,
  effect,
  lifecycle,
  reduceMotion,
  signal,
  type CanvasRenderingContext2D,
} from "nsh";
import type { NixEyeColor, NixOpeningFrame } from "../nix-eye-style";
import {
  blendOrganicFacePalettes,
  computeOriginalPillMouthBreathGeometry,
  computeSafeZzzAnchor,
  NixOrganicFaceEngine,
  resolveOnlineAwarenessPalette,
  resolveOrganicFacePalette,
  type NixFaceConfig,
  type OrganicFaceFrame,
  type OrganicFacePalette,
} from "../nix-organic-face-physics";
import { drawKawaiiAccessories, traceKawaiiMouth } from "./NixKawaiiDrawing";
import { KAWAII_GEOMETRY } from "../nix-kawaii-gesture";
import { UNIFIED_FACE_GEOMETRY } from "../nix-unified-face-identity";

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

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

function drawVectorZ(
  cx: CanvasRenderingContext2D,
  sizePx: number,
  strokeStyle: CanvasRenderingContext2D["strokeStyle"],
): void {
  const halfW = sizePx * 0.42;
  const halfH = sizePx * 0.48;
  cx.beginPath();
  cx.moveTo(-halfW, -halfH);
  cx.lineTo(halfW, -halfH);
  cx.lineTo(-halfW, halfH);
  cx.lineTo(halfW, halfH);
  cx.strokeStyle = strokeStyle;
  cx.lineWidth = Math.max(2.1, sizePx * 0.19);
  cx.lineCap = "round";
  cx.lineJoin = "round";
  cx.stroke();
}

export interface OrganicFaceSafeLayout {
  readonly leftObstacleWidth?: number;
  readonly topChromeInset?: number;
  readonly rightSafeInset?: number;
  /** Quando true (ex.: painel de boas-vindas), calcula escala proporcional para caber no contêiner. */
  readonly fitToContainer?: boolean;
  /** Deslocamento anti-burn-in OLED em pixels de tela (Modo Dock / Echo Show). */
  readonly pixelShiftX?: number;
  readonly pixelShiftY?: number;
  /** Opacidade 0.25..1.0 para modo noturno OLED. */
  readonly nightDimAlpha?: number;
}

/**
 * Renderiza um frame completo do NIX Organic Face Physics no Canvas nativo Skia:
 * - Dois olhos retangulares verticais arredondados (58x90, raio 19, distância 102) sem pupilas
 * - Iluminação suave configurável
 * - Boquinha em pílula horizontal (neutra em repouso, respirando durante o sono, O na descoberta, RMS na fala)
 * - Linguinha delicada no canto da boca no Thinking Mode 3.0 com EXATAMENTE o mesmo gradiente dos olhos
 * - Três pontinhos animados abaixo da boca durante o pensamento
 * - Clássicos Zzz flutuantes no modo dormir usando a mesma paleta/gradiente facial do usuário
 */
export function drawOrganicFaceFrame(
  cx: CanvasRenderingContext2D,
  size: { width: number; height: number },
  frame: OrganicFaceFrame,
  palette: OrganicFacePalette,
  config: NixFaceConfig,
  opening?: NixOpeningFrame,
  safeLayout?: OrganicFaceSafeLayout,
): void {
  const { width, height } = size;
  if (width <= 8 || height <= 8) return;

  cx.clearRect(0, 0, width, height);
  const nightDimAlpha = clamp(safeLayout?.nightDimAlpha ?? 1, 0.25, 1);
  cx.save();
  cx.globalAlpha = nightDimAlpha;

  const baseUnit = safeLayout?.fitToContainer
    ? clamp(Math.min(width / 235, height / 195), 0.42, 1.85)
    : clamp(Math.min(width * 0.58, height * 0.58) / UNIFIED_FACE_GEOMETRY.stageScaleDivisor, 0.72, 1.90);
  const breathScale = frame.sleepBreath > 0.001 ? clamp(frame.sleepFaceBreathScale, 0.96, 1.04) : 1;
  const unit = baseUnit * clamp(frame.stageScale, 0.65, 1.15) * breathScale;
  const faceCx = width * 0.5 + frame.stageOffsetX + (safeLayout?.pixelShiftX ?? 0);
  const faceCy =
    height * (safeLayout?.fitToContainer ? 0.43 : UNIFIED_FACE_GEOMETRY.faceCenterYRatio) +
    frame.stageOffsetY +
    (safeLayout?.pixelShiftY ?? 0) +
    (frame.sleepBreath > 0.001 ? frame.sleepFaceBreathY * baseUnit : 0);

  const eyeW = UNIFIED_FACE_GEOMETRY.eyeWidth * unit * config.eyeScale;
  const eyeH = UNIFIED_FACE_GEOMETRY.eyeHeight * unit * config.eyeScale;
  const eyeR = UNIFIED_FACE_GEOMETRY.eyeRadius * unit * config.eyeScale;
  const halfDist =
    (UNIFIED_FACE_GEOMETRY.eyeCenterDistance * 0.5) *
    unit *
    config.eyeSpacingScale *
    Math.max(0.92, Math.sqrt(config.eyeScale));
  const openSquash = opening ? Math.max(0.08, 1 - opening.blink * 0.92) : 1;

  const makeFaceGrad = (yTop: number, yBottom: number) => {
    const g = cx.createLinearGradient(0, yTop, 0, Math.max(yTop + 1, yBottom));
    g.addColorStop(0, palette.gradStart);
    g.addColorStop(1, palette.gradEnd);
    return g;
  };

  const ambientIntensity = config.glowIntensity * (config.glowContextual ? 1 - 0.65 * frame.sleepBreath : 1);
  const drawHalo = (x: number, y: number, w: number, h: number, alpha = 1) => {
    if (ambientIntensity <= 0.02 || alpha <= 0.01) return;
    const radius = Math.max(w, h) * (0.55 + 0.76 * config.glowSpread);
    cx.save();
    cx.translate(x, y);
    cx.scale(Math.max(0.2, w / Math.max(w, h)), Math.max(0.2, h / Math.max(w, h)));
    cx.globalAlpha = Math.min(1, ambientIntensity * alpha);
    const halo = cx.createRadialGradient(0, 0, radius * 0.16, 0, 0, radius);
    halo.addColorStop(0, palette.haloCore);
    halo.addColorStop(0.58, palette.haloMid);
    halo.addColorStop(1, palette.haloZero);
    cx.fillStyle = halo;
    cx.fillRect(-radius, -radius, radius * 2, radius * 2);
    cx.restore();
  };

  // 1. Olho esquerdo e Olho direito (retângulos verticais arredondados, sem pupilas)
  const drawEye = (baseCx: number, baseCy: number, eye: OrganicFaceFrame["leftEye"], wink = 0) => {
    const ex = baseCx + eye.x * unit;
    const ey = baseCy + eye.y * unit;
    const w = eyeW * eye.scaleX * (1 - wink * (1 - KAWAII_GEOMETRY.winkWidth));
    const h = Math.max(eyeW * 0.14, eyeH * (eye.scaleY * openSquash * (1 - wink) + KAWAII_GEOMETRY.winkHeight * wink));
    const r = Math.min(eyeR * Math.min(eye.scaleX, Math.max(0.65, eye.scaleY)), w * 0.5, h * 0.5);

    cx.save();
    cx.translate(ex, ey);
    const tilt = eye.tiltDeg * (1 - wink) + KAWAII_GEOMETRY.winkAngle * wink;
    if (Math.abs(tilt) > 0.01) cx.rotate(tilt * Math.PI / 180);
    drawHalo(0, 0, w, h);
    traceRoundedRect(cx, -w * 0.5, -h * 0.5, w, h, r);
    cx.fillStyle = makeFaceGrad(-h * 0.5, h * 0.5);
    cx.fill();
    cx.restore();
  };

  drawEye(faceCx - halfDist, faceCy, frame.leftEye);
  const gesture = frame.gesture;
  const wink = gesture.kind === "cool" || gesture.kind === "peace" ? gesture.expression : 0;
  drawEye(faceCx + halfDist, faceCy, frame.rightEye, wink);

  // 2. Boquinha + Linguinha (paleta facial unificada)
  const mouthBaseY = faceCy + eyeH * 0.5 + UNIFIED_FACE_GEOMETRY.mouthOffsetBelowEyes * unit;
  const mx = faceCx + frame.mouth.x * unit;
  const my = mouthBaseY + frame.mouth.y * unit;

  if (config.showMouth) {
    const m = frame.mouth;
    const mw = UNIFIED_FACE_GEOMETRY.mouthWidth * unit * m.width * m.scaleX;
    const strokeThick = Math.max(2.6, UNIFIED_FACE_GEOMETRY.mouthThickness * unit);

    // 2A. Linguinha delicada saindo pelo canto direito da boca no Thinking Mode 3.0
    //     EXATAMENTE a mesma cor e o mesmo gradiente dos olhos e da boca!
    if (frame.tongue.out > 0.025) {
      const tOut = clamp(frame.tongue.out, 0, 1.08);
      const tWidth = 13.5 * unit * (0.72 + 0.28 * tOut);
      const tHeight = 16.5 * unit * tOut;
      const cornerX = mx + mw * 0.34 + frame.tongue.swayX * unit;
      const cornerY = my + 1.4 * unit + frame.tongue.swayY * unit;

      cx.save();
      cx.translate(cornerX, cornerY);
      cx.rotate(((m.tiltDeg + frame.tongue.tiltDeg) * Math.PI) / 180);
      cx.globalAlpha = clamp(tOut * 1.4, 0, 1);

      // Forma arredondada e delicada da linguinha (cápsula suave com ponta arredondada)
      const tx = -tWidth * 0.5;
      const ty = -1.5 * unit;
      const topR = tWidth * 0.22;
      const botR = tWidth * 0.5;
      cx.beginPath();
      cx.moveTo(tx + topR, ty);
      cx.lineTo(tx + tWidth - topR, ty);
      cx.quadraticCurveTo(tx + tWidth, ty, tx + tWidth, ty + topR);
      cx.lineTo(tx + tWidth, ty + Math.max(topR, tHeight - botR));
      cx.quadraticCurveTo(tx + tWidth, ty + tHeight, tx + tWidth - botR, ty + tHeight);
      cx.quadraticCurveTo(tx, ty + tHeight, tx, ty + Math.max(topR, tHeight - botR));
      cx.lineTo(tx, ty + topR);
      cx.quadraticCurveTo(tx, ty, tx + topR, ty);
      cx.closePath();

      cx.fillStyle = makeFaceGrad(ty, ty + Math.max(4, tHeight));
      cx.fill();

      // Pequeno risco interno semitransparente muito sutil para distinguir o formato
      if (tOut > 0.25) {
        cx.beginPath();
        cx.moveTo(0, ty + tHeight * 0.22);
        cx.lineTo(0, ty + tHeight * 0.72);
        cx.strokeStyle = palette.tongueCrease;
        cx.lineWidth = Math.max(1.2, 1.5 * unit);
        cx.lineCap = "round";
        cx.stroke();
      }
      cx.restore();
    }

    // 2B. Boquinha (linha arredondada neutra em repouso -> pequeno O na descoberta -> elástico na fala)
    cx.save();
    cx.translate(mx, my);
    if (Math.abs(m.tiltDeg) > 0.01) {
      cx.rotate((m.tiltDeg * Math.PI) / 180);
    }

    drawHalo(0, 0, mw, Math.max(strokeThick * 2.4, m.openness * unit * 21), 0.8);
    const kawaiiMouth = config.kawaii.mouth && gesture.kind ? gesture.expression : 0;
    if (kawaiiMouth > 0.001) {
      const h = traceKawaiiMouth(cx, mw, strokeThick, eyeW, eyeH, kawaiiMouth);
      cx.fillStyle = makeFaceGrad(-h, h);
      cx.fill();
    } else if (m.openness < 0.14 && frame.sleepBreath > 0.005) {
      // Respiração orgânica durante o sono usando EXATAMENTE a mesma pílula horizontal original:
      // aumenta suavemente a altura, reduz discretamente a largura e mantém extremidades arredondadas.
      const pill = computeOriginalPillMouthBreathGeometry(
        unit,
        m.width,
        m.scaleX,
        frame.sleepBreath,
        config.sleepBreathIntensity,
      );
      traceRoundedRect(cx, -pill.width * 0.5, -pill.height * 0.5, pill.width, pill.height, pill.radius);
      cx.fillStyle = makeFaceGrad(-pill.height * 0.5, pill.height * 0.5);
      cx.fill();
    } else if (m.openness < 0.14) {
      // Linha pequena, arredondada e praticamente neutra com curvatura muito discreta
      const halfW = mw * 0.5;
      const sag = m.curve * 7.0 * unit;
      const asymLift = m.asymmetry * 3.6 * unit;
      cx.beginPath();
      cx.moveTo(-halfW, asymLift * 0.45);
      cx.quadraticCurveTo(
        m.asymmetry * 3.5 * unit,
        sag,
        halfW,
        -asymLift * 0.65,
      );
      cx.strokeStyle = makeFaceGrad(-6 * unit, 6 * unit);
      cx.lineWidth = strokeThick;
      cx.lineCap = "round";
      cx.lineJoin = "round";
      cx.stroke();
    } else {
      // Boca aberta orgânica (formato O simpático na descoberta ou abertura proporcional ao RMS na fala)
      const openT = clamp((m.openness - 0.14) / 0.86, 0, 1);
      const pillW = Math.max(13 * unit, mw * (0.94 - openT * 0.26));
      const pillH = Math.max(strokeThick, (strokeThick + openT * 17.5 * unit) * m.scaleY);
      const pillR = Math.min(pillW * 0.5, pillH * 0.5);

      traceRoundedRect(cx, -pillW * 0.5, -pillH * 0.5, pillW, pillH, pillR);
      cx.fillStyle = makeFaceGrad(-pillH * 0.5, pillH * 0.5);
      cx.fill();
    }
    cx.restore();
  }

  drawKawaiiAccessories(cx, gesture, config, palette, faceCx, faceCy, eyeH,
    Math.min(width * 0.87, halfDist * 2 + eyeW * 1.8), (height - faceCy) / unit, drawHalo);

  // 3. Três pontinhos animados abaixo da boca (exclusivo do Thinking Mode 3.0)
  if (config.showThinkingDots && frame.dotsOpacity > 0.015) {
    const dotsY = mouthBaseY + 28 * unit;
    const dotSpacing = 17 * unit;
    const baseDotR = 4.2 * unit;

    for (let i = 0; i < 3; i++) {
      const dot = frame.dots[i];
      const dx = faceCx + (i - 1) * dotSpacing;
      const dy = dotsY + dot.offsetY * unit;
      const dr = baseDotR * dot.scale;
      const alpha = clamp(frame.dotsOpacity * dot.opacity, 0, 1);
      if (alpha < 0.01) continue;

      cx.save();
      cx.globalAlpha = alpha;
      cx.beginPath();
      cx.arc(dx, dy, dr, 0, Math.PI * 2);
      cx.fillStyle = makeFaceGrad(dy - dr, dy + dr);
      cx.fill();
      cx.restore();
    }
  }

  // 4. Clássicos Zzz flutuantes durante o NIX Organic Sleeping Mode (z -> Z -> Z, mesma paleta/gradiente facial)
  if (config.sleepShowZzz && frame.zzzOpacity > 0.01) {
    const zAnchor = computeSafeZzzAnchor({
      canvasWidth: width,
      canvasHeight: height,
      faceCx,
      faceCy,
      eyeW,
      eyeH,
      halfEyeDist: halfDist,
      unit,
      leftObstacleWidth: safeLayout?.leftObstacleWidth,
      topChromeInset: safeLayout?.topChromeInset,
      rightSafeInset: safeLayout?.rightSafeInset,
    });

    for (let i = 0; i < 3; i++) {
      const p = frame.zzz[i];
      const alpha = clamp(frame.zzzOpacity * p.opacity, 0, 1);
      if (alpha < 0.015) continue;

      const zx = clamp(
        zAnchor.anchorX + zAnchor.dirX * p.xOffset * unit * zAnchor.travelScaleX,
        zAnchor.minX,
        zAnchor.maxX,
      );
      const zy = clamp(
        zAnchor.anchorY + p.yOffset * unit * zAnchor.travelScaleY,
        zAnchor.minY,
        zAnchor.maxY,
      );
      const baseGlyph = p.letter === "z" ? 13.5 : 16.5;
      const glyphSize = baseGlyph * unit * p.scale;

      cx.save();
      cx.globalAlpha = alpha * 0.92;
      cx.translate(zx, zy);
      if (Math.abs(p.rotationDeg) > 0.05) {
        cx.rotate((p.rotationDeg * Math.PI) / 180);
      }
      drawVectorZ(cx, glyphSize, makeFaceGrad(-glyphSize * 0.5, glyphSize * 0.5));
      cx.restore();
    }
  }

  // 5. Efeitos visuais opcionais do Voice Pack (`sweat_drop` / `sparkles`)
  if (frame.activeFx === "sweat_drop" && frame.fxAlpha > 0.02) {
    const dx = faceCx + halfDist + eyeW * 0.72;
    const dy = faceCy - eyeH * 0.42;
    const r = 10.5 * unit;
    cx.save();
    cx.globalAlpha *= frame.fxAlpha * 0.92;
    cx.translate(dx, dy);
    cx.beginPath();
    cx.moveTo(0, -r * 1.45);
    cx.bezierCurveTo(r * 0.45, -r * 0.5, r * 0.95, r * 0.15, r * 0.82, r * 0.68);
    cx.bezierCurveTo(r * 0.68, r * 1.18, -r * 0.68, r * 1.18, -r * 0.82, r * 0.68);
    cx.bezierCurveTo(-r * 0.95, r * 0.15, -r * 0.45, -r * 0.5, 0, -r * 1.45);
    cx.closePath();
    const dropGrad = cx.createLinearGradient(0, -r * 1.45, 0, r * 1.2);
    dropGrad.addColorStop(0, "#eefaff");
    dropGrad.addColorStop(0.55, "#9ee0ff");
    dropGrad.addColorStop(1, "#55b6f5");
    cx.fillStyle = dropGrad;
    cx.fill();
    cx.restore();
  } else if (frame.activeFx === "sparkles" && frame.fxAlpha > 0.02) {
    const stars = [
      [faceCx - halfDist - eyeW * 0.75, faceCy - eyeH * 0.46, 11 * unit],
      [faceCx + halfDist + eyeW * 0.78, faceCy - eyeH * 0.36, 8.5 * unit],
      [faceCx + halfDist + eyeW * 0.52, faceCy + eyeH * 0.32, 6.5 * unit],
    ] as const;
    for (const [sx, sy, sr] of stars) {
      const q = sr * 0.22;
      cx.save();
      cx.globalAlpha *= frame.fxAlpha * 0.95;
      cx.translate(sx, sy);
      cx.beginPath();
      cx.moveTo(0, -sr);
      cx.quadraticCurveTo(q, -q, sr, 0);
      cx.quadraticCurveTo(q, q, 0, sr);
      cx.quadraticCurveTo(-q, q, -sr, 0);
      cx.quadraticCurveTo(-q, -q, 0, -sr);
      cx.closePath();
      cx.fillStyle = makeFaceGrad(-sr, sr);
      cx.fill();
      cx.restore();
    }
  }

  cx.restore();
}

export interface NixOrganicFaceProps {
  readonly active: boolean;
  readonly engine: NixOrganicFaceEngine;
  readonly config: NixFaceConfig;
  readonly eyeColor?: NixEyeColor;
  readonly eyeTint?: string;
  readonly opening?: NixOpeningFrame;
  readonly stageOffsetX?: number;
  readonly stageOffsetY?: number;
  readonly stageScale?: number;
  readonly leftObstacleWidth?: number;
  readonly topChromeInset?: number;
  readonly rightSafeInset?: number;
  readonly fitToContainer?: boolean;
  readonly pixelShiftX?: number;
  readonly pixelShiftY?: number;
  readonly nightDimAlpha?: number;
  readonly testID?: string;
}

/**
 * Componente Canvas nativo Skia com um único loop centralizado de atualização facial (meta 60 FPS),
 * suspensão automática em segundo plano e zero temporizadores redundantes.
 */
export function NixOrganicFace(props: NixOrganicFaceProps) {
  const tick = signal(0);
  let lastNowMs = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let runningFlag = false;

  const stopLoop = () => {
    runningFlag = false;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  effect(() => {
    props.engine.setConfig(props.config);
    props.engine.setKawaiiReducedMotion(reduceMotion());
  });

  effect(() => {
    props.engine.setStageTarget(
      props.stageOffsetX ?? 0,
      props.stageOffsetY ?? 0,
      props.stageScale ?? 1.0,
    );
  });

  effect(() => {
    const fg = lifecycle() === "active";
    props.engine.setAppForeground(fg);
    const running = props.active && fg;
    stopLoop();
    if (!running) return;
    runningFlag = true;
    lastNowMs = Date.now();
    const pump = () => {
      if (!runningFlag) return;
      const now = Date.now();
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastNowMs) / 1000));
      lastNowMs = now;
      props.engine.step(dtSec);
      tick.set((tick() + 1) & 0x3fffffff);
      const nextIntervalMs = props.engine.getRecommendedFrameIntervalMs(reduceMotion());
      timer = setTimeout(pump, nextIntervalMs);
    };
    timer = setTimeout(pump, props.engine.getRecommendedFrameIntervalMs(reduceMotion()));
    return stopLoop;
  });

  cleanup(stopLoop);

  const offlinePalette = () => resolveOrganicFacePalette(props.eyeColor, props.eyeTint);
  const onlinePalette = () =>
    resolveOnlineAwarenessPalette(props.config.onlineColorStart, props.config.onlineColorEnd);

  return (
    <Canvas
      testID={props.testID ?? "looi-face"}
      accessibilityLabel="Rosto orgânico do NIX"
      style={{ flex: 1, width: "100%", height: "100%" }}
      draw={(cx, size) => {
        void tick();
        const frame = props.engine.step(0);
        const activePalette = blendOrganicFacePalettes(
          offlinePalette(),
          onlinePalette(),
          frame.onlineBlend,
        );
        drawOrganicFaceFrame(cx, size, frame, activePalette, props.config, props.opening, {
          leftObstacleWidth: props.leftObstacleWidth,
          topChromeInset: props.topChromeInset,
          rightSafeInset: props.rightSafeInset,
          fitToContainer: props.fitToContainer,
          pixelShiftX: props.pixelShiftX,
          pixelShiftY: props.pixelShiftY,
          nightDimAlpha: props.nightDimAlpha,
        });
      }}
    />
  );
}
