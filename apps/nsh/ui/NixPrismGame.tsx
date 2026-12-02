import { effect, lifecycle, signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import { localized } from "../i18n";
import { ActionButton } from "./Controls";

const tiles = [0, 1, 2, 3];
const roundSeconds = 20;

export function NixPrismGame() {
  const target = signal(0);
  const score = signal(0);
  const seconds = signal(roundSeconds);
  const deadline = signal(0);
  const running = () => deadline() > 0;

  function start() {
    score.set(0);
    target.set(Math.floor(Math.random() * tiles.length));
    seconds.set(roundSeconds);
    deadline.set(Date.now() + roundSeconds * 1000);
  }

  effect(() => {
    const end = deadline();
    if (!end || lifecycle() !== "active") return;
    const update = () => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      seconds.set(remaining);
      if (!remaining) deadline.set(0);
    };
    const timer = setInterval(update, 200);
    update();
    return () => clearInterval(timer);
  });

  function hit(tile: number) {
    if (Date.now() >= deadline() || tile !== target()) return;
    score.update((value) => value + 1);
    const offset = 1 + Math.floor(Math.random() * (tiles.length - 1));
    target.set((tile + offset) % tiles.length);
  }

  return <View class="gap-3">
    <Text class="text-muted-foreground text-sm">
      {localized("点击亮起的星星，看看 20 秒内能得多少分。", "Tap the glowing star. Score as many points as you can in 20 seconds.", "Toque na estrela acesa e faça o máximo de pontos em 20 segundos.")}
    </Text>
    <View class="flex-row items-center justify-between gap-2">
      <Text class="text-foreground text-base font-semibold">
        {localized(`${score()} 分`, `${score()} pts`, `${score()} pts`)}
      </Text>
      <Text class="text-muted-foreground text-sm">{seconds()} s</Text>
      <ActionButton compact={true} kind="primary" disabled={running()}
        label={seconds() === 0 ? localized("再玩一次", "Play again", "Jogar de novo") : localized("开始", "Start", "Começar")}
        onPress={start} />
    </View>
    <View class="flex-row gap-2">
      <Each of={tiles} key={(tile) => tile}>
        {(tile) => {
          const lit = () => running() && tile() === target();
          return <Button
            testID={`nix-prism-tile-${tile()}`}
            accessibilityLabel={lit() ? localized("亮星", "Glowing star", "Estrela acesa") : localized("暗星", "Dim star", "Estrela apagada")}
            disabled={!running()}
            onPress={() => hit(tile())}
            class={lit()
              ? "flex-1 h-16 rounded-xl border border-primary bg-primary items-center justify-center"
              : "flex-1 h-16 rounded-xl border border-border bg-muted items-center justify-center"}
          >
            <Text class={lit() ? "text-primary-foreground text-2xl" : "text-muted-foreground text-2xl"}>
              {lit() ? "✦" : "·"}
            </Text>
          </Button>;
        }}
      </Each>
    </View>
  </View>;
}
