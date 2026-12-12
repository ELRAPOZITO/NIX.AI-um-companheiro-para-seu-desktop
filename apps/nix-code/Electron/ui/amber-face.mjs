import { drawOrganicFaceFrame as drawOriginal } from './android/ui/NixOrganicFace.mjs';
import { createAmberExpressionPlayer } from './amber-expressions.mjs';
import { drawAmberArt } from './amber-art.mjs';

const amber = createAmberExpressionPlayer();
let originalBuffer;

export function setAmberExpression(id, preview = false) {
  return amber.setExpression(id, { preview });
}

export function drawOrganicFaceFrame(context, size, frame, colors, config, opening, layout, presentation) {
  const { aiPalette, dt, reduced } = presentation;
  if (aiPalette >= 1) {
    drawOriginal(context, size, frame, colors, config, opening, layout);
    return;
  }
  if (size.width <= 8 || size.height <= 8) return;

  drawAmberArt(context, size, amber.advance(dt, reduced), {
    eyeScale: config.eyeScale,
    glowIntensity: config.glowIntensity,
    opacity: 1 - aiPalette,
  });
  if (aiPalette <= 0) return;

  // A composição separada preserva a transparência do halo original na troca de modo.
  const { width, height } = context.canvas;
  originalBuffer ??= new OffscreenCanvas(width, height);
  if (originalBuffer.width !== width) originalBuffer.width = width;
  if (originalBuffer.height !== height) originalBuffer.height = height;
  const original = originalBuffer.getContext('2d');
  original.resetTransform();
  original.clearRect(0, 0, width, height);
  original.setTransform(context.getTransform());
  drawOriginal(original, size, frame, colors, config, opening, layout);

  context.save();
  context.resetTransform();
  context.globalAlpha = aiPalette;
  context.drawImage(originalBuffer, 0, 0);
  context.restore();
}
