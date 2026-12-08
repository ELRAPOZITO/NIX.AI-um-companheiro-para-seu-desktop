/**
 * Renderizador seguro de mensagens com links clicáveis (NIX Interactive Links).
 *
 * - Exibe URLs HTTP/HTTPS e links Markdown `[Título](url)` em azul-bebê `#97D3FF` com sublinhado discreto e `↗`.
 * - Apenas o link é clicável (nunca a mensagem inteira).
 * - Toque abre no navegador padrão via `openUrl` (Intent.ACTION_VIEW).
 * - Toque prolongado copia a URL para a área de transferência via `Clipboard.writeText`.
 * - Exibe seção compacta de Fontes consultadas quando presente na resposta.
 */
import { Clipboard, openUrl, signal, Text, View } from "nsh";
import {
  NIX_LINK_COLOR,
  parseRichMessage,
  validateClickableUrl,
  type MessageTextSegment,
} from "../nix-interactive-links";

export function NixRichMessageText(props: {
  readonly text: string;
  readonly textColor: string;
  readonly streaming?: boolean;
  readonly compact?: boolean;
}) {
  const copiedNotice = signal<string | null>(null);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;

  const parsed = () => parseRichMessage(props.text, { streaming: props.streaming });

  const handleOpenLink = (rawUrl: string) => {
    const valid = validateClickableUrl(rawUrl);
    if (!valid.ok) return;
    void openUrl(valid.url).catch(() => {});
  };

  const handleCopyLink = (rawUrl: string) => {
    const valid = validateClickableUrl(rawUrl);
    if (!valid.ok) return;
    void Clipboard.writeText(valid.url)
      .then(() => {
        copiedNotice.set(`Link copiado: ${valid.domain}`);
        if (copyTimer !== undefined) clearTimeout(copyTimer);
        copyTimer = setTimeout(() => copiedNotice.set(null), 2200);
      })
      .catch(() => {});
  };

  const hasAnyLinkInLine = (segs: readonly MessageTextSegment[]) =>
    segs.some((s) => s.kind === "link");

  const fontSizeClass = props.compact ? "text-xs leading-5" : "text-sm leading-5";

  return (
    <View class="gap-1.5">
      <View class="gap-1">
        {parsed().bodyLines.map((lineSegs) => {
          if (!hasAnyLinkInLine(lineSegs)) {
            const plain = lineSegs.map((s) => (s.kind === "text" ? s.text : s.label)).join("");
            if (!plain) return <View class="h-1" />;
            return (
              <Text class={fontSizeClass} style={{ color: props.textColor }}>
                {plain}
              </Text>
            );
          }
          return (
            <View class="flex-row flex-wrap items-center gap-x-1 gap-y-0.5">
              {lineSegs.map((seg) =>
                seg.kind === "text" ? (
                  seg.text ? (
                    <Text class={fontSizeClass} style={{ color: props.textColor }}>
                      {seg.text}
                    </Text>
                  ) : null
                ) : (
                  <View
                    testID="nix-interactive-link"
                    role="button"
                    accessibilityLabel={`Abrir link ${seg.label} (${seg.domain}) no navegador`}
                    onPress={() => handleOpenLink(seg.url)}
                    onLongPress={() => handleCopyLink(seg.url)}
                    class="rounded-md px-0.5 py-0.5 active:opacity-65"
                  >
                    <Text
                      class={props.compact ? "text-xs font-medium" : "text-sm font-medium"}
                      style={{
                        color: NIX_LINK_COLOR,
                        textDecorationLine: "underline",
                        textDecorationColor: "rgba(151, 211, 255, 0.58)",
                      }}
                    >
                      {`${seg.label} ↗`}
                    </Text>
                  </View>
                ),
              )}
            </View>
          );
        })}
      </View>

      <If when={parsed().sources.length > 0}>
        <View
          testID="nix-sources-section"
          class="mt-1 rounded-xl border p-2 gap-1.5"
          style={{
            backgroundColor: "rgba(151, 211, 255, 0.06)",
            borderColor: "rgba(151, 211, 255, 0.16)",
          }}
        >
          <Text class="text-[10px] font-semibold uppercase tracking-wide" style={{ color: "#B8DDF8" }}>
            {parsed().sourcesHeading ?? "Fontes consultadas"}
          </Text>
          <View class="gap-1">
            {parsed().sources.map((src) => (
              <View
                testID="nix-source-link"
                role="button"
                accessibilityLabel={`Abrir fonte ${src.title} em ${src.domain}`}
                onPress={() => handleOpenLink(src.url)}
                onLongPress={() => handleCopyLink(src.url)}
                class="rounded-lg px-2 py-1 active:opacity-65"
                style={{ backgroundColor: "rgba(255, 255, 255, 0.04)" }}
              >
                <View class="flex-row items-center justify-between gap-2">
                  <View class="flex-1 min-w-0">
                    <Text
                      class="text-[11px] font-medium"
                      style={{
                        color: NIX_LINK_COLOR,
                        textDecorationLine: "underline",
                        textDecorationColor: "rgba(151, 211, 255, 0.45)",
                        numberOfLines: 1,
                      }}
                    >
                      {src.title}
                    </Text>
                    <Text class="text-[10px]" style={{ color: "#9BA7C0", numberOfLines: 1 }}>
                      {src.domain}
                    </Text>
                  </View>
                  <Text class="text-xs font-semibold" style={{ color: NIX_LINK_COLOR }}>
                    ↗
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </If>

      <If when={Boolean(copiedNotice())}>
        <Text class="text-[10px]" style={{ color: "#B8DDF8" }}>
          {copiedNotice()}
        </Text>
      </If>
    </View>
  );
}
