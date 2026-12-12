import { drawOrganicFaceFrame as drawOriginal } from './android/ui/NixOrganicFace.mjs';
import { createAmberExpressionPlayer } from './amber-expressions.mjs';
import { drawFaceArt } from './amber-art.mjs';

const expressions = createAmberExpressionPlayer();

export function setFaceExpression(id, preview = false) {
  return expressions.setExpression(id, { preview });
}

export function drawOrganicFaceFrame(context, size, frame, colors, config, opening, layout, presentation) {
  const { aiPalette, dt, mode, reduced } = presentation;
  const pose = expressions.advance(dt, reduced);
  // Estados internos do motor conservam seu desenho quando não há uma expressão V2 ativa.
  if (pose.id === 'neutral' && aiPalette >= 1 && (mode !== 'idle' || frame.phase !== 'rest'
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
