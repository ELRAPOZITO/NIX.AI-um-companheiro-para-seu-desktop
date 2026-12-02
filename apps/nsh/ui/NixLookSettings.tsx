import { effect, signal, Text, View } from "nsh";
import { localized } from "../i18n";
import { isNixHex, nixLookColors, nixLookFonts, nixLookFrom, type NixLookColor } from "../nix-look";
import type { createAppStore } from "../store";
import { ActionButton, SelectField, SwitchRow, TextField } from "./Controls";
import { SettingsCard } from "./SettingsControls";

const colorLabels: Record<NixLookColor, () => string> = {
  background: () => localized("背景颜色", "Background color", "Cor de fundo"),
  surface: () => localized("卡片颜色", "Card color", "Cor dos cartões"),
  accent: () => localized("强调色", "Accent color", "Cor de destaque"),
  foreground: () => localized("文字颜色", "Text color", "Cor do texto"),
  eyes: () => localized("自定义眼睛颜色", "Custom eye color", "Cor personalizada dos olhos"),
};
const fontLabels = {
  system: () => localized("系统", "System", "Sistema"),
  "sans-serif": () => localized("无衬线", "Sans serif", "Sem serifa"),
  serif: () => localized("衬线", "Serif", "Serifada"),
  monospace: () => localized("等宽", "Monospace", "Monoespaçada"),
};

export function NixLookSettings({ store }: { store: ReturnType<typeof createAppStore> }) {
  const draft = signal(nixLookFrom(store.nixLook()));
  const error = signal("");
  const busy = signal(false);
  effect(() => draft.set(nixLookFrom(store.nixLook())));

  const apply = async () => {
    const current = draft();
    const colors = Object.entries(current.colors).filter(([, color]) => color?.trim());
    if (colors.some(([, color]) => !isNixHex(color))) {
      error.set(localized("请使用 #RRGGBB。", "Use #RRGGBB for the colors.", "Use o formato #RRGGBB para as cores."));
      return;
    }
    busy.set(true);
    error.set("");
    const saved = await store.setNixLook(nixLookFrom({ ...current, colors: Object.fromEntries(colors) }));
    if (!saved) error.set(localized("无法保存。", "Appearance could not be saved.", "Não foi possível salvar a aparência."));
    busy.set(false);
  };

  return (
    <SettingsCard icon="sliders" title={localized("自定义外观", "Customize appearance", "Personalizar aparência")} look={store.nixLook()}>
      <Each of={nixLookColors} key={key => key}>{key => (
        <TextField compact={true} label={colorLabels[key()]()} value={draft().colors[key()] ?? ""}
          placeholder="#RRGGBB" maxLength={7} onChange={color => draft.update(value =>
            ({ ...value, colors: { ...value.colors, [key()]: color } }))} />
      )}</Each>
      <SelectField compact={true} label={localized("字体", "Font", "Fonte")}
        items={nixLookFonts.map(font => ({ value: font, title: fontLabels[font]() }))} value={draft().font}
        onChange={font => draft.update(value => ({ ...value, font }))} />
      <SelectField compact={true} label={localized("字号", "Text size", "Tamanho do texto")}
        items={[90, 100, 110, 125].map(scale => ({ value: String(scale), title: scale + "%" }))} value={String(draft().scale)}
        onChange={scale => draft.update(value => ({ ...value, scale: Number(scale) }))} />
      <SwitchRow icon="sliders" label={localized("加粗文字", "Stronger text weight", "Espessura reforçada")}
        checked={draft().bold} onChange={bold => draft.update(value => ({ ...value, bold }))} />
      <TextField compact={true} label={localized("显示名称", "Display name", "Nome exibido")} maxLength={28}
        value={draft().name} onChange={name => draft.update(value => ({ ...value, name }))} />
      <Text class={draft().bold ? "font-semibold" : "font-normal"} style={{
        color: isNixHex(draft().colors.foreground) ? draft().colors.foreground : undefined,
        fontFamily: draft().font === "system" ? "sans-serif" : draft().font,
        fontSize: 16 * draft().scale / 100,
      }}>{draft().name || "Seu NIX"}</Text>
      <If when={error()}><Text role="alert" class="text-destructive text-sm">{error()}</Text></If>
      <View class="flex-row flex-wrap gap-2">
        <ActionButton compact={true} kind="primary" label={localized("应用", "Apply", "Aplicar aparência")} disabled={busy()} onPress={() => void apply()} />
        <ActionButton compact={true} label={localized("恢复默认", "Restore defaults", "Restaurar padrão")} disabled={busy()}
          onPress={() => { error.set(""); void store.setNixLook(nixLookFrom()); }} />
      </View>
    </SettingsCard>
  );
}
