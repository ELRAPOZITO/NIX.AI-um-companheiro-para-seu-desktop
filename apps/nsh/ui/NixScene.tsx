import { Canvas, token, type CanvasRenderingContext2D } from "nsh";
import { nixSmoothstep, type NixSceneFrame } from "../nix-interactions";

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fill();
}

function butterfly(ctx: CanvasRenderingContext2D, progress: number) {
  const wings = 0.25 + 0.75 * Math.abs(Math.cos(progress * 60 * Math.PI));
  ctx.strokeStyle = token("stage-bg");
  ctx.lineWidth = 1.4;
  ctx.lineJoin = "round";
  ctx.rotate(-0.22 + 0.19 * Math.sin(progress * 8 * Math.PI));
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * wings, 1);
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.bezierCurveTo(2, -12, 17, -16, 18, -8);
    ctx.bezierCurveTo(19, -3, 14, 2, 9, 2);
    ctx.bezierCurveTo(15, 10, 5, 14, 0, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillRect(-1, -4, 2, 11);
}

function wave(ctx: CanvasRenderingContext2D, progress: number) {
  ctx.rotate(Math.sin(progress * Math.PI * 11) * 0.33);
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(-8, 17);
  ctx.quadraticCurveTo(-17, 6, -15, 2);
  ctx.quadraticCurveTo(-12, -1, -7, 6);
  ctx.lineTo(-10, -9);
  ctx.quadraticCurveTo(-10, -14, -6, -12);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-3, -17);
  ctx.quadraticCurveTo(-1, -21, 2, -17);
  ctx.lineTo(4, 0);
  ctx.lineTo(6, -14);
  ctx.quadraticCurveTo(9, -17, 11, -13);
  ctx.lineTo(10, 2);
  ctx.lineTo(14, -7);
  ctx.quadraticCurveTo(17, -9, 18, -5);
  ctx.quadraticCurveTo(17, 11, 10, 18);
  ctx.closePath();
  ctx.stroke();
}

export function NixScene(props: { frame: NixSceneFrame; cheerOrigin?: { x: number; y: number } }) {
  return <Canvas
    class="absolute inset-0"
    testID={`nix-scene-${props.frame.kind}`}
    style={{ zIndex: 17, pointerEvents: "none" }}
    draw={(ctx, size) => {
      ctx.clearRect(0, 0, size.width, size.height);
      const { kind, progress, focus, weight } = props.frame;
      ctx.save();
      ctx.globalAlpha = weight;
      ctx.fillStyle = token("stage-pill-fg");
      ctx.strokeStyle = token("stage-pill-fg");
      const x = size.width * (0.5 + focus.x * 0.41);
      const y = size.height * (0.51 - focus.y * 0.33);
      switch (kind) {
        case "butterfly":
          ctx.translate(x, y);
          butterfly(ctx, progress);
          break;
        case "ping_pong": {
          const bounce = Math.max(0, (Math.abs(focus.x) - 0.62) / 0.21);
          dot(ctx, x, y, 4.5);
          for (const side of [-1, 1]) {
            const paddleX = size.width * (0.5 + side * 0.35);
            const paddleY = (side * focus.x > 0 ? bounce : 0) * 5;
            ctx.fillRect(paddleX - 2, size.height * 0.636 + paddleY, 4, 26);
          }
          break;
        }
        case "search": {
          const pulse = 8 + 4 * Math.sin(progress * Math.PI * 6) ** 2;
          ctx.globalAlpha = weight * 0.48;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(x, y + 24, pulse, Math.PI * 0.18, Math.PI * 1.68);
          ctx.stroke();
          break;
        }
        case "wave":
          ctx.translate(x, y);
          wave(ctx, progress);
          break;
        case "photo": {
          const shutter = 1 - nixSmoothstep(progress / 0.42);
          const inset = 10 + 12 * (1 - shutter);
          ctx.translate(x, y);
          ctx.lineCap = "round";
          ctx.lineWidth = 2;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(0, side * inset);
            ctx.lineTo(0, side * (inset + 4));
            ctx.moveTo(side * inset, 0);
            ctx.lineTo(side * (inset + 4), 0);
            ctx.stroke();
          }
          dot(ctx, 0, 0, 2.4 + 2 * shutter);
          break;
        }
        case "heart":
          ctx.translate(x, y);
          ctx.scale(0.8 + progress * 0.65, 0.8 + progress * 0.65);
          ctx.beginPath();
          ctx.moveTo(0, 11);
          ctx.bezierCurveTo(-24, -3, -9, -15, 0, -5);
          ctx.bezierCurveTo(9, -15, 24, -3, 0, 11);
          ctx.fill();
          break;
        case "cheer":
          if (props.cheerOrigin) {
            const { x, y } = props.cheerOrigin;
            const age = Math.min(1, progress * 2.5);
            const palette = [token("face-amber-core"), token("face-rose-core"), token("face-sage-core")];
            ctx.globalAlpha = 1 - nixSmoothstep((age - 0.58) / 0.42);
            for (let index = 0; index < 18; index++) {
              const spread = (index - 8.5) * (6 + age * 8);
              const rise = (0.85 + index % 5 * 0.08) * (age - age * age * 0.46) * size.height * 0.77;
              ctx.save();
              ctx.translate(x + spread, y + size.height * 0.22 - rise);
              ctx.rotate(index + age * 8);
              ctx.fillStyle = palette[index % palette.length];
              ctx.fillRect(-2, -4, 4, 8);
              ctx.restore();
            }
            break;
          }
          for (let index = 0; index < 8; index++) {
            const angle = index * Math.PI / 4 + 0.24;
            const spread = nixSmoothstep(progress);
            ctx.save();
            ctx.translate(size.width / 2 + Math.cos(angle) * (34 + 105 * spread),
              size.height * 0.47 + Math.sin(angle) * (22 + 53 * spread));
            ctx.rotate(angle + progress);
            ctx.fillRect(-1.5, -4, 3, 8);
            ctx.restore();
          }
          break;
        case "side_eye": {
          // Two flashes on opposite sides invite the delayed double take.
          const twinkle = 0.45 + 0.55 * Math.sin(progress * Math.PI * 7) ** 2;
          ctx.translate(x, y);
          ctx.rotate(progress * Math.PI);
          ctx.fillRect(-1.5, -9 * twinkle, 3, 18 * twinkle);
          ctx.fillRect(-9 * twinkle, -1.5, 18 * twinkle, 3);
          break;
        }
        case "buffering": {
          const stall = progress < 0.38 ? progress : Math.max(0.38, progress - 0.32);
          ctx.translate(x, y);
          for (let i = 0; i < 8; i++) {
            const angle = i * Math.PI / 4;
            const lead = (Math.floor(stall * 60) + 8 - i) % 8;
            ctx.globalAlpha = weight * (1 - lead * 0.103);
            dot(ctx, 13 * Math.cos(angle), 13 * Math.sin(angle), 2.4);
          }
          break;
        }
        case "wifi_drop":
          ctx.translate(size.width * 0.80, size.height * 0.28);
          ctx.lineWidth = 2.2;
          ctx.lineCap = "round";
          for (const radius of [8, 14, 20]) {
            ctx.globalAlpha = weight * (progress < 0.34 || progress > 0.83 ? 1 : 0.17);
            ctx.beginPath();
            ctx.arc(0, 3, radius, -Math.PI * 0.76, -Math.PI * 0.24);
            ctx.stroke();
          }
          ctx.globalAlpha = weight;
          dot(ctx, 0, 3, 2);
          break;
        case "popcorn":
          ctx.translate(x, y);
          ctx.rotate(progress * Math.PI * 5);
          for (const [px, py, radius] of [[0, 3, 5], [-4, -1, 4], [2, -3, 5], [5, 2, 3.5]]) {
            dot(ctx, px, py, radius);
          }
          break;
        case "notification": {
          const hop = 5 * Math.sin(progress * Math.PI * 12) * (1 - progress);
          ctx.translate(x, y + hop);
          ctx.lineWidth = 2;
          ctx.strokeRect(-15, -9, 30, 18);
          for (const dx of [-7, 0, 7]) dot(ctx, dx, 0, 1.5);
          break;
        }
        case "plot_twist":
          ctx.translate(x, y);
          ctx.rotate(0.24 - progress * 0.48);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-14, -8);
          ctx.lineTo(-4, -8);
          ctx.quadraticCurveTo(4, -8, 4, 0);
          ctx.quadraticCurveTo(4, 8, 12, 8);
          ctx.lineTo(16, 8);
          ctx.moveTo(11, 3);
          ctx.lineTo(16, 8);
          ctx.lineTo(11, 13);
          ctx.stroke();
          break;
        case "dizzy":
          ctx.fillStyle = token("face-amber-core");
          for (let index = 0; index < 3; index++) {
            const angle = progress * Math.PI * 4 + index * Math.PI * 2 / 3;
            ctx.save();
            ctx.translate(size.width * 0.5 + Math.cos(angle) * 56, size.height * 0.23 + Math.sin(angle) * 13);
            ctx.rotate(angle);
            ctx.beginPath();
            ctx.moveTo(0, -7);
            ctx.quadraticCurveTo(1.5, -1.5, 7, 0);
            ctx.quadraticCurveTo(1.5, 1.5, 0, 7);
            ctx.quadraticCurveTo(-1.5, 1.5, -7, 0);
            ctx.quadraticCurveTo(-1.5, -1.5, 0, -7);
            ctx.fill();
            ctx.restore();
          }
          break;
        case "grumpy":
          ctx.strokeStyle = token("face-amber-core");
          ctx.lineWidth = 2;
          ctx.lineCap = "round";
          for (const side of [-1, 1]) {
            const steamX = size.width * (0.5 + 0.31 * side);
            const steamY = size.height * 0.29 - 18 * progress;
            ctx.beginPath();
            ctx.moveTo(steamX, steamY + 10);
            ctx.bezierCurveTo(steamX + 14 * side, steamY + 2, steamX - 12 * side, steamY - 5, steamX, steamY - 14);
            ctx.stroke();
          }
          break;
      }
      ctx.restore();
    }} />;
}
