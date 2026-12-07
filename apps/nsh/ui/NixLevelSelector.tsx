import { signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import {
  formatBackendShort,
  resolveModelForTier,
  TIER_BUDGETS,
  type NixResolvedTier,
} from "../nix-intelligence-router";
import {
  customTierOverrides,
  localAiStatus,
  routerNotice,
  selectedIntelligenceLevel,
} from "../nix-local-ai-state";
import { nixStageAccent, nixStageInk, nixStageMuted, nixStageOutline, nixStagePill } from "./NixStageChrome";

export interface NixLevelSelectorProps {
  readonly busy: boolean;
  readonly onSelectLevel: (level: NixResolvedTier) => void;
  readonly onRollbackPrevious?: () => void;
}

const LEVEL_OPTIONS: ReadonlyArray<{ id: NixResolvedTier; label: string; hint: string }> = [
  { id: "baixa", label: "Baixa", hint: "Rápido · 0.6B" },
  { id: "media", label: "Média", hint: "Equilíbrio · 4B" },
  { id: "alta", label: "Alta", hint: "Avançado · Gemma 4" },
];

function modelShortName(name: string | null | undefined): string {
  if (!name) return "descarregado";
  const clean = name.replace(/\.gguf$/i, "");
  return clean.length > 26 ? `${clean.slice(0, 24)}…` : clean;
}

function activeTierOfSelection(): NixResolvedTier {
  const sel = selectedIntelligenceLevel();
  if (sel === "baixa" || sel === "alta") return sel;
  return "media";
}

/**
 * Seletor discreto e recolhível "Nível do NIX" posicionado à esquerda da interface principal.
 * Lê os sinais reativos do motor local diretamente (sem spread JSX) para garantir atualização em tempo real
 * durante a troca real dos modelos na NPU Hexagon HTP0, preservando integralmente o rosto e as animações.
 */
export function NixLevelSelector(props: NixLevelSelectorProps) {
  const expanded = signal(false);

  const activeTier = () => activeTierOfSelection();
  const status = () => localAiStatus();
  const switching = () => status().switching;
  const hasError = () => Boolean(status().lastError);

  const activePillText = () => {
    const st = status();
    if (st.switching) {
      return `Carregando ${TIER_BUDGETS[activeTier()].labelPt}…`;
    }
    if (st.lastError) {
      return `Nível · Erro`;
    }
    return `Nível · ${TIER_BUDGETS[activeTier()].labelPt}`;
  };

  const indicatorColor = () => {
    const st = status();
    if (st.lastError) return "#ff7b7b";
    if (st.switching) return "#f7c948";
    if (st.resident) return nixStageAccent;
    return nixStageMuted;
  };

  const assignedModelForTier = (tier: NixResolvedTier): string => {
    const resolved = resolveModelForTier(tier, status().availableModels, customTierOverrides());
    return modelShortName(resolved.model);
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
          style={{ backgroundColor: indicatorColor() }}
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
            backgroundColor: "rgba(38, 22, 60, 0.94)",
            borderColor: nixStageOutline,
            width: 232,
            pointerEvents: "auto",
          }}
        >
          <View class="flex-row items-center justify-between">
            <Text class="text-xs font-bold" style={{ color: nixStageInk }}>
              Nível do NIX
            </Text>
            <Text class="text-xs" style={{ color: nixStageMuted }}>
              {switching()
                ? "trocando…"
                : formatBackendShort(status().activeBackendLabel ?? status().activeBackend)}
            </Text>
          </View>

          <View class="gap-1">
            <Each of={LEVEL_OPTIONS} key={(opt) => opt.id}>{(opt) => {
              const isSelected = () => activeTier() === opt().id;
              return (
                <Button
                  testID={`nix-level-option-${opt().id}`}
                  disabled={props.busy || switching()}
                  onPress={() => {
                    props.onSelectLevel(opt().id);
                    expanded.set(false);
                  }}
                  class="min-h-10 px-2.5 py-1.5 rounded-xl border flex-row items-center justify-between active:opacity-75 disabled:opacity-50"
                  style={{
                    backgroundColor: isSelected() ? "rgba(214, 180, 255, 0.22)" : "rgba(255, 255, 255, 0.05)",
                    borderColor: isSelected() ? nixStageAccent : "transparent",
                  }}
                >
                  <View class="flex-1 min-w-0">
                    <Text class="text-xs font-semibold" style={{ color: isSelected() ? nixStageAccent : nixStageInk }}>
                      {opt().label}
                    </Text>
                    <Text class="text-xs" style={{ color: nixStageMuted, numberOfLines: 1 }}>
                      {assignedModelForTier(opt().id)}
                    </Text>
                  </View>
                  <If when={isSelected()}>
                    <Text class="text-xs font-bold pl-1.5" style={{ color: nixStageAccent }}>●</Text>
                  </If>
                </Button>
              );
            }}</Each>
          </View>

          <View class="pt-1.5 border-t gap-0.5" style={{ borderColor: nixStageOutline }}>
            <If when={switching()}>
              <Text testID="nix-level-loading" class="text-xs font-semibold" style={{ color: "#f7c948" }}>
                {`Descarregando anterior e carregando ${modelShortName(status().switchingTarget)}…`}
              </Text>
            </If>
            <Text testID="nix-level-active-model" class="text-xs" style={{ color: nixStageMuted, numberOfLines: 1 }}>
              {`Carregado: ${status().resident ? modelShortName(status().activeModel) : "nenhum"}`}
            </Text>
            <Text class="text-xs" style={{ color: nixStageMuted, numberOfLines: 1 }}>
              {`Backend: ${formatBackendShort(status().activeBackendLabel ?? status().activeBackend)}${status().noHostActive ? " (--no-host)" : ""}${status().resident ? " · ativo" : ""}`}
            </Text>
            <If when={Boolean(routerNotice()) && !hasError()}>
              <Text class="text-xs pt-0.5" style={{ color: nixStageAccent }}>
                {routerNotice()}
              </Text>
            </If>
            <If when={hasError()}>
              <View class="gap-1.5 pt-1">
                <Text testID="nix-level-error" class="text-xs" style={{ color: "#ff9b9b" }}>
                  {status().lastError}
                </Text>
                <If when={Boolean(status().previousModel) && Boolean(props.onRollbackPrevious)}>
                  <Button
                    testID="nix-level-rollback"
                    disabled={switching()}
                    onPress={() => {
                      props.onRollbackPrevious?.();
                      expanded.set(false);
                    }}
                    class="min-h-8 px-2.5 rounded-lg border items-center justify-center active:opacity-75"
                    style={{
                      backgroundColor: "rgba(255, 123, 123, 0.16)",
                      borderColor: "#ff9b9b",
                    }}
                  >
                    <Text class="text-xs font-semibold" style={{ color: "#ffd2d2", numberOfLines: 1 }}>
                      {`Voltar para ${modelShortName(status().previousModel)}`}
                    </Text>
                  </Button>
                </If>
              </View>
            </If>
          </View>
        </View>
      </If>
    </View>
  );
}
