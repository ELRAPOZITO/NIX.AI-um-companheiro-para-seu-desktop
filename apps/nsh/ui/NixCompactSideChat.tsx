import { effect, Keyboard, Scroll, signal, Text, View, type ScrollRef } from "nsh";
import { Button, Input } from "nsh/base";
import type { CompactChatLayout } from "../nix-compact-chat";
import { resolveSoftGlowPalette } from "../nix-soft-glow-theme";
import { ActionIcon } from "./HomeIcons";
import type { NixChatTurn } from "./NixChatView";
import { NixRichMessageText } from "./NixRichMessageText";
import { NixSoftGlowIcon, useSoftGlowTransition } from "./NixSoftGlow";

export interface NixCompactSideChatProps {
  readonly open: boolean;
  readonly layout: CompactChatLayout;
  readonly turns: readonly NixChatTurn[];
  readonly draft: string;
  readonly ready: boolean;
  readonly busy: boolean;
  readonly activityBanner?: string | null;
  readonly maxLength?: number;
  readonly accentColor?: string;
  readonly onChangeDraft: (value: string) => void;
  readonly onSend: () => void;
  readonly onStop: () => void;
  readonly onClose: () => void;
}

/**
 * NIX Compact Side Chat:
 * - Painel lateral esquerdo compacto (~27% em paisagem) ou painel inferior adaptativo em retrato.
 * - Acabamento minimalista escuro discreto (sem Soft Glow), cabeçalho limpo ("Conversa" + fechar),
 *   histórico rolável com auto-scroll inteligente (pausa quando o usuário lê mensagens antigas)
 *   e barra compacta com campo expansível + botão circular de envio (sem botão de NIX Live).
 */
export function NixCompactSideChat(props: NixCompactSideChatProps) {
  const anim = useSoftGlowTransition(() => props.open, 220);
  const pinnedToBottom = signal(true);
  const inputHeight = signal(22);
  let transcript!: ScrollRef;

  const palette = () => resolveSoftGlowPalette(props.accentColor);

  // Auto-acompanha a resposta progressiva apenas quando o usuário está no final do histórico
  effect(() => {
    const list = props.turns;
    const last = list.length > 0 ? list[list.length - 1] : undefined;
    const _streamKey = `${list.length}:${last?.id ?? 0}:${last?.result?.text.length ?? 0}`;
    void _streamKey;
    if (!props.open || !pinnedToBottom() || list.length === 0) return;
    const timer = setTimeout(() => {
      transcript?.scrollTo({ y: 1_000_000, animated: false });
    }, 24);
    return () => clearTimeout(timer);
  });

  // Ao limpar o rascunho após envio, restaura a altura compacta de 1 linha (centralizada verticalmente)
  effect(() => {
    if (!props.draft) {
      inputHeight.set(22);
    }
  });

  const handleSend = () => {
    if (!props.draft.trim() || !props.ready || props.busy) return;
    pinnedToBottom.set(true);
    props.onSend();
  };

  return (
    <If when={anim.mounted()}>
      {() => {
        const lay = () => props.layout;
        const p = () => anim.progress();
        const isSide = () => lay().mode === "side";
        return (
          <View
            testID="nix-compact-side-chat"
            style={{
              position: "absolute",
              left: lay().panelLeft,
              top: lay().panelTop,
              width: lay().panelWidth,
              height: lay().panelHeight,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: "rgba(242, 237, 255, 0.13)",
              backgroundColor: "rgba(21, 19, 33, 0.90)",
              overflow: "hidden",
              opacity: p(),
              transform: isSide()
                ? [{ translateX: -(1 - p()) * 22 }]
                : [{ translateY: (1 - p()) * 18 }],
              pointerEvents: props.open ? "auto" : "none",
            }}
            class="flex-col"
          >
            {/* Cabeçalho compacto e limpo */}
            <View
              class="shrink-0 flex-row items-center justify-between px-3.5 py-2"
              style={{ borderBottomWidth: 1, borderBottomColor: "rgba(242, 237, 255, 0.07)" }}
            >
              <Text class="text-xs font-semibold" style={{ color: "#F2EDFF", letterSpacing: 0.3 }}>
                Conversa
              </Text>
              <Button
                testID="nix-side-chat-close"
                accessibilityLabel="Fechar conversa"
                onPress={() => {
                  Keyboard.dismiss();
                  props.onClose();
                }}
                class="w-7 h-7 rounded-full items-center justify-center active:opacity-70"
                style={{ backgroundColor: "rgba(242, 237, 255, 0.06)" }}
              >
                <ActionIcon name="close" size={14} color="#A79DBB" />
              </Button>
            </View>

            {/* Histórico de mensagens com rolagem vertical nativa e auto-scroll inteligente */}
            <Scroll
              ref={transcript}
              testID="nix-side-chat-scroll"
              class="flex-1 min-h-0"
              scrollbar={true}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={48}
              onScroll={(e) => {
                const distFromBottom = e.contentSize.height - (e.offset.y + e.size.height);
                pinnedToBottom.set(distFromBottom <= 44);
              }}
              style={{ flex: 1, minHeight: 0 }}
              contentClass="px-2.5 py-2.5 gap-2"
            >
              <If
                when={props.turns.length > 0}
                else={
                  <View class="py-4 px-1">
                    <Text class="text-xs leading-relaxed" style={{ color: "#A79DBB" }}>
                      Envie uma mensagem para conversar com o NIX.
                    </Text>
                  </View>
                }
              >
                <Each of={props.turns} key={(turn) => turn.id}>
                  {(turn) => (
                    <View class="gap-1.5">
                      {/* Balão do usuário (alinhado à direita) */}
                      <View
                        selectable={true}
                        class="self-end max-w-[88%] rounded-2xl px-3 py-1.5"
                        style={{
                          borderBottomRightRadius: 6,
                          backgroundColor: palette().activeFillRgba,
                          borderWidth: 1,
                          borderColor: palette().activeBorderRgba,
                        }}
                      >
                        <Text class="text-xs leading-relaxed" style={{ color: "#F2EDFF" }}>
                          {turn().prompt}
                        </Text>
                      </View>

                      {/* Balão do NIX (alinhado à esquerda) */}
                      <View
                        selectable={true}
                        class="self-start max-w-[94%] rounded-2xl px-3 py-1.5"
                        style={{
                          borderBottomLeftRadius: 6,
                          backgroundColor: "rgba(242, 237, 255, 0.06)",
                          borderWidth: 1,
                          borderColor:
                            turn().result?.ok === false
                              ? "rgba(255, 107, 107, 0.35)"
                              : "rgba(242, 237, 255, 0.09)",
                        }}
                      >
                        <NixRichMessageText
                          text={
                            turn().result?.text
                              ? turn().result!.text
                              : turn().result
                                ? "Nenhuma resposta recebida."
                                : "Pensando…"
                          }
                          textColor={turn().result?.ok === false ? "#ff9b9b" : "#F2EDFF"}
                          streaming={props.busy && !turn().result}
                          compact={true}
                        />
                      </View>
                    </View>
                  )}
                </Each>
              </If>
            </Scroll>

            {/* Indicador discreto de atividade exclusivamente dentro do Compact Side Chat */}
            <If when={Boolean(props.activityBanner)}>
              <View
                testID="nix-chat-activity-banner"
                class="shrink-0 px-3.5 py-1.5"
                style={{
                  backgroundColor: "rgba(151, 211, 255, 0.10)",
                  borderTopWidth: 1,
                  borderTopColor: "rgba(151, 211, 255, 0.18)",
                }}
              >
                <Text class="text-[11px] font-medium" style={{ color: "#CFEAFF" }}>
                  {props.activityBanner}
                </Text>
              </View>
            </If>

            {/* Barra compacta de digitação na base do próprio painel lateral (sem NIX Live) */}
            <View
              class="shrink-0 p-2.5"
              style={{ borderTopWidth: 1, borderTopColor: "rgba(242, 237, 255, 0.07)" }}
            >
              {(() => {
                const canSend = () => props.ready && Boolean(props.draft.trim());
                const isMultiLine = () => inputHeight() > 30;
                return (
                  <View
                    testID="nix-conversation-bar"
                    class={isMultiLine()
                      ? "flex-row items-end gap-2 rounded-2xl border px-3 py-1.5"
                      : "flex-row items-center gap-2 rounded-2xl border px-3 py-1.5"}
                    style={{
                      backgroundColor: "rgba(15, 13, 24, 0.80)",
                      borderColor: "rgba(242, 237, 255, 0.12)",
                    }}
                  >
                    <View
                      class="min-w-0 flex-1 justify-center"
                      style={{ minHeight: 36 }}
                    >
                      <Input
                        testID="message-input"
                        accessibilityLabel="Mensagem para o NIX"
                        value={props.draft}
                        multiline={true}
                        submitBehavior="submit"
                        returnKeyType="send"
                        maxLength={props.maxLength ?? 1500}
                        placeholder="Mensagem..."
                        onChange={(event) => props.onChangeDraft(event.value)}
                        onSubmit={handleSend}
                        onContentSizeChange={(e) => {
                          const measured = Math.ceil(e.size.height);
                          const nextH = Math.max(22, Math.min(82, measured + 2));
                          if (Math.abs(nextH - inputHeight()) >= 2) inputHeight.set(nextH);
                        }}
                        class="min-w-0 w-full bg-transparent px-0.5 text-sm placeholder:text-stage-pill-muted"
                        style={{
                          color: "#F2EDFF",
                          height: inputHeight(),
                          lineHeight: 20,
                          paddingTop: 0,
                          paddingBottom: 0,
                          textAlign: "left",
                        }}
                      />
                    </View>
                    <If
                      when={props.busy}
                      else={
                        <Button
                          testID="send-message"
                          accessibilityLabel="Enviar mensagem"
                          disabled={!canSend()}
                          onPress={handleSend}
                          class="w-9 h-9 shrink-0 items-center justify-center rounded-full border active:opacity-75"
                          style={{
                            backgroundColor: canSend() ? palette().highlightHex : "rgba(242, 237, 255, 0.08)",
                            borderColor: canSend() ? palette().highlightHex : "rgba(242, 237, 255, 0.10)",
                            opacity: canSend() ? 1 : 0.65,
                          }}
                        >
                          <NixSoftGlowIcon
                            kind="send"
                            color={canSend() ? "#1B152B" : "#A79DBB"}
                            size={16}
                          />
                        </Button>
                      }
                    >
                      <Button
                        testID="nix-stop-message"
                        accessibilityLabel="Interromper resposta"
                        onPress={props.onStop}
                        class="w-9 h-9 shrink-0 items-center justify-center rounded-full active:opacity-75"
                        style={{ backgroundColor: palette().highlightHex }}
                      >
                        <ActionIcon name="stop" color="#1B152B" size={14} />
                      </Button>
                    </If>
                  </View>
                );
              })()}
            </View>
          </View>
        );
      }}
    </If>
  );
}
