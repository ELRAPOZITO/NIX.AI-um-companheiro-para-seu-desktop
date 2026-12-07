import { signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import {
  formatBackendShort,
  type NixIntelligenceLevel,
  type NixResolvedTier,
} from "../nix-intelligence-router";
import { nixStageAccent, nixStageInk, nixStageMuted, nixStageOutline, nixStagePill } from "./NixStageChrome";

export interface NixLevelSelectorProps {
  readonly selectedLevel: NixIntelligenceLevel;
  readonly resolvedTier: NixResolvedTier;
  readonly activeModel: string | null;
  readonly activeBackend: string | null;
  readonly resident: boolean;
  readonly busy: boolean;
  readonly notice: string | null;
  readonly onSelectLevel: (level: NixIntelligenceLevel) => void;
}

const LEVEL_OPTIONS: ReadonlyArray<{ id: NixIntelligenceLevel; label: string; short: string }> = [
  { id: "baixa", label: "Baixa", short: "Baixa" },
  { id: "media", label: "Média", short: "Média" },
  { id: "alta", label: "Alta", short: "Alta" },
  { id: "automatica", label: "Automática", short: "Auto" },
];

function tierShortLabel(tier: NixResolvedTier): string {
  if (tier === "baixa") return "Baixa";
  if (tier === "alta") return "Alta";
  return "Média";
}

function modelShortName(name: string | null): string {
  if (!name) return "aguardando GGUF";
  const clean = name.replace(/\.gguf$/i, "");
  return clean.length > 24 ? `${clean.slice(0, 22)}…` : clean;
}

/**
 * Seletor discreto e recolhível "Nível do NIX" posicionado à esquerda da interface principal.
 * Preserva integralmente o rosto, as animações e a linguagem visual do estágio.
 */
export function NixLevelSelector(props: NixLevelSelectorProps) {
  const expanded = signal(false);

  const activePillText = () => {
    if (props.selectedLevel === "automatica") {
      return `Nível · Auto (${tierShortLabel(props.resolvedTier)})`;
    }
    const found = LEVEL_OPTIONS.find((o) => o.id === props.selectedLevel);
    return `Nível · ${found ? found.label : "Média"}`;
  };

  return (
    <View testID="nix-level-selector" class="items-start gap-1.5" style={{ pointerEvents: "box-none" }}>
      <Button
        testID="nix-level-selector-toggle"
        accessibilityLabel="Nível do NIX"
        onPress={() => expanded.set(!expanded())}
        class="min-h-9 px-3 rounded-full border flex-row items-center gap-2 active:opacity-75 focus:border-ring"
        style={{ ...nixStagePill, pointerEvents: "auto" }}
      >
        <View
          class="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: props.resident ? nixStageAccent : nixStageMuted }}
        />
        <Text class="text-xs font-semibold" style={{ color: nixStageInk, numberOfLines: 1 }}>
          {activePillText()}
        </Text>
        <Text class="text-xs" style={{ color: nixStageMuted }}>
          {expanded() ? "▴" : "▾"}
        </Text>
      </Button>

      <If when={expanded()}>
        <View
          testID="nix-level-selector-panel"
          class="rounded-2xl border p-2.5 gap-2"
          style={{
            backgroundColor: "rgba(38, 22, 60, 0.92)",
            borderColor: nixStageOutline,
            width: 214,
            pointerEvents: "auto",
          }}
        >
          <View class="flex-row items-center justify-between">
            <Text class="text-xs font-bold" style={{ color: nixStageInk }}>
              Nível do NIX
            </Text>
            <Text class="text-xs" style={{ color: nixStageMuted }}>
              {formatBackendShort(props.activeBackend)}
            </Text>
          </View>

          <View class="gap-1">
            <Each of={LEVEL_OPTIONS} key={(opt) => opt.id}>{(opt) => {
              const isSelected = () => props.selectedLevel === opt().id;
              return (
                <Button
                  testID={`nix-level-option-${opt().id}`}
                  disabled={props.busy}
                  onPress={() => {
                    props.onSelectLevel(opt().id);
                    expanded.set(false);
                  }}
                  class="min-h-9 px-2.5 rounded-xl border flex-row items-center justify-between active:opacity-75 disabled:opacity-50"
                  style={{
                    backgroundColor: isSelected() ? "rgba(214, 180, 255, 0.22)" : "rgba(255, 255, 255, 0.04)",
                    borderColor: isSelected() ? nixStageAccent : "transparent",
                  }}
                >
                  <Text class="text-xs font-semibold" style={{ color: isSelected() ? nixStageAccent : nixStageInk }}>
                    {opt().label}
                  </Text>
                  <If when={isSelected()}>
                    <Text class="text-xs font-bold" style={{ color: nixStageAccent }}>●</Text>
                  </If>
                </Button>
              );
            }}</Each>
          </View>

          <View class="pt-1 border-t" style={{ borderColor: nixStageOutline }}>
            <Text testID="nix-level-active-model" class="text-xs" style={{ color: nixStageMuted, numberOfLines: 1 }}>
              {`Modelo: ${modelShortName(props.activeModel)}`}
            </Text>
            <Text class="text-xs" style={{ color: nixStageMuted, numberOfLines: 1 }}>
              {`Backend: ${formatBackendShort(props.activeBackend)}${props.resident ? " · residente" : ""}`}
            </Text>
            <If when={Boolean(props.notice)}>
              <Text class="text-xs pt-0.5" style={{ color: nixStageAccent }}>
                {props.notice}
              </Text>
            </If>
          </View>
        </View>
      </If>
    </View>
  );
}
