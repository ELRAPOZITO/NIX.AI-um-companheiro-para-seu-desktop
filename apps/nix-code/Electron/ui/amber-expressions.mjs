const eye = (x, y, w, h, angle = 0) => ({ x, y, w, h, angle });
const left = eye(166, 87.5, 63, 101);
const right = eye(266, 87.5, 63, 101);
const closedRight = eye(265, 97.5, 77, 19, -24);

function pose(l, r, mouth = {}, hand = 0, stars = 0) {
  return { l, r, mouth: { x: 217, y: 159, w: 35, h: 26, tip: 1, ...mouth }, hand, stars };
}

// Geometrias no sistema de coordenadas 412 × 232 do Laboratório V2.
const expressions = {
  original: pose(left, closedRight, {}, 1),
  neutral: pose(left, right, { w: 27, h: 5, tip: 0 }),
  happy: pose(eye(166, 88, 66, 76, 5), eye(266, 88, 66, 76, -5), { w: 41, h: 25, tip: .8 }, 0, 1),
  wink: pose(left, closedRight, {}, 1, 1),
  shy: pose(eye(166, 96, 58, 79, 8), eye(266, 96, 58, 79, -8), { w: 23, h: 9, tip: .4 }),
  surprised: pose(eye(166, 83, 59, 111), eye(266, 83, 59, 111), { w: 19, h: 24, tip: 0 }),
  thinking: pose(eye(166, 88, 61, 86, -4), eye(266, 92, 62, 48, 5), { x: 228, w: 23, h: 5, tip: 0 }),
  sleepy: pose(eye(166, 100, 66, 21, 3), eye(266, 100, 66, 21, -3), { w: 17, h: 7, tip: 0 }),
  talking: pose(left, right, { w: 30, h: 13, tip: .15 }),
  laughing: pose(eye(166, 98, 73, 19, 20), closedRight, { w: 43, h: 32, tip: .75 }, 0, 1),
};

export const amberExpressionIds = Object.freeze(Object.keys(expressions));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function animatePose(target, id, time) {
  switch (id) {
    case 'wink':
      if (time > 1.15 && time < 1.65) {
        Object.assign(target.r, right);
        target.hand = .8;
      }
      break;
    case 'talking': {
      const articulation = .5 + .5 * Math.sin(time * 12 + Math.sin(time * 3) * .9);
      Object.assign(target.mouth, { h: 6 + 18 * articulation, w: 24 + 10 * articulation, tip: .15 + .18 * articulation });
      break;
    }
    case 'laughing':
      target.mouth.h += 4 * Math.sin(time * 14);
      target.l.y += 1.6 * Math.sin(time * 13);
      target.r.y += 1.6 * Math.sin(time * 13);
      break;
    case 'thinking':
      target.l.x += 2 * Math.sin(time * 1.4);
      target.r.x += 2 * Math.sin(time * 1.4);
      break;
    case 'sleepy':
      target.l.h += 2 * Math.sin(time * 1.7);
      target.r.h += 2 * Math.sin(time * 1.7);
      break;
  }
}

function spring(current, target, velocity, dt) {
  for (const key of Object.keys(target)) {
    if (typeof target[key] === 'object') {
      spring(current[key], target[key], velocity[key] ??= {}, dt);
      continue;
    }
    const speed = velocity[key] ?? 0;
    velocity[key] = speed + ((target[key] - current[key]) * 105 - speed * 19) * dt;
    current[key] += velocity[key] * dt;
  }
}

export function createAmberExpressionPlayer() {
  let id = 'neutral';
  let clock = 0;
  let started = 0;
  let returnAt = Infinity;
  let nextBlink = 4.3;
  let blinkStart = -Infinity;
  let current = structuredClone(expressions.neutral);
  let velocity = {};

  function setExpression(expression, { preview = false } = {}) {
    if (!Object.hasOwn(expressions, expression)) return false;
    id = expression;
    started = clock;
    returnAt = preview ? clock + 2.8 : Infinity;
    nextBlink = clock + 4.1;
    blinkStart = -Infinity;
    return true;
  }

  function advance(dt, reduced) {
    const delta = clamp(dt, 0, .1);
    clock += delta;
    if (clock >= returnAt) setExpression('neutral');
    const elapsed = clock - started;
    const target = structuredClone(expressions[id]);
    if (reduced) {
      current = target;
      velocity = {};
    } else {
      animatePose(target, id, elapsed);
      const steps = Math.max(1, Math.ceil(delta / .012));
      for (let i = 0; i < steps; i++) spring(current, target, velocity, delta / steps);
      if (id !== 'sleepy' && clock >= nextBlink) {
        blinkStart = clock;
        nextBlink = clock + 4.2 + 1.4 * (.5 + .5 * Math.sin(clock * 1.71));
      }
    }
    const blink = reduced ? 1 : 1 - .92 * Math.sin(Math.PI * clamp((clock - blinkStart) / .19, 0, 1));
    return {
      ...current,
      id,
      blink,
      hand: clamp(current.hand, 0, 1),
      rise: reduced ? 0 : Math.sin(clock * (id === 'sleepy' ? 1 : 1.8)) * 1.05
        + (id === 'laughing' ? Math.sin(elapsed * 13) * .8 : 0),
      tilt: !reduced && id === 'shy' ? Math.sin(elapsed * 1.8) * 1.3 : 0,
      wave: reduced ? 0 : Math.sin(elapsed * 3) * 3.5,
      shine: reduced ? 1 : .8 + .2 * Math.sin(elapsed * 4),
    };
  }

  function blinkNow() {
    blinkStart = clock;
    nextBlink = clock + 4.1;
  }

  return { setExpression, advance, blinkNow };
}
