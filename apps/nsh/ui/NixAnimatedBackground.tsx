/**
 * NixAnimatedBackground — Fundos animados leves em Canvas GPU-friendly.
 *
 * Inspirado na arquitetura de fundos suaves com baixa opacidade:
 * - `circles`: 6 esferas translúcidas em deriva lenta senoidal (padrão)
 * - `rings`: anéis concêntricos que expandem suavemente como ondas na água
 * - `particles`: constelação discreta de 32 partículas conectadas por linhas finas
 * - `none`: fundo estático limpo (ideal com Preto Puro OLED)
 *
 * Pausa automaticamente em segundo plano, com `reduceMotion()` ou quando `active === false`
 * para zero impacto na bateria.
 * Licença: GNU GPL-3.0-only.
 */

import { Canvas, cleanup, effect, lifecycle, reduceMotion, signal } from "nsh";
import { rgbaHex, type NixBackgroundStyle } from "../nix-theme-tokens";

const TWO_PI = Math.PI * 2;

const SOFT_CIRCLES = [
  { x: 0.20, sx: 0.05, px: 8200, y: 0.22, sy: 0.025, py: 7100, r: 132, c: 0, a: 0.055 },
  { x: 0.84, sx: 0.03, px: 9100, y: 0.18, sy: 0.035, py: 6600, r: 94, c: 1, a: 0.042 },
  { x: 0.72, sx: 0.035, px: 7600, y: 0.45, sy: 0.04, py: 8500, r: 68, c: 2, a: 0.042 },
  { x: 0.80, sx: 0.035, px: 9600, y: 0.78, sy: 0.035, py: 7300, r: 108, c: 1, a: 0.042 },
  { x: 0.24, sx: 0.04, px: 8300, y: 0.76, sy: 0.035, py: 6900, r: 62, c: 0, a: 0.046 },
  { x: 0.52, sx: 0.025, px: 8800, y: 0.89, sy: 0.025, py: 7800, r: 74, c: 2, a: 0.040 },
] as const;

const SOFT_RINGS = [
  { x: 0.22, y: 0.24, dx: 0.05, dy: 0.03, px: 9000, py: 8000, minR: 44, maxR: 84, count: 3, period: 2800, c: 0 },
  { x: 0.84, y: 0.20, dx: 0.03, dy: 0.03, px: 10000, py: 7500, minR: 38, maxR: 70, count: 2, period: 3400, c: 1 },
  { x: 0.18, y: 0.76, dx: 0.04, dy: 0.03, px: 7400, py: 8200, minR: 46, maxR: 78, count: 2, period: 3100, c: 2 },
  { x: 0.80, y: 0.82, dx: 0.04, dy: 0.04, px: 8800, py: 7600, minR: 40, maxR: 76, count: 3, period: 3700, c: 0 },
] as const;

interface DriftParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  c: number;
}

function createInitialParticles(): DriftParticle[] {
  const list: DriftParticle[] = [];
  let seed = 4219;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < 32; i++) {
    list.push({
      x: 0.05 + nextRand() * 0.9,
      y: 0.05 + nextRand() * 0.9,
      vx: (nextRand() - 0.5) * 0.00016,
      vy: (nextRand() - 0.5) * 0.00016,
      r: 1.4 + nextRand() * 2.2,
      c: i % 3,
    });
  }
  return list;
}

export interface NixAnimatedBackgroundProps {
  readonly style: NixBackgroundStyle;
  readonly palette: readonly [string, string, string];
  readonly active?: boolean;
  /** Fator de intensidade geral (0..1), reduzido no modo noturno OLED. */
  readonly intensity?: number;
}

export function NixAnimatedBackground(props: NixAnimatedBackgroundProps) {
  const tick = signal(0);
  const particles = createInitialParticles();
  let timeMs = 0;
  let lastNow = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;

  const stop = () => {
    running = false;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  effect(() => {
    const shouldRun =
      (props.active ?? true) &&
      props.style !== "none" &&
      lifecycle() === "active" &&
      !reduceMotion();
    stop();
    if (!shouldRun) return;
    running = true;
    lastNow = Date.now();
    const step = () => {
      if (!running) return;
      const now = Date.now();
      const dt = Math.min(64, Math.max(8, now - lastNow));
      lastNow = now;
      timeMs = (timeMs + dt) % 3_600_000;
      if (props.style === "particles") {
        const scale = dt / 16.67;
        for (const p of particles) {
          p.x += p.vx * scale;
          p.y += p.vy * scale;
          if (p.x < 0.02) { p.x = 0.02; p.vx = Math.abs(p.vx); }
          if (p.x > 0.98) { p.x = 0.98; p.vx = -Math.abs(p.vx); }
          if (p.y < 0.02) { p.y = 0.02; p.vy = Math.abs(p.vy); }
          if (p.y > 0.98) { p.y = 0.98; p.vy = -Math.abs(p.vy); }
        }
      }
      tick.set((tick() + 1) & 0x3fffffff);
      // 30 fps suaves são indistinguíveis para deriva lenta e poupam metade da GPU/bateria
      timer = setTimeout(step, 33);
    };
    timer = setTimeout(step, 33);
    return stop;
  });

  cleanup(stop);

  return (
    <Canvas
      class="absolute inset-0"
      style={{ pointerEvents: "none" }}
      draw={(cx, { width, height }) => {
        void tick();
        cx.clearRect(0, 0, width, height);
        if (width < 12 || height < 12 || props.style === "none") return;
        const boost = Math.max(0, Math.min(1, props.intensity ?? 1));
        if (boost <= 0.02) return;
        const pal = props.palette;
        const t = timeMs;

        if (props.style === "circles") {
          for (const c of SOFT_CIRCLES) {
            const px = width * (c.x + c.sx * Math.sin((t * TWO_PI) / c.px));
            const py = height * (c.y + c.sy * Math.sin((t * TWO_PI) / c.py));
            cx.beginPath();
            cx.arc(px, py, c.r, 0, TWO_PI);
            cx.fillStyle = rgbaHex(pal[c.c], c.a * boost);
            cx.fill();
          }
          return;
        }

        if (props.style === "rings") {
          for (const ring of SOFT_RINGS) {
            const px = width * (ring.x + ring.dx * Math.sin((t * TWO_PI) / ring.px));
            const py = height * (ring.y + ring.dy * Math.sin((t * TWO_PI) / ring.py));
            const ripple = (t / ring.period) % 1;
            const span = (ring.maxR - ring.minR) / Math.max(1, ring.count - 1);
            for (let idx = 0; idx < ring.count; idx++) {
              const pos = idx + ripple;
              const travelled = pos / ring.count;
              const fadeIn = Math.min(1, pos / 0.6);
              const alpha = 0.14 * (1 - travelled) * fadeIn * boost;
              if (alpha <= 0.004) continue;
              cx.beginPath();
              cx.arc(px, py, ring.minR + pos * span, 0, TWO_PI);
              cx.lineWidth = Math.max(0.8, 1.8 - 0.7 * travelled);
              cx.strokeStyle = rgbaHex(pal[ring.c], alpha);
              cx.stroke();
            }
          }
          return;
        }

        if (props.style === "particles") {
          const maxDist = Math.min(width, height) * 0.22;
          const maxDistSq = maxDist * maxDist;
          for (let i = 0; i < particles.length; i++) {
            const a = particles[i];
            const ax = a.x * width;
            const ay = a.y * height;
            for (let j = i + 1; j < particles.length; j++) {
              const b = particles[j];
              const dx = ax - b.x * width;
              const dy = ay - b.y * height;
              const dSq = dx * dx + dy * dy;
              if (dSq < maxDistSq) {
                const prox = 1 - Math.sqrt(dSq) / maxDist;
                cx.beginPath();
                cx.moveTo(ax, ay);
                cx.lineTo(b.x * width, b.y * height);
                cx.lineWidth = 0.6;
                cx.strokeStyle = rgbaHex(pal[(a.c + b.c) % 3], prox * prox * 0.11 * boost);
                cx.stroke();
              }
            }
          }
          for (const p of particles) {
            const px = p.x * width;
            const py = p.y * height;
            cx.beginPath();
            cx.arc(px, py, p.r * 2.1, 0, TWO_PI);
            cx.fillStyle = rgbaHex(pal[p.c], 0.10 * boost);
            cx.fill();
            cx.beginPath();
            cx.arc(px, py, p.r, 0, TWO_PI);
            cx.fillStyle = rgbaHex(pal[p.c], 0.42 * boost);
            cx.fill();
          }
        }
      }}
    />
  );
}
