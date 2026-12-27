import {
  Canvas,
  computed,
  effect,
  keyboardFrame,
  reduceMotion,
  safeAreaInsets,
  Scroll,
  signal,
  Text,
  token,
  View,
  windowSize,
  type GestureResponderEvent,
  type TouchPoint,
} from "nsh";
import { Button, Dialog } from "nsh/base";
import { localized } from "../i18n";
import {
  computeColorPickerLayout,
  hexToHsv,
  hsvToHex,
  hsToWheelPoint,
  nixColorPresets,
  parseCssColorToHex,
  wheelPointToHs,
  type NixHsvColor,
} from "../nix-color-wheel";
import type { NixLook, NixLookColor } from "../nix-look";
import { ActionButton, HorizontalValueSlider } from "./Controls";
import { NixSettingsEyes } from "./SettingsControls";

const WHEEL_SEGMENTS = 72;
const WHEEL_PADDING = 8;

export function NixColorPickerDialog(props: {
  open: boolean;
  title: string;
  colorKey: NixLookColor;
  initialColor: string;
  previewLook: NixLook;
  previewEyeColor: string;
  onLiveChange: (hex: string) => void;
  onConfirm: (hex: string) => void;
  onCancel: () => void;
}) {
  const hsv = signal<NixHsvColor>({ h: 260, s: 0.5, v: 0.95 });
  const insets = safeAreaInsets();
  const layout = computed(() =>
    computeColorPickerLayout(
      windowSize().width,
      windowSize().height,
      insets(),
      keyboardFrame().height,
    ),
  );

  let activeTouchId: number | null = null;
  let startPageX = 0;
  let startPageY = 0;
  let startLocalX = 0;
  let startLocalY = 0;

  effect(() => {
    if (!props.open) return;
    const normalized = parseCssColorToHex(props.initialColor);
    hsv.set(hexToHsv(normalized));
    activeTouchId = null;
  });

  const currentHex = computed(() => {
    const { h, s, v } = hsv();
    return hsvToHex(h, s, v);
  });

  const updateHsv = (next: NixHsvColor) => {
    hsv.set(next);
    props.onLiveChange(hsvToHex(next.h, next.s, next.v));
  };

  const applyWheelPoint = (localX: number, localY: number) => {
    const { h, s } = wheelPointToHs(localX, localY, layout().wheelSize, WHEEL_PADDING);
    const current = hsv();
    const v = current.v < 0.12 ? 0.85 : current.v;
    updateHsv({ h, s, v });
  };

  const resolveTouch = (ev: GestureResponderEvent): TouchPoint | null => {
    if (activeTouchId === null) return null;
    if (Array.isArray(ev.touches) && ev.touches.length > 0) {
      return ev.touches.find((item) => item.identifier === activeTouchId) ?? null;
    }
    return ev.identifier === activeTouchId ? ev : null;
  };

  const brightnessPercent = () => Math.round(hsv().v * 100);
  const wheelLabel = () => localized("色轮", "Color wheel", "Roda de cores");
  const brightnessLabel = () => localized("亮度", "Brightness", "Brilho");
  const cancelLabel = () => localized("取消", "Cancel", "Cancelar");
  const confirmLabel = () => localized("确认保存", "Confirm", "Confirmar");

  const previewCardBg = () => props.previewLook.colors.surface ?? token("manager-glass");
  const previewText = () => props.previewLook.colors.foreground ?? token("foreground");
  const previewAccent = () => props.previewLook.colors.accent ?? token("manager-selected-fg");

  const wheelCanvas = () => (
    <Canvas
      testID="nix-color-wheel"
      accessibilityLabel={wheelLabel()}
      style={{
        width: layout().wheelSize,
        height: layout().wheelSize,
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(ev) => {
        activeTouchId = ev.identifier;
        startPageX = ev.pageX;
        startPageY = ev.pageY;
        startLocalX = ev.locationX;
        startLocalY = ev.locationY;
        applyWheelPoint(ev.locationX, ev.locationY);
        return true;
      }}
      onResponderMove={(ev) => {
        const point = resolveTouch(ev);
        if (!point) return;
        const localX = startLocalX + (point.pageX - startPageX);
        const localY = startLocalY + (point.pageY - startPageY);
        applyWheelPoint(localX, localY);
      }}
      onResponderEnd={() => {
        activeTouchId = null;
      }}
      onResponderRelease={() => {
        activeTouchId = null;
      }}
      onResponderTerminate={() => {
        activeTouchId = null;
      }}
      draw={(cx, size) => {
        const w = size.width || layout().wheelSize;
        const h = size.height || layout().wheelSize;
        const wheelDim = Math.min(w, h);
        const cx0 = w / 2;
        const cy0 = h / 2;
        const radius = Math.max(12, wheelDim / 2 - WHEEL_PADDING);
        const state = hsv();

        cx.clearRect(0, 0, w, h);

        // Desenha a roda com setores angulares + gradiente radial (primitivas suportadas no NSH Android).
        const step = (Math.PI * 2) / WHEEL_SEGMENTS;
        for (let i = 0; i < WHEEL_SEGMENTS; i++) {
          const deg = (i * 360) / WHEEL_SEGMENTS;
          const a0 = i * step;
          const a1 = (i + 1) * step + 0.025;
          cx.beginPath();
          cx.moveTo(cx0, cy0);
          cx.arc(cx0, cy0, radius, a0, a1);
          cx.closePath();
          cx.fillStyle = hsvToHex(deg, 1, 1);
          cx.fill();
        }

        // Centro branco para saturação contínua de 0 no centro até 1 na borda.
        const satGrad = cx.createRadialGradient(cx0, cy0, 0, cx0, cy0, radius);
        satGrad.addColorStop(0, "rgba(255,255,255,1)");
        satGrad.addColorStop(1, "rgba(255,255,255,0)");
        cx.beginPath();
        cx.arc(cx0, cy0, radius, 0, Math.PI * 2);
        cx.closePath();
        cx.fillStyle = satGrad;
        cx.fill();

        // Véu escuro proporcional ao brilho (V) escolhido no controle.
        if (state.v < 0.999) {
          cx.beginPath();
          cx.arc(cx0, cy0, radius, 0, Math.PI * 2);
          cx.closePath();
          cx.fillStyle = `rgba(0,0,0,${(1 - state.v).toFixed(3)})`;
          cx.fill();
        }

        // Borda externa sutil para separar a roda do fundo do diálogo.
        cx.beginPath();
        cx.arc(cx0, cy0, radius, 0, Math.PI * 2);
        cx.strokeStyle = token("border");
        cx.lineWidth = 2;
        cx.stroke();

        // Marcador de seleção com duplo contraste (anel escuro + branco + cor ativa).
        const marker = hsToWheelPoint(state.h, state.s, wheelDim, WHEEL_PADDING);
        const mx = cx0 - wheelDim / 2 + marker.x;
        const my = cy0 - wheelDim / 2 + marker.y;
        cx.beginPath();
        cx.arc(mx, my, 11, 0, Math.PI * 2);
        cx.fillStyle = currentHex();
        cx.fill();
        cx.lineWidth = 3;
        cx.strokeStyle = "#ffffff";
        cx.stroke();
        cx.beginPath();
        cx.arc(mx, my, 12.5, 0, Math.PI * 2);
        cx.lineWidth = 1.5;
        cx.strokeStyle = "rgba(0,0,0,0.55)";
        cx.stroke();
      }}
    />
  );

  const controlsColumn = () => (
    <View class={layout().sideBySide ? "flex-1 min-w-0 gap-2 justify-between" : "w-full gap-2.5"}>
      <View
        testID="nix-color-picker-preview"
        class="flex-row items-center gap-2.5 rounded-2xl border border-manager-line px-3 py-2"
        style={{ backgroundColor: previewCardBg() }}
      >
        <NixSettingsEyes small={true} color={props.previewEyeColor} />
        <View class="flex-1 min-w-0 gap-0.5">
          <Text class="text-sm font-semibold" style={{ color: previewText(), numberOfLines: 1 }}>
            {props.title}
          </Text>
          <View class="flex-row items-center gap-2">
            <View
              class="h-4 w-4 rounded-full border border-manager-line"
              style={{ backgroundColor: currentHex() }}
            />
            <Text class="text-xs font-mono font-semibold" style={{ color: previewAccent() }}>
              {currentHex().toUpperCase()}
            </Text>
          </View>
        </View>
      </View>

      <View class="gap-1">
        <View class="flex-row items-center justify-between">
          <Text class="text-xs font-semibold text-foreground">{brightnessLabel()}</Text>
          <Text class="text-xs font-mono text-muted-foreground">{brightnessPercent()}%</Text>
        </View>
        <HorizontalValueSlider
          testID="nix-color-brightness"
          accessibilityLabel={brightnessLabel()}
          min={10}
          max={100}
          step={1}
          value={brightnessPercent()}
          onChange={(percent) => {
            const current = hsv();
            updateHsv({ ...current, v: Math.max(0.1, Math.min(1, percent / 100)) });
          }}
        />
      </View>

      <View class="flex-row flex-wrap items-center gap-1.5">
        <Each of={nixColorPresets} key={(hex) => hex}>
          {(hex) => (
            <Button
              testID={`nix-color-preset-${hex().slice(1)}`}
              accessibilityLabel={`${localized("预设颜色", "Preset color", "Cor sugerida")} ${hex()}`}
              selected={currentHex() === hex()}
              onPress={() => updateHsv(hexToHsv(hex()))}
              class="h-8 w-8 rounded-full border-2 active:opacity-75 focus:border-ring"
              style={{
                backgroundColor: hex(),
                borderColor: currentHex() === hex() ? token("foreground") : token("manager-line"),
              }}
            />
          )}
        </Each>
      </View>
    </View>
  );

  return (
    <Dialog
      open={props.open}
      animation={reduceMotion() ? "none" : "fade"}
      presentation="fullScreen"
      onOpenChange={(event) => {
        if (!event.open) props.onCancel();
      }}
      closeOnEscape={true}
      closeOnSwipe={false}
      closeOnBackdropPress={true}
      class="m-auto rounded-3xl border border-border bg-popover"
      backdropClass="bg-backdrop"
      style={{
        width: layout().dialogWidth,
        height: layout().dialogHeight,
        marginBottom: keyboardFrame().height,
        padding: layout().compact ? 12 : 16,
      }}
    >
      <View testID="nix-color-picker-dialog" class="flex-1 min-h-0 gap-2.5 justify-between">
        <View class="shrink-0 flex-row items-center justify-between gap-2">
          <Text role="header" class="flex-1 min-w-0 text-base font-bold text-foreground" style={{ numberOfLines: 1 }}>
            {props.title}
          </Text>
          <Text class="text-xs font-mono text-muted-foreground">{currentHex().toUpperCase()}</Text>
        </View>

        <Scroll class="flex-1 min-h-0" contentClass="grow justify-center">
          <View class={layout().sideBySide ? "flex-row items-center gap-3.5" : "items-center gap-3"}>
            <View class="items-center justify-center shrink-0">
              {wheelCanvas()}
            </View>
            {controlsColumn()}
          </View>
        </Scroll>

        <View class="shrink-0 flex-row items-center justify-end gap-2">
          <ActionButton
            testID="nix-color-picker-cancel"
            compact={true}
            label={cancelLabel()}
            onPress={() => props.onCancel()}
          />
          <ActionButton
            testID="nix-color-picker-confirm"
            compact={true}
            kind="primary"
            label={confirmLabel()}
            onPress={() => props.onConfirm(currentHex())}
          />
        </View>
      </View>
    </Dialog>
  );
}
