import { blendOrganicFacePalettes } from "./android/nix-organic-face-physics.mjs";

const expressionFor = {
  idle: "idle", thinking: "local_thinking", online: "local_thinking", executing: "local_thinking",
  approval: "awaiting_permission", discovery: "discovery", replying: "responding",
  success: "idle", error: "error", cancelled: "cancelled",
};

export function createActivityFace(engine) {
  let mode = "idle";
  let expression = "idle";
  let turn = 0;
  let fresh = true;
  let start = [0, 0];
  let weights = [0, 0];
  let target = [0, 0];
  let elapsed = 0.9;
  let duration = 0.9;

  return {
    present(next) {
      if (next === mode || !Object.hasOwn(expressionFor, next)) return false;
      const pose = expressionFor[next];
      if (fresh && pose !== "idle" && pose !== "error" && pose !== "cancelled") {
        fresh = false;
        turn++;
      }
      // O Android reinicia phaseElapsedMs ao receber setAgentState. Trocas de
      // ferramenta rebalanceiam a paleta e os flags sem mudar a fase original.
      if (pose !== expression) {
        engine.setAgentState(next === "replying" ? "discovery" : pose, { turnId: turn });
        expression = pose;
      }
      const thinking = pose === "local_thinking";
      engine.setOnlineActivity(next === "online");
      engine.setActivityFlags({
        thinking, processing: thinking, awaitingPermission: next === "approval",
        internetResearch: next === "online", deviceQuery: next === "executing",
        toolRunning: next === "executing", generating: next === "replying" || next === "discovery",
      });
      if (thinking) engine.clearContextualExpression();
      const nextTarget = next === "online" ? [1, 0] : next === "executing" ? [0, 1] : [0, 0];
      if (target[0] !== nextTarget[0] || target[1] !== nextTarget[1]) {
        start = weights;
        target = nextTarget;
        elapsed = 0;
        duration = next === "approval" ? 0.18 : 0.9;
      }
      mode = next;
      if (["idle", "success", "error", "cancelled"].includes(next)) fresh = true;
      return true;
    },

    palette(dt, normal, online, executing, reduced) {
      elapsed = Math.min(duration, elapsed + dt);
      const x = elapsed / duration;
      const t = reduced ? 1 : x * x * (3 - 2 * x);
      weights = [start[0] + (target[0] - start[0]) * t, start[1] + (target[1] - start[1]) * t];
      const [blue, green] = weights;
      if (blue >= 0.9999) return online;
      const base = blendOrganicFacePalettes(normal, executing, Math.min(1, green / (1 - blue)));
      return blendOrganicFacePalettes(base, online, blue);
    },
  };
}
