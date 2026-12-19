import { Canvas, Text, View, type JSX } from "nsh";
import { Button } from "nsh/base";
import { ActionIcon, type ActionIconName } from "./HomeIcons";
import { managementDescription, managementLabel } from "./ManagementSurfaces";
import { duoThemeContext } from "./duo-theme";
import { isNixHex, type NixLook } from "../nix-look";
import {
  computeProportionalFaceMetrics,
  resolveUnifiedFacePalette,
} from "../nix-unified-face-identity";

export function settingsPanelTint(color?: string) {
  if (!isNixHex(color)) return undefined;
  const channels = [1, 3, 5].map(index => Number.parseInt(color.slice(index, index + 2), 16));
  return `rgba(${channels.join(", ")}, 0.62)`;
}

export function SettingsBlock(props: { children?: JSX.Element; look?: NixLook }) {
  const duo = () => duoThemeContext();
  return (
    <View
      class={duo() ? "min-w-0 rounded-[22px] border px-4 py-1.5" : "min-w-0 rounded-2xl border border-manager-line bg-manager-glass px-3 py-1"}
      style={duo()
        ? { backgroundColor: duo()!.surface, borderColor: duo()!.border }
        : { backgroundColor: settingsPanelTint(props.look?.colors.surface) }}
    >
      {props.children}
    </View>
  );
}

export function SettingsRow(props: {
  title: string; description?: string; note?: string; inline?: boolean; last?: boolean; look?: NixLook; children?: JSX.Element;
}) {
  const duo = () => duoThemeContext();
  const copy = (size: number, muted = false) => ({
    color: duo() ? (muted ? duo()?.muted : duo()?.text) : props.look?.colors.foreground,
    fontSize: size * (props.look?.scale ?? 100) / 100,
    fontFamily: props.look?.font === "system" ? undefined : props.look?.font,
  });
  return (
    <View
      class={props.last ? "min-h-14 justify-center gap-1.5 py-2.5" : "min-h-14 justify-center gap-1.5 border-b border-manager-line py-2.5"}
      style={duo() && !props.last ? { borderColor: duo()?.border } : undefined}
    >
      <View class={props.inline ? "flex-row items-center gap-3" : "gap-1.5"}>
        <View class={props.inline ? "flex-1 min-w-0 gap-0.5" : "min-w-0 gap-0.5"}>
          <Text class={props.look?.bold ? "text-foreground font-bold" : "text-foreground font-semibold"} style={copy(14)}>{props.title}</Text>
          <If when={props.description}>
            <Text class="text-muted-foreground" style={copy(12, true)}>{props.description}</Text>
          </If>
        </View>
        <View class={props.inline ? "w-[45%] min-w-0" : "min-w-0"}>{props.children}</View>
      </View>
      <If when={props.note}><Text class="text-muted-foreground" style={copy(12, true)}>{props.note}</Text></If>
    </View>
  );
}

export function NixSettingsEyes(props: { small?: boolean; color: string; closed?: boolean }) {
  const boxW = () => (props.small ? 43 : 96);
  const boxH = () => (props.small ? 43 : 62);
  const metrics = () =>
    computeProportionalFaceMetrics(boxW(), boxH(), {
      includeMouth: !props.small,
      paddingRatio: props.small ? 0.62 : 0.72,
    });
  const palette = () => resolveUnifiedFacePalette(undefined, isNixHex(props.color) ? props.color : undefined);
  return (
    <View
      testID="nix-unified-mini-face"
      class="shrink-0 overflow-hidden"
      style={{
        width: boxW(),
        height: boxH(),
        backgroundColor: "#211d2c",
        borderRadius: props.small ? 15 : 14,
      }}
    >
      <Canvas
        style={{ width: boxW(), height: boxH() }}
        draw={(cx, size) => {
          const { width, height } = size;
          cx.clearRect(0, 0, width, height);
          if (width < 4 || height < 4) return;
          const m = metrics();
          const pal = palette();
          const showMouth = !props.small;
          const cxMid = width * 0.5;
          const eyeCy = showMouth ? height * 0.41 : height * 0.5;
          const halfDist = m.eyeCenterDistance * 0.5;
          const eyeW = m.eyeWidth;
          const eyeH = props.closed ? Math.max(2.2, eyeW * 0.18) : m.eyeHeight;
          const eyeR = Math.min(m.eyeRadius, eyeW * 0.5, eyeH * 0.5);

          const drawRounded = (x: number, y: number, w: number, h: number, r: number) => {
            const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
            cx.beginPath();
            cx.moveTo(x + rad, y);
            cx.lineTo(x + w - rad, y);
            cx.quadraticCurveTo(x + w, y, x + w, y + rad);
            cx.lineTo(x + w, y + h - rad);
            cx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
            cx.lineTo(x + rad, y + h);
            cx.quadraticCurveTo(x, y + h, x, y + h - rad);
            cx.lineTo(x, y + rad);
            cx.quadraticCurveTo(x, y, x + rad, y);
            cx.closePath();
          };

          const makeGrad = (yTop: number, yBot: number) => {
            const g = cx.createLinearGradient(0, yTop, 0, Math.max(yTop + 1, yBot));
            g.addColorStop(0, pal.gradStart);
            g.addColorStop(1, pal.gradEnd);
            return g;
          };

          for (const ex of [cxMid - halfDist, cxMid + halfDist]) {
            drawRounded(ex - eyeW * 0.5, eyeCy - eyeH * 0.5, eyeW, eyeH, eyeR);
            cx.fillStyle = makeGrad(eyeCy - eyeH * 0.5, eyeCy + eyeH * 0.5);
            cx.fill();
          }

          if (showMouth) {
            const mouthY = eyeCy + m.eyeHeight * 0.5 + m.mouthOffsetBelowEyes;
            const mw = m.mouthWidth;
            const mh = Math.max(2.0, m.mouthHeight);
            drawRounded(cxMid - mw * 0.5, mouthY - mh * 0.5, mw, mh, mh * 0.5);
            cx.fillStyle = makeGrad(mouthY - mh * 0.5, mouthY + mh * 0.5);
            cx.fill();
          }
        }}
      />
    </View>
  );
}

export function SettingsCompanionCard(props: {
  color: string; title: string; detail: string; label: string; sideBySide: boolean; onPress: () => void;
  look: NixLook; testID?: string; closed?: boolean;
}) {
  return (
    <View class="relative min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-2xl border border-manager-line bg-manager-device p-3"
      style={{ width: props.sideBySide ? "29%" : "100%", minWidth: props.sideBySide ? 144 : 0 }}>
      <Canvas class="absolute inset-0" style={{ pointerEvents: "none" }} draw={(cx, { width, height }) => {
        const gradient = cx.createRadialGradient(width * .55, height * .21, 0, width * .55, height * .21, Math.max(1, width * .76));
        gradient.addColorStop(0, "rgba(204,170,255,0.24)");
        gradient.addColorStop(1, "rgba(204,170,255,0)");
        cx.fillStyle = gradient;
        cx.fillRect(0, 0, width, height);
      }} />
      <NixSettingsEyes color={props.color} closed={props.closed} />
      <Text class={props.look.bold ? "text-center font-bold text-foreground" : "text-center font-semibold text-foreground"} style={{
        color: props.look.colors.foreground, fontSize: 15 * props.look.scale / 100,
        fontFamily: props.look.font === "system" ? undefined : props.look.font,
      }}>{props.title}</Text>
      <Text class="text-center text-xs text-muted-foreground" style={{ color: props.look.colors.foreground }}>{props.detail}</Text>
      <Button testID={props.testID} onPress={props.onPress}
        class="min-h-11 max-w-full items-center justify-center rounded-xl border border-manager-line bg-manager-selected px-2 active:opacity-75 focus:border-ring">
        <Text class="text-center text-xs font-semibold text-manager-selected-fg" style={{ color: props.look.colors.accent }}>{props.label}</Text>
      </Button>
    </View>
  );
}

export function SettingsCard(props: {
  icon: ActionIconName;
  title: string;
  description?: string;
  look?: NixLook;
  badge?: string;
  badgeTone?: "neutral" | "ok" | "warn";
  children: JSX.Element;
}) {
  const duo = () => duoThemeContext();
  const badgeStyle = () => {
    const p = duo();
    if (!p) return undefined;
    if (props.badgeTone === "ok") {
      return { backgroundColor: p.okBg, borderColor: p.okBorder, color: p.okText };
    }
    if (props.badgeTone === "warn") {
      return { backgroundColor: p.warnBg, borderColor: p.warnBorder, color: p.warnText };
    }
    return { backgroundColor: p.surfaceInset, borderColor: p.border, color: p.muted };
  };
  if (duo()) {
    return (
      <View class="min-w-0 gap-2.5 pt-2">
        <View class="flex-row items-center gap-2 px-1">
          <ActionIcon name={props.icon} size={15} color={duo()!.accent}/>
          <Text role="header" class="flex-1 min-w-0 text-xs font-bold"
            style={{color:duo()!.muted}}>{props.title.toLocaleUpperCase()}</Text>
          <If when={props.badge}>
            <View class="rounded-full px-2 py-1 border" style={{backgroundColor:badgeStyle()?.backgroundColor,borderColor:badgeStyle()?.borderColor}}>
              <Text class="text-xs font-semibold" style={{color:badgeStyle()?.color}}>{props.badge}</Text>
            </View>
          </If>
        </View>
        <If when={props.description}>
          <Text class="text-sm px-1" style={{color:duo()!.muted}}>{props.description}</Text>
        </If>
        {props.children}
      </View>
    );
  }
  return (
    <View
      class={duo() ? "gap-3 rounded-[22px] border p-4" : "gap-2.5 rounded-2xl border border-manager-line bg-manager-glass p-3"}
      style={duo()
        ? { backgroundColor: duo()!.surface, borderColor: duo()!.border }
        : { backgroundColor: settingsPanelTint(props.look?.colors.surface) }}
    >
      <View class="flex-row items-center gap-3">
        <If when={duo()} else={<ActionIcon name={props.icon} tone="muted" size={18} />}>
          {(p) => (
            <View
              class="w-11 h-11 rounded-[14px] border items-center justify-center shrink-0"
              style={{
                backgroundColor: p().tileBg,
                borderColor: p().tileBorder,
              }}
            >
              <ActionIcon name={props.icon} size={20} color={p().accent} />
            </View>
          )}
        </If>
        <View class="flex-1 min-w-0 gap-1">
          <View class={duo() ? "min-w-0 gap-1" : "flex-row flex-wrap items-center gap-2"}>
            <Text role="header" class={props.look?.bold || duo() ? "text-foreground font-bold" : "text-foreground font-semibold"}
              style={{ ...managementLabel, ...(duo() ? { width:"100%" as const } : {}), color: duo() ? duo()!.text : props.look?.colors.foreground,
                fontFamily: props.look?.font === "system" ? managementLabel.fontFamily : props.look?.font ?? managementLabel.fontFamily,
                fontSize: (duo() ? 17 : managementLabel.fontSize) * (props.look?.scale ?? 100) / 100,
                lineHeight: (duo() ? 22 : managementLabel.lineHeight) * (props.look?.scale ?? 100) / 100 }}>{props.title}</Text>
            <If when={Boolean(props.badge)}>
              <View
                class="px-2.5 py-0.5 rounded-full border"
                style={badgeStyle() ? {
                  backgroundColor: badgeStyle()!.backgroundColor,
                  borderColor: badgeStyle()!.borderColor,
                } : undefined}
              >
                <Text
                  class="text-[11px] font-semibold"
                  style={badgeStyle() ? { color: badgeStyle()!.color } : undefined}
                >
                  {props.badge}
                </Text>
              </View>
            </If>
          </View>
          <If when={Boolean(props.description)}>
            <Text class="text-muted-foreground" style={{ ...managementDescription, color: duo() ? duo()!.muted : undefined }}>{props.description}</Text>
          </If>
        </View>
      </View>
      {props.children}
    </View>
  );
}
