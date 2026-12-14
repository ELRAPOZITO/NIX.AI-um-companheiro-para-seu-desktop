import { drawOrganicFaceFrame as drawOriginal } from './android/ui/NixOrganicFace.mjs';
import { createAmberExpressionPlayer } from './amber-expressions.mjs';
import { drawFaceArt } from './amber-art.mjs';

const expressions = createAmberExpressionPlayer();

export function setFaceExpression(id, preview = false) {
  return expressions.setExpression(id, { preview });
}

export function setFaceReaction(id, options = {}) {
  if (!id) {
    expressions.clearReaction();
    return true;
  }
  return expressions.setReaction(id, options);
}

export function drawOrganicFaceFrame(context, size, frame, colors, config, opening, layout, presentation) {
  const { aiPalette, dt, mode, reduced } = presentation;
  const pose = expressions.advance(dt, reduced);
  // Estados internos do motor conservam seu desenho quando não há uma expressão V2 nem reação da Micro-IA ativa.
  if (pose.id === 'neutral' && !pose.reaction && pose.tintMix <= .01 && aiPalette >= 1
    && (mode !== 'idle' || frame.phase !== 'rest' || frame.gesture.kind !== null || frame.sleepPhase !== 'awake')) {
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
