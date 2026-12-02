type Gravity = { x: number; y: number; z: number };
export type MotionSample = Gravity & { ms: number; gravity?: Gravity };
export type NixGaze = { x: number; y: number };
export const centeredNixGaze: NixGaze = { x: 0, y: 0 };
export type MotionReaction = "dizzy" | "grumpy" | "surprised" | "relieved" | "waking";

type MotionState = {
  gaze: NixGaze;
  resting: boolean;
  reaction?: MotionReaction;
};

export function followNixGaze(shown: NixGaze, target: NixGaze, dt: number): NixGaze {
  const blend = 1 - Math.exp(-Math.max(0, dt) / 57);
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
  private surpriseAt = -Infinity;
  private pendingJolt: number | undefined;
  private recoverAt = Infinity;
  private resting = false;
  private poseSince: number | undefined;
  private pitchAtRest: number | undefined;
  private gaze = centeredNixGaze;

  update(sample: MotionSample): MotionState | undefined {
    const { x, y, z, ms } = sample;
    const previous = this.gravity;
    if (![x, y, z, ms].every(Number.isFinite) || (previous && ms <= previous.ms)) return;
    if (!previous || ms - previous.ms > 700) {
      this.gravity = sample;
      this.shakeBeats = 0;
      this.pendingJolt = undefined;
      this.poseSince = undefined;
      this.pitchAtRest = undefined;
      this.gaze = centeredNixGaze;
      return;
    }

    const smoothing = 1 - Math.exp(-(ms - previous.ms) / 210);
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
        this.pendingJolt = undefined;
        this.recoverAt = Infinity;
      }
      this.gaze = centeredNixGaze;
      return { gaze: this.gaze, resting: true };
    }
    if (wasResting) {
      this.surpriseAt = ms;
      this.pitchAtRest = Math.atan2(orientation.y, orientation.z);
      return { gaze: this.gaze, resting: false, reaction: "waking" };
    }

    let reaction: MotionReaction | undefined;
    if (ms - this.firstBeat > 900 || ms - this.lastBeat > 450) this.shakeBeats = 0;
    const dominant = Math.abs(ax) >= Math.abs(ay) ? 0 : 1;
    const axis = this.shakeBeats ? this.shakeAxis : dominant;
    const swing = axis === 0 ? ax : ay;
    // Alternating peaks on the same screen axis distinguish shaking from a single knock.
    if (ms - this.lastShake > 1000 && Math.abs(swing) >= 4.4 && ms - this.lastBeat >= 95) {
      const direction = Math.sign(swing);
      if (!this.shakeBeats || direction !== this.shakeDirection) {
        if (!this.shakeBeats) this.firstBeat = ms;
        this.shakeBeats += 1;
        this.shakeDirection = direction;
        this.shakeAxis = axis;
        this.lastBeat = ms;
      }
      if (this.shakeBeats >= 3) {
        reaction = ms - this.lastShake < 14000 ? "grumpy" : "dizzy";
        this.lastShake = ms;
        this.shakeBeats = 0;
        this.recoverAt = ms + 4600;
        this.pendingJolt = undefined;
      }
    }

    if (!reaction && ms - this.lastShake > 4800 && ms - this.surpriseAt > 5500) {
      if (impulse > 8.5 && this.shakeBeats < 2) this.pendingJolt ??= ms;
      if (this.shakeBeats >= 2) this.pendingJolt = undefined;
      if (this.pendingJolt !== undefined && ms - this.pendingJolt >= 520 && ms - this.lastMotion > 290) {
        reaction = "surprised";
        this.surpriseAt = ms;
        this.pendingJolt = undefined;
      }
    }

    if (!reaction && ms >= this.recoverAt && ms - this.lastMotion > 900) {
      reaction = "relieved";
      this.recoverAt = Infinity;
    }

    if (fused || impulse < 4.4) {
      const pitch = Math.atan2(orientation.y, orientation.z);
      this.pitchAtRest ??= pitch;
      const delta = pitch - this.pitchAtRest;
      this.gaze = {
        x: tiltAxis(-orientation.x, .8, 6.1),
        y: tiltAxis(Math.atan2(Math.sin(delta), Math.cos(delta)), .085, .9) * .70,
      };
    }
    return { gaze: this.gaze, resting: false, reaction };
  }
}
