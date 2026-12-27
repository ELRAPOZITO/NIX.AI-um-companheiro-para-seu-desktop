/**
 * Configurações -> Inteligência Artificial:
 * 1. Permissões de acesso (NIX Permission Manager)
 * 2. Motor de pesquisa na internet (NIX Internet Engine — independente do provedor de IA)
 * 3. Atividades do NIX (registro transparente, higienizado e limpável)
 */
import { signal, Text, View } from "nsh";
import { Input } from "nsh/base";
import {
  formatPermissionGrantLabel,
  formatProcessingModeLabel,
} from "../nix-activity-log";
import {
  cancelActiveAgentTask,
  clearNixActivityHistory,
  nixActivityEntries,
  nixAgentTaskActive,
  nixInternetConfig,
  nixInternetEngine,
  nixOperationalMode,
  nixPermissionPolicy,
  revokeAllUserPermissions,
  saveSearchProviderApiKey,
  setUserDeviceSubcategory,
  setUserPermissionLevel,
  updateInternetSearchConfig,
} from "../nix-agent-runtime";
import {
  INTERNET_SEARCH_PROVIDERS,
  type InternetSearchProviderId,
} from "../nix-internet-engine";
import { permissionCategoryLabel } from "../nix-permission-manager";
import { ActionButton } from "./Controls";
import { NixPermissionsSettings } from "./NixPermissionsSettings";
import { NixPersonalitySettings } from "./NixPersonalitySettings";
import { SettingsCard } from "./SettingsControls";

function formatShortTime(ts: number): string {
  try {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  } catch {
    return "--:--:--";
  }
}

export function NixAgentSettingsView(props: {
  onlineModelActive?: boolean;
  onSelectLocalModel?: () => void;
}) {
  const apiKeyDraft = signal("");
  const keyNotice = signal("");
  const connNotice = signal("");
  const connBusy = signal(false);
  const activeTab = signal<"permissions" | "personality" | "search" | "activity">("permissions");

  const runConnTest = async () => {
    if (connBusy()) return;
    connBusy.set(true);
    connNotice.set("Testando conexão…");
    try {
      const res = await nixInternetEngine.testConnection();
      connNotice.set(res.message);
    } finally {
      connBusy.set(false);
    }
  };

  const currentProviderInfo = () =>
    INTERNET_SEARCH_PROVIDERS.find((p) => p.id === nixInternetConfig().provider) ??
    INTERNET_SEARCH_PROVIDERS[0];

  const handleSaveKey = async () => {
    const prov = nixInternetConfig().provider;
    await saveSearchProviderApiKey(prov, apiKeyDraft());
    apiKeyDraft.set("");
    keyNotice.set("Credencial salva com segurança (nunca registrada em logs).");
  };

  return (
    <View class="gap-3">
      <View class="gap-0.5">
        <ActionButton
          position="top" menuIcon="shield" radio={true} testID="nix-agent-tab-permissions"
          compact={true}
          kind={activeTab() === "permissions" ? "primary" : "quiet"}
          label="Permissões de acesso"
          onPress={() => activeTab.set("permissions")}
        />
        <ActionButton
          position="middle" menuIcon="person" radio={true} testID="nix-agent-tab-personality"
          compact={true}
          kind={activeTab() === "personality" ? "primary" : "quiet"}
          label="Personalidade"
          onPress={() => activeTab.set("personality")}
        />
        <ActionButton
          position="middle" menuIcon="search" radio={true} testID="nix-agent-tab-search"
          compact={true}
          kind={activeTab() === "search" ? "primary" : "quiet"}
          label="Pesquisa na internet"
          onPress={() => activeTab.set("search")}
        />
        <ActionButton
          position="bottom" menuIcon="clock" radio={true} testID="nix-agent-tab-activity"
          compact={true}
          kind={activeTab() === "activity" ? "primary" : "quiet"}
          label={`Atividades (${nixActivityEntries().length})`}
          onPress={() => activeTab.set("activity")}
        />
      </View>

      <Text class="text-sm text-muted-foreground">
        {`Modo atual · ${formatProcessingModeLabel(nixOperationalMode())}`}
      </Text>

      <If when={activeTab() === "permissions"}>
        <NixPermissionsSettings
          policy={nixPermissionPolicy()}
          onlineModelActive={props.onlineModelActive}
          onSelectLocalModel={props.onSelectLocalModel}
          onChangeLevel={(cat, lvl) => setUserPermissionLevel(cat, lvl)}
          onToggleDeviceSubcategory={(sub, en) => setUserDeviceSubcategory(sub, en)}
          onRevokeAll={revokeAllUserPermissions}
          onCancelActiveTasks={cancelActiveAgentTask}
          hasActiveTasks={nixAgentTaskActive()}
        />
      </If>

      <If when={activeTab() === "personality"}>
        <NixPersonalitySettings />
      </If>

      <If when={activeTab() === "search"}>
        <SettingsCard
          icon="cloud"
          title="Pesquisa na internet"
          description="Independente do modelo de IA: permite pesquisar na internet mantendo o raciocínio nos modelos locais (Qwen3 / Gemma 4) sem cobranças automáticas."
        >
          <View class="gap-3">
            <View class="flex-row flex-wrap gap-1.5">
              <Each of={INTERNET_SEARCH_PROVIDERS} key={(p) => p.id}>{(prov) => (
                <ActionButton
                  compact={true}
                  kind={nixInternetConfig().provider === prov().id ? "primary" : "quiet"}
                  label={prov().name}
                  onPress={() => {
                    keyNotice.set("");
                    updateInternetSearchConfig({ provider: prov().id as InternetSearchProviderId });
                  }}
                />
              )}</Each>
            </View>

            <View class="rounded-[20px] bg-muted p-4 gap-1">
              <Text class="text-xs font-semibold text-foreground">{currentProviderInfo().name}</Text>
              <Text class="text-sm text-muted-foreground">{`Custo: ${currentProviderInfo().costSummary}`}</Text>
              <Text class="text-sm text-muted-foreground">{`Limites: ${currentProviderInfo().limitsSummary}`}</Text>
              <Text class="text-sm text-muted-foreground">{`Endpoint: ${currentProviderInfo().endpoint}`}</Text>
              <Text class="text-sm text-muted-foreground">{`Licença/Termos: ${currentProviderInfo().licenseOrTerms}`}</Text>
              <Text class="text-sm text-muted-foreground">
                Ferramentas especializadas gratuitas sem chave: Previsão do Tempo (Open-Meteo, CC BY 4.0) e Notícias PT-BR (RSS público).
              </Text>
            </View>

            <View class="gap-1.5">
              <Text class="text-sm font-medium text-foreground">Cidade padrão para previsão do tempo (sem GPS)</Text>
              <Input
                value={nixInternetConfig().defaultWeatherCity ?? ""}
                placeholder="Ex.: São Paulo, Rio de Janeiro, Curitiba…"
                onChange={(ev) => updateInternetSearchConfig({ defaultWeatherCity: ev.value })}
                class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
              />
            </View>

            <View class="flex-row flex-wrap items-center gap-2">
              <ActionButton
                compact={true}
                kind="quiet"
                disabled={connBusy()}
                label={connBusy() ? "Testando conexão…" : "Testar conexão"}
                onPress={() => void runConnTest()}
              />
              <If when={Boolean(connNotice())}>
                <Text class="text-sm text-muted-foreground">{connNotice()}</Text>
              </If>
            </View>

            <If when={Boolean(currentProviderInfo().requiresCustomUrl)}>
              <View class="gap-1.5">
                <Text class="text-sm font-medium text-foreground">URL HTTPS da instância SearXNG</Text>
                <Input
                  value={nixInternetConfig().searxngBaseUrl ?? ""}
                  placeholder="https://busca.seudominio.com"
                  autoCapitalize="none"
                  autoCorrect={false}
                  onChange={(ev) => updateInternetSearchConfig({ searxngBaseUrl: ev.value })}
                  class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
                />
              </View>
            </If>

            <If when={currentProviderInfo().requiresApiKey}>
              <View class="gap-1.5">
                <Text class="text-sm font-medium text-foreground">
                  {`Chave de API (${currentProviderInfo().id}) — opcional`}
                </Text>
                <Input
                  value={apiKeyDraft()}
                  placeholder="Cole sua API key (salva localmente sem exibir em logs)"
                  autoCapitalize="none"
                  autoCorrect={false}
                  masked={true}
                  onChange={(ev) => apiKeyDraft.set(ev.value)}
                  class="h-12 rounded-2xl border border-input bg-muted px-4 text-base text-foreground"
                />
                <View class="flex-row gap-2">
                  <ActionButton
                    compact={true}
                    kind="primary"
                    label="Salvar credencial"
                    onPress={() => void handleSaveKey()}
                  />
                  <ActionButton
                    compact={true}
                    kind="quiet"
                    label="Remover chave"
                    onPress={() => {
                      apiKeyDraft.set("");
                      void saveSearchProviderApiKey(nixInternetConfig().provider, "");
                      keyNotice.set("Credencial removida.");
                    }}
                  />
                </View>
                <If when={Boolean(keyNotice())}>
                  <Text class="text-sm text-muted-foreground">{keyNotice()}</Text>
                </If>
              </View>
            </If>
          </View>
        </SettingsCard>
      </If>

      <If when={activeTab() === "activity"}>
        <SettingsCard
          icon="sparkle"
          title="Atividades do NIX"
          description="Registro transparente de ferramentas, permissões, sites consultados e modo de processamento (local ou online). Credenciais nunca são gravadas."
        >
          <View class="gap-2.5">
            <View class="flex-row flex-wrap gap-2">
              <ActionButton
                testID="nix-activity-clear"
                compact={true}
                kind="quiet"
                label="Limpar histórico"
                onPress={clearNixActivityHistory}
              />
              <ActionButton
                compact={true}
                kind="quiet"
                label="Revogar permissões"
                onPress={revokeAllUserPermissions}
              />
            </View>

            <If
              when={nixActivityEntries().length > 0}
              else={
                <Text class="text-sm text-muted-foreground">
                  Nenhuma ferramenta externa ou consulta ao dispositivo foi executada ainda.
                </Text>
              }
            >
              <View class="gap-2">
                <Each of={nixActivityEntries()} key={(e) => e.id}>{(entry) => (
                  <View class="rounded-[20px] bg-muted p-4 gap-1">
                    <View class="flex-row items-center justify-between gap-2">
                      <Text class="text-xs font-semibold text-foreground">
                        {`${formatShortTime(entry().timestampMs)} · ${entry().toolName}`}
                      </Text>
                      <Text class="text-[11px] font-medium text-muted-foreground">
                        {entry().status.toUpperCase()}
                      </Text>
                    </View>
                    <Text class="text-sm text-muted-foreground">
                      {`Motivo: ${entry().reason}`}
                    </Text>
                    <Text class="text-[11px] text-muted-foreground">
                      {`Categoria: ${permissionCategoryLabel(entry().category)} · ${formatPermissionGrantLabel(entry().permissionGrant)} · ${formatProcessingModeLabel(entry().processingMode)}`}
                    </Text>
                    <If when={entry().consultedSites.length > 0}>
                      <Text class="text-[11px] text-muted-foreground">
                        {`Fontes: ${entry().consultedSites.join(", ")}`}
                      </Text>
                    </If>
                    <If when={Boolean(entry().error)}>
                      <Text class="text-[11px] text-destructive">
                        {`Erro: ${entry().error}`}
                      </Text>
                    </If>
                  </View>
                )}</Each>
              </View>
            </If>
          </View>
        </SettingsCard>
      </If>
    </View>
  );
}
