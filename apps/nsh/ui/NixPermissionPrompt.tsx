/**
 * Diálogo discreto de autorização do NIX Permission Manager.
 *
 * Funciona integralmente com o Compact Side Chat aberto OU fechado,
 * sem nunca reabrir automaticamente o painel de conversa.
 */
import { If, Text, View } from "nsh";
import { Button } from "nsh/base";
import type {
  PendingPermissionPrompt,
  PermissionPromptChoice,
} from "../nix-permission-manager";

export function NixPermissionPrompt(props: {
  prompt: PendingPermissionPrompt | null;
  onRespond: (choice: PermissionPromptChoice) => void;
}) {
  return (
    <If when={Boolean(props.prompt)}>
      {() => {
        const p = props.prompt!;
        return (
          <View
            testID="nix-permission-prompt"
            class="absolute inset-0 items-center justify-center px-5"
            style={{
              zIndex: 130,
              backgroundColor: "rgba(8, 10, 18, 0.72)",
              pointerEvents: "auto",
            }}
          >
            <View
              class="w-full max-w-[440px] rounded-2xl border p-4 gap-3"
              style={{
                backgroundColor: "rgba(18, 20, 32, 0.96)",
                borderColor: "rgba(255, 255, 255, 0.14)",
              }}
            >
              <View class="gap-1">
                <Text class="text-xs font-semibold uppercase tracking-wide" style={{ color: "#97D3FF" }}>
                  {p.sensitive ? "Confirmação de operação sensível" : "Solicitação de permissão"}
                </Text>
                <Text class="text-sm font-semibold" style={{ color: "#F5F7FF" }}>
                  {p.headline}
                </Text>
              </View>

              <View
                class="rounded-xl border p-2.5 gap-1"
                style={{
                  backgroundColor: "rgba(255, 255, 255, 0.04)",
                  borderColor: "rgba(255, 255, 255, 0.08)",
                }}
              >
                <Text class="text-xs" style={{ color: "#D6DEEE" }}>
                  {`Ferramenta: ${p.toolName}`}
                </Text>
                <Text class="text-xs" style={{ color: "#D6DEEE" }}>
                  {`Acesso: ${p.accessedInfo}`}
                </Text>
                <Text class="text-xs" style={{ color: "#B8C2D8" }}>
                  {`Motivo: ${p.reason}`}
                </Text>
                <Text class="text-xs" style={{ color: "#9BA7C0" }}>
                  {`Dados externos: ${p.outgoingDataSummary}`}
                </Text>
              </View>

              <View class="gap-2">
                <View class="flex-row gap-2">
                  <Button
                    testID="nix-perm-allow-once"
                    class="flex-1 min-h-10 rounded-xl items-center justify-center px-3"
                    style={{ backgroundColor: "#1D4E73" }}
                    onPress={() => props.onRespond("allow_once")}
                  >
                    <Text class="text-xs font-semibold" style={{ color: "#E0F6FF" }}>
                      Permitir uma vez
                    </Text>
                  </Button>
                  <If when={!p.sensitive}>
                    <Button
                      testID="nix-perm-allow-task"
                      class="flex-1 min-h-10 rounded-xl border items-center justify-center px-3"
                      style={{
                        backgroundColor: "rgba(151, 211, 255, 0.12)",
                        borderColor: "rgba(151, 211, 255, 0.35)",
                      }}
                      onPress={() => props.onRespond("allow_task")}
                    >
                      <Text class="text-xs font-semibold" style={{ color: "#D6EEFF" }}>
                        Durante esta tarefa
                      </Text>
                    </Button>
                  </If>
                </View>

                <View class="flex-row gap-2">
                  <Button
                    testID="nix-perm-deny"
                    class="flex-1 min-h-10 rounded-xl border items-center justify-center px-3"
                    style={{
                      backgroundColor: "rgba(255, 255, 255, 0.05)",
                      borderColor: "rgba(255, 255, 255, 0.14)",
                    }}
                    onPress={() => props.onRespond("deny")}
                  >
                    <Text class="text-xs font-semibold" style={{ color: "#E8ECF6" }}>
                      Negar
                    </Text>
                  </Button>
                  <If when={p.allowPermanentOption}>
                    <Button
                      testID="nix-perm-allow-permanent"
                      class="flex-1 min-h-10 rounded-xl border items-center justify-center px-3"
                      style={{
                        backgroundColor: "rgba(255, 255, 255, 0.04)",
                        borderColor: "rgba(255, 255, 255, 0.14)",
                      }}
                      onPress={() => props.onRespond("allow_permanent")}
                    >
                      <Text class="text-[11px] font-medium" style={{ color: "#B8C4DC" }}>
                        Autorizar categoria
                      </Text>
                    </Button>
                  </If>
                </View>
              </View>
            </View>
          </View>
        );
      }}
    </If>
  );
}
