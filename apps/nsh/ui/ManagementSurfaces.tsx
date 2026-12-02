import { Canvas, effect, lifecycle, reduceMotion, signal, Text, token, View, type JSX } from "nsh";
import { Button } from "nsh/base";
import { ActionIcon, type ActionIconName } from "./HomeIcons";

export const managementIndexWidth = 560;
export const managementTitle = { fontFamily: "sans-serif", fontSize: 22, lineHeight: 28 };
export const managementLabel = { fontFamily: "sans-serif", fontSize: 16, lineHeight: 24, letterSpacing: .15 };
export const managementDescription = { fontFamily: "sans-serif", fontSize: 14, lineHeight: 20, letterSpacing: .25 };
export const managementTab = (selected: boolean) => `min-h-11 px-3 rounded-full border flex-row items-center justify-center gap-1.5 active:opacity-75 focus:border-ring ${
  selected ? "bg-manager-selected border-manager-selected-line" : "bg-manager-glass border-manager-line hover:bg-manager-hover"
}`;

// Circle geometry and timing ported from Morphe's CirclesBackground (GPL-3.0).
// Copyright 2026 Morphe. See docs/morphe-ui-notice.md.
const circles = [
  { x: .20, swayX: .05, periodX: 8000, y: .225, swayY: .025, periodY: 7000, radius: 133, color: "bright", alpha: .05 },
  { x: .85, swayX: .03, periodX: 9000, y: .185, swayY: .035, periodY: 6500, radius: 93, color: "dim", alpha: .035 },
  { x: .715, swayX: .035, periodX: 7500, y: .44, swayY: .04, periodY: 8500, radius: 67, color: "dim", alpha: .04 },
  { x: .815, swayX: .035, periodX: 9500, y: .785, swayY: .035, periodY: 7200, radius: 107, color: "dim", alpha: .035 },
  { x: .24, swayX: .04, periodX: 8200, y: .765, swayY: .035, periodY: 6800, radius: 60, color: "bright", alpha: .04 },
  { x: .525, swayX: .025, periodX: 8800, y: .895, swayY: .025, periodY: 7800, radius: 73, color: "dim", alpha: .04 },
] as const;

export function ManagementBackdrop(props: { active: boolean; background?: string }) {
  const clock = signal(0);

  effect(() => {
    if (!props.active || lifecycle() !== "active" || reduceMotion()) return;
    const since = Date.now();
    const timer = setInterval(() => clock.set(Date.now() - since), 32);
    return () => clearInterval(timer);
  });

  return (
    <Canvas class="absolute inset-0" style={{ pointerEvents: "none" }} draw={(cx, size) => {
      const time = clock();
      cx.clearRect(0, 0, size.width, size.height);
      const wash = cx.createLinearGradient(0, 0, size.width, size.height);
      wash.addColorStop(0, props.background ?? token("manager-bg"));
      wash.addColorStop(.5, props.background ?? token("manager-bg-mid"));
      wash.addColorStop(1, props.background ?? token("manager-bg"));
      cx.fillStyle = wash;
      cx.fillRect(0, 0, size.width, size.height);
      for (const circle of circles) {
        const x = size.width * (circle.x + circle.swayX * Math.sin(time * Math.PI * 2 / circle.periodX));
        const y = size.height * (circle.y + circle.swayY * Math.sin(time * Math.PI * 2 / circle.periodY));
        cx.globalAlpha = circle.alpha;
        cx.fillStyle = token(`manager-circle-${circle.color}`);
        cx.beginPath();
        cx.arc(x, y, circle.radius, 0, Math.PI * 2);
        cx.fill();
      }
      cx.globalAlpha = 1;
    }} />
  );
}

export function ManagementGroup(props: { icon: ActionIconName; title?: string; children: JSX.Element }) {
  return (
    <View class="gap-2.5">
      <If when={Boolean(props.title)}>
        <View class="flex-row items-center gap-2.5 px-4 min-h-8">
          <ActionIcon name={props.icon} size={20} />
          <Text role="header" class="text-foreground font-semibold" style={{ ...managementDescription, lineHeight: 20 }}>{props.title}</Text>
        </View>
      </If>
      <View class="gap-0.5">{props.children}</View>
    </View>
  );
}

export function ManagementRow(props: {
  icon: ActionIconName;
  title: string;
  description?: string;
  first: boolean;
  last: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Button testID={props.testID} accessibilityLabel={props.title} onPress={props.onPress}
      class="min-h-16 w-full flex-row items-center gap-4 bg-manager-glass border border-manager-line px-4 py-2.5 hover:bg-manager-hover active:opacity-75 focus:border-ring"
      style={{
        borderTopLeftRadius: props.first ? 20 : 5,
        borderTopRightRadius: props.first ? 20 : 5,
        borderBottomLeftRadius: props.last ? 20 : 5,
        borderBottomRightRadius: props.last ? 20 : 5,
      }}>
      <ActionIcon name={props.icon} size={22} />
      <View class="flex-1 min-w-0 gap-0.5">
        <Text class="text-foreground font-semibold" style={managementLabel}>{props.title}</Text>
        <If when={Boolean(props.description)}>
          <Text class="text-muted-foreground" style={managementDescription}>{props.description}</Text>
        </If>
      </View>
      <ActionIcon name="move_right" size={18} />
    </Button>
  );
}
