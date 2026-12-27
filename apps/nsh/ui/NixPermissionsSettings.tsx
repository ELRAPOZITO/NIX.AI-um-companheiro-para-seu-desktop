/**
 * Configurações -> Inteligência Artificial -> Permissões de acesso.
 *
 * Permite configurar independentemente:
 * - Acesso à internet (Não acessar / Perguntar sempre / Acesso a tudo)
 * - Acesso ao dispositivo (Não acessar / Perguntar sempre / Acesso a tudo) + 13 subcategorias
 * - Acesso aos arquivos (Não acessar / Perguntar sempre / Acesso a tudo)
 * - Compartilhamento externo (Não acessar / Perguntar sempre / Acesso a tudo)
 * Além de revogar todas as autorizações ou interromper tarefas em execução.
 */
import { Text, View } from "nsh";
import {
  ALL_DEVICE_DATA_CATEGORIES,
  permissionCategoryLabel,
  permissionLevelLabel,
  type NixPermissionPolicy,
  type PermissionAccessLevel,
} from "../nix-permission-manager";
import type { DeviceDataCategory, PermissionCategory } from "../nix-tool-registry";
import { ActionButton, SwitchRow } from "./Controls";
import { SettingsCard, ConnectedCard } from "./SettingsControls";
import { segmentPositionForIndex } from "../nix-theme-tokens";

const LEVELS: readonly PermissionAccessLevel[] = ["deny", "ask", "allow_all"];

const CATEGORY_DESCRIPTIONS: Readonly<Record<PermissionCategory, string>> = {
  internet:
    "Controla pesquisas e leitura de páginas públicas pelo NIX Internet Engine. Nunca autoriza envio automático de arquivos privados, credenciais ou memórias pessoais.",
  device:
    "Permite consultar bateria, temperatura, memória, armazenamento e processadores deste aparelho.",
  files:
    "Controla leitura de arquivos, PDFs, documentos e mídias explicitamente autorizados via Storage Access Framework (SAF).",
  external_sharing:
    "Controla envio ou compartilhamento externo. Operações sensíveis continuam exigindo confirmação específica mesmo em Acesso a tudo.",
};

export function NixPermissionsSettings(props: {
  policy: NixPermissionPolicy;
  onlineModelActive?: boolean;
  onSelectLocalModel?: () => void;
  onChangeLevel: (category: PermissionCategory, level: PermissionAccessLevel) => void;
  onToggleDeviceSubcategory: (subcat: DeviceDataCategory, enabled: boolean) => void;
  onRevokeAll: () => void;
  onCancelActiveTasks?: () => void;
  hasActiveTasks?: boolean;
}) {
  const categories: readonly PermissionCategory[] = [
    "internet",
    "device",
    "files",
    "external_sharing",
  ];

  return (
    <View class="gap-3">
      <If when={props.policy.internet === "deny" && Boolean(props.onlineModelActive)}>
        <SettingsCard
          icon="sliders"
          title="Incompatibilidade com modelo online ativo"
          description="O acesso à internet está definido como 'Não acessar', mas há um modelo em nuvem selecionado. Selecione um modelo local para operar 100% offline."
        >
          <If when={Boolean(props.onSelectLocalModel)}>
            <ActionButton
              compact={true}
              kind="primary"
              label="Usar modelo local offline"
              onPress={() => props.onSelectLocalModel?.()}
            />
          </If>
        </SettingsCard>
      </If>

      <SettingsCard
        icon="sliders"
        title="Permissões de acesso"
        description="Defina o nível de autonomia para cada categoria. O padrão seguro é 'Perguntar sempre'. O modelo de IA não pode alterar essas permissões."
      >
        <View class="gap-0.5">
          <Each of={categories} key={(c) => c}>{(cat, index) => {
            const current = () => props.policy[cat()];
            return (
              <ConnectedCard position={segmentPositionForIndex(index(), categories.length)}>
                <View class="gap-0.5">
                  <Text class="text-base font-medium text-foreground">
                    {permissionCategoryLabel(cat())}
                  </Text>
                  <Text class="text-sm text-muted-foreground">
                    {CATEGORY_DESCRIPTIONS[cat()]}
                  </Text>
                </View>
                <View class="gap-1 mt-3">
                  <Each of={LEVELS} key={(lvl) => lvl}>{(lvl) => (
                    <ActionButton
                      compact={true}
                      kind={current() === lvl() ? "primary" : "quiet"}
                      label={permissionLevelLabel(lvl())}
                      onPress={() => props.onChangeLevel(cat(), lvl())}
                    />
                  )}</Each>
                </View>
              </ConnectedCard>
            );
          }}</Each>

          <View class="flex-row flex-wrap gap-2 pt-1">
            <ActionButton
              compact={true}
              kind="quiet"
              label="Revogar todas as permissões"
              onPress={props.onRevokeAll}
            />
            <If when={Boolean(props.hasActiveTasks && props.onCancelActiveTasks)}>
              <ActionButton
                compact={true}
                kind="primary"
                label="Interromper tarefa em execução"
                onPress={() => props.onCancelActiveTasks?.()}
              />
            </If>
          </View>
        </View>
      </SettingsCard>

      <SettingsCard
        icon="sliders"
        title="Dados do aparelho"
        description="Escolha individualmente quais dados do aparelho o NIX Device Agent pode consultar quando autorizado."
      >
        <View class="gap-0.5">
          <Each of={ALL_DEVICE_DATA_CATEGORIES} key={(item) => item.id}>{(item, index) => (
            <ConnectedCard position={segmentPositionForIndex(index(), ALL_DEVICE_DATA_CATEGORIES.length)}>
            <SwitchRow variant="bare"
              label={item().label}
              description={item().description}
              checked={Boolean(props.policy.deviceCategories[item().id])}
              onChange={(checked) => props.onToggleDeviceSubcategory(item().id, checked)}
            />
            </ConnectedCard>
          )}</Each>
        </View>
      </SettingsCard>
    </View>
  );
}
