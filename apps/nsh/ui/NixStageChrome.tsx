import { Text, View, type CanvasRenderingContext2D } from "nsh";

export const nixStageInk = "#fbf3ff";
export const nixStageAccent = "#dec7ff";
export const nixStageMuted = "#d5c6e1";
export const nixStageOutline = "rgba(219, 191, 242, 0.21)";
export const nixStagePill = {
  backgroundColor: "rgba(48, 38, 62, 0.92)",
  borderColor: nixStageOutline,
};

function glow(
  cx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
  color: string,
) {
  cx.save();
  cx.translate(x, y);
  cx.scale(radiusX, radiusY);
  const gradient = cx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
  cx.fillStyle = gradient;
  cx.fillRect(-1, -1, 2, 2);
  cx.restore();
}

export function drawNixStageBackdrop(
  cx: CanvasRenderingContext2D,
  { width, height }: { width: number; height: number },
  background?: string,
  firstAccess = false,
) {
  if (width <= 0 || height <= 0) return;
  cx.fillStyle = background ?? "#1a1625";
  cx.fillRect(0, 0, width, height);
  if (!background) glow(cx, width * .48, height * .45, width * .76, height * .76, "#30213f");
  glow(cx, width * .48, height * .61, width * .56, height * .56, "rgba(120, 87, 160, 0.22)");
  if (firstAccess) glow(cx, width * .09, height * .14, width * .39, height * .42, "rgba(144, 112, 179, 0.17)");
}

export function NixBrandBadge(props: { name?: string; testID?: string }) {
  return (
    <View testID={props.testID} class="min-w-0 min-h-10 shrink flex-row items-center rounded-full border px-3 py-1.5"
      accessibilityLabel={props.name || "NIX.AI"} style={nixStagePill}>
      <If when={props.name} else={
        <>
          <Text class="text-lg font-bold" style={{ color: nixStageInk, letterSpacing: 1.3 }}>NIX</Text>
          <Text class="text-lg font-bold" style={{ color: nixStageAccent, letterSpacing: 1.3 }}>.AI</Text>
        </>
      }>
        <Text class="shrink text-lg font-bold" style={{ color: nixStageInk, numberOfLines: 1 }}>{props.name}</Text>
      </If>
    </View>
  );
}
