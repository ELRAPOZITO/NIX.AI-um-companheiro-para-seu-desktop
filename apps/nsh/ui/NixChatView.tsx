import { effect, Keyboard, Scroll, Text, View, keyboardFrame, safeAreaInsets, type ScrollRef } from "nsh";
import { Button, Input } from "nsh/base";
import { localized, t } from "../i18n";
import type { LlmBrandId } from "../generated/looi-runtime.js";
import { ActionButton } from "./Controls";
import { NixRichMessageText } from "./NixRichMessageText";

export interface NixChatTurn {
  id: number;
  prompt: string;
  result?: { text: string; ok: boolean };
}

const labels: Partial<Record<LlmBrandId, string>> = {
  google: "Gemini",
  openai: "ChatGPT",
  anthropic: "Claude",
};

export function NixChatView(props: {
  turns: readonly NixChatTurn[];
  draft: string;
  model?: { brandId: LlmBrandId; modelId: string };
  localModel?: string;
  ready: boolean;
  busy: boolean;
  status: string;
  cutoutInsets: { left: number; right: number };
  onClose: () => void;
  onModels: () => void;
  onNew: () => void;
  onStop: () => void;
  onChange: (value: string) => void;
  onSend: () => void;
}) {
  const insets = safeAreaInsets();
  let transcript!: ScrollRef;
  effect(() => {
    if (!props.turns.length) return;
    const timer = setTimeout(() => transcript?.scrollTo({ y: 1_000_000, animated: false }), 40);
    return () => clearTimeout(timer);
  });
  const modelLabel = () => props.localModel ?? (props.model
    ? `${labels[props.model.brandId] ?? props.model.brandId} · ${props.model.modelId}`
    : localized("请选择并配置模型", "Set up a model to start", "Configure um modelo para começar"));

  return (
    <View testID="nix-chat" class="flex-1 bg-background" style={{
      paddingLeft: 12 + insets().left + props.cutoutInsets.left,
      paddingRight: 12 + insets().right + props.cutoutInsets.right,
      paddingTop: 6 + insets().top,
      paddingBottom: 6 + Math.max(insets().bottom, keyboardFrame().height),
    }}>
      <View class="flex-row items-center justify-between gap-3 border-b border-border pb-2">
        <ActionButton testID="nix-chat-close" compact={true} label={t("close")} onPress={props.onClose} />
        <View class="flex-1 min-w-0">
          <Text role="header" class="text-foreground text-lg font-semibold">NIX</Text>
          <Text class="text-muted-foreground text-xs" style={{ numberOfLines: 1 }}>{modelLabel()}</Text>
        </View>
        <ActionButton compact={true} label={t("newConversation")} disabled={!props.ready || props.busy} onPress={props.onNew} />
      </View>
      <Scroll ref={transcript} testID="nix-chat-turns" class="flex-1" style={{ minHeight: 0 }} contentClass="gap-3 py-3">
        <Each of={props.turns} key={(turn) => turn.id}>
          {(turn) => (
            <View class="gap-2">
              <View selectable={true} class="self-end max-w-[80%] rounded-2xl bg-accent px-4 py-2">
                <Text class="text-accent-foreground text-sm">{turn().prompt}</Text>
              </View>
              <View selectable={true} class="self-start max-w-[90%] rounded-2xl border border-border bg-card px-4 py-2">
                <NixRichMessageText
                  text={
                    turn().result?.text ||
                    (turn().result
                      ? localized("没有收到回复。", "No reply received.", "Nenhuma resposta recebida.")
                      : props.status)
                  }
                  textColor={turn().result?.ok === false ? "#FFA7AC" : "#FBF5FF"}
                  streaming={props.busy && !turn().result}
                />
              </View>
            </View>
          )}
        </Each>
      </Scroll>
      <If when={props.localModel || props.model} else={
        <ActionButton testID="nix-chat-models" kind="primary" label={localized("配置模型", "Set up a model", "Configurar modelo")} onPress={props.onModels} />
      }>
        <View class="flex-row items-center gap-2 border-t border-border pt-2">
          <Input
            testID="message-input"
            accessibilityLabel={t("sendAMessageToLooi")}
            value={props.draft}
            onChange={(event) => props.onChange(event.value)}
            onSubmit={props.onSend}
            returnKeyType="send"
            maxLength={props.localModel ? 800 : 8192}
            placeholder={localized("发送消息给 NIX", "Message NIX", "Mande uma mensagem ao NIX")}
            class="flex-1 rounded-2xl border border-input bg-muted px-4 h-11 text-foreground text-sm placeholder:text-muted-foreground focus:border-ring"
          />
          <If when={props.busy} else={
            <Button testID="send-message" onPress={() => { Keyboard.dismiss(); props.onSend(); }}
              disabled={!props.ready || !props.draft.trim()}
              class="min-h-11 items-center justify-center rounded-2xl bg-primary px-4 active:opacity-70 disabled:opacity-40">
              <Text class="text-primary-foreground text-sm font-semibold">{t("send")}</Text>
            </Button>
          }>
            <ActionButton compact={true} label={t("stopTask")} onPress={props.onStop} />
          </If>
        </View>
      </If>
    </View>
  );
}
