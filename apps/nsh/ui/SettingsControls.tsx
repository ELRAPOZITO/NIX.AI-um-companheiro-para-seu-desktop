import { Text, View, type JSX } from "nsh";
import { Button } from "nsh/base";
import { ActionIcon, type ActionIconName } from "./HomeIcons";
import { managementDescription, managementLabel } from "./ManagementSurfaces";
import type { NixLook } from "../nix-look";

export function SettingsCard(props: {
  icon: ActionIconName;
  title: string;
  description?: string;
  look?: NixLook;
  children: JSX.Element;
}) {
  return (
    <View class="gap-3 rounded-3xl border border-manager-line bg-manager-glass p-4" style={{ backgroundColor: props.look?.colors.surface, borderColor: props.look?.colors.accent }}>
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

export function SettingsChoice(props: {
  label: string;
  description?: string;
  swatch?: string;
  selected: boolean;
  testID: string;
  onPress: () => void;
}) {
  const cell = () => props.description ? "min-h-14 py-2.5 gap-3" : "flex-1 min-w-20 min-h-11 justify-center";

  return (
    <Button
      testID={props.testID}
      selected={props.selected}
      accessibilityLabel={props.description ? `${props.label}. ${props.description}` : props.label}
      onPress={props.onPress}
      class={`flex-row items-center rounded-2xl border px-2.5 focus:border-ring active:opacity-75 ${cell()} ${
        props.selected ? "bg-manager-selected border-manager-selected-line" : "bg-manager-glass border-manager-line hover:border-input"
      }`}
    >
      <If when={Boolean(props.swatch)}>
        <View class="w-2.5 h-2.5 shrink-0 rounded-full mr-1.5" style={{ backgroundColor: props.swatch }} />
      </If>
      <View class={props.description ? "flex-1 min-w-0 gap-1" : "min-w-0"}>
        <Text class={props.selected ? "text-manager-selected-fg text-sm font-semibold" : "text-foreground text-sm font-medium"}>
          {props.label}
        </Text>
        <If when={Boolean(props.description)}>
          <Text class={props.selected ? "text-manager-selected-fg text-xs" : "text-muted-foreground text-xs"}>{props.description}</Text>
        </If>
      </View>
      <If when={Boolean(props.description)}>
        <View class="h-5 w-5 shrink-0 items-center justify-center rounded-full border border-input">
          <If when={props.selected}><View class="h-2.5 w-2.5 rounded-full bg-manager-selected-fg" /></If>
        </View>
      </If>
    </Button>
  );
}
