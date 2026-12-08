/**
 * NIX Compact Side Chat — Layout responsivo adaptativo + Visibilidade única + Acumulador de streaming blindado.
 *
 * Responsabilidades:
 * 1. Garantir que o acumulador de streaming NUNCA produza "null" ou "undefined" no início
 *    ou meio das respostas (nem no histórico, nem na síntese de voz).
 * 2. Garantir que `showConversationBar` seja a FONTE ÚNICA DE VERDADE para a visibilidade
 *    da conversa: quando fechado, nenhum balão legado (`ResponsePreview` / "Toque para ver a resposta completa"),
 *    prévia, legenda automática ou barra inferior pode reaparecer.
 * 3. Calcular o posicionamento compacto do painel lateral em paisagem (~35% da largura, 33%–37%)
 *    e do painel inferior adaptativo em retrato, junto com o deslocamento/escala exatos
 *    do conjunto facial do NIX no espaço restante.
 */

export type CompactChatMode = "side" | "bottom";

export interface ConversationVisibilityInput {
  readonly showConversationBar?: boolean;
  readonly activeStagePresent?: boolean;
  readonly composeOpen?: boolean;
  readonly hasComposer?: boolean;
  /** Campos abaixo são aceitos para testes/auditoria, mas NUNCA podem reabrir o chat ou exibir balão legado. */
  readonly responseText?: string;
  readonly isListening?: boolean;
  readonly isThinking?: boolean;
  readonly isResearching?: boolean;
  readonly isResponding?: boolean;
  readonly isSpeakingTts?: boolean;
  readonly awaitingPermission?: boolean;
}

export interface ConversationVisibilityDecision {
  readonly showCompactSideChat: boolean;
  /** Sempre `false`: o antigo balão horizontal `ResponsePreview` foi removido definitivamente da tela principal. */
  readonly showLegacyResponsePreview: false;
  /** Sempre `false`: não existe barra de digitação inferior na tela principal quando o chat está fechado. */
  readonly showBottomTypingBar: false;
}

/**
 * Fonte única de verdade para visibilidade da interface de conversa na tela principal.
 * Mesmo durante escuta, pensamento, pesquisa, autorização, streaming ou TTS,
 * fechar o chat mantém SOMENTE o rosto do NIX e os botões superiores visíveis.
 */
export function resolveConversationVisibility(
  input: ConversationVisibilityInput,
): ConversationVisibilityDecision {
  const showCompactSideChat =
    !input.activeStagePresent &&
    !input.composeOpen &&
    Boolean(input.hasComposer) &&
    Boolean(input.showConversationBar);
  return {
    showCompactSideChat,
    showLegacyResponsePreview: false,
    showBottomTypingBar: false,
  };
}

export interface CompactChatLayoutInput {
  readonly width: number;
  readonly height: number;
  readonly open: boolean;
  readonly safeTop: number;
  readonly safeBottom: number;
  readonly safeLeft: number;
  readonly safeRight: number;
  readonly keyboardHeight: number;
}

export interface CompactChatLayout {
  readonly mode: CompactChatMode;
  readonly panelLeft: number;
  readonly panelTop: number;
  readonly panelWidth: number;
  readonly panelHeight: number;
  /** Deslocamento alvo do centro do rosto (olhos + boca + língua + iluminação + 3 pontinhos). */
  readonly faceOffsetX: number;
  readonly faceOffsetY: number;
  /** Escala preservada em 1.0 sempre que possível; reduz apenas se necessário para evitar sobreposição. */
  readonly faceScale: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Higieniza um fragmento de streaming antes de acumular, exibir no histórico ou enviar ao TTS.
 * Rejeita null, undefined, não-strings e metadados inválidos sem mascarar strings legítimas.
 */
export function sanitizeStreamDelta(raw: unknown): string {
  if (typeof raw !== "string" || raw.length === 0) return "";
  return raw;
}

/**
 * Acumula texto progressivo de forma segura (nunca inicializa nem concatena "null"/"undefined").
 */
export function appendStreamChunk(
  current: string | null | undefined,
  rawDelta: unknown,
): string {
  const base = typeof current === "string" ? current : "";
  const delta = sanitizeStreamDelta(rawDelta);
  if (!delta) return base;
  return `${base}${delta}`;
}

/**
 * Calcula a geometria do NIX Compact Side Chat e o posicionamento adaptativo do conjunto facial.
 * - Paisagem (largura > altura e largura >= 540 dp): painel lateral esquerdo (~27% da tela, faixa 25%–30%),
 *   ancorado logo abaixo do botão circular do menu rápido, deslocando o rosto suavemente para o centro
 *   do espaço livre à direita.
 * - Retrato: painel inferior compacto e rosto deslocado suavemente para o centro da área superior livre.
 */
export function computeCompactChatLayout(input: CompactChatLayoutInput): CompactChatLayout {
  const w = Math.max(320, input.width);
  const h = Math.max(320, input.height);
  const top = Math.max(0, input.safeTop);
  const bottom = Math.max(0, input.safeBottom);
  const left = Math.max(0, input.safeLeft);
  const right = Math.max(0, input.safeRight);
  const kb = Math.max(0, input.keyboardHeight);

  const isSide = w > h && w >= 540;

  if (isSide) {
    // Alvo ~35% da largura da tela em paisagem (faixa 33%..37%), aproveitando melhor o espaço interno
    const minW = Math.round(w * 0.33);
    const maxW = Math.round(w * 0.37);
    const desiredW = Math.round(w * 0.35);
    const panelWidth = clamp(desiredW, minW, maxW);

    // Ancorado logo abaixo do botão circular superior esquerdo (top + 10 + 44 + 8)
    const panelTop = top + 62;
    const panelBottom = Math.max(bottom, kb, 10) + 10;
    const panelHeight = Math.max(150, h - panelTop - panelBottom);
    const panelLeft = left;

    if (!input.open) {
      return {
        mode: "side",
        panelLeft,
        panelTop,
        panelWidth,
        panelHeight,
        faceOffsetX: 0,
        faceOffsetY: 0,
        faceScale: 1.0,
      };
    }

    const occupiedLeft = panelLeft + panelWidth + 14;
    const remainingWidth = Math.max(180, w - occupiedLeft - right);
    const targetCenterX = occupiedLeft + remainingWidth * 0.5;
    const faceOffsetX = Math.round(targetCenterX - w * 0.5);
    // Preserva o tamanho original dos olhos (1.0) sempre que houver largura suficiente; reduz só se necessário
    const faceScale = remainingWidth >= 320 ? 1.0 : clamp(remainingWidth / 320, 0.76, 1.0);
    // Se teclado virtual ocupar parte inferior em paisagem, eleva discretamente o rosto se necessário
    const faceOffsetY = kb > 80 ? -Math.min(28, Math.round(kb * 0.14)) : 0;

    return {
      mode: "side",
      panelLeft,
      panelTop,
      panelWidth,
      panelHeight,
      faceOffsetX,
      faceOffsetY,
      faceScale,
    };
  }

  // Modo retrato: layout inferior adaptativo com espaços independentes para rosto e conversa
  const panelLeft = left;
  const panelWidth = Math.max(240, w - left - right);
  const bottomInset = Math.max(bottom, kb, 12) + 8;
  const usableH = Math.max(240, h - top - 62 - bottomInset);
  const panelHeight = clamp(Math.round(usableH * (kb > 0 ? 0.52 : 0.42)), 180, 360);
  const panelTop = Math.max(top + 62, h - bottomInset - panelHeight);

  if (!input.open) {
    return {
      mode: "bottom",
      panelLeft,
      panelTop,
      panelWidth,
      panelHeight,
      faceOffsetX: 0,
      faceOffsetY: 0,
      faceScale: 1.0,
    };
  }

  const faceAreaTop = top + 60;
  const faceAreaBottom = panelTop - 12;
  const faceAreaHeight = Math.max(140, faceAreaBottom - faceAreaTop);
  const targetCenterY = faceAreaTop + faceAreaHeight * 0.5;
  const defaultCenterY = h * 0.455;
  const faceOffsetY = Math.round(targetCenterY - defaultCenterY);
  const faceScale = faceAreaHeight >= 260 ? 1.0 : clamp(faceAreaHeight / 260, 0.72, 1.0);

  return {
    mode: "bottom",
    panelLeft,
    panelTop,
    panelWidth,
    panelHeight,
    faceOffsetX: 0,
    faceOffsetY,
    faceScale,
  };
}
