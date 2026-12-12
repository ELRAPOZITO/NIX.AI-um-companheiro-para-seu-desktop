import { drawOrganicFaceFrame as drawOriginal } from './android/ui/NixOrganicFace.mjs';
import { createAmberExpressionPlayer } from './amber-expressions.mjs';
import { drawFaceArt } from './amber-art.mjs';

const amber = createAmberExpressionPlayer();

export function setAmberExpression(id, preview = false) {
  return amber.setExpression(id, { preview });
}

export function blinkFace() {
  amber.blinkNow();
}

export function drawOrganicFaceFrame(context, size, frame, colors, config, opening, layout, presentation) {
  const { aiPalette, dt, mode, reduced } = presentation;
  const pose = amber.advance(dt, reduced);
  // Em NIX AI, os gestos e estados do motor que têm desenhos próprios seguem pelo renderizador original.
  if (aiPalette >= 1 && (mode !== 'idle' || frame.phase !== 'rest'
    || frame.gesture.kind !== null || frame.sleepPhase !== 'awake')) {
    drawOriginal(context, size, frame, colors, config, opening, layout);
    return;
  }
  drawFaceArt(context, size, pose, {
    eyeScale: config.eyeScale,
    glowIntensity: config.glowIntensity,
    aiMix: aiPalette,
    motion: reduced ? undefined : frame,
  });
}
