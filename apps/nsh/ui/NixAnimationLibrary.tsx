import { computed, effect, lifecycle, signal, Text, View, windowSize } from "nsh";
import { localized } from "../i18n";
import { findNixCatalogEntry, nixCatalog } from "../nix-catalog-animations";
import { getNixSceneSpec, sampleNixScene } from "../nix-interactions";
import { ActionButton, Panel, TextField } from "./Controls";
import { ConnectedSegmentPills } from "./SettingsControls";
import { RobotFace } from "./RobotFace";
import type { NixEyeColor } from "../nix-eye-style";

const previewInsets = { top: 0, bottom: 0, left: 0, right: 0 };

export function NixAnimationLibrary(props: { eyeColor: NixEyeColor; onClose: () => void }) {
  const selection = signal(0);
  const started = signal(Date.now());
  const elapsed = signal(0);
  const query = signal("");
  const invalidQuery = signal(false);
  const landscape = () => windowSize().width >= 650;
  const entry = () => nixCatalog[selection()];
  const frame = computed(() => sampleNixScene(entry().id, elapsed()));
  const faceState = computed(() => ({ expression: getNixSceneSpec(entry().id).expression, gaze: { x: 0, y: 0 }, blinkProgress: 0 }));

  effect(() => {
    if (lifecycle() !== "active") return;
    const began = started();
    const duration = entry().ms;
    const timer = setInterval(() => {
      const time = Math.min(duration, Date.now() - began);
      elapsed.set(time);
      if (time >= duration) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  });

  function play(ordinal: number) {
    if (!Number.isInteger(ordinal) || !nixCatalog[ordinal]) return;
    selection.set(ordinal);
    invalidQuery.set(false);
    elapsed.set(0);
    started.set(Date.now());
  }

  function jump() {
    const value = query().trim().toUpperCase().replace(/\.PAG$/, "");
    const byCode = findNixCatalogEntry(`catalog:${value}`);
    const ordinal = byCode?.ordinal ?? (/^\d+$/.test(value) ? Number(value) - 1 : -1);
    if (ordinal < 0 || ordinal >= nixCatalog.length) {
      invalidQuery.set(true);
      return;
    }
    query.set("");
    play(ordinal);
  }

  return (
    <Panel open={true} wide={true} height={410} title={localized("动画库", "Animations", "Animações")} onClose={props.onClose}>
      <View class={landscape() ? "flex-row items-start gap-4" : "gap-3"}>
        <View class={`${landscape() ? "flex-1 min-w-0" : "w-full"} relative overflow-hidden rounded-2xl bg-stage-bg`} style={{ height: 196 }}>
          <RobotFace state={faceState()} eyeColor={props.eyeColor} insets={previewInsets} shift={{ dx: 0, dy: 0 }} sceneMotion={{
            focus: frame().gaze, weight: frame().weight, blink: frame().blink, lift: frame().lift,
            eyes: frame().eyes && { ...frame().eyes!, weight: frame().weight },
          }} />
        </View>
        <View class={landscape() ? "w-[280px] gap-3" : "gap-3"}>
          <Text testID="nix-animation-position" class="text-foreground text-sm font-semibold">
            {`${selection() + 1} / ${nixCatalog.length} · ${entry().ref}`}
          </Text>
          <ConnectedSegmentPills options={[
            { id: "prev", testID: "nix-animation-previous", active: false, label: localized("上一段", "Previous", "Anterior"),
              disabled: selection() === 0, onPress: () => play(selection() - 1) },
            { id: "replay", testID: "nix-animation-replay", active: true, label: localized("重播", "Replay", "Repetir"),
              onPress: () => play(selection()) },
            { id: "next", testID: "nix-animation-next", active: false, label: localized("下一段", "Next", "Próxima"),
              disabled: selection() === nixCatalog.length - 1, onPress: () => play(selection() + 1) },
          ]} />
          <View class="flex-row items-end gap-2">
            <View class="flex-1">
              <TextField testID="nix-animation-query" compact={true} value={query()} maxLength={14}
                label={localized("编号或文件代码", "Number or file code", "Número ou código do arquivo")}
                onChange={(value) => { query.set(value); invalidQuery.set(false); }} onSubmit={jump} />
            </View>
            <ActionButton testID="nix-animation-jump" compact={true} kind="primary"
              label={localized("跳转", "Go", "Ir")} onPress={jump} disabled={!query().trim()} />
          </View>
          <If when={invalidQuery()}>
            <Text role="alert" class="text-destructive text-sm">
              {localized("找不到这段动画。", "Animation not found.", "Animação não encontrada.")}
            </Text>
          </If>
        </View>
      </View>
    </Panel>
  );
}
