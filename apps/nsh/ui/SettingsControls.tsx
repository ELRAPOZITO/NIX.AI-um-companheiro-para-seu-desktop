import { Canvas, Text, View, type JSX } from "nsh";
import { Button } from "nsh/base";
import { ActionIcon, type ActionIconName } from "./HomeIcons";
import { managementDescription, managementLabel } from "./ManagementSurfaces";
import { isNixHex, type NixLook } from "../nix-look";

export function settingsPanelTint(color?: string) {
  if (!isNixHex(color)) return undefined;
  const channels = [1, 3, 5].map(index => Number.parseInt(color.slice(index, index + 2), 16));
  return `rgba(${channels.join(", ")}, 0.62)`;
}

export function SettingsBlock(props: { children?: JSX.Element; look?: NixLook }) {
  return (
    <View class="min-w-0 rounded-2xl border border-manager-line bg-manager-glass px-3 py-1"
      style={{ backgroundColor: settingsPanelTint(props.look?.colors.surface) }}>
      {props.children}
    </View>
  );
}

export function SettingsRow(props: {
  title: string; description?: string; note?: string; inline?: boolean; last?: boolean; look?: NixLook; children?: JSX.Element;
}) {
  const copy = (size: number) => ({
    color: props.look?.colors.foreground,
    fontSize: size * (props.look?.scale ?? 100) / 100,
    fontFamily: props.look?.font === "system" ? undefined : props.look?.font,
  });
  return (
    <View class={props.last ? "min-h-14 justify-center gap-1.5 py-2.5" : "min-h-14 justify-center gap-1.5 border-b border-manager-line py-2.5"}>
      <View class={props.inline ? "flex-row items-center gap-3" : "gap-1.5"}>
        <View class={props.inline ? "flex-1 min-w-0 gap-0.5" : "min-w-0 gap-0.5"}>
          <Text class={props.look?.bold ? "text-foreground font-bold" : "text-foreground font-semibold"} style={copy(14)}>{props.title}</Text>
          <If when={props.description}>
            <Text class="text-muted-foreground" style={copy(12)}>{props.description}</Text>
          </If>
        </View>
        <View class={props.inline ? "w-[45%] min-w-0" : "min-w-0"}>{props.children}</View>
      </View>
      <If when={props.note}><Text class="text-muted-foreground" style={copy(12)}>{props.note}</Text></If>
    </View>
  );
}

export function NixSettingsEyes(props: { small?: boolean; color: string; closed?: boolean }) {
  const diameter = () => props.small ? 7 : 21;
  const eyeStyle = () => ({ width: diameter(), height: props.closed ? 3 : diameter(), backgroundColor: props.color });
  return (
    <View class="shrink-0 flex-row items-center justify-center" style={{
      width: props.small ? 43 : 91, height: props.small ? 43 : 58,
      gap: props.small ? 5 : 15, backgroundColor: "#211d2c", borderRadius: props.small ? 15 : 14,
    }}>
      <View class="rounded-full" style={eyeStyle()} />
      <View class="rounded-full" style={eyeStyle()} />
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
  children: JSX.Element;
}) {
  return (
    <View class="gap-2.5 rounded-2xl border border-manager-line bg-manager-glass p-3" style={{ backgroundColor: settingsPanelTint(props.look?.colors.surface) }}>
      <View class="flex-row items-center gap-2.5">
        <ActionIcon name={props.icon} tone="muted" size={18} />
        <View class="flex-1 min-w-0 gap-0.5">
          <Text role="header" class={props.look?.bold ? "text-foreground font-bold" : "text-foreground font-semibold"}
            style={{ ...managementLabel, color: props.look?.colors.foreground,
              fontFamily: props.look?.font === "system" ? managementLabel.fontFamily : props.look?.font ?? managementLabel.fontFamily,
              fontSize: managementLabel.fontSize * (props.look?.scale ?? 100) / 100,
              lineHeight: managementLabel.lineHeight * (props.look?.scale ?? 100) / 100 }}>{props.title}</Text>
          <If when={Boolean(props.description)}>
            <Text class="text-muted-foreground" style={managementDescription}>{props.description}</Text>
          </If>
        </View>
      </View>
      {props.children}
    </View>
  );
}
