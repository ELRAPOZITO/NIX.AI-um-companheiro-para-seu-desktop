import { cleanup, createMotion, nativeComponent, reduceMotion, safeAreaInsets, signal, Text, View } from "nsh";
import { localized, t } from "../i18n";
import type { NixEyeColor } from "../nix-eye-style";
import { sketchExpressions, type SketchResult } from "../nix-sketch";
import { ActionButton } from "./Controls";
import { RobotFace, type FaceVisualState } from "./RobotFace";

export const SketchPad = nativeComponent<{ command?: string }, {
  support: { available: boolean };
  ink: { hasInk: boolean };
  gaze: { x: number; y: number };
  snapshot: { png: string };
}>("nix.SketchPad", { props: ["command"], events: ["support", "ink", "gaze", "snapshot"] });

const labels: Record<string, string> = { google: "Gemini", openai: "ChatGPT", anthropic: "Claude" };

export function NixSketchView(props: {
  eyeColor: NixEyeColor;
  cutoutInsets: { left: number; right: number };
  model?: { providerId: string; modelId: string };
  analyze: (png: string, signal: AbortSignal) => Promise<SketchResult>;
  onClose: () => void;
  onModels: () => void;
}) {
  const insets = safeAreaInsets();
  const motion = createMotion();
  const hasInk = signal(false);
  const mode = signal<"draw" | "analyzing" | "refused">("draw");
  const expression = signal<FaceVisualState["expression"]>("curious");
  const gaze = signal({ x: 0.55, y: 0 });
  const reply = signal("");
  const command = signal("");
  let version = 0;
  let pending: AbortController | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;

  cleanup(() => {
    pending?.abort();
    clearTimeout(deadline);
    motion.stop();
  });

  const send = (name: string) => command.set(`${name}:${++version}`);
  function reset() {
    motion.stop();
    motion.reset();
    mode.set("draw");
    reply.set("");
    expression.set("curious");
  }
  function onInk(event: { hasInk: boolean }) {
    hasInk.set(event.hasInk);
    if (mode() === "refused" && !event.hasInk) mode.set("draw");
  }
  function finishWithError(message: string) {
    mode.set("draw");
    expression.set("confused");
    reply.set(message);
    send("unlock");
  }
  function submit() {
    if (mode() !== "draw" || !hasInk() || !props.model) return;
    mode.set("analyzing");
    reply.set(localized("让我看看…", "Let me see…", "Deixa eu ver…"));
    expression.set("thinking");
    const request = new AbortController();
    pending = request;
    deadline = setTimeout(() => {
      if (pending !== request) return;
      pending = undefined;
      request.abort();
      finishWithError(localized("分析超时，请重试。", "Analysis timed out. Try again.", "A análise demorou demais. Tente de novo."));
    }, 35_000);
    send("analyze");
  }

  async function onSnapshot({ png }: { png: string }) {
    const request = pending;
    if (!request || mode() !== "analyzing") return;
    try {
      const result = await props.analyze(png, request.signal);
      if (request.signal.aborted) return;
      if (result.kind === "refused") {
        expression.set("angry_glare");
        gaze.set({ x: 0, y: 0 });
        reply.set(localized("这个我不玩。换一张吧。", "I’ll pass on that one. Try another sketch.", "Esse eu passo. Desenha outra coisa?"));
        mode.set("refused");
        if (reduceMotion()) send("clear");
        else {
          void motion.play({
            keyframes: { translateX: [0, -20, 20, -16, 16, -8, 0] },
            duration: 640,
            easing: "linear",
          });
          send("erase");
        }
      } else {
        mode.set("draw");
        send("unlock");
        if (result.kind === "accepted") {
          reply.set(result.text);
          expression.set(sketchExpressions[result.reaction]);
          if (!reduceMotion()) {
            const amplitude = result.reaction === "delighted" ? 10 : result.reaction === "surprised" ? 16 : 5;
            void motion.play({
              keyframes: { translateY: [0, -amplitude, 3, 0] },
              duration: 440,
              easing: "easeOut",
            });
          }
        } else {
          expression.set("confused");
          reply.set(localized("我没认出来。再添几笔？", "I couldn’t make it out. Add a few lines?", "Ainda não saquei o desenho. Faz mais uns traços?"));
        }
      }
    } catch (error) {
      if (request.signal.aborted) return;
      const message = error instanceof Error ? error.message : String(error);
      const hint = message === "nix_sketch_configure"
        ? localized("请先连接模型。", "Connect a model first.", "Conecte um modelo nos Ajustes.")
        : message === "nix_sketch_vision"
          ? localized("请选择支持图像的模型。", "Choose a model that accepts images.", "Selecione um modelo que aceite imagens.")
          : message === "nix_sketch_reply"
            ? localized("模型返回了无效结果。", "The model returned an invalid reply.", "O modelo devolveu uma resposta inválida.")
            : message === "nix_sketch_image"
              ? localized("无法读取画板。", "Couldn’t read the drawing.", "Não consegui ler o desenho.")
              : message.slice(0, 220);
      finishWithError(hint);
    } finally {
      if (pending === request) {
        pending = undefined;
        clearTimeout(deadline);
      }
    }
  }

  return (
    <View testID="nix-sketch" class="flex-1 bg-stage-bg gap-2" style={{
      paddingLeft: 14 + insets().left + props.cutoutInsets.left,
      paddingRight: 14 + insets().right + props.cutoutInsets.right,
      paddingTop: 8 + insets().top,
      paddingBottom: 8 + insets().bottom,
    }}>
      <View class="flex-row items-center gap-3">
        <ActionButton compact={true} testID="nix-sketch-close" label={t("close")} onPress={props.onClose} />
        <View class="flex-1 min-w-0">
          <Text role="header" class="text-stage-fg font-semibold text-lg">{localized("用 S Pen 画画", "Draw with S Pen", "Desenhar com a S Pen")}</Text>
          <Text class="text-stage-muted text-xs" style={{ numberOfLines: 1 }}>
            {props.model
              ? `${labels[props.model.providerId]} · ${props.model.modelId}`
              : localized("连接模型以分析画作", "Connect a model to read your drawing", "Conecte um modelo para analisar o desenho")}
          </Text>
        </View>
        <ActionButton compact={true} label={localized("模型", "Models", "Modelos")} onPress={props.onModels} />
      </View>
      <View class="flex-1 min-h-0 flex-row gap-3">
        <View class="min-h-0 gap-2" style={{ width: "35%" }}>
          <View class="relative flex-1 min-h-0" style={{ translate: [motion.translateX, motion.translateY] }}>
            <RobotFace state={{ expression: expression(), gaze: gaze(), blinkProgress: 0 }}
              eyeColor={props.eyeColor} skipBackdrop={true} shift={{ dx: 0, dy: 0 }} />
          </View>
          <Text class="text-stage-fg text-sm text-center" style={{ numberOfLines: 4 }}>
            {reply() || localized("我在看！", "I’m watching!", "Tô de olho!")}
          </Text>
        </View>
        <View class="flex-1 min-w-0 min-h-0 rounded-2xl overflow-hidden border border-stage-pill-border" style={{ backgroundColor: "#141923" }}>
          <SketchPad class="flex-1 min-h-0" command={command()} onInk={onInk} onSnapshot={event => void onSnapshot(event)}
            onGaze={point => {
              if (mode() !== "draw") return;
              gaze.set({ x: 0.42 + point.x * 0.55, y: (point.y - 0.5) * 1.3 });
              if (!reply()) expression.set("curious");
            }} />
        </View>
      </View>
      <View class="flex-row justify-end gap-2">
        <ActionButton compact={true} label={localized("撤销", "Undo", "Desfazer")} disabled={!hasInk() || mode() !== "draw"} onPress={() => { reset(); send("undo"); }} />
        <ActionButton compact={true} label={localized("清空", "Clear", "Limpar")} disabled={!hasInk() || mode() !== "draw"} onPress={() => { reset(); send("clear"); }} />
        <ActionButton compact={true} testID="nix-sketch-analyze" kind="primary" disabled={!hasInk() || mode() !== "draw" || !props.model}
          label={localized("给 NIX 看", "Show NIX", "Mostrar ao NIX")} onPress={submit} />
      </View>
    </View>
  );
}
