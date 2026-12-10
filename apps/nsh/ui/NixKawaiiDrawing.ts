import type { CanvasRenderingContext2D as Context } from "nsh";
import { KAWAII_GEOMETRY, type KawaiiGestureFrame } from "../nix-kawaii-gesture";
import type { NixFaceConfig, OrganicFacePalette } from "../nix-organic-face-physics";

import { drawCoolHand } from "./NixCoolHandDrawing";

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

export function traceKawaiiMouth(cx: Context, width: number, thickness: number, eyeW: number, eyeH: number, t: number) {
  const w = mix(width * 0.5, eyeW * KAWAII_GEOMETRY.mouthWidth * 0.5, t);
  const h = mix(thickness * 0.5, eyeH * KAWAII_GEOMETRY.mouthHeight * 0.5, t);
  cx.beginPath();
  cx.moveTo(-w * 0.69, -h);
  cx.bezierCurveTo(-w * 0.24, -h, w * 0.24, -h, w * 0.69, -h);
  cx.bezierCurveTo(w * 1.14, -h, w * 1.10, -h * 0.26, w * mix(0.69, 0.54, t), h * mix(1, 0.28, t));
  cx.bezierCurveTo(w * mix(0.30, 0.26, t), h * 1.08, -w * mix(0.30, 0.26, t), h * 1.08, -w * mix(0.69, 0.54, t), h * mix(1, 0.28, t));
  cx.bezierCurveTo(-w * 1.10, -h * 0.26, -w * 1.14, -h, -w * 0.69, -h);
  cx.closePath();
  return h;
}

type Halo = (x: number, y: number, w: number, h: number, alpha?: number) => void;

export function drawKawaiiAccessories(cx: Context, frame: KawaiiGestureFrame, config: NixFaceConfig,
  palette: OrganicFacePalette, faceX: number, faceY: number, eyeH: number, faceWidth: number, floor: number, halo: Halo) {
  if (!frame.kind) return;
  const prefs = config.kawaii;
  const referenceUnit = eyeH / 90;
  const unit = Math.min(referenceUnit, faceWidth / 168);
  cx.save();
  cx.translate(faceX, faceY);
  cx.scale(unit, unit);
  const material = cx.createLinearGradient(0, -60, 0, 45);
  material.addColorStop(0, palette.gradStart);
  material.addColorStop(1, palette.gradEnd);
  const glow = (x: number, y: number, w: number, h: number) => {
    if (config.glowAccessories) halo(x, y, w, h, 0.68);
  };
  const glassesY = 29 + (1 - frame.accessory) * (floor + 24);
  const glassesX = (1 - frame.accessory) * 24;
  if (prefs.accessories && frame.kind === "cool" && frame.accessory > 0.01) {
    cx.save();
    cx.translate(glassesX, glassesY);
    cx.rotate((1 - frame.accessory) * 0.20);
    glow(0, 6, 147, 37);
    const lens = cx.createLinearGradient(0, -11, 0, 26);
    lens.addColorStop(0, "#221713");
    lens.addColorStop(0.52, "#4B3420");
    lens.addColorStop(1, "#A6712B");
    cx.strokeStyle = material;
    cx.fillStyle = lens;
    cx.lineJoin = "round";
    cx.lineCap = "round";
    cx.lineWidth = 3.6;
    for (const side of [-1, 1]) {
      cx.save();
      cx.scale(side, 1);
      cx.beginPath();
      cx.moveTo(12, -3);
      cx.bezierCurveTo(25, -10, 53, -11, 67, -11);
      cx.bezierCurveTo(76, -11, 76, -4, 72, 8);
      cx.bezierCurveTo(67, 24, 57, 27, 43, 27);
      cx.bezierCurveTo(28, 27, 20, 24, 14, 16);
      cx.bezierCurveTo(8, 8, 7, 1, 12, -3);
      cx.closePath();
      cx.fill();
      cx.stroke();
      cx.beginPath();
      cx.moveTo(73, -7); cx.lineTo(79, -9); cx.stroke();
      cx.restore();
    }
    cx.beginPath();
    cx.moveTo(-12, 0); cx.bezierCurveTo(-7, 3, -5, -1, 0, -1);
    cx.bezierCurveTo(5, -1, 7, 3, 12, 0);
    cx.stroke();
    cx.lineWidth = 2.3;
    for (const x of [-65, 46]) {
      cx.beginPath();
      cx.moveTo(x, 7); cx.lineTo(x + 11, -3);
      cx.moveTo(x + 9, 10); cx.lineTo(x + 16, 4);
      cx.stroke();
    }
    cx.restore();
  }
  if (prefs.hands && frame.kind === "cool") {
    const tilt = (1 - frame.accessory) * 0.20;
    const hingeX = (glassesX - 79 * Math.cos(tilt) + 9 * Math.sin(tilt)) * unit;
    const hingeY = (glassesY - 79 * Math.sin(tilt) - 9 * Math.cos(tilt)) * unit;
    cx.save();
    cx.scale(1 / unit, 1 / unit);
    drawCoolHand(cx, frame.coolHand, eyeH, floor * referenceUnit / config.eyeScale, hingeX, hingeY,
      prefs.accessories, config.glowAccessories ? config.glowIntensity : 0, config.glowSpread);
    cx.restore();
  } else if (prefs.hands && frame.lift > 0.01 && frame.kind !== "surprise") {
    const drawHand = (side: number) => {
      const fingers = frame.fingers;
      const x = side * (88 + (1 - frame.lift) * 35);
      const y = 67 + (1 - frame.lift) * (floor + 31);
      cx.save();
      cx.translate(x, y);
      if (side > 0) cx.scale(-1, 1);
      cx.rotate(-0.12 + frame.rotation + (1 - frame.lift) * 0.49);
      glow(-4, -12, 48, 74);
      cx.fillStyle = material;
      cx.strokeStyle = material;
      cx.lineJoin = "round";
      cx.lineCap = "round";
      cx.beginPath();
      cx.moveTo(-14, 8);
      cx.bezierCurveTo(-20, -6, -11, -24, 2, -24);
      cx.bezierCurveTo(14, -27, 20, -16, 20, -5);
      cx.bezierCurveTo(21, 11, 11, 23, 0, 24);
      cx.bezierCurveTo(-8, 25, -13, 17, -14, 8);
      cx.fill();
      const spread = frame.kind === "wave" || frame.kind === "celebrate";
      const fingerCount = spread ? 4 : frame.kind === "thumb" ? 0 : 2;
      for (let index = 0; index < fingerCount; index++) {
        const base = -11 + index * (spread ? 7 : 13);
        const reach = index === 1 ? Math.max(0, (fingers - 0.12) / 0.88) : fingers * 0.85;
        const extension = spread ? -20 + Math.abs(1 - index) * 4 : -24 + index * -6;
        const tipX = base + reach * (spread ? (index - 1.4) * 7 : index === 0 ? -20 : -4);
        cx.beginPath(); cx.moveTo(base, -14);
        cx.quadraticCurveTo(mix(base + 7, tipX + 3, reach), -30 - 11 * reach, tipX, -23 + extension * reach);
        cx.lineWidth = spread ? 7.2 : 12;
        cx.stroke();
      }
      cx.beginPath();
      cx.moveTo(-11, 10);
      cx.quadraticCurveTo(-22, 5 - fingers * (frame.kind === "thumb" ? 34 : 5), -18 - 5 * fingers, -2 - fingers * (frame.kind === "thumb" ? 39 : 1));
      cx.lineWidth = 13;
      cx.stroke();
      if (frame.kind === "peace") {
        cx.beginPath();
        cx.moveTo(5, -11);
        cx.bezierCurveTo(0, -6, -8, -7, -9, 1);
        cx.bezierCurveTo(-9, 10, -11, 14, -15, 16);
        cx.strokeStyle = palette.tongueCrease;
        cx.lineWidth = 2.1;
        cx.stroke();
      }
      cx.restore();
    };
    drawHand(-1);
    if (frame.kind === "celebrate") drawHand(1);
  }
  if (prefs.particles && frame.sparkle > 0.015 && (frame.kind === "peace" || frame.kind === "cool" || frame.kind === "celebrate" || frame.kind === "surprise")) {
    for (let i = 0; i < 2; i++) {
      const p = frame.sparkle;
      const x = -104 - i * 17 - (1 - p) * 9;
      const y = -49 + i * 30 + (1 - p) * 13;
      const r = (i ? 8 : 13) * p * (1 + 0.14 * Math.sin(p * Math.PI));
      glow(x, y, r * 2.7, r * 2.7);
      cx.beginPath();
      cx.moveTo(x, y - r);
      cx.lineTo(x + r * 0.28, y - r * 0.27); cx.lineTo(x + r, y);
      cx.lineTo(x + r * 0.27, y + r * 0.28); cx.lineTo(x, y + r);
      cx.lineTo(x - r * 0.27, y + r * 0.28); cx.lineTo(x - r, y);
      cx.lineTo(x - r * 0.28, y - r * 0.27); cx.closePath();
      cx.fillStyle = material;
      cx.fill();
    }
  }
  cx.restore();
}
