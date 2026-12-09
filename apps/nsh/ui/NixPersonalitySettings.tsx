/**
 * Configurações -> Inteligência Artificial -> Personalidade
 *
 * Controles reais do NIX Organic Personality Engine 1.0:
 * - 5 perfis (NIX Original, NIX Brincalhão, NIX Assistente, NIX Tranquilo, NIX Personalizado)
 * - Escalas 0..100 reais (humor, espontaneidade, formalidade, acolhimento, curiosidade,
 *   objetividade, emojis) e tamanho habitual das respostas
 * - Personalidade personalizada livre (sem sobrescrever segurança/privacidade/permissões)
 * - Gerenciador de Memória Conversacional (ativar/desativar, referências humorísticas,
 *   adicionar, visualizar e excluir itens salvos localmente)
 */

import { signal, Text, View } from "nsh";
import { Input } from "nsh/base";
import {
  NIX_PERSONALITY_PRESETS,
  type ConversationalMemoryCategory,
  type NixPersonalityProfileId,
  type NixResponseLengthPreference,
} from "../nix-personality-engine";
import {
  addUserConversationalMemory,
  deleteUserConversationalMemory,
  nixConversationalMemory,
  nixConversationalMemorySnap,
  nixPersonalityConfig,
  resetNixPersonalityConfig,
  selectNixPersonalityProfile,
  updateNixPersonalityConfig,
} from "../nix-personality-runtime";
import { ActionButton, HorizontalValueSlider, SelectField, SwitchRow } from "./Controls";
import { SettingsCard } from "./SettingsControls";

const PROFILE_IDS: readonly NixPersonalityProfileId[] = [
  "original",
  "playful",
  "assistant",
  "calm",
  "custom",
];

const MEMORY_CATEGORY_LABELS: Record<ConversationalMemoryCategory, string> = {
  nickname: "Apelido",
  preference: "Preferência",
  project: "Projeto",
  humor_reference: "Piada interna / Referência",
  topic: "Assunto recorrente",
  favorite: "Favorito",
};

export function NixPersonalitySettings() {
  const cfg = () => nixPersonalityConfig();
  const memSnap = () => nixConversationalMemorySnap();
  const customDraft = signal(nixPersonalityConfig().customDescription);
  const customNotice = signal("");
  const newMemText = signal("");
  const newMemCategory = signal<ConversationalMemoryCategory>("preference");
  const memNotice = signal("");

  const sliderRow = (
    testID: string,
    title: string,
    subtitle: string,
    value: () => number,
    onChange: (next: number) => void,
  ) => (
    <View class="gap-1 py-1.5 border-b border-border/50">
      <View class="flex-row items-center justify-between gap-2">
        <Text class="text-xs font-semibold text-foreground">{title}</Text>
        <Text class="text-xs font-semibold text-muted-foreground">{`${value()}%`}</Text>
      </View>
      <Text class="text-xs text-muted-foreground">{subtitle}</Text>
      <HorizontalValueSlider
        testID={testID}
        accessibilityLabel={title}
        min={0}
        max={100}
        step={5}
        value={value()}
        onChange={(v) => onChange(Math.round(v))}
      />
    </View>
  );

  return (
    <View class="gap-3">
      <SettingsCard
        icon="sparkle"
        title="Personalidade Orgânica do NIX"
        description="Define como o NIX conversa, acompanha brincadeiras e adapta o tom ao momento — mantendo sempre honestidade, privacidade e respeito às permissões."
      >
        <View class="gap-3">
          <View class="gap-1.5">
            <Text class="text-xs font-semibold text-muted-foreground">PERFIL DE PERSONALIDADE</Text>
            <View class="flex-row flex-wrap gap-1.5">
              <Each of={PROFILE_IDS}>{(id) => {
                const preset = NIX_PERSONALITY_PRESETS[id()];
                return (
                  <ActionButton
                    testID={`nix-personality-profile-${id()}`}
                    compact={true}
                    kind={cfg().profileId === id() ? "primary" : "quiet"}
                    label={preset.name}
                    onPress={() => {
                      const next = selectNixPersonalityProfile(id());
                      customDraft.set(next.customDescription);
                    }}
                  />
                );
              }}</Each>
            </View>
            <Text class="text-xs text-muted-foreground">
              {NIX_PERSONALITY_PRESETS[cfg().profileId].summary}
            </Text>
          </View>

          <View class="gap-0.5">
            {sliderRow(
              "nix-pers-humor",
              "Senso de humor",
              "Abertura para humor contextual e continuidade de brincadeiras (suspenso automaticamente em momentos sérios).",
              () => cfg().humor,
              (humor) => updateNixPersonalityConfig({ profileId: "custom", humor }),
            )}
            {sliderRow(
              "nix-pers-spontaneity",
              "Espontaneidade",
              "Naturalidade e comentários criativos ligados ao contexto da conversa.",
              () => cfg().spontaneity,
              (spontaneity) => updateNixPersonalityConfig({ profileId: "custom", spontaneity }),
            )}
            {sliderRow(
              "nix-pers-formality",
              "Formalidade",
              "Valores baixos deixam o português mais descontraído e próximo; valores altos deixam mais estruturado.",
              () => cfg().formality,
              (formality) => updateNixPersonalityConfig({ profileId: "custom", formality }),
            )}
            {sliderRow(
              "nix-pers-warmth",
              "Acolhimento",
              "Calor conversacional e atenção calma em desabafos ou dias difíceis.",
              () => cfg().warmth,
              (warmth) => updateNixPersonalityConfig({ profileId: "custom", warmth }),
            )}
            {sliderRow(
              "nix-pers-curiosity",
              "Curiosidade",
              "Interesse natural pelo assunto sem terminar toda frase com pergunta obrigatória.",
              () => cfg().curiosity,
              (curiosity) => updateNixPersonalityConfig({ profileId: "custom", curiosity }),
            )}
            {sliderRow(
              "nix-pers-objectivity",
              "Objetividade",
              "Foco direto ao ponto em tarefas técnicas e perguntas práticas.",
              () => cfg().objectivity,
              (objectivity) => updateNixPersonalityConfig({ profileId: "custom", objectivity }),
            )}
            {sliderRow(
              "nix-pers-emoji",
              "Frequência de emojis",
              "Mantido baixo por padrão para evitar exageros.",
              () => cfg().emojiFrequency,
              (emojiFrequency) => updateNixPersonalityConfig({ profileId: "custom", emojiFrequency }),
            )}
          </View>

          <View class="gap-1.5">
            <Text class="text-xs font-semibold text-foreground">Tamanho habitual das respostas</Text>
            <SelectField
              compact={true}
              testID="nix-pers-length"
              accessibilityLabel="Tamanho habitual das respostas"
              value={cfg().responseLength}
              items={[
                { value: "short", title: "Curto e direto" },
                { value: "balanced", title: "Equilibrado (padrão)" },
                { value: "detailed", title: "Mais detalhado" },
              ]}
              onChange={(val) =>
                updateNixPersonalityConfig({
                  responseLength: val as NixResponseLengthPreference,
                })
              }
            />
          </View>

          <View class="gap-1.5 pt-1">
            <Text class="text-xs font-semibold text-foreground">
              Personalidade personalizada (opcional)
            </Text>
            <Text class="text-xs text-muted-foreground">
              Descreva como prefere conversar com seu NIX. Nunca sobrescreve segurança, privacidade ou permissões.
            </Text>
            <Input
              testID="nix-pers-custom-input"
              value={customDraft()}
              maxLength={420}
              placeholder="Ex.: Converse de forma espontânea, bem-humorada e informal, continuando minhas brincadeiras quando fizer sentido."
              onChange={(ev) => customDraft.set(ev.value)}
              class="min-h-12 rounded-xl border border-input bg-muted px-3 py-2 text-sm text-foreground"
            />
            <View class="flex-row flex-wrap gap-2">
              <ActionButton
                testID="nix-pers-custom-save"
                compact={true}
                kind="primary"
                label="Salvar descrição"
                onPress={() => {
                  updateNixPersonalityConfig({
                    profileId: customDraft().trim() ? "custom" : cfg().profileId,
                    customDescription: customDraft(),
                  });
                  customNotice.set("Descrição de personalidade salva localmente.");
                }}
              />
              <ActionButton
                testID="nix-pers-custom-clear"
                compact={true}
                kind="quiet"
                label="Limpar descrição"
                onPress={() => {
                  customDraft.set("");
                  updateNixPersonalityConfig({ customDescription: "" });
                  customNotice.set("Descrição personalizada removida.");
                }}
              />
              <ActionButton
                testID="nix-pers-reset"
                compact={true}
                kind="quiet"
                label="Restaurar NIX Original"
                onPress={() => {
                  const next = resetNixPersonalityConfig();
                  customDraft.set(next.customDescription);
                  customNotice.set("Personalidade restaurada para NIX Original (Humor 80%, Espontaneidade 85%).");
                }}
              />
            </View>
            <If when={Boolean(customNotice())}>
              <Text class="text-xs text-muted-foreground">{customNotice()}</Text>
            </If>
          </View>
        </View>
      </SettingsCard>

      <SettingsCard
        icon="sparkle"
        title="Memória Conversacional (100% Local)"
        description="Guarda preferências, projetos e referências compartilhadas apenas no aparelho com recuperação seletiva — nunca envia conversas automaticamente para a nuvem."
      >
        <View class="gap-2.5">
          <SwitchRow
            testID="nix-conv-mem-enabled"
            variant="flat"
            label="Ativar memória conversacional"
            description="Permite recuperar referências relevantes de conversas anteriores."
            checked={memSnap().settings.enabled}
            onChange={(enabled) => nixConversationalMemory.setSettings({ enabled })}
          />
          <SwitchRow
            testID="nix-conv-mem-humor"
            variant="flat"
            label="Lembrar referências humorísticas e piadas internas"
            description="Usadas apenas em momentos descontraídos e relevantes; suspensas em conversas sérias."
            checked={memSnap().settings.saveHumorReferences}
            disabled={!memSnap().settings.enabled}
            onChange={(saveHumorReferences) =>
              nixConversationalMemory.setSettings({ saveHumorReferences })
            }
          />

          <View class="gap-1.5 pt-1">
            <Text class="text-xs font-semibold text-foreground">Adicionar referência ou preferência</Text>
            <SelectField
              compact={true}
              testID="nix-conv-mem-category"
              accessibilityLabel="Categoria da memória"
              value={newMemCategory()}
              items={(Object.keys(MEMORY_CATEGORY_LABELS) as ConversationalMemoryCategory[]).map((k) => ({
                value: k,
                title: MEMORY_CATEGORY_LABELS[k],
              }))}
              onChange={(val) => newMemCategory.set(val as ConversationalMemoryCategory)}
            />
            <Input
              testID="nix-conv-mem-input"
              value={newMemText()}
              maxLength={220}
              placeholder="Ex.: Projeto atual NIX.AI / Gosta de piadas leves sobre bugs e compilação"
              onChange={(ev) => newMemText.set(ev.value)}
              class="h-10 rounded-xl border border-input bg-muted px-3 text-sm text-foreground"
            />
            <View class="flex-row flex-wrap gap-2">
              <ActionButton
                testID="nix-conv-mem-add"
                compact={true}
                kind="primary"
                label="Guardar localmente"
                onPress={() => {
                  const ok = addUserConversationalMemory(newMemCategory(), newMemText());
                  if (ok) {
                    newMemText.set("");
                    memNotice.set("Memória salva localmente.");
                  } else {
                    memNotice.set("Não foi possível salvar (verifique se a memória/categoria está ativada e o texto tem ao menos 3 letras).");
                  }
                }}
              />
              <If when={memSnap().items.length > 0}>
                <ActionButton
                  testID="nix-conv-mem-clear"
                  compact={true}
                  kind="quiet"
                  label="Limpar todas"
                  onPress={() => {
                    nixConversationalMemory.clearAll();
                    memNotice.set("Todas as memórias conversacionais foram removidas.");
                  }}
                />
              </If>
            </View>
            <If when={Boolean(memNotice())}>
              <Text class="text-xs text-muted-foreground">{memNotice()}</Text>
            </If>
          </View>

          <If
            when={memSnap().items.length > 0}
            else={
              <Text class="text-xs text-muted-foreground">
                Nenhuma memória conversacional cadastrada ainda.
              </Text>
            }
          >
            <View class="gap-1.5 pt-1">
              <Text class="text-xs font-semibold text-muted-foreground">
                {`MEMÓRIAS SALVAS (${memSnap().items.length})`}
              </Text>
              <Each of={memSnap().items}>{(item) => (
                <View class="flex-row items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
                  <View class="flex-1 gap-0.5">
                    <Text class="text-[11px] font-semibold text-muted-foreground">
                      {MEMORY_CATEGORY_LABELS[item().category]}
                    </Text>
                    <Text class="text-xs text-foreground">{item().text}</Text>
                  </View>
                  <ActionButton
                    compact={true}
                    kind="quiet"
                    label="Excluir"
                    onPress={() => {
                      deleteUserConversationalMemory(item().id);
                    }}
                  />
                </View>
              )}</Each>
            </View>
          </If>
        </View>
      </SettingsCard>
    </View>
  );
}
