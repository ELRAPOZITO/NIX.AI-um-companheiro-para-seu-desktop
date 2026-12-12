import { drawOrganicFaceFrame as drawOriginal } from './android/ui/NixOrganicFace.mjs';

let idleSeconds = 0;

function drawEyeliner(context, width, height, side, opacity) {
  const x = width / 58 * side;
  const y = height / 90;
  context.save();
  context.globalAlpha *= opacity;
  // Curvas do Delineado V3, relativas ao centro do olho e espelhadas.
  context.beginPath();
  context.moveTo(28 * x, -25 * y);
  context.quadraticCurveTo(40 * x, -28 * y, 50 * x, -46 * y);
  context.quadraticCurveTo(36 * x, -38 * y, 20 * x, -42 * y);
  context.lineTo(14 * x, -37 * y);
  context.quadraticCurveTo(23 * x, -31 * y, 28 * x, -25 * y);
  context.closePath();
  context.fill();
  context.restore();
}

function easeInOut(progress) {
  return (1 - Math.cos(Math.PI * progress)) / 2;
}

export function drawOrganicFaceFrame(context, size, frame, colors, config, opening, layout, presentation) {
  const { aiPalette, dt, mode, reduced } = presentation;
  const opacity = 1 - aiPalette;
  if (opacity <= 0) {
    idleSeconds = 0;
    drawOriginal(context, size, frame, colors, config, opening, layout);
    return;
  }

  const rest = !reduced && mode === 'idle' && frame.phase === 'rest'
    && frame.sleepPhase === 'awake' && frame.gesture.kind === null;
  idleSeconds = rest ? (idleSeconds + dt) % 20 : 0;

  // Respiração de 4 s e duas piscadas no ciclo de 5 s do HTML.
  const breath = easeInOut(1 - Math.abs((idleSeconds % 4) / 2 - 1));
  const blinkTime = idleSeconds % 5;
  const distanceToBlink = Math.min(Math.abs(blinkTime - 2.25), Math.abs(blinkTime - 3.55));
  const blink = easeInOut(Math.max(0, 1 - distanceToBlink / 0.1));
  drawOriginal(context, size, frame, colors, config,
    blink > 0 ? { blink: blink * opacity } : opening,
    {
      ...layout,
      verticalOffset: -3 * breath * opacity,
      decorateEye: (ctx, width, height, side) => drawEyeliner(ctx, width, height, side, opacity),
    });
}
