import {
  NixOrganicFaceEngine, blendOrganicFacePalettes,
  resolveOrganicFacePalette, resolveOnlineAwarenessPalette,
} from "./android/nix-organic-face-physics.mjs";
import { NixContextualExpressionCoordinator } from "./android/nix-contextual-expressions.mjs";
import { drawOrganicFaceFrame } from "./android/ui/NixOrganicFace.mjs";
import { KAWAII_GESTURES } from "./android/nix-kawaii-gesture.mjs";

const canvas = document.querySelector("#face");
const context = canvas.getContext("2d");
const bridge = window.chrome?.webview;
const engine = new NixOrganicFaceEngine();
const expressions = new NixContextualExpressionCoordinator();
const meanings = {
  idle: "idle", thinking: "local_thinking",
  online: "internet_research", executing: "device_query",
  approval: "awaiting_permission", discovery: "discovery",
  success: "idle", error: "error", cancelled: "cancelled",
};
let mode = "idle";
let turn = 0;
let freshTurn = true;
let visible = true;
let reduced = false;
let speed = 1;
let intensity = 0.85;
let palette = resolveOrganicFacePalette();
let blue = resolveOnlineAwarenessPalette();
let green = resolveOnlineAwarenessPalette("#E0FFE8", "#8DE8A7");
let greenBlend = 0;
let last = performance.now();
let timer = 0;

function configure(prefs) {
  reduced = prefs.reduced === true;
  speed = Math.min(1.5, Math.max(0.6, prefs.speed / 100));
  intensity = prefs.expression / 100;
  palette = resolveOrganicFacePalette();
  palette = {
    ...palette,
    gradStart: prefs.normalStart,
    gradEnd: prefs.normalEnd,
  };
  if (prefs.normalEnd !== "#FFF0B1") {
    const custom = resolveOrganicFacePalette("custom", prefs.normalEnd);
    palette = { ...custom, gradStart: prefs.normalStart, gradEnd: prefs.normalEnd };
  }
  blue = resolveOnlineAwarenessPalette(prefs.onlineStart, prefs.onlineEnd);
  green = resolveOnlineAwarenessPalette(prefs.executionStart, prefs.executionEnd);
  engine.setConfig({
    eyeScale: prefs.size / 100, glowIntensity: prefs.glow / 100,
    elasticityIntensity: reduced ? 0.45 : 1,
    jiggleIntensity: reduced ? 0 : Math.max(0.3, intensity),
    naturalBlinks: !reduced, idleGlanceFrequency: reduced ? "off" : "rarely",
    idleMotionIntensity: reduced ? 0.3 : Math.max(0.3, intensity),
    sleepModeEnabled: prefs.sleep > 0, sleepAfterMinutes: Math.max(1, prefs.sleep),
    sleepShowZzz: !reduced, sleepBreathingEnabled: !reduced,
    kawaii: {
      enabled: prefs.kawaii, intensity, speed,
      reducedMotion: reduced,
    },
  });
  engine.setKawaiiReducedMotion(reduced);
}

function present(next) {
  if (mode === next || !Object.hasOwn(meanings, next)) return;
  if (freshTurn && ["thinking", "online", "executing"].includes(next)) {
    turn++;
    freshTurn = false;
  }
  mode = next;
  engine.setAgentState("idle", { turnId: turn });
  engine.setAgentState(meanings[mode], { turnId: turn });
  engine.setActivityFlags({ toolRunning: mode === "executing" });
  if (mode === "success") {
    engine.recordUserInteraction("tool");
    engine.playKawaii("celebrate");
  }
  if (mode === "error") {
    engine.recordUserInteraction("tool");
    engine.applyContextualExpression({
      ...expressions.buildPreviewCommand("reflective"), intensity,
    });
  }
  if (["idle", "success", "error", "cancelled"].includes(mode)) freshTurn = true;
  ensureFrame();
}

function draw() {
  timer = 0;
  if (!visible) return;
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const pixelsWide = Math.round(width * ratio);
  const pixelsHigh = Math.round(height * ratio);
  if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
  if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
  const frame = engine.step(dt * speed);
  const target = mode === "executing" ? 1 : 0;
  greenBlend += Math.sign(target - greenBlend) * Math.min(Math.abs(target - greenBlend), dt / 0.9);
  const greenMix = greenBlend * greenBlend * (3 - 2 * greenBlend);
  const execution = blendOrganicFacePalettes(palette, green, greenMix);
  const colors = blendOrganicFacePalettes(execution, blue, frame.onlineBlend);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawOrganicFaceFrame(context, { width, height }, frame, colors, engine.getConfig(),
    undefined, { fitToContainer: true });
  timer = setTimeout(draw, engine.getRecommendedFrameIntervalMs(reduced));
}

function ensureFrame() {
  if (!timer && visible) {
    last = performance.now();
    timer = setTimeout(draw, 0);
  }
}

bridge?.addEventListener("message", ({ data }) => {
  if (data.prefs) configure(data.prefs);
  if (typeof data.mode === "string") present(data.mode);
  if (typeof data.visible === "boolean") {
    visible = data.visible;
    engine.setAppForeground(visible);
    if (visible) ensureFrame();
    else if (timer) { clearTimeout(timer); timer = 0; }
  }
  if (data.interaction === true) engine.recordUserInteraction("typing");
  if (data.gesture && ["idle", "success", "error", "cancelled"].includes(mode)) {
    engine.recordUserInteraction("face_touch");
    if (data.gesture === "wink") engine.triggerBlinkNow();
    else if (KAWAII_GESTURES.includes(data.gesture)) engine.playKawaii(data.gesture, true);
    ensureFrame();
  }
});

canvas.addEventListener("pointerdown", ({ offsetX }) => {
  engine.recordUserInteraction("face_touch");
  if (mode === "idle" && !reduced) engine.triggerTouchReaction(offsetX < canvas.clientWidth / 2 ? -1 : 1);
  ensureFrame();
});
new ResizeObserver(ensureFrame).observe(canvas);
ensureFrame();
bridge?.postMessage("ready");
