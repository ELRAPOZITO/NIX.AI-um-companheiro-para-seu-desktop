import { amberHandPaths } from './amber-hand.mjs';

const handPath = new Path2D();
for (const outline of amberHandPaths) handPath.addPath(new Path2D(outline));
const largeSparkle = new Path2D('M0 -10 Q2 -2 10 0 Q2 2 0 10 Q-2 2 -10 0 Q-2 -2 0 -10Z');
const smallSparkle = new Path2D('M0 -7 Q1.5 -1.5 7 0 Q1.5 1.5 0 7 Q-1.5 1.5 -7 0 Q-1.5 -1.5 0 -7Z');
const mix = (a, b, opacity) => a + (b - a) * opacity;
const amberColors = ['#fff8e2', '#fff3bd', '#ffe774', '#e69a34', '#ffd161'];
const lavenderColors = ['#f9f2ff', '#ead8fc', '#ceaef6', '#9365cd', '#debcff'];

function mixColors(from, to, progress) {
  if (progress <= 0) return from;
  if (progress >= 1) return to;
  const channels = [1, 3, 5].map(index => Math.round(mix(
    Number.parseInt(from.slice(index, index + 2), 16),
    Number.parseInt(to.slice(index, index + 2), 16),
    progress,
  )));
  return 'rgb(' + channels.join(', ') + ')';
}

function eyePath(width, height, liner) {
  const x = Math.max(2, width) / 2;
  const y = Math.max(2, height) / 2;
  const radius = Math.min(width * .35, y);
  const extension = Math.min(width * .34, 22);
  const depth = Math.min(radius * .98, 20);
  const path = new Path2D();
  path.moveTo(0, -y);
  path.lineTo(-x + radius, -y);
  // O canto arredondado e a ponta do V2 usam o mesmo contorno durante a troca.
  path.quadraticCurveTo(
    -x + mix(radius * 2 / 3, 2, liner), -y,
    -x + mix(radius * 4 / 9, -extension, liner), -y + mix(radius / 9, -1.2, liner),
  );
  path.quadraticCurveTo(
    -x + mix(radius * 2 / 9, -extension * .68, liner), -y + mix(radius * 2 / 9, depth * .48, liner),
    -x + mix(radius / 9, -1.5, liner), -y + mix(radius * 4 / 9, depth * .89, liner),
  );
  path.quadraticCurveTo(-x, -y + mix(radius * 2 / 3, depth, liner), -x, -y + radius);
  path.lineTo(-x, y - radius);
  path.quadraticCurveTo(-x, y, -x + radius, y);
  path.lineTo(x - radius, y);
  path.quadraticCurveTo(x, y, x, y - radius);
  path.lineTo(x, -y + radius);
  path.quadraticCurveTo(x, -y, x - radius, -y);
  path.closePath();
  return path;
}

function mouthPath(width, height, tip) {
  const x = Math.max(2, width) / 2;
  const y = Math.max(2, height) / 2;
  const point = Math.min(1, Math.max(0, tip));
  const center = mix(x * .68, x * .08, point);
  const lower = mix(x * .95, x * .48, point);
  const path = new Path2D();
  path.moveTo(-x * .72, -y);
  path.lineTo(x * .72, -y);
  path.bezierCurveTo(x * 1.04, -y, x * 1.07, -y * .35, x * .82, y * .15);
  path.bezierCurveTo(lower, y * .86, center, y, 0, y);
  path.bezierCurveTo(-center, y, -lower, y * .86, -x * .82, y * .15);
  path.bezierCurveTo(-x * 1.07, -y * .35, -x * 1.04, -y, -x * .72, -y);
  path.closePath();
  return path;
}

function matrix(x, y, angle = 0, side = 1) {
  return new DOMMatrix().translateSelf(x, y).rotateSelf(angle).scaleSelf(side, 1);
}

function paint(context, colors, path, transform, top, bottom, opacity = 1) {
  context.save();
  context.globalAlpha *= opacity;
  context.transform(transform.a, transform.b, transform.c, transform.d, transform.e, transform.f);
  const gradient = context.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(.48, colors[1]);
  gradient.addColorStop(1, colors[2]);
  context.fillStyle = gradient;
  context.fill(path);
  context.restore();
}

function eyeArt(eye, side, blink, liner, offset, aiMix) {
  const height = Math.max(2, eye.h * (eye.h < 35 ? 1 : blink));
  const x = eye.x + (offset?.x ?? 0) * aiMix;
  const y = eye.y + (offset?.y ?? 0) * aiMix;
  return [eyePath(eye.w, height, liner), matrix(x, y, eye.angle, side), -height / 2 - 1.2 * liner, height / 2];
}

export function drawFaceArt(context, size, frame, { eyeScale, glowIntensity, aiMix, motion, showStars = false }) {
  if (size.width <= 8 || size.height <= 8) return;
  const unit = Math.max(.42, Math.min(size.width / 235, size.height / 195, 1.85)) * eyeScale;
  const scale = Math.min(unit, size.width / mix(215, 315, frame.hand));
  const baseColors = amberColors.map((color, index) => mixColors(color, lavenderColors[index], aiMix));
  const colors = frame.tint && frame.tintMix > .005
    ? baseColors.map((color, index) => mixColors(color, frame.tint[index] ?? color, frame.tintMix))
    : baseColors;
  const liner = 1 - aiMix;
  context.save();
  context.translate(size.width / 2, size.height * .43);
  context.scale(scale, scale);
  context.translate(-216 + (frame.offsetX ?? 0), -87.5 + frame.rise);
  context.translate(217, 116);
  context.rotate(frame.tilt * Math.PI / 180);
  context.translate(-217, -116);

  const mouth = frame.mouth;
  const parts = [
    eyeArt(frame.l, 1, frame.blink, liner, motion?.leftEye, aiMix),
    eyeArt(frame.r, -1, frame.blink, liner, motion?.rightEye, aiMix),
    [mouthPath(mouth.w, mouth.h, mouth.tip), matrix(mouth.x, mouth.y), -mouth.h / 2, mouth.h / 2],
  ];
  if (frame.hand > .001) {
    const hand = matrix(103, 147 + (1 - frame.hand) * 12, frame.wave)
      .scaleSelf(frame.hand, frame.hand).scaleSelf(.25, .25).translateSelf(-412, -588);
    parts.push([handPath, hand, 404, 770, frame.hand]);
  }
  if (showStars || (frame.stars ?? 0) > .05) {
    const stars = (frame.id === 'original' ? 1 : Math.max(showStars ? .35 : 0, frame.stars ?? 0)) * frame.shine;
    if (stars > .02) {
      parts.push([largeSparkle, matrix(96, 38), -10, 10, stars], [smallSparkle, matrix(326, 43), -7, 7, stars]);
    }
  }
  if (glowIntensity > .01) {
    const shape = new Path2D();
    for (const [path, transform] of parts) shape.addPath(path, transform);
    const pixelsPerUnit = Math.hypot(context.getTransform().a, context.getTransform().b);
    for (const [color, blur, alpha] of [[colors[3], 7.5, .36], [colors[4], 3.8, .84]]) {
      context.save();
      context.globalAlpha *= glowIntensity * alpha;
      context.fillStyle = color;
      context.filter = 'blur(' + blur * pixelsPerUnit + 'px)';
      context.fill(shape);
      context.restore();
    }
  }
  for (const part of parts) paint(context, colors, ...part);
  context.restore();
}
