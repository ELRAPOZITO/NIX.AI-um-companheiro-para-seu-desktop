import { Text, View } from "nsh";
import { Button } from "nsh/base";
import { ActionIcon, type ActionIconName } from "./HomeIcons";

export const managementIndexWidth = 560;
export const managementLabel = { fontFamily: "sans-serif", fontSize: 16, lineHeight: 24, letterSpacing: .15 };
export const managementDescription = { fontFamily: "sans-serif", fontSize: 14, lineHeight: 20, letterSpacing: .25 };
export const managementTab = (selected: boolean) => `min-h-11 px-3 rounded-full border flex-row items-center justify-center gap-1.5 active:opacity-75 focus:border-ring ${
  selected ? "bg-manager-selected border-manager-selected-line" : "bg-manager-glass border-manager-line hover:bg-manager-hover"
}`;

export function ManagementRow(props: {
  icon: ActionIconName;
  title: string;
  description?: string;
  last: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Button testID={props.testID} accessibilityLabel={props.title} onPress={props.onPress}
      class={`min-h-14 w-full flex-row items-center gap-3 px-1 py-2.5 active:opacity-75 focus:border-ring ${props.last ? "" : "border-b border-manager-line"}`}>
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
