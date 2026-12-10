import type { CanvasRenderingContext2D as Context } from "nsh";
import type { CoolHandMotion } from "../nix-kawaii-gesture";

// Coordenadas originais de coolHand() no HTML V2 aprovado. Os espaços
// entre os três contornos ficam vazados, inclusive durante a articulação.
const FINGERS_OPEN = [
  [320, 464, 322, 440, 336, 424],
  [368, 390, 403, 380, 445, 373],
  [456, 370, 457, 365, 456, 351],
  [459, 270, 445, 172, 435, 128],
  [425, 77, 398, 58, 368, 62],
  [325, 63, 293, 99, 304, 155],
  [316, 229, 331, 298, 344, 358],
  [348, 378, 335, 385, 327, 367],
  [295, 318, 218, 216, 163, 175],
  [123, 144, 92, 152, 72, 178],
  [48, 207, 48, 238, 75, 270],
  [120, 329, 192, 405, 230, 433],
  [249, 434, 281, 440, 310, 457]
] as const;

const FINGERS_CLOSED = [
  [320, 464, 322, 440, 336, 424],
  [368, 390, 403, 380, 445, 373],
  [456, 370, 457, 365, 456, 351],
  [459, 316, 450, 288, 425, 279],
  [401, 271, 377, 279, 370, 300],
  [358, 319, 369, 338, 376, 351],
  [382, 366, 364, 380, 348, 371],
  [337, 367, 333, 350, 323, 339],
  [305, 316, 286, 302, 259, 307],
  [232, 310, 217, 330, 218, 351],
  [218, 372, 235, 386, 241, 398],
  [246, 414, 235, 425, 230, 433],
  [249, 434, 281, 440, 310, 457]
] as const;

const THUMB = [
  [234, 457],
  [170, 455, 137, 515, 137, 574],
  [138, 636, 188, 692, 249, 699],
  [310, 709, 361, 662, 361, 603],
  [361, 547, 327, 485, 280, 466],
  [262, 459, 248, 456, 234, 457]
] as const;

const PALM = [
  [337, 493],
  [337, 444, 396, 401, 446, 397],
  [516, 389, 580, 469, 584, 554],
  [591, 647, 534, 720, 455, 753],
  [396, 776, 335, 766, 287, 741],
  [272, 733, 278, 722, 291, 718],
  [337, 702, 365, 663, 379, 616],
  [389, 576, 405, 576, 434, 564],
  [449, 557, 468, 548, 481, 541],
  [495, 529, 484, 519, 471, 526],
  [444, 539, 420, 551, 402, 552],
  [363, 555, 338, 530, 337, 493]
] as const;

type Point = readonly [number, number];
type Segment = readonly [number, number, number, number, number, number];
type Outline = readonly [Point, ...Segment[]];

const OPEN_EYE_HEIGHT = 218;
const HAND_SCALE = 0.30622;
const HAND_PIVOT_X = 97.7;
const HAND_PIVOT_Y = 146.15;

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

export function drawCoolHand(cx: Context, motion: CoolHandMotion, eyeHeight: number, bottom: number,
  hingeX: number, hingeY: number, wearsGlasses: boolean, glowIntensity: number, glowSpread: number): void {
  if (motion.arrival <= 0.002 || motion.exit >= 0.998) return;
  const reference = eyeHeight / OPEN_EYE_HEIGHT;
  const placement = wearsGlasses ? motion.placement : 1;
  const gripX = hingeX - 42 * reference;
  const gripY = hingeY + 36 * reference;
  const poseX = (260 - 535) * reference;
  const poseY = (385 - 210) * reference;
  const baseX = mix(gripX, poseX, placement);
  const baseY = mix(gripY, poseY, placement);
  // Em uma tela mais alta, prolonga o percurso até a mão ficar fora do Canvas.
  const depth = Math.max(0, bottom - baseY + 160 * reference);
  const x = baseX - (85 * (1 - motion.arrival) + 65 * motion.exit) * reference;
  const y = baseY + Math.max(290 * reference, depth) * (1 - motion.arrival)
    + Math.max(330 * reference, depth) * motion.exit;
  const scale = reference * mix(0.7, 1, placement);
  const px = (value: number) => (value * HAND_SCALE - HAND_PIVOT_X) * scale;
  const py = (value: number) => (value * HAND_SCALE - HAND_PIVOT_Y) * scale;

  cx.save();
  cx.translate(x, y);
  cx.rotate(mix(-0.30, 0, placement));

  const fill = () => {
    cx.closePath();
    const gradient = cx.createLinearGradient(0, py(62), 0, py(766));
    gradient.addColorStop(0, "#fff8dc");
    gradient.addColorStop(0.55, "#fff1be");
    gradient.addColorStop(1, "#ffe58a");
    cx.fillStyle = gradient;
    if (glowIntensity > 0.02) {
      // O HTML desenha com densidade 2 e escala de palco de 8/9.
      cx.shadowBlur = 9 * reference * (0.45 + glowSpread);
      cx.shadowColor = `rgba(239,182,90,\${Math.min(1, 0.6 * glowIntensity / 0.7)})`;
      cx.fill();
      cx.shadowBlur = 0;
      cx.shadowColor = "transparent";
    }
    cx.fill();
  };
  const trace = ([start, ...segments]: Outline) => {
    cx.beginPath();
    cx.moveTo(px(start[0]), py(start[1]));
    for (const [x1, y1, x2, y2, x3, y3] of segments) {
      cx.bezierCurveTo(px(x1), py(y1), px(x2), py(y2), px(x3), py(y3));
    }
    fill();
  };

  cx.beginPath();
  cx.moveTo(px(310), py(457));
  for (let i = 0; i < FINGERS_OPEN.length; i++) {
    const opened = FINGERS_OPEN[i];
    const folded = FINGERS_CLOSED[i];
    // O recorte entre os dedos compartilha a transição dos dois lados.
    const progress = i < 7 ? motion.firstFinger
      : i === 7 ? (motion.firstFinger + motion.secondFinger) * 0.5 : motion.secondFinger;
    cx.bezierCurveTo(
      px(mix(folded[0], opened[0], progress)), py(mix(folded[1], opened[1], progress)),
      px(mix(folded[2], opened[2], progress)), py(mix(folded[3], opened[3], progress)),
      px(mix(folded[4], opened[4], progress)), py(mix(folded[5], opened[5], progress)),
    );
  }
  fill();

  cx.save();
  cx.translate(px(252), py(577));
  cx.rotate(-0.12 * (1 - motion.secondFinger));
  cx.translate(-px(252), -py(577));
  trace(THUMB);
  cx.restore();
  trace(PALM);
  cx.restore();
}
