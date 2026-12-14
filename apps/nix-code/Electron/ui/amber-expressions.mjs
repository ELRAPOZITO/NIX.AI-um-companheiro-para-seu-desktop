const eye = (x, y, w, h, angle = 0) => ({ x, y, w, h, angle });
const left = eye(166, 87.5, 63, 101);
const right = eye(266, 87.5, 63, 101);
const closedRight = eye(265, 97.5, 77, 19, -24);

function pose(l, r, mouth = {}, hand = 0, stars = 0) {
  return { l, r, mouth: { x: 217, y: 159, w: 35, h: 26, tip: 1, ...mouth }, hand, stars };
}

// Geometrias no sistema de coordenadas 412 × 232 do Laboratório V2 (preservadas integralmente).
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

// Reações contextuais da Micro-IA embutida (reaproveitam o mesmo sistema de molas e geometria 412 × 232).
const reactions = {
  web_search: {
    pose: pose(eye(166, 85, 62, 95, -2), eye(266, 85, 62, 95, 2), { w: 24, h: 6, tip: .1 }),
    tint: ['#e0f6ff', '#c2ecff', '#97d3ff', '#38a8ff', '#82d4ff'],
    duration: 4.2,
  },
  scared_horror: {
    // Medo de terror: olhos muito arregalados, retraídos para cima, ângulo tenso para dentro e boca pequena trêmula.
    pose: pose(eye(171, 79, 53, 112, -10), eye(261, 79, 53, 112, 10), { y: 164, w: 16, h: 18, tip: 0 }),
    tint: ['#e8efff', '#c4d5ff', '#8ba6e8', '#506bc4', '#8daeff'],
    duration: 4.4,
  },
  scared_heavy: {
    // Medo de arquivo gigante em GB/TB: olhos assimétricos olhando para o "peso" em cima, afundamento vertical e boca em "O".
    pose: pose(eye(164, 92, 66, 115, 7), eye(268, 86, 60, 102, -9), { y: 166, w: 25, h: 31, tip: 0 }),
    tint: ['#fff0e0', '#ffd0a6', '#ff8e47', '#e05a1e', '#ffab66'],
    duration: 4.6,
  },
  coding_focus: {
    pose: pose(eye(166, 89, 64, 78, -2), eye(266, 89, 64, 78, 2), { w: 25, h: 5, tip: 0 }),
    tint: ['#e0ffe8', '#baf7cb', '#8de8a7', '#38b86d', '#7de89c'],
    duration: 3.8,
  },
  bug_dizzy: {
    pose: pose(eye(164, 83, 56, 104, -12), eye(268, 95, 66, 58, 12), { x: 223, y: 162, w: 22, h: 11, tip: 0 }),
    tint: ['#ffe8ee', '#ffc2d1', '#ff8aa8', '#d94c70', '#ff9eb8'],
    duration: 4.0,
  },
  idea_spark: {
    pose: pose(eye(166, 82, 64, 108, -3), eye(266, 82, 64, 108, 3), { w: 36, h: 22, tip: .7 }, 0, 1),
    tint: ['#fffbe8', '#fff1a8', '#ffd84d', '#e8961e', '#ffdd55'],
    duration: 3.8,
  },
  celebrate_win: {
    pose: pose(eye(166, 88, 68, 72, 6), eye(266, 88, 68, 72, -6), { w: 43, h: 28, tip: .85 }, 1, 1),
    tint: null,
    duration: 4.0,
  },
  affection_kawaii: {
    pose: pose(eye(166, 94, 64, 74, 9), eye(266, 94, 64, 74, -9), { w: 32, h: 16, tip: .65 }, 0, 1),
    tint: ['#fff2f7', '#ffd6e7', '#ffb3d1', '#e06c9f', '#ffc2dc'],
    duration: 4.0,
  },
  amused_laugh: {
    pose: pose(eye(166, 98, 73, 19, 20), closedRight, { w: 43, h: 32, tip: .75 }, 0, 1),
    tint: null,
    duration: 3.6,
  },
  curious_tilt: {
    pose: pose(eye(165, 84, 65, 106, -5), eye(267, 92, 61, 68, 4), { x: 224, w: 21, h: 7, tip: .1 }),
    tint: null,
    duration: 3.4,
  },
  empathy_soft: {
    pose: pose(eye(166, 95, 62, 82, 6), eye(266, 95, 62, 82, -6), { y: 162, w: 22, h: 6, tip: .15 }),
    tint: ['#eef0ff', '#d4dafc', '#b2bef5', '#6c7cc7', '#a7b6f2'],
    duration: 4.2,
  },
  vibing_music: {
    pose: pose(eye(166, 89, 67, 74, 5), eye(266, 89, 67, 74, -5), { w: 38, h: 21, tip: .7 }, 0, 1),
    tint: null,
    duration: 4.0,
  },
  night_sleepy: {
    pose: pose(eye(166, 100, 66, 21, 3), eye(266, 100, 66, 21, -3), { w: 17, h: 7, tip: 0 }),
    tint: ['#ececff', '#cfd2f5', '#a6ace8', '#6068b8', '#98a0e6'],
    duration: 4.5,
  },
  hardware_proud: {
    pose: pose(left, closedRight, { w: 38, h: 24, tip: .85 }, 1, 1),
    tint: ['#fff9e6', '#ffe999', '#ffc93c', '#e68a00', '#ffd452'],
    duration: 3.8,
  },
};

export const amberExpressionIds = Object.freeze(Object.keys(expressions));
export const amberReactionIds = Object.freeze(Object.keys(reactions));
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

function animateReaction(target, reactionId, time, intensity) {
  const amp = clamp(intensity, .4, 1);
  switch (reactionId) {
    case 'web_search': {
      const scan = Math.sin(time * 2.7) * 13 * amp;
      target.l.x += scan;
      target.r.x += scan;
      target.l.y += Math.sin(time * 5.4) * 1.8 * amp;
      target.r.y += Math.sin(time * 5.4) * 1.8 * amp;
      break;
    }
    case 'scared_horror': {
      // Tremor rápido e nervoso + boca trêmula de susto.
      const shiver = Math.sin(time * 34) * 3.1 * amp;
      target.l.x += shiver;
      target.r.x += shiver;
      target.l.h += Math.sin(time * 19) * 3.5 * amp;
      target.r.h += Math.sin(time * 19) * 3.5 * amp;
      target.mouth.w += Math.sin(time * 28) * 2.8 * amp;
      break;
    }
    case 'scared_heavy': {
      // Medo de peso/gigas: olhos olham para cima tensos, afundando com esforço lento.
      const strain = Math.sin(time * 5.2) * 3.4 * amp;
      target.l.y += 3.5 * amp + strain;
      target.r.y += 2.2 * amp + strain * .8;
      target.mouth.h += Math.sin(time * 6.5) * 4.5 * amp;
      break;
    }
    case 'coding_focus': {
      const lineScan = ((time * 1.6) % 1) * 12 - 6;
      target.l.x += lineScan * amp;
      target.r.x += lineScan * amp;
      break;
    }
    case 'bug_dizzy': {
      target.l.x += Math.cos(time * 6.5) * 4.2 * amp;
      target.l.y += Math.sin(time * 6.5) * 3.6 * amp;
      target.r.x -= Math.cos(time * 6.5) * 4.2 * amp;
      target.r.y -= Math.sin(time * 6.5) * 3.6 * amp;
      break;
    }
    case 'idea_spark': {
      const pop = Math.exp(-time * 3.2) * 10 * amp;
      target.l.y -= pop;
      target.r.y -= pop;
      break;
    }
    case 'celebrate_win': {
      const bounce = Math.abs(Math.sin(time * 7.5)) * 4.5 * amp;
      target.l.y -= bounce;
      target.r.y -= bounce;
      target.mouth.h += bounce * .9;
      break;
    }
    case 'amused_laugh':
      target.mouth.h += 4 * Math.sin(time * 14) * amp;
      target.l.y += 1.8 * Math.sin(time * 13) * amp;
      target.r.y += 1.8 * Math.sin(time * 13) * amp;
      break;
    case 'vibing_music': {
      const beat = Math.abs(Math.sin(time * 5.2)) * 3.6 * amp;
      target.l.y -= beat;
      target.r.y -= beat;
      break;
    }
    case 'night_sleepy':
      target.l.h += 2.2 * Math.sin(time * 1.5);
      target.r.h += 2.2 * Math.sin(time * 1.5);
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
  let reactionId = null;
  let reactionIntensity = .85;
  let activeTint = null;
  let tintMix = 0;
  let clock = 0;
  let started = 0;
  let returnAt = Infinity;
  let reactionStarted = 0;
  let reactionReturnAt = Infinity;
  let nextBlink = 4.3;
  let blinkStart = -Infinity;
  let current = structuredClone(expressions.neutral);
  let velocity = {};

  function setExpression(expression, { preview = false } = {}) {
    if (!Object.hasOwn(expressions, expression)) return false;
    id = expression;
    reactionId = null;
    reactionReturnAt = Infinity;
    started = clock;
    returnAt = preview ? clock + 2.8 : Infinity;
    nextBlink = clock + 4.1;
    blinkStart = -Infinity;
    return true;
  }

  function setReaction(nextReaction, { duration, intensity = .85 } = {}) {
    if (!Object.hasOwn(reactions, nextReaction)) return false;
    const spec = reactions[nextReaction];
    reactionId = nextReaction;
    reactionIntensity = clamp(Number(intensity) || .85, .35, 1);
    if (spec.tint) activeTint = spec.tint;
    reactionStarted = clock;
    const hold = typeof duration === 'number' && Number.isFinite(duration)
      ? clamp(duration, 1.2, 12)
      : spec.duration;
    reactionReturnAt = clock + hold;
    nextBlink = clock + 4.4;
    blinkStart = -Infinity;
    return true;
  }

  function clearReaction() {
    reactionId = null;
    reactionReturnAt = Infinity;
  }

  function advance(dt, reduced) {
    const delta = clamp(dt, 0, .1);
    clock += delta;
    if (clock >= returnAt) setExpression('neutral');
    if (reactionId && clock >= reactionReturnAt) clearReaction();

    const activeSpec = reactionId ? reactions[reactionId] : null;
    const elapsed = reactionId ? clock - reactionStarted : clock - started;
    const target = structuredClone(activeSpec ? activeSpec.pose : expressions[id]);
    const wantTint = activeSpec?.tint ? 1 : 0;

    if (reduced) {
      current = target;
      velocity = {};
      tintMix = wantTint;
      if (!wantTint) activeTint = null;
    } else {
      if (reactionId) animateReaction(target, reactionId, elapsed, reactionIntensity);
      else animatePose(target, id, elapsed);
      const steps = Math.max(1, Math.ceil(delta / .012));
      for (let i = 0; i < steps; i++) spring(current, target, velocity, delta / steps);
      tintMix += (wantTint - tintMix) * Math.min(1, delta * 6.5);
      if (wantTint === 0 && tintMix < .01) {
        tintMix = 0;
        activeTint = null;
      }
      const noBlink = id === 'sleepy' || reactionId === 'night_sleepy' || reactionId === 'scared_horror';
      if (!noBlink && clock >= nextBlink) {
        blinkStart = clock;
        nextBlink = clock + 4.2 + 1.4 * (.5 + .5 * Math.sin(clock * 1.71));
      }
    }

    const blink = reduced ? 1 : 1 - .92 * Math.sin(Math.PI * clamp((clock - blinkStart) / .19, 0, 1));
    let rise = reduced ? 0 : Math.sin(clock * (id === 'sleepy' || reactionId === 'night_sleepy' ? 1 : 1.8)) * 1.05
      + (id === 'laughing' || reactionId === 'amused_laugh' ? Math.sin(elapsed * 13) * .8 : 0);
    let tilt = !reduced && id === 'shy' ? Math.sin(elapsed * 1.8) * 1.3 : 0;
    let offsetX = 0;

    if (!reduced && reactionId) {
      switch (reactionId) {
        case 'scared_horror':
          offsetX = Math.sin(elapsed * 38) * 2.4 * reactionIntensity;
          tilt = Math.sin(elapsed * 22) * 1.4 * reactionIntensity;
          rise -= 3.2 * reactionIntensity;
          break;
        case 'scared_heavy':
          // Afundamento pesado sob o peso dos gigas.
          rise += (6.5 + Math.sin(elapsed * 5.2) * 2.2) * reactionIntensity;
          tilt = Math.sin(elapsed * 3.4) * 2.6 * reactionIntensity;
          break;
        case 'curious_tilt':
          tilt = 5.4 * reactionIntensity;
          break;
        case 'affection_kawaii':
          tilt = Math.sin(elapsed * 2.6) * 3.2 * reactionIntensity;
          break;
        case 'vibing_music':
          tilt = Math.sin(elapsed * 4.8) * 3.8 * reactionIntensity;
          rise -= Math.abs(Math.sin(elapsed * 4.8)) * 2.6 * reactionIntensity;
          break;
        case 'bug_dizzy':
          tilt = Math.sin(elapsed * 6.0) * 4.5 * reactionIntensity;
          break;
        case 'empathy_soft':
          tilt = 1.6;
          rise *= .55;
          break;
      }
    }

    return {
      ...current,
      id,
      reaction: reactionId,
      tint: activeTint,
      tintMix: clamp(tintMix, 0, 1),
      offsetX,
      blink,
      hand: clamp(current.hand, 0, 1),
      rise,
      tilt,
      wave: reduced ? 0 : Math.sin(elapsed * 3) * 3.5,
      shine: reduced ? 1 : .8 + .2 * Math.sin(elapsed * 4),
    };
  }

  return { setExpression, setReaction, clearReaction, advance };
}
