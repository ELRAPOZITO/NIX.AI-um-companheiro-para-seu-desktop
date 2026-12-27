import { localized } from "../i18n";
import { Canvas, createMotion, effect, reduceMotion, Text, View, type JSX } from "nsh";
import { Button } from "nsh/base";
import { ActionIcon, type ActionIconName } from "./HomeIcons";
import { managementDescription, managementLabel } from "./ManagementSurfaces";
import { duoThemeContext } from "./duo-theme";
import {
  NIX_METRICS,
  connectedCardRadius,
  connectedPillRadius,
  type ConnectedSegmentPosition,
} from "../nix-theme-tokens";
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

/** Títulos ficam fora do grupo e alinham com o início do conteúdo. */
export function SettingsSectionHeader(props: {
  title: string;
  icon?: ActionIconName;
  trailing?: JSX.Element;
}) {
  const duo = () => duoThemeContext();
  return (
    <View class="flex-row items-center gap-3" style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 }}>
      <If when={props.icon}>{icon =>
        <View class="w-6 items-center"><ActionIcon name={icon()} size={20} color={duo()?.accent} /></View>
      }</If>
      <Text role="header" class="flex-1 min-w-0"
        style={{ fontSize: 14, lineHeight: 20, fontWeight: "600", color: duo()?.muted ?? "#bab2d2" }}>
        {props.title}
      </Text>
      {props.trailing}
    </View>
  );
}

export function DisclosureArrow(props: { expanded: boolean }) {
  const arrow = createMotion();
  let last = props.expanded;
  effect(() => {
    const next = props.expanded;
    if (last === next) return;
    last = next;
    if (reduceMotion()) { arrow.reset(); return; }
    void arrow.play({ keyframes: { rotate: [next ? -180 : 180, 0] }, duration: 230, easing: "easeOut" });
  });
  return (
    <View style={arrow.style}>
      <Canvas style={{ width: 22, height: 22, pointerEvents: "none" }} draw={(cx, size) => {
        cx.clearRect(0, 0, size.width, size.height);
        cx.strokeStyle = duoThemeContext()?.accent ?? "#cabaff";
        cx.lineWidth = 2;
        cx.lineCap = "round";
        cx.lineJoin = "round";
        cx.beginPath();
        cx.moveTo(5, props.expanded ? 14 : 8);
        cx.lineTo(11, props.expanded ? 8 : 14);
        cx.lineTo(17, props.expanded ? 14 : 8);
        cx.stroke();
      }} />
    </View>
  );
}

export function SettingsReveal(props: { children?: JSX.Element }) {
  const motion = createMotion();
  if (!reduceMotion()) void motion.play({
    keyframes: { translateY: [-12, 0], opacity: [0.25, 1] },
    easing: [0.2, 0, 0, 1], duration: 270,
  });
  return <View style={{ ...motion.style, gap: 2 }}>{props.children}</View>;
}

/** Uma superfície por ação. O grupo controla somente os cantos e o intervalo. */
export function ConnectedCard(props: {
  position?: ConnectedSegmentPosition;
  icon?: ActionIconName;
  onPress?: () => void;
  testID?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  selected?: boolean;
  danger?: boolean;
  children?: JSX.Element;
}) {
  const duo = () => duoThemeContext();
  const radii = () => connectedCardRadius(props.position ?? "single");
  const cardStyle = () => ({
    minHeight: 60,
    justifyContent: "center" as const,
    backgroundColor: (props.selected ? duo()?.accentSoft : duo()?.surface) ?? "rgba(28, 22, 46, 0.86)",
    borderTopLeftRadius: radii().topLeft,
    borderTopRightRadius: radii().topRight,
    borderBottomLeftRadius: radii().bottomLeft,
    borderBottomRightRadius: radii().bottomRight,
    paddingHorizontal: NIX_METRICS.spaceLg,
    paddingVertical: NIX_METRICS.spaceLg,
  });

  const inner = () => (
    <View class="flex-row items-center gap-3 min-w-0">
      <If when={props.icon}>
        {(ic) => (
          <View class="w-6 h-6 items-center justify-center shrink-0">
            <ActionIcon name={ic()} size={NIX_METRICS.iconSize} color={props.danger ? "#ffadbc" : duo()?.accent ?? "#cabaff"} />
          </View>
        )}
      </If>
      <View class="flex-1 min-w-0">{props.children}</View>
    </View>
  );

  if (props.onPress) {
    return (
      <Button
        testID={props.testID}
        onPress={props.onPress}
        accessibilityLabel={props.accessibilityLabel}
        disabled={props.disabled}
        selected={props.selected}
        class="w-full min-w-0 active:scale-[0.98] active:opacity-85 disabled:opacity-40 transition-transform duration-150 motion-reduce:transition-none"
        activeStyle={{ backgroundColor: duo()?.surfaceStrong }}
        focusVisibleStyle={{ borderColor: duo()?.accent, borderWidth: 2 }}
        style={cardStyle()}
      >
        {inner()}
      </Button>
    );
  }
  return (
    <View testID={props.testID} class="w-full min-w-0" style={cardStyle()}>
      {inner()}
    </View>
  );
}

/** Navegação, ação ou escolha exclusiva, com a mesma coluna de texto. */
export function NavigationRowCard(props: {
  position?: ConnectedSegmentPosition;
  icon: ActionIconName;
  title: string;
  subtitle?: string;
  trailing?: string;
  expanded?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  selected?: boolean;
  danger?: boolean;
  onPress: () => void;
}) {
  const duo = () => duoThemeContext();
  const ink = () => props.danger ? "#ffadbc" : duo()?.accent ?? "#cabaff";
  return (
    <ConnectedCard position={props.position} icon={props.icon} testID={props.testID}
      disabled={props.disabled} selected={props.selected} danger={props.danger}
      accessibilityLabel={[
        props.accessibilityLabel ?? [props.title, props.subtitle].filter(Boolean).join(", "),
        props.expanded === undefined ? "" : props.expanded
          ? localized("已展开", "Expanded", "Expandido") : localized("已收起", "Collapsed", "Recolhido"),
      ].filter(Boolean).join(", ")}
      onPress={() => props.onPress()}>
      <View class="flex-row items-center gap-3">
        <View class="flex-1 min-w-0 gap-0.5">
          <Text class="font-medium" style={{ ...managementLabel, color: props.danger || props.selected ? ink() : duo()?.text ?? "#f6f3ff" }}>
            {props.title}
          </Text>
          <If when={props.subtitle}>
            <Text style={{ ...managementDescription, color: duo()?.muted ?? "#bab2d2" }}>{props.subtitle}</Text>
          </If>
        </View>
        <If when={props.selected !== undefined} else={
          <If when={props.expanded !== undefined} else={
            <Text class="text-center" style={{ color: ink(), minWidth: 24, fontSize: 22 }}>{props.trailing ?? "›"}</Text>
          }>
            <DisclosureArrow expanded={Boolean(props.expanded)} />
          </If>
        }>
          <View class="rounded-full border-2 items-center justify-center w-5 h-5" style={{borderColor:props.selected ? ink() : duo()?.muted}}>
            <If when={props.selected}><View class="rounded-full w-2.5 h-2.5" style={{backgroundColor:ink()}} /></If>
          </View>
        </If>
      </View>
    </ConnectedCard>
  );
}

/**
 * Padrão C (Seletor exclusivo): bloco simétrico de largura total com 2 ou 3 opções lado a lado,
 * texto centralizado em 1 linha sem truncar.
 */
export function ConnectedSegmentPills(props: {
  options: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly accessibilityLabel?: string;
    readonly disabled?: boolean;
    readonly active: boolean;
    readonly testID?: string;
    readonly onPress: () => void;
  }>;
  accentOverride?: string;
  accentTextOverride?: string;
}) {
  const duo = () => duoThemeContext();
  return (
    <View class="flex-row w-full" style={{ gap: 2 }}>
      <Each of={props.options} key={(o) => o.id}>
        {(opt, idx) => {
          const r = () => connectedPillRadius(idx(), props.options.length, opt().active);
          const activeBg = () => props.accentOverride ?? duo()?.accent ?? "#cabaff";
          const activeInk = () => props.accentTextOverride ?? duo()?.accentText ?? "#1d1236";
          return (
            <Button
              testID={opt().testID}
              selected={opt().active}
              accessibilityLabel={opt().accessibilityLabel ?? opt().label}
              onPress={opt().onPress}
              disabled={opt().disabled}
              class="flex-1 min-h-12 items-center justify-center px-1 active:opacity-80 disabled:opacity-40 active:scale-95 transition-all duration-200 motion-reduce:transition-none"
              style={{
                backgroundColor: opt().active
                  ? activeBg()
                  : (duo()?.surfaceInset ?? "rgba(11, 9, 19, 0.78)"),
                borderTopLeftRadius: r().topLeft,
                borderTopRightRadius: r().topRight,
                borderBottomLeftRadius: r().bottomLeft,
                borderBottomRightRadius: r().bottomRight,
              }}
            >
              <Text
                class={
                  props.options.length >= 4
                    ? "text-xs font-semibold text-center"
                    : "text-sm font-semibold text-center"
                }
                style={{
                  color: opt().active ? activeInk() : (duo()?.text ?? "#f6f3ff"),
                  numberOfLines: 2,
                }}
              >
                {opt().label}
              </Text>
            </Button>
          );
        }}
      </Each>
    </View>
  );
}

export function SettingsBlock(props: { children?: JSX.Element; look?: NixLook }) {
  const duo = () => duoThemeContext();
  return (
    <View
      class={duo() ? "min-w-0 rounded-[20px] px-4 py-1.5" : "min-w-0 rounded-2xl border border-manager-line bg-manager-glass px-3 py-1"}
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
          <Text class={props.look?.bold ? "text-foreground font-bold" : "text-foreground font-semibold"} style={copy(duo() ? 16 : 14)}>{props.title}</Text>
          <If when={props.description}>
            <Text class="text-muted-foreground" style={copy(duo() ? 14 : 12, true)}>{props.description}</Text>
          </If>
        </View>
        <View class={props.inline ? "w-[45%] min-w-0" : "min-w-0"}>{props.children}</View>
      </View>
      <If when={props.note}><Text class="text-muted-foreground" style={copy(duo() ? 14 : 12, true)}>{props.note}</Text></If>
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
  return (
    <If when={Boolean(duo())} else={
      <View
        class="gap-2.5 rounded-2xl border border-manager-line bg-manager-glass p-3"
        style={{ backgroundColor: settingsPanelTint(props.look?.colors.surface) }}
      >
        <View class="flex-row items-center gap-3">
          <ActionIcon name={props.icon} tone="muted" size={18} />
          <View class="flex-1 min-w-0 gap-1">
            <View class="flex-row flex-wrap items-center gap-2">
              <Text role="header" class={props.look?.bold ? "text-foreground font-bold" : "text-foreground font-semibold"}
                style={{ ...managementLabel, color: props.look?.colors.foreground,
                  fontFamily: props.look?.font === "system" ? managementLabel.fontFamily : props.look?.font ?? managementLabel.fontFamily,
                  fontSize: managementLabel.fontSize * (props.look?.scale ?? 100) / 100,
                  lineHeight: managementLabel.lineHeight * (props.look?.scale ?? 100) / 100 }}>{props.title}</Text>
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
              <Text class="text-muted-foreground" style={managementDescription}>{props.description}</Text>
            </If>
          </View>
        </View>
        {props.children}
      </View>
    }>
      <View class="min-w-0">
        <SettingsSectionHeader title={props.title} icon={props.icon} trailing={
          <If when={props.badge}>
            <View class="rounded-full px-2 py-0.5" style={{ backgroundColor: badgeStyle()?.backgroundColor }}>
              <Text class="text-xs font-semibold" style={{ color: badgeStyle()?.color }}>{props.badge}</Text>
            </View>
          </If>
        } />
        <View class="gap-3 min-w-0">
          {props.children}
          <If when={props.description}>
            <Text class="px-4" style={{ ...managementDescription, color: duo()?.muted }}>{props.description}</Text>
          </If>
        </View>
      </View>
    </If>
  );
}
