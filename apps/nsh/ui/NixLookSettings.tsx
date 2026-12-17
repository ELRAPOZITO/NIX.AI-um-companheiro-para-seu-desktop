import { cleanup, effect, reduceMotion, signal, Text, token, View } from "nsh";
import { Button, Input } from "nsh/base";
import { localized, t, type AppLocale, type LanguagePreference } from "../i18n";
import { parseCssColorToHex } from "../nix-color-wheel";
import { nixEyeColors, nixEyeSwatches, type NixEyeColor } from "../nix-eye-style";
import { isNixHex, nixLookFonts, nixLookFrom, type NixLookColor } from "../nix-look";
import { triggerOrganicFaceDemo, type NixFaceDemoCommand } from "../nix-face-demo-bridge";
import {
  AUTHORIZED_CONTEXTUAL_EXPRESSIONS,
  CONTEXTUAL_EXPRESSION_CATALOG,
  EXPRESSIVITY_LEVEL_PRESETS,
  type ExpressivityLevel,
} from "../nix-contextual-expressions";
import {
  nixExpressionCoordinator,
  nixExpressionDiagnostics,
  nixExpressionSettings,
  resetNixExpressionSettings,
  selectNixExpressivityLevel,
  triggerContextualExpressionPreview,
  updateNixExpressionSettings,
} from "../nix-personality-runtime";
import {
  NixOrganicFaceEngine,
  DEFAULT_ONLINE_GRADIENT_END,
  DEFAULT_ONLINE_GRADIENT_START,
  DEFAULT_ONLINE_TRANSITION_MS,
  type IdleGlanceFrequency,
  type NixFaceConfig,
} from "../nix-organic-face-physics";
import { KAWAII_GESTURES, KAWAII_PRESETS, type KawaiiGesture, type KawaiiPreferences } from "../nix-kawaii-gesture";
import { NixOrganicFace } from "./NixOrganicFace";
import type { AppearancePreference, createAppStore } from "../store";
import { ActionButton, HorizontalValueSlider, SelectField, SwitchRow } from "./Controls";
import { ActionIcon } from "./HomeIcons";
import { NixColorPickerDialog } from "./NixColorPickerDialog";
import { SettingsBlock, SettingsCompanionCard, SettingsRow } from "./SettingsControls";

const appearanceOptions = (): Array<{ value: AppearancePreference; title: string }> => [
  { value: "system", title: localized("系统", "System", "Sistema") },
  { value: "light", title: t("appearanceOptionLight") },
  { value: "dark", title: t("appearanceOptionDark") },
];
const languageNames: Record<AppLocale, string> = {
  "pt-BR": "Português (Brasil)",
  "zh-CN": "简体中文",
  "en-US": "English",
};
export const languageItems = (): Array<{ value: LanguagePreference; title: string }> => [
  { value: "system", title: t("systemDefault") },
  { value: "pt-BR", title: languageNames["pt-BR"] },
  { value: "zh-CN", title: languageNames["zh-CN"] },
  { value: "en-US", title: languageNames["en-US"] },
];
const eyeColorLabels: Record<NixEyeColor | "custom", () => string> = {
  original: () => localized("原色", "Original", "Original"),
  blue: () => localized("蓝色", "Blue", "Azul"),
  red: () => localized("红色", "Red", "Vermelho"),
  green: () => localized("绿色", "Green", "Verde"),
  custom: () => localized("自定义", "Custom", "Personalizada"),
};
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
const textScales = [90, 100, 110, 125];

export const appearanceSearchTerms = () => [
  ...appearanceOptions().map(option => option.title), ...Object.values(eyeColorLabels).map(label => label()),
  ...Object.values(colorLabels).map(label => label()), ...Object.values(languageNames), t("language"),
  localized(
    "字体 文本 色轮 对话栏 物理 眨眼 思考",
    "font text color wheel picker conversation bar face physics blink thinking tongue discovery lip sync",
    "fonte texto roda de cores seletor barra de conversa rosto fisica olhos boca piscadas pensamento linguinha descoberta voz dormir sono sleeping mode zzz respiracao despertar sonolento",
  ),
].join(" ");

type ActiveColorPicker = {
  key: NixLookColor;
  title: string;
  initialHex: string;
  previousValue: string | undefined;
};

export function NixLookSettings(props: { store: ReturnType<typeof createAppStore>; sideBySide: boolean }) {
  const store = props.store;
  const draft = signal(nixLookFrom(store.nixLook()));
  const tab = signal<"colors" | "face" | "text">("colors");
  const eyeMode = signal<NixEyeColor | "custom">("original");
  const blinking = signal(false);
  const error = signal("");
  const busy = signal(false);
  const activePicker = signal<ActiveColorPicker | null>(null);
  const preview = new NixOrganicFaceEngine(draft().face);
  const gesture = signal<KawaiiGesture>("cool");
  const showStudio = signal(false);
  const previewPaused = signal(false);
  let blinkTimer: ReturnType<typeof setTimeout> | undefined;
  effect(() => {
    const saved = store.nixLook();
    eyeMode.set(saved.colors.eyes ? "custom" : store.nixEyeColor());
    draft.set(nixLookFrom(saved));
  });
  cleanup(() => clearTimeout(blinkTimer));

  const fallbackEye = () => nixEyeSwatches[store.nixEyeColor()];
  const eyeColor = () => {
    const color = draft().colors.eyes;
    const mode = eyeMode();
    if (mode !== "custom") return nixEyeSwatches[mode];
    return isNixHex(color) ? color : fallbackEye();
  };
  const blink = () => {
    clearTimeout(blinkTimer);
    blinking.set(true);
    blinkTimer = setTimeout(() => blinking.set(false), reduceMotion() ? 400 : 170);
  };
  const save = async (commit: () => Promise<boolean>) => {
    if (busy()) return;
    busy.set(true);
    error.set("");
    try {
      if (await commit()) return;
    } catch {
      // Keep the draft available for another save attempt.
    } finally {
      busy.set(false);
    }
    error.set(localized("无法保存。", "Appearance could not be saved.", "Não foi possível salvar a aparência."));
  };
  const applyLook = (candidate = draft()) => {
    const colors = Object.entries(candidate.colors).filter(([, color]) => color?.trim());
    if (colors.some(([, color]) => !isNixHex(color))) {
      error.set(localized("请使用 #RRGGBB。", "Use #RRGGBB for the colors.", "Use o formato #RRGGBB para as cores."));
      return;
    }
    void save(() => store.setNixLook(nixLookFrom({ ...candidate, colors: Object.fromEntries(colors) })));
  };
  const apply = () => applyLook(draft());
  const updateFace = (patch: Partial<NixFaceConfig>) => {
    const next = { ...draft(), face: { ...draft().face, ...patch } };
    draft.set(next);
    applyLook(next);
  };
  const updateKawaii = (patch: Partial<KawaiiPreferences>) => {
    updateFace({ kawaii: { ...draft().face.kawaii, ...patch } });
  };
  const gestureLabels: Record<KawaiiGesture, string> = {
    peace: "Sinal de paz", wave: "Aceno", thumb: "Joinha", celebrate: "Comemoração",
    shy: "Timidez", surprise: "Surpresa", cool: "Cool Charm",
  };
  const playGesture = () => {
    preview.playKawaii(gesture(), true);
    previewPaused.set(false);
  };
  const glanceFrequencyOptions: Array<{ value: IdleGlanceFrequency; title: string }> = [
    { value: "off", title: "Desativada" },
    { value: "rarely", title: "Raramente" },
    { value: "occasionally", title: "Ocasionalmente" },
  ];
  const runFaceDemo = (cmd: NixFaceDemoCommand) => {
    store.backToFace();
    triggerOrganicFaceDemo(cmd);
  };
  const restore = () => void save(async () => {
    if (!await store.setNixLook(nixLookFrom())) return false;
    const outcomes = await Promise.all([store.setAppearance("system"), store.setNixEyeColor("original")]);
    return outcomes.every(Boolean);
  });
  const openColorPicker = (key: NixLookColor, fallback: () => string) => {
    if (busy()) return;
    const previousValue = draft().colors[key];
    const initialHex = parseCssColorToHex(previousValue, parseCssColorToHex(fallback()));
    error.set("");
    activePicker.set({
      key,
      title: colorLabels[key](),
      initialHex,
      previousValue,
    });
  };
  const handlePickerLiveChange = (hex: string) => {
    const picker = activePicker();
    if (!picker) return;
    if (picker.key === "eyes") eyeMode.set("custom");
    draft.update((current) => ({
      ...current,
      colors: { ...current.colors, [picker.key]: hex },
    }));
  };
  const handlePickerCancel = () => {
    const picker = activePicker();
    if (!picker) return;
    activePicker.set(null);
    draft.update((current) => ({
      ...current,
      colors: { ...current.colors, [picker.key]: picker.previousValue },
    }));
  };
  const handlePickerConfirm = (hex: string) => {
    const picker = activePicker();
    if (!picker) return;
    activePicker.set(null);
    const updated = {
      ...draft(),
      colors: { ...draft().colors, [picker.key]: hex },
    };
    if (picker.key === "eyes") eyeMode.set("custom");
    draft.set(updated);
    applyLook(updated);
  };
  const selectEye = (value: NixEyeColor | "custom") => {
    if (value === "custom") {
      eyeMode.set(value);
      const initial = draft().colors.eyes ?? parseCssColorToHex(fallbackEye());
      draft.update(current => ({ ...current, colors: { ...current.colors, eyes: initial } }));
      return;
    }
    if (value === eyeMode()) return;
    const current = draft();
    void save(async () => {
      if (!await store.setNixEyeColor(value)) return false;
      eyeMode.set(value);
      draft.set({ ...current, colors: { ...current.colors, eyes: undefined } });
      return true;
    });
  };
  const colorField = (key: NixLookColor, fallback: () => string) => {
    const label = colorLabels[key]();
    const color = () => draft().colors[key];
    const openPickerLabel = () => localized(`打开${label}色轮`, `Open color wheel for ${label}`, `Abrir roda de cores para ${label}`);
    return (
      <SettingsRow inline={props.sideBySide} look={nixLookFrom(draft())} title={label}>
        <View class="flex-row items-center gap-2">
          <Button
            testID={`nix-look-color-picker-${key}`}
            accessibilityLabel={openPickerLabel()}
            disabled={busy()}
            onPress={() => openColorPicker(key, fallback)}
            class="h-11 min-w-11 shrink-0 flex-row items-center justify-center gap-1.5 rounded-xl border border-manager-line bg-manager-glass px-2 active:opacity-75 focus:border-ring"
          >
            <View
              class="h-6 w-6 rounded-full border border-manager-line"
              style={{ backgroundColor: isNixHex(color()) ? color() : fallback() }}
            />
            <ActionIcon name="palette" size={14} tone="muted" />
          </Button>
          <Input testID={`nix-look-color-${key}`} accessibilityLabel={label} placeholder="#RRGGBB"
            maxLength={7} autoCorrect={false} autoCapitalize="none" value={color() ?? ""}
            onChange={event => draft.update(current => ({ ...current, colors: { ...current.colors, [key]: event.value } }))}
            class="h-11 flex-1 min-w-0 rounded-xl border border-input bg-muted px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring" />
        </View>
      </SettingsRow>
    );
  };

  const themeLabel = () => localized("主题", "Theme", "Tema");
  const eyeLabel = () => localized("眼睛颜色", "Eye color", "Cor dos olhos");
  const textSize = () => localized("字号", "Text size", "Tamanho do texto");
  const fontLabel = () => localized("字体", "Font", "Fonte");
  const weightLabel = () => localized("字重", "Text weight", "Espessura do texto");
  const nameLabel = () => localized("显示名称", "Display name", "Nome exibido");
  const liveLook = () => nixLookFrom(draft());

  return (
    <View class="gap-2.5">
      <View class="flex-row flex-wrap gap-2">
        <Each of={["colors", "face", "text"] as const} key={item => item}>{item => (
          <Button testID={`nix-look-tab-${item()}`} selected={tab() === item()} onPress={() => tab.set(item())}
            class={tab() === item()
              ? "min-h-11 flex-row items-center gap-2 rounded-xl border border-manager-selected-line bg-manager-selected px-3 active:opacity-75 focus:border-ring"
              : "min-h-11 flex-row items-center gap-2 rounded-xl border border-manager-line bg-manager-glass px-3 active:opacity-75 focus:border-ring"}>
            <ActionIcon size={16} tone={tab() === item() ? "primary" : "muted"}
              name={item() === "colors" ? "palette" : item() === "face" ? "sparkle" : "message"} />
            <Text class={tab() === item() ? "font-semibold text-manager-selected-fg" : "text-foreground"}>
              {item() === "colors"
                ? localized("颜色", "Colors", "Cores")
                : item() === "face"
                  ? localized("表情与物理", "Face & Physics", "Rosto e Física")
                  : localized("文字", "Text", "Texto")}
            </Text>
          </Button>
        )}</Each>
      </View>
      <View class={props.sideBySide ? "flex-row items-start gap-3" : "gap-3"}>
        <View class={props.sideBySide ? "flex-1 min-w-0 gap-2.5" : "gap-2.5"}>
          <If when={tab() === "face"}>
            <View class="gap-2.5">
              {/* Modo de demonstração temporário (simulado, sem acionar o motor de IA) */}
              <SettingsBlock look={liveLook()}>
                <Text class="text-xs font-bold text-muted-foreground pb-1">MODO DE DEMONSTRAÇÃO (TEMPORÁRIO · SEM IA)</Text>
                <Text class="text-xs text-muted-foreground pb-2">
                  Testa individualmente cada animação ou a sequência completa com resposta simulada direto na tela principal, sem executar inferência.
                </Text>
                <View class="flex-row flex-wrap gap-1.5">
                  <ActionButton testID="nix-demo-full-seq" compact={true} kind="primary"
                    label="▶ Sequência completa" onPress={() => runFaceDemo("full_sequence")} />
                  <ActionButton testID="nix-demo-blink" compact={true}
                    label="Piscada natural" onPress={() => runFaceDemo("blink")} />
                  <ActionButton testID="nix-demo-glance" compact={true}
                    label="Olhar p/ lado" onPress={() => runFaceDemo("glance")} />
                  <ActionButton testID="nix-demo-jiggle" compact={true}
                    label="Física e chacoalhadinha" onPress={() => runFaceDemo("jiggle")} />
                  <ActionButton testID="nix-demo-thinking" compact={true}
                    label="Thinking 3.0 + linguinha" onPress={() => runFaceDemo("thinking")} />
                  <ActionButton testID="nix-demo-discovery" compact={true}
                    label="Tive uma ideia!" onPress={() => runFaceDemo("discovery")} />
                  <ActionButton testID="nix-demo-speech" compact={true}
                    label="Boca falando (RMS)" onPress={() => runFaceDemo("speech")} />
                  <ActionButton testID="nix-demo-rest" compact={true}
                    label="Repouso" onPress={() => runFaceDemo("rest")} />
                </View>
              </SettingsBlock>

              {/* Aparência facial */}
              <SettingsBlock look={liveLook()}>
                <Text class="text-xs font-bold text-muted-foreground pb-1">APARÊNCIA FACIAL</Text>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Tamanho dos olhos" description={`${Math.round(draft().face.eyeScale * 100)}%`}>
                  <HorizontalValueSlider testID="nix-face-eye-scale" accessibilityLabel="Tamanho dos olhos"
                    min={75} max={130} step={5} value={Math.round(draft().face.eyeScale * 100)}
                    onChange={v => updateFace({ eyeScale: Math.round(v) / 100 })} />
                </SettingsRow>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Distância entre os olhos" description={`${Math.round(draft().face.eyeSpacingScale * 100)}%`}>
                  <HorizontalValueSlider testID="nix-face-eye-spacing" accessibilityLabel="Distância entre os olhos"
                    min={80} max={130} step={5} value={Math.round(draft().face.eyeSpacingScale * 100)}
                    onChange={v => updateFace({ eyeSpacingScale: Math.round(v) / 100 })} />
                </SettingsRow>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Cor facial (olhos, boca e língua)">
                  <SelectField compact={true} testID="nix-face-color-mode" accessibilityLabel="Cor facial"
                    items={[...nixEyeColors, "custom" as const].map(value => ({ value, title: eyeColorLabels[value]() }))}
                    value={eyeMode()} disabled={busy()} onChange={selectEye} />
                </SettingsRow>
                <If when={eyeMode() === "custom"}>{colorField("eyes", fallbackEye)}</If>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Ambient Glow">
                  <SelectField compact={true} testID="nix-glow-profile" accessibilityLabel="Ambient Glow"
                    items={[
                      { value: "off", title: "Desligado" }, { value: "soft", title: "Discreto" },
                      { value: "natural", title: "Natural" }, { value: "bright", title: "Luminoso" },
                      { value: "custom", title: "Personalizado" },
                    ]}
                    value={draft().face.glowIntensity === 0 ? "off"
                      : draft().face.glowIntensity === 0.35 && draft().face.glowSpread === 0.4 ? "soft"
                      : draft().face.glowIntensity === 0.7 && draft().face.glowSpread === 0.55 ? "natural"
                      : draft().face.glowIntensity === 1.1 && draft().face.glowSpread === 0.75 ? "bright" : "custom"}
                    onChange={value => {
                      if (value === "off") updateFace({ glowIntensity: 0 });
                      if (value === "soft") updateFace({ glowIntensity: 0.35, glowSpread: 0.4 });
                      if (value === "natural") updateFace({ glowIntensity: 0.7, glowSpread: 0.55 });
                      if (value === "bright") updateFace({ glowIntensity: 1.1, glowSpread: 0.75 });
                    }} />
                </SettingsRow>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Dispersão do halo" description={`${Math.round(draft().face.glowSpread * 100)}%`}>
                  <HorizontalValueSlider testID="nix-glow-spread" accessibilityLabel="Dispersão do halo"
                    min={0} max={100} step={5} value={Math.round(draft().face.glowSpread * 100)}
                    onChange={v => updateFace({ glowSpread: Math.round(v) / 100 })} />
                </SettingsRow>
                <SwitchRow testID="nix-glow-context" variant="flat" label="Reduzir brilho durante o descanso"
                  checked={draft().face.glowContextual} disabled={busy()}
                  onChange={checked => updateFace({ glowContextual: checked })} />
                <SwitchRow testID="nix-glow-accessories" variant="flat" label="Brilho nos acessórios"
                  checked={draft().face.glowAccessories} disabled={busy()}
                  onChange={checked => updateFace({ glowAccessories: checked })} />
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Intensidade da iluminação" description={`${Math.round(draft().face.glowIntensity * 100)}%`}>
                  <HorizontalValueSlider testID="nix-face-glow-intensity" accessibilityLabel="Intensidade da iluminação"
                    min={0} max={150} step={10} value={Math.round(draft().face.glowIntensity * 100)}
                    onChange={v => updateFace({ glowIntensity: Math.round(v) / 100 })} />
                </SettingsRow>
                <SwitchRow testID="nix-face-show-mouth" variant="flat" label="Exibir boca"
                  checked={draft().face.showMouth} disabled={busy()}
                  onChange={checked => updateFace({ showMouth: checked })} />
              </SettingsBlock>

              <SettingsBlock look={liveLook()}>
                <Text class="text-sm font-semibold text-foreground">Kawaii Studio</Text>
                <SwitchRow testID="nix-kawaii-enabled" variant="flat" label="Gestos orgânicos"
                  checked={draft().face.kawaii.enabled} disabled={busy()} onChange={enabled => updateKawaii({ enabled })} />
                <If when={draft().face.kawaii.enabled}>
                  <SettingsRow inline={props.sideBySide} look={liveLook()} title="Perfil de expressão">
                    <SelectField compact={true} testID="nix-kawaii-profile" accessibilityLabel="Perfil de expressão"
                      items={[
                        { value: "discreet", title: "Discreto" }, { value: "natural", title: "Natural" },
                        { value: "expressive", title: "Expressivo" }, { value: "custom", title: "Personalizado" },
                      ]}
                      value={(Object.keys(KAWAII_PRESETS) as (keyof typeof KAWAII_PRESETS)[]).find(name =>
                        Object.entries(KAWAII_PRESETS[name]).every(([key, value]) =>
                          draft().face.kawaii[key as "intensity" | "frequency" | "speed"] === value)) ?? "custom"}
                      onChange={value => {
                        if (value !== "custom") updateKawaii(KAWAII_PRESETS[value as keyof typeof KAWAII_PRESETS]);
                      }} />
                  </SettingsRow>
                  <Each of={[
                    ["hands", "Mãos"], ["accessories", "Acessórios"], ["particles", "Partículas"],
                    ["mouth", "Boca triangular"], ["reducedMotion", "Movimento reduzido"],
                  ] as const} key={item => item[0]}>{item => (
                    <SwitchRow testID={`nix-kawaii-${item()[0]}`} variant="flat" label={item()[1]}
                      checked={draft().face.kawaii[item()[0]]} disabled={busy()}
                      onChange={value => updateKawaii({ [item()[0]]: value })} />
                  )}</Each>
                  <Each of={[
                    ["intensity", "Intensidade", 0, 100], ["frequency", "Frequência", 0, 100],
                    ["speed", "Velocidade", 55, 160],
                  ] as const} key={item => item[0]}>{item => (
                    <SettingsRow inline={props.sideBySide} look={liveLook()} title={item()[1]}
                      description={`${Math.round(draft().face.kawaii[item()[0]] * 100)}%`}>
                      <HorizontalValueSlider testID={`nix-kawaii-${item()[0]}`} accessibilityLabel={item()[1]}
                        min={item()[2]} max={item()[3]} step={5}
                        value={Math.round(draft().face.kawaii[item()[0]] * 100)}
                        onChange={value => updateKawaii({ [item()[0]]: value / 100 })} />
                    </SettingsRow>
                  )}</Each>
                  <ActionButton testID="nix-kawaii-studio" compact={true}
                    label={showStudio() ? "Fechar prévia" : "Abrir prévia"} onPress={() => showStudio.set(!showStudio())} />
                  <If when={showStudio()}>
                    <View class="rounded-2xl overflow-hidden" style={{ height: 235, backgroundColor: "#140d20" }}>
                      <NixOrganicFace active={showStudio() && tab() === "face"} engine={preview} config={liveLook().face}
                        eyeColor={store.nixEyeColor()} eyeTint={liveLook().colors.eyes}
                        fitToContainer={true} testID="nix-kawaii-studio-face" />
                    </View>
                    <SelectField compact={true} testID="nix-kawaii-gesture" accessibilityLabel="Expressão da prévia"
                      items={KAWAII_GESTURES.map(value => ({ value, title: gestureLabels[value] }))}
                      value={gesture()} onChange={(value: KawaiiGesture) => gesture.set(value)} />
                    <View class="flex-row flex-wrap gap-2">
                      <ActionButton compact={true} label="Reproduzir" onPress={playGesture} />
                      <ActionButton compact={true} label={previewPaused() ? "Retomar" : "Pausar"} onPress={() => {
                        preview.pauseKawaii();
                        previewPaused.set(!previewPaused());
                      }} />
                      <ActionButton compact={true} label="Reiniciar" onPress={playGesture} />
                      <ActionButton compact={true} label="Pose principal" onPress={() => {
                        preview.poseKawaii(gesture());
                        previewPaused.set(true);
                      }} />
                    </View>
                  </If>
                </If>
              </SettingsBlock>

              {/* Comportamento em repouso */}
              <SettingsBlock look={liveLook()}>
                <Text class="text-xs font-bold text-muted-foreground pb-1">COMPORTAMENTO EM REPOUSO</Text>
                <SwitchRow testID="nix-face-natural-blinks" variant="flat" label="Piscadas naturais"
                  checked={draft().face.naturalBlinks} disabled={busy()}
                  onChange={checked => updateFace({ naturalBlinks: checked })} />
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Frequência dos movimentos ocasionais">
                  <SelectField compact={true} testID="nix-face-glance-freq" accessibilityLabel="Frequência dos movimentos ocasionais"
                    items={glanceFrequencyOptions} value={draft().face.idleGlanceFrequency}
                    onChange={value => updateFace({ idleGlanceFrequency: value })} />
                </SettingsRow>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Intensidade da movimentação" description={`${Math.round(draft().face.idleMotionIntensity * 100)}%`} last={true}>
                  <HorizontalValueSlider testID="nix-face-idle-motion" accessibilityLabel="Intensidade da movimentação"
                    min={30} max={140} step={10} value={Math.round(draft().face.idleMotionIntensity * 100)}
                    onChange={v => updateFace({ idleMotionIntensity: Math.round(v) / 100 })} />
                </SettingsRow>
              </SettingsBlock>

              {/* Física orgânica */}
              <SettingsBlock look={liveLook()}>
                <Text class="text-xs font-bold text-muted-foreground pb-1">FÍSICA ORGÂNICA</Text>
                <SwitchRow testID="nix-face-physics-enabled" variant="flat" label="Ativar física facial"
                  description="Spring Physics com inércia, overshoot, squash & stretch e follow-through."
                  checked={draft().face.physicsEnabled} disabled={busy()}
                  onChange={checked => updateFace({ physicsEnabled: checked })} />
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Intensidade da elasticidade" description={`${Math.round(draft().face.elasticityIntensity * 100)}%`}>
                  <HorizontalValueSlider testID="nix-face-elasticity" accessibilityLabel="Intensidade da elasticidade"
                    min={30} max={140} step={10} value={Math.round(draft().face.elasticityIntensity * 100)}
                    onChange={v => updateFace({ elasticityIntensity: Math.round(v) / 100 })} />
                </SettingsRow>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Intensidade da chacoalhadinha" description={`${Math.round(draft().face.jiggleIntensity * 100)}%`} last={true}>
                  <HorizontalValueSlider testID="nix-face-jiggle" accessibilityLabel="Intensidade da chacoalhadinha"
                    min={0} max={140} step={10} value={Math.round(draft().face.jiggleIntensity * 100)}
                    onChange={v => updateFace({ jiggleIntensity: Math.round(v) / 100 })} />
                </SettingsRow>
              </SettingsBlock>

              {/* Expressões contextuais */}
              <SettingsBlock look={liveLook()}>
                <Text class="text-xs font-bold text-muted-foreground pb-1">EXPRESSÕES CONTEXTUAIS</Text>
                <SwitchRow testID="nix-face-thinking-mode" variant="flat" label="Thinking Mode 3.0"
                  description="Ativado apenas quando a IA está realmente processando uma solicitação."
                  checked={draft().face.thinkingModeEnabled} disabled={busy()}
                  onChange={checked => updateFace({ thinkingModeEnabled: checked })} />
                <SwitchRow testID="nix-face-thinking-tongue" variant="flat" label="Exibir linguinha durante o pensamento"
                  checked={draft().face.showThinkingTongue} disabled={busy()}
                  onChange={checked => updateFace({ showThinkingTongue: checked })} />
                <SwitchRow testID="nix-face-thinking-dots" variant="flat" label="Exibir três pontinhos"
                  checked={draft().face.showThinkingDots} disabled={busy()}
                  onChange={checked => updateFace({ showThinkingDots: checked })} />
                <SwitchRow testID="nix-face-discovery" variant="flat" label="Expressão de descoberta"
                  description='Reação curta "Tive uma ideia!" ao chegar o primeiro trecho válido.'
                  checked={draft().face.discoveryEnabled} disabled={busy()}
                  onChange={checked => updateFace({ discoveryEnabled: checked })} />
                <SwitchRow testID="nix-face-voice-sync" variant="flat" label="Sincronizar boca com a voz"
                  checked={draft().face.voiceMouthSyncEnabled} disabled={busy()}
                  onChange={checked => updateFace({ voiceMouthSyncEnabled: checked })} />
              </SettingsBlock>

              {/* NIX Online Awareness — Indicação visual de atividade na internet */}
              <SettingsBlock look={liveLook()}>
                <Text class="text-xs font-bold text-muted-foreground pb-1">ONLINE AWARENESS (ATIVIDADE NA INTERNET)</Text>
                <SwitchRow
                  testID="nix-face-online-awareness"
                  variant="flat"
                  label="Indicação visual de atividade online"
                  description="Transita suavemente olhos, boca, língua, brilho e 3 pontinhos para azul-bebê apenas durante consultas reais à internet."
                  checked={draft().face.onlineAwarenessEnabled}
                  disabled={busy()}
                  onChange={checked => updateFace({ onlineAwarenessEnabled: checked })}
                />
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Cor do modo online" description={`${draft().face.onlineColorStart} → ${draft().face.onlineColorEnd}`}>
                  <SelectField
                    compact={true}
                    testID="nix-face-online-color-preset"
                    accessibilityLabel="Cor do modo online"
                    value={`${draft().face.onlineColorStart}|${draft().face.onlineColorEnd}`}
                    items={[
                      { value: `${DEFAULT_ONLINE_GRADIENT_START}|${DEFAULT_ONLINE_GRADIENT_END}`, title: "Azul-bebê padrão" },
                      { value: "#DFFAF6|#7CE5D8", title: "Turquesa suave" },
                      { value: "#E8ECFF|#A5B8FF", title: "Índigo suave" },
                      { value: "#E2F2FF|#7EC3FF", title: "Céu luminoso" },
                    ]}
                    onChange={(val) => {
                      const [start, end] = val.split("|");
                      if (start && end) updateFace({ onlineColorStart: start, onlineColorEnd: end });
                    }}
                  />
                </SettingsRow>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title="Velocidade da transição" description={`${draft().face.onlineTransitionMs} ms`}>
                  <HorizontalValueSlider
                    testID="nix-face-online-transition-ms"
                    accessibilityLabel="Velocidade da transição online"
                    min={700}
                    max={1200}
                    step={50}
                    value={draft().face.onlineTransitionMs}
                    onChange={v => updateFace({ onlineTransitionMs: Math.round(v) })}
                  />
                </SettingsRow>
                <View class="flex-row flex-wrap gap-2 pt-1">
                  <ActionButton
                    testID="nix-face-online-restore-default"
                    compact={true}
                    kind="quiet"
                    label="Restaurar azul-bebê padrão"
                    onPress={() =>
                      updateFace({
                        onlineColorStart: DEFAULT_ONLINE_GRADIENT_START,
                        onlineColorEnd: DEFAULT_ONLINE_GRADIENT_END,
                        onlineTransitionMs: DEFAULT_ONLINE_TRANSITION_MS,
                      })
                    }
                  />
                  <ActionButton
                    testID="nix-face-online-preview"
                    compact={true}
                    kind="primary"
                    label="Pré-visualizar transição"
                    onPress={() => {
                      store.backToFace();
                      triggerOrganicFaceDemo("online_transition");
                    }}
                  />
                </View>
              </SettingsBlock>

              {/* NIX Organic Sleeping Mode 1.0 */}
              <SettingsBlock look={liveLook()}>
                <Text class="text-xs font-bold text-muted-foreground pb-1">SLEEPING MODE (MODO DORMIR ORGÂNICO)</Text>
                <SwitchRow
                  testID="nix-sleep-mode-enabled"
                  variant="flat"
                  label="Ativar modo dormir"
                  description="Após inatividade, o NIX fica sonolento, adormece suavemente, respira com a pílula original e acorda ao interagir."
                  checked={draft().face.sleepModeEnabled}
                  disabled={busy()}
                  onChange={checked => updateFace({ sleepModeEnabled: checked })}
                />
                <SettingsRow
                  inline={props.sideBySide}
                  look={liveLook()}
                  title="Adormecer após"
                  description={`${draft().face.sleepAfterMinutes} ${draft().face.sleepAfterMinutes === 1 ? "minuto" : "minutos"} (fases anteriores proporcionais)`}
                >
                  <SelectField
                    compact={true}
                    testID="nix-sleep-after-minutes"
                    accessibilityLabel="Adormecer após"
                    value={
                      [1, 3, 5, 10, 15].includes(draft().face.sleepAfterMinutes)
                        ? String(draft().face.sleepAfterMinutes)
                        : "custom"
                    }
                    items={[
                      { value: "1", title: "1 minuto" },
                      { value: "3", title: "3 minutos" },
                      { value: "5", title: "5 minutos (padrão)" },
                      { value: "10", title: "10 minutos" },
                      { value: "15", title: "15 minutos" },
                      { value: "custom", title: "Personalizado" },
                    ]}
                    onChange={(val) => {
                      if (val === "custom") {
                        if ([1, 3, 5, 10, 15].includes(draft().face.sleepAfterMinutes)) {
                          updateFace({ sleepAfterMinutes: 7 });
                        }
                        return;
                      }
                      const parsed = Number(val);
                      if (Number.isFinite(parsed)) updateFace({ sleepAfterMinutes: parsed });
                    }}
                  />
                </SettingsRow>
                <If when={![1, 3, 5, 10, 15].includes(draft().face.sleepAfterMinutes)}>
                  <SettingsRow
                    inline={props.sideBySide}
                    look={liveLook()}
                    title="Tempo personalizado"
                    description={`${draft().face.sleepAfterMinutes} min`}
                  >
                    <HorizontalValueSlider
                      testID="nix-sleep-custom-minutes"
                      accessibilityLabel="Tempo personalizado para adormecer"
                      min={1}
                      max={60}
                      step={1}
                      value={draft().face.sleepAfterMinutes}
                      onChange={v => updateFace({ sleepAfterMinutes: Math.round(v) })}
                    />
                  </SettingsRow>
                </If>
                <SwitchRow
                  testID="nix-sleep-show-zzz"
                  variant="flat"
                  label="Exibir Zzz flutuantes"
                  checked={draft().face.sleepShowZzz}
                  disabled={busy()}
                  onChange={checked => updateFace({ sleepShowZzz: checked })}
                />
                <SwitchRow
                  testID="nix-sleep-breathing-enabled"
                  variant="flat"
                  label="Ativar animação de respiração"
                  description="Anima suavemente a boquinha original em formato de pílula sem alterar sua identidade."
                  checked={draft().face.sleepBreathingEnabled}
                  disabled={busy()}
                  onChange={checked => updateFace({ sleepBreathingEnabled: checked })}
                />
                <SwitchRow
                  testID="nix-sleep-drowsy-enabled"
                  variant="flat"
                  label="Ativar fase sonolenta"
                  checked={draft().face.sleepDrowsyEnabled}
                  disabled={busy()}
                  onChange={checked => updateFace({ sleepDrowsyEnabled: checked })}
                />
                <SwitchRow
                  testID="nix-sleep-wakeup-enabled"
                  variant="flat"
                  label="Ativar animação de despertar"
                  checked={draft().face.sleepWakeUpEnabled}
                  disabled={busy()}
                  onChange={checked => updateFace({ sleepWakeUpEnabled: checked })}
                />
                <SettingsRow
                  inline={props.sideBySide}
                  look={liveLook()}
                  title="Intensidade da respiração"
                  description={`${Math.round(draft().face.sleepBreathIntensity * 100)}%`}
                >
                  <HorizontalValueSlider
                    testID="nix-sleep-breath-intensity"
                    accessibilityLabel="Intensidade da respiração"
                    min={30}
                    max={150}
                    step={10}
                    value={Math.round(draft().face.sleepBreathIntensity * 100)}
                    onChange={v => updateFace({ sleepBreathIntensity: Math.round(v) / 100 })}
                  />
                </SettingsRow>
                <SettingsRow
                  inline={props.sideBySide}
                  look={liveLook()}
                  title="Velocidade da respiração"
                  description={`${(4.0 / Math.max(0.6, draft().face.sleepBreathSpeed)).toFixed(1)}s por ciclo`}
                >
                  <HorizontalValueSlider
                    testID="nix-sleep-breath-speed"
                    accessibilityLabel="Velocidade da respiração"
                    min={60}
                    max={150}
                    step={10}
                    value={Math.round(draft().face.sleepBreathSpeed * 100)}
                    onChange={v => updateFace({ sleepBreathSpeed: Math.round(v) / 100 })}
                  />
                </SettingsRow>
                <SettingsRow
                  inline={props.sideBySide}
                  look={liveLook()}
                  title="Intensidade dos movimentos dos Zzz"
                  description={`${Math.round(draft().face.sleepZzzIntensity * 100)}%`}
                >
                  <HorizontalValueSlider
                    testID="nix-sleep-zzz-intensity"
                    accessibilityLabel="Intensidade dos movimentos dos Zzz"
                    min={30}
                    max={150}
                    step={10}
                    value={Math.round(draft().face.sleepZzzIntensity * 100)}
                    onChange={v => updateFace({ sleepZzzIntensity: Math.round(v) / 100 })}
                  />
                </SettingsRow>
                <Text class="text-xs font-semibold text-muted-foreground pt-2 pb-1">PRÉ-VISUALIZAÇÃO DO MODO DORMIR (SIMULAÇÃO VISUAL)</Text>
                <View class="flex-row flex-wrap gap-1.5">
                  <ActionButton
                    testID="nix-sleep-demo-full"
                    compact={true}
                    kind="primary"
                    label="▶ Animação completa"
                    onPress={() => runFaceDemo("sleep_full")}
                  />
                  <ActionButton
                    testID="nix-sleep-demo-drowsy"
                    compact={true}
                    label="Demonstrar sonolência"
                    onPress={() => runFaceDemo("sleep_drowsy")}
                  />
                  <ActionButton
                    testID="nix-sleep-demo-falling"
                    compact={true}
                    label="Demonstrar adormecimento"
                    onPress={() => runFaceDemo("sleep_falling")}
                  />
                  <ActionButton
                    testID="nix-sleep-demo-sleeping"
                    compact={true}
                    label="Demonstrar sono"
                    onPress={() => runFaceDemo("sleep_sleeping")}
                  />
                  <ActionButton
                    testID="nix-sleep-demo-wakeup"
                    compact={true}
                    label="Demonstrar despertar"
                    onPress={() => runFaceDemo("sleep_wakeup")}
                  />
                </View>
              </SettingsBlock>

              {/* NIX Contextual Expression Engine 1.0 */}
              <SettingsBlock look={liveLook()}>
                <Text class="text-xs font-bold text-muted-foreground pb-1">
                  EXPRESSÕES CONTEXTUAIS (PERSONALIDADE NO ROSTO)
                </Text>
                <SwitchRow
                  testID="nix-ctx-expr-enabled"
                  variant="flat"
                  label="Ativar expressões contextuais"
                  description="Permite que os olhos e a pílula original expressem o significado da conversa (sem alterar a geometria oficial nem criar emoções aleatórias)."
                  checked={nixExpressionSettings().enabled}
                  disabled={busy()}
                  onChange={(enabled) => updateNixExpressionSettings({ enabled })}
                />
                <SettingsRow
                  inline={props.sideBySide}
                  look={liveLook()}
                  title="Nível de expressividade"
                  description={EXPRESSIVITY_LEVEL_PRESETS[nixExpressionSettings().level].summary}
                >
                  <View class="flex-row flex-wrap gap-1.5">
                    <Each of={["discreet", "natural", "expressive"] as ExpressivityLevel[]}>{(lvl) => (
                      <ActionButton
                        testID={`nix-ctx-expr-level-${lvl()}`}
                        compact={true}
                        kind={nixExpressionSettings().level === lvl() ? "primary" : "quiet"}
                        label={EXPRESSIVITY_LEVEL_PRESETS[lvl()].label}
                        onPress={() => selectNixExpressivityLevel(lvl())}
                      />
                    )}</Each>
                  </View>
                </SettingsRow>
                <SettingsRow
                  inline={props.sideBySide}
                  look={liveLook()}
                  title="Intensidade geral"
                  description={`${nixExpressionSettings().intensity}%`}
                >
                  <HorizontalValueSlider
                    testID="nix-ctx-expr-intensity"
                    accessibilityLabel="Intensidade geral das expressões contextuais"
                    min={20}
                    max={100}
                    step={5}
                    value={nixExpressionSettings().intensity}
                    onChange={(v) => updateNixExpressionSettings({ intensity: Math.round(v) })}
                  />
                </SettingsRow>
                <SettingsRow
                  inline={props.sideBySide}
                  look={liveLook()}
                  title="Frequência de expressões"
                  description={`${nixExpressionSettings().frequency}%`}
                >
                  <HorizontalValueSlider
                    testID="nix-ctx-expr-frequency"
                    accessibilityLabel="Frequência de expressões contextuais"
                    min={10}
                    max={100}
                    step={5}
                    value={nixExpressionSettings().frequency}
                    onChange={(v) => updateNixExpressionSettings({ frequency: Math.round(v) })}
                  />
                </SettingsRow>
                <SettingsRow
                  inline={props.sideBySide}
                  look={liveLook()}
                  title="Espontaneidade facial"
                  description={`${nixExpressionSettings().spontaneity}% (variações naturais controladas)`}
                >
                  <HorizontalValueSlider
                    testID="nix-ctx-expr-spontaneity"
                    accessibilityLabel="Espontaneidade facial"
                    min={0}
                    max={100}
                    step={5}
                    value={nixExpressionSettings().spontaneity}
                    onChange={(v) => updateNixExpressionSettings({ spontaneity: Math.round(v) })}
                  />
                </SettingsRow>
                <SwitchRow
                  testID="nix-ctx-expr-receptive"
                  variant="flat"
                  label="Reações às mensagens recebidas"
                  description="Reage suavemente ao sentido do que você disse antes/durante o início da resposta."
                  checked={nixExpressionSettings().receptiveEnabled}
                  disabled={!nixExpressionSettings().enabled}
                  onChange={(receptiveEnabled) => updateNixExpressionSettings({ receptiveEnabled })}
                />
                <SwitchRow
                  testID="nix-ctx-expr-expressive"
                  variant="flat"
                  label="Expressões durante as próprias respostas"
                  description="Acompanha visualmente o tom do que o NIX está respondendo."
                  checked={nixExpressionSettings().expressiveEnabled}
                  disabled={!nixExpressionSettings().enabled}
                  onChange={(expressiveEnabled) => updateNixExpressionSettings({ expressiveEnabled })}
                />
                <SwitchRow
                  testID="nix-ctx-expr-voice"
                  variant="flat"
                  label="Expressões durante conversação por voz"
                  description="Mantém os olhos expressivos enquanto a boca acompanha o áudio real."
                  checked={nixExpressionSettings().voiceExpressionsEnabled}
                  disabled={!nixExpressionSettings().enabled}
                  onChange={(voiceExpressionsEnabled) =>
                    updateNixExpressionSettings({ voiceExpressionsEnabled })
                  }
                />
                <SwitchRow
                  testID="nix-ctx-expr-serious"
                  variant="flat"
                  label="Reduzir movimentos em conversas sérias"
                  description="Prioriza expressão calma/atenciosa em desabafos e assuntos sérios."
                  checked={nixExpressionSettings().reduceInSeriousMode}
                  disabled={!nixExpressionSettings().enabled}
                  onChange={(reduceInSeriousMode) =>
                    updateNixExpressionSettings({ reduceInSeriousMode })
                  }
                />
                <SwitchRow
                  testID="nix-ctx-expr-diag"
                  variant="flat"
                  label="Modo de diagnóstico expressivo (desenvolvimento)"
                  description="Registra apenas tipo, intensidade, origem e motivo de fallback (nunca grava conversas privadas)."
                  checked={nixExpressionSettings().diagnosticsEnabled}
                  onChange={(diagnosticsEnabled) =>
                    updateNixExpressionSettings({ diagnosticsEnabled })
                  }
                />

                <Text class="text-xs font-semibold text-muted-foreground pt-2 pb-1">
                  PRÉVIA DAS EXPRESSÕES (GEOMETRIA OFICIAL DO NIX)
                </Text>
                <View class="flex-row flex-wrap gap-1.5">
                  <Each of={AUTHORIZED_CONTEXTUAL_EXPRESSIONS}>{(exprType) => (
                    <ActionButton
                      testID={`nix-ctx-preview-${exprType()}`}
                      compact={true}
                      kind={exprType() === "neutral" ? "quiet" : "primary"}
                      label={CONTEXTUAL_EXPRESSION_CATALOG[exprType()].labelPt}
                      onPress={() => triggerContextualExpressionPreview(exprType())}
                    />
                  )}</Each>
                </View>

                <View class="flex-row flex-wrap gap-2 pt-2">
                  <ActionButton
                    testID="nix-ctx-expr-reset"
                    compact={true}
                    kind="quiet"
                    label="Restaurar expressões padrão"
                    onPress={() => resetNixExpressionSettings()}
                  />
                </View>

                <If when={nixExpressionSettings().diagnosticsEnabled}>
                  <View class="rounded-xl border border-border p-2.5 gap-1 mt-2">
                    <View class="flex-row items-center justify-between">
                      <Text class="text-xs font-semibold text-foreground">
                        Diagnóstico Expressivo (recente)
                      </Text>
                      <ActionButton
                        compact={true}
                        kind="quiet"
                        label="Limpar"
                        onPress={() => nixExpressionCoordinator.clearDiagnostics()}
                      />
                    </View>
                    <If
                      when={nixExpressionDiagnostics().length > 0}
                      else={
                        <Text class="text-xs text-muted-foreground">
                          Nenhum evento expressivo registrado ainda nesta sessão.
                        </Text>
                      }
                    >
                      <View class="gap-1">
                        <Each of={nixExpressionDiagnostics().slice(0, 6)}>{(d) => (
                          <Text class="text-[11px] text-muted-foreground">
                            {`[${d().operationalState}] rec=${d().receptiveType ?? "-"} resp=${d().responseType ?? "-"} · int=${d().intensity} · ${d().durationMs}ms · src=${d().source}${d().fallbackReason ? ` · fallback=${d().fallbackReason}` : ""}`}
                          </Text>
                        )}</Each>
                      </View>
                    </If>
                  </View>
                </If>
              </SettingsBlock>
            </View>
          </If>
          <If when={tab() !== "face"}>
          <SettingsBlock look={liveLook()}>
            <If when={tab() === "colors"} else={
              <>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title={fontLabel()}>
                  <SelectField compact={true} accessibilityLabel={fontLabel()} value={draft().font}
                    items={nixLookFonts.map(font => ({ value: font, title: fontLabels[font]() }))}
                    onChange={font => draft.update(current => ({ ...current, font }))} />
                </SettingsRow>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title={textSize()} description={`${draft().scale}%`}>
                  <HorizontalValueSlider testID="nix-look-text-size" accessibilityLabel={textSize()}
                    min={0} max={textScales.length - 1} step={1} value={textScales.indexOf(draft().scale)}
                    onChange={index => draft.update(current => ({ ...current, scale: textScales[Math.round(index)] ?? 100 }))} />
                </SettingsRow>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title={weightLabel()}>
                  <SelectField compact={true} accessibilityLabel={weightLabel()} value={draft().bold ? "bold" : "normal"}
                    items={[
                      { value: "normal", title: localized("普通", "Regular", "Normal") },
                      { value: "bold", title: localized("加粗", "Bold", "Negrito") },
                    ]} onChange={weight => draft.update(current => ({ ...current, bold: weight === "bold" }))} />
                </SettingsRow>
                {colorField("foreground", () => token("foreground"))}
                <SettingsRow inline={props.sideBySide} look={liveLook()} title={nameLabel()}>
                  <Input testID="nix-look-name" accessibilityLabel={nameLabel()} maxLength={28} value={draft().name}
                    placeholder="NIX.AI" onChange={event => draft.update(current => ({ ...current, name: event.value }))}
                    class="h-11 rounded-xl border border-input bg-muted px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring" />
                </SettingsRow>
                <SettingsRow inline={props.sideBySide} look={liveLook()} title={t("language")}
                  description={t("currentlyActive", { value: languageNames[store.effectiveLocale()] })} note={t("languageDescription")} last={true}>
                  <SelectField compact={true} testID="language-select" accessibilityLabel={t("language")}
                    items={languageItems()} value={store.languagePreference()}
                    onChange={language => void store.setLanguagePreference(language)} />
                </SettingsRow>
              </>
            }>
              <SettingsRow inline={props.sideBySide} look={liveLook()} title={themeLabel()} description={t("currentlyActive", {
                value: t(store.appearance() === "dark" ? "appearanceOptionDark" : "appearanceOptionLight"),
              })}>
                <SelectField compact={true} testID="appearance-mode" accessibilityLabel={themeLabel()}
                  items={appearanceOptions()} value={store.appearanceMode()} onChange={value => store.setAppearance(value)} />
              </SettingsRow>
              {colorField("accent", () => token("manager-selected-fg"))}
              {colorField("background", () => token("background"))}
              {colorField("surface", () => token("manager-glass"))}
              <SettingsRow inline={props.sideBySide} look={liveLook()} title={eyeLabel()} last={false}>
                <SelectField compact={true} testID="nix-look-eye-mode" accessibilityLabel={eyeLabel()}
                  items={[...nixEyeColors, "custom" as const].map(value => ({ value, title: eyeColorLabels[value]() }))}
                  value={eyeMode()} disabled={busy()} onChange={selectEye} />
              </SettingsRow>
              <If when={eyeMode() === "custom"}>{colorField("eyes", fallbackEye)}</If>
              <View class="pt-1">
                <SwitchRow
                  testID="nix-look-show-conversation-bar"
                  variant="flat"
                  label={localized("显示对话侧栏", "Show conversation panel", "Exibir painel de conversa")}
                  description={localized(
                    "在主界面显示或隐藏紧凑侧边对话面板，不影响 AI 引擎或历史记录。",
                    "Show or hide Compact Side Chat (left side in landscape, bottom in portrait) without disabling AI or clearing history.",
                    "Ativa ou oculta o Compact Side Chat (lateral em paisagem, inferior em retrato) sem desativar a IA nem apagar o histórico.",
                  )}
                  checked={draft().showConversationBar}
                  disabled={busy()}
                  onChange={(checked) => {
                    const next = { ...draft(), showConversationBar: checked };
                    draft.set(next);
                    applyLook(next);
                  }}
                />
                <SwitchRow
                  testID="nix-look-immersive-fullscreen"
                  variant="flat"
                  label={localized("沉浸式全屏", "Immersive fullscreen", "Tela cheia imersiva")}
                  description={localized(
                    "隐藏主屏幕系统栏，通过系统手势随时呼出。",
                    "Hide system bars on the main screen (swipe from edge anytime to reveal).",
                    "Ocupa toda a tela sem molduras artificiais e oculta as barras do sistema (deslize da borda para recuperar).",
                  )}
                  checked={draft().immersiveFullscreen}
                  disabled={busy()}
                  onChange={(checked) => {
                    const next = { ...draft(), immersiveFullscreen: checked };
                    draft.set(next);
                    applyLook(next);
                  }}
                />
                <SwitchRow
                  testID="nix-look-show-system-bars"
                  variant="flat"
                  label={localized("显示系统栏", "Show system bars", "Exibir barras do sistema")}
                  description={localized(
                    "保持状态栏和导航栏可见，保留无边框背景。",
                    "Keep status and navigation bars visible while preserving edge-to-edge background.",
                    "Mantém barra de status e navegação visíveis preservando o fundo edge-to-edge.",
                  )}
                  checked={!draft().immersiveFullscreen}
                  disabled={busy()}
                  onChange={(checked) => {
                    const next = { ...draft(), immersiveFullscreen: !checked };
                    draft.set(next);
                    applyLook(next);
                  }}
                />
              </View>
            </If>
          </SettingsBlock>
          </If>
          <If when={error()}><Text role="alert" class="text-destructive text-sm">{error()}</Text></If>
          <View class="flex-row flex-wrap gap-2">
            <ActionButton testID="nix-look-apply" compact={true} kind="primary" disabled={busy()} onPress={apply}
              label={localized("应用", "Apply", "Aplicar aparência")} />
            <ActionButton compact={true} disabled={busy()} onPress={restore}
              label={localized("恢复默认", "Restore defaults", "Restaurar padrão")} />
          </View>
        </View>
        <SettingsCompanionCard sideBySide={props.sideBySide} color={eyeColor()} closed={blinking()} look={liveLook()}
          title={draft().name.trim() || localized("你的 NIX", "Your NIX", "Seu NIX")}
          detail={eyeMode() === "original" ? localized("原色眼睛", "Original eyes", "Olhos originais") : eyeColorLabels[eyeMode()]()}
          label={localized("测试眨眼", "Test blink", "Testar piscada")} testID="nix-look-test-blink" onPress={blink} />
      </View>
      <NixColorPickerDialog
        open={activePicker() !== null}
        title={activePicker()?.title ?? ""}
        colorKey={activePicker()?.key ?? "accent"}
        initialColor={activePicker()?.initialHex ?? "#a882ff"}
        previewLook={liveLook()}
        previewEyeColor={eyeColor()}
        onLiveChange={handlePickerLiveChange}
        onConfirm={handlePickerConfirm}
        onCancel={handlePickerCancel}
      />
    </View>
  );
}
