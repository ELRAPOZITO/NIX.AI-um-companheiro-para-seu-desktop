type Gravity = { x: number; y: number; z: number };
export type MotionSample = Gravity & { ms: number; gravity?: Gravity };
export type NixGaze = { x: number; y: number };
export const centeredNixGaze: NixGaze = { x: 0, y: 0 };
export type MotionReaction = "dizzy" | "grumpy" | "surprised" | "relieved" | "waking";
export type NixMotionKind = "still" | "tilt" | "shake" | "jolt";

export type MotionState = {
  gaze: NixGaze;
  resting: boolean;
  reaction?: MotionReaction;
  /** Classificação atual do movimento para distinguir inclinação leve de sacudida real. */
  kind?: NixMotionKind;
  /** Intensidade normalizada (0..1) que decai gradualmente quando o aparelho acalma. */
  intensity?: number;
  /** Verdadeiro enquanto uma mesma sacudida contínua ainda está em andamento. */
  continuousShake?: boolean;
};

const clampUnit = (value: number) => Math.max(-1, Math.min(1, value));

export function followNixGaze(shown: NixGaze, target: NixGaze, dt: number): NixGaze {
  const safeDt = Math.max(0, dt);
  // Retorno ao centro é mais calmo do que acompanhar um movimento novo.
  const returningToRest = Math.abs(target.x) < 0.01 && Math.abs(target.y) < 0.01;
  const tau = returningToRest ? 112 : 62;
  const blend = 1 - Math.exp(-safeDt / tau);
  const axis = (from: number, to: number) => Math.abs(to - from) <= .0015 ? to : from + (to - from) * blend;
  const x = axis(shown.x, target.x);
  const y = axis(shown.y, target.y);
  return x === shown.x && y === shown.y ? shown : { x, y };
}

function tiltAxis(value: number, deadZone: number, range: number): number {
  const fraction = Math.min(1, Math.max(0, (Math.abs(value) - deadZone) / range));
  return Math.sign(value) * fraction * (1.7 - .7 * fraction);
}

export class NixMotion {
  private gravity: MotionSample | undefined;
  private shakeAxis = 0;
  private shakeDirection = 0;
  private shakeBeats = 0;
  private firstBeat = -Infinity;
  private lastBeat = -Infinity;
  private lastShake = -Infinity;
  private lastMotion = -Infinity;
  private shakeSessionActive = false;
  private swayX = 0;
  private swayY = 0;
  private shakeEnergy = 0;
  private surpriseAt = -Infinity;
  private pendingJolt: number | undefined;
  private recoverAt = Infinity;
  private resting = false;
  private poseSince: number | undefined;
  private pitchAtRest: number | undefined;
  private baseGaze = centeredNixGaze;
  private gaze = centeredNixGaze;

  update(sample: MotionSample): MotionState | undefined {
    const { x, y, z, ms } = sample;
    const previous = this.gravity;
    if (![x, y, z, ms].every(Number.isFinite) || (previous && ms <= previous.ms)) return;
    if (!previous || ms - previous.ms > 700) {
      this.gravity = sample;
      this.shakeBeats = 0;
      this.shakeSessionActive = false;
      this.swayX = 0;
      this.swayY = 0;
      this.shakeEnergy = 0;
      this.pendingJolt = undefined;
      this.poseSince = undefined;
      this.pitchAtRest = undefined;
      this.baseGaze = centeredNixGaze;
      this.gaze = centeredNixGaze;
      return;
    }

    const dt = ms - previous.ms;
    const smoothing = 1 - Math.exp(-dt / 210);
    const gx = previous.x + (x - previous.x) * smoothing;
    const gy = previous.y + (y - previous.y) * smoothing;
    const gz = previous.z + (z - previous.z) * smoothing;
    this.gravity = { x: gx, y: gy, z: gz, ms };
    const ax = x - gx, ay = y - gy, az = z - gz;
    const impulse = Math.hypot(ax, ay, az);
    const native = sample.gravity;
    const fused = native && [native.x, native.y, native.z].every(Number.isFinite)
      && Math.hypot(native.x, native.y, native.z) >= 7 && Math.hypot(native.x, native.y, native.z) <= 12;
    const orientation = fused ? native : this.gravity;
    if (impulse > 2.8) this.lastMotion = ms;

    // Decaimento suave da energia e do embalo da sacudida para perder intensidade aos poucos.
    const energyDecay = Math.exp(-dt / 520);
    const swayDecay = Math.exp(-dt / 320);
    this.shakeEnergy *= energyDecay;
    this.swayX *= swayDecay;
    this.swayY *= swayDecay;
    if (this.shakeEnergy < 0.015) this.shakeEnergy = 0;
    if (Math.abs(this.swayX) < 0.004) this.swayX = 0;
    if (Math.abs(this.swayY) < 0.004) this.swayY = 0;

    // Encerra a sessão de sacudida contínua apenas após uma pausa real de movimento.
    if (this.shakeSessionActive && ms - this.lastMotion >= 620) {
      this.shakeSessionActive = false;
    }

    const wasResting = this.resting;
    const changedPose = wasResting ? orientation.z > -5.0 : orientation.z < -8.4 && impulse < 2.8;
    if (changedPose) {
      this.poseSince ??= ms;
      if (ms - this.poseSince >= (wasResting ? 260 : 950)) {
        this.resting = !wasResting;
        this.poseSince = undefined;
      }
    } else {
      this.poseSince = undefined;
    }
    if (this.resting) {
      if (!wasResting) {
        this.lastShake = -Infinity;
        this.lastBeat = -Infinity;
        this.shakeBeats = 0;
        this.shakeSessionActive = false;
        this.swayX = 0;
        this.swayY = 0;
        this.shakeEnergy = 0;
        this.pendingJolt = undefined;
        this.recoverAt = Infinity;
      }
      this.baseGaze = centeredNixGaze;
      this.gaze = centeredNixGaze;
      return { gaze: this.gaze, resting: true, kind: "still", intensity: 0, continuousShake: false };
    }
    if (wasResting) {
      this.surpriseAt = ms;
      this.pitchAtRest = Math.atan2(orientation.y, orientation.z);
      return { gaze: this.gaze, resting: false, reaction: "waking", kind: "tilt", intensity: 0.4, continuousShake: false };
    }

    let reaction: MotionReaction | undefined;
    if (ms - this.firstBeat > 900 || ms - this.lastBeat > 450) this.shakeBeats = 0;
    const dominant = Math.abs(ax) >= Math.abs(ay) ? 0 : 1;
    const axis = this.shakeBeats ? this.shakeAxis : dominant;
    const swing = axis === 0 ? ax : ay;

    // Acompanhamento orgânico durante sacudida ativa (sem disparar uma reação nova no meio da mesma sacudida).
    if (this.shakeSessionActive && Math.abs(swing) >= 3.4) {
      const impulseNorm = Math.min(1, Math.abs(swing) / 11);
      this.shakeEnergy = Math.min(1, Math.max(this.shakeEnergy, 0.45 + impulseNorm * 0.55));
      if (axis === 0) {
        this.swayX = clampUnit(this.swayX * 0.45 + Math.sign(-swing) * impulseNorm * 0.62);
      } else {
        this.swayY = clampUnit(this.swayY * 0.45 + Math.sign(swing) * impulseNorm * 0.46);
      }
      this.recoverAt = ms + 4200;
      this.pendingJolt = undefined;
    }

    // Picos alternados no mesmo eixo diferenciam sacudida de um impacto isolado ou inclinação leve.
    if (!this.shakeSessionActive && ms - this.lastShake > 1000 && Math.abs(swing) >= 4.4 && ms - this.lastBeat >= 95) {
      const direction = Math.sign(swing);
      if (!this.shakeBeats || direction !== this.shakeDirection) {
        if (!this.shakeBeats) this.firstBeat = ms;
        this.shakeBeats += 1;
        this.shakeDirection = direction;
        this.shakeAxis = axis;
        this.lastBeat = ms;
        const beatWeight = Math.min(1, Math.abs(swing) / 10);
        if (axis === 0) this.swayX = clampUnit(-direction * beatWeight * 0.36);
        else this.swayY = clampUnit(direction * beatWeight * 0.28);
      }
      if (this.shakeBeats >= 3) {
        reaction = ms - this.lastShake < 14000 ? "grumpy" : "dizzy";
        this.lastShake = ms;
        this.shakeBeats = 0;
        this.shakeSessionActive = true;
        this.shakeEnergy = 1;
        this.recoverAt = ms + 4600;
        this.pendingJolt = undefined;
      }
    }

    if (!reaction && !this.shakeSessionActive && ms - this.lastShake > 4800 && ms - this.surpriseAt > 5500) {
      if (impulse > 8.5 && this.shakeBeats < 2) this.pendingJolt ??= ms;
      if (this.shakeBeats >= 2) this.pendingJolt = undefined;
      if (this.pendingJolt !== undefined && ms - this.pendingJolt >= 520 && ms - this.lastMotion > 290) {
        reaction = "surprised";
        this.surpriseAt = ms;
        this.pendingJolt = undefined;
      }
    }

    if (!reaction && !this.shakeSessionActive && ms >= this.recoverAt && ms - this.lastMotion > 900) {
      reaction = "relieved";
      this.recoverAt = Infinity;
    }

    if (fused || impulse < 4.4) {
      const pitch = Math.atan2(orientation.y, orientation.z);
      this.pitchAtRest ??= pitch;
      const delta = pitch - this.pitchAtRest;
      this.baseGaze = {
        x: tiltAxis(-orientation.x, .8, 6.1),
        y: tiltAxis(Math.atan2(Math.sin(delta), Math.cos(delta)), .085, .9) * .70,
      };
    }

    // Combina inclinação sustentada com o embalo que perde intensidade aos poucos.
    const swayInfluence = this.shakeSessionActive || this.shakeEnergy > 0.02 ? 1 : 0;
    const gxOut = clampUnit(this.baseGaze.x + this.swayX * swayInfluence);
    const gyOut = clampUnit(this.baseGaze.y + this.swayY * swayInfluence);
    this.gaze = gxOut === 0 && gyOut === 0 ? centeredNixGaze : { x: gxOut, y: gyOut };

    const tiltMag = Math.hypot(this.baseGaze.x, this.baseGaze.y);
    const kind: NixMotionKind = this.shakeSessionActive || this.shakeEnergy > 0.15
      ? "shake"
      : reaction === "surprised" || this.pendingJolt !== undefined
        ? "jolt"
        : tiltMag > 0.04
          ? "tilt"
          : "still";
    const intensity = Math.min(1, Math.max(this.shakeEnergy, tiltMag * 0.72));

    return {
      gaze: this.gaze,
      resting: false,
      reaction,
      kind,
      intensity,
      continuousShake: this.shakeSessionActive,
    };
  }
}
