import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import {
  appendStreamChunk,
  computeCompactChatLayout,
  resolveConversationVisibility,
  sanitizeStreamDelta,
} from "../nix-compact-chat";
import { NixOrganicFaceEngine } from "../nix-organic-face-physics";
import { nixLookFrom } from "../nix-look";

describe("NIX Compact Side Chat — Layout Responsivo, Física Adaptativa e Streaming sem null", () => {
  it("elimina completamente o bug de prefixo 'null' ou 'undefined' no acumulador de streaming", () => {
    assert.equal(sanitizeStreamDelta(null), "");
    assert.equal(sanitizeStreamDelta(undefined), "");
    assert.equal(sanitizeStreamDelta(123), "");
    assert.equal(sanitizeStreamDelta({ role: "assistant" }), "");
    assert.equal(sanitizeStreamDelta("Meu nome é NIX."), "Meu nome é NIX.");

    let acc: string | null | undefined = null;
    acc = appendStreamChunk(acc, null);
    acc = appendStreamChunk(acc, undefined);
    acc = appendStreamChunk(acc, "Meu nome ");
    acc = appendStreamChunk(acc, null);
    acc = appendStreamChunk(acc, "é NIX.");
    assert.equal(acc, "Meu nome é NIX.");
    assert.ok(!acc.startsWith("null"));
  });

  it("dimensiona o painel lateral esquerdo em aproximadamente 35% em paisagem e centraliza o NIX no espaço restante", () => {
    const closed = computeCompactChatLayout({
      width: 824,
      height: 384,
      open: false,
      safeTop: 0,
      safeBottom: 14,
      safeLeft: 16,
      safeRight: 16,
      keyboardHeight: 0,
    });
    assert.equal(closed.mode, "side");
    assert.equal(closed.faceOffsetX, 0);
    assert.equal(closed.faceOffsetY, 0);
    assert.equal(closed.faceScale, 1.0);

    const opened = computeCompactChatLayout({
      width: 824,
      height: 384,
      open: true,
      safeTop: 0,
      safeBottom: 14,
      safeLeft: 16,
      safeRight: 16,
      keyboardHeight: 0,
    });
    assert.equal(opened.mode, "side");
    const widthRatio = opened.panelWidth / 824;
    assert.ok(widthRatio >= 0.33 && widthRatio <= 0.37, `Largura esperada ~35% (33%–37%), obtido ${(widthRatio * 100).toFixed(1)}%`);
    assert.ok(opened.panelTop >= 62, "Painel deve ficar abaixo do botão circular superior esquerdo");
    assert.ok(opened.faceOffsetX >= 130, `Rosto deve deslocar para o centro do espaço livre à direita, obtido ${opened.faceOffsetX}`);
    assert.equal(opened.faceScale, 1.0, "Tamanho original dos olhos deve ser preservado no S23 Ultra");
  });

  it("adapta para painel inferior em retrato e ajusta altura com teclado virtual aberto", () => {
    const portOpen = computeCompactChatLayout({
      width: 384,
      height: 824,
      open: true,
      safeTop: 34,
      safeBottom: 24,
      safeLeft: 16,
      safeRight: 16,
      keyboardHeight: 0,
    });
    assert.equal(portOpen.mode, "bottom");
    assert.equal(portOpen.faceOffsetX, 0);
    assert.ok(portOpen.faceOffsetY < -40, `Rosto deve subir para o espaço superior em retrato, obtido ${portOpen.faceOffsetY}`);

    const portKb = computeCompactChatLayout({
      width: 384,
      height: 824,
      open: true,
      safeTop: 34,
      safeBottom: 24,
      safeLeft: 16,
      safeRight: 16,
      keyboardHeight: 280,
    });
    assert.ok(portKb.panelTop + portKb.panelHeight <= 824 - 280, "Painel deve permanecer acima do teclado virtual");
  });

  it("desloca o conjunto facial com Spring Physics ao abrir/fechar o chat sem reiniciar Thinking Mode", () => {
    const engine = new NixOrganicFaceEngine({ naturalBlinks: false });
    engine.onRequestSent(77);
    for (let i = 0; i < 30; i++) engine.step(1 / 60);
    assert.equal(engine.getSnapshot().phase, "thinking");

    // Abrir chat durante Thinking Mode desloca o rosto sem cancelar nem reiniciar o estado facial
    engine.setStageTarget(114, 0, 1.0);
    let mid = engine.step(1 / 60);
    for (let i = 0; i < 45; i++) mid = engine.step(1 / 60);
    assert.equal(mid.phase, "thinking");
    assert.ok(mid.stageOffsetX > 95, `Rosto deve deslizar suavemente para a direita, obtido ${mid.stageOffsetX}`);
    assert.ok(mid.tongue.out > 0.75, "Linguinha do Thinking Mode deve permanecer intacta na transição");

    // Fechar chat retorna o rosto ao centro sem interromper a resposta
    engine.setStageTarget(0, 0, 1.0);
    let back = engine.step(1 / 60);
    for (let i = 0; i < 70; i++) back = engine.step(1 / 60);
    assert.equal(back.phase, "thinking");
    assert.ok(Math.abs(back.stageOffsetX) < 3, `Rosto deve retornar ao centro, obtido ${back.stageOffsetX}`);
  });

  it("regressão: antigo balão de resposta NUNCA reaparece com chat fechado em nenhum estado ou orientação", () => {
    const scenarios = [
      { name: "chat fechado durante resposta", isResponding: true, responseText: "Olá Maicon, estou respondendo agora..." },
      { name: "chat fechado após resposta", isResponding: false, responseText: "Resposta concluída do NIX." },
      { name: "chat fechado durante TTS", isSpeakingTts: true, responseText: "Falando em voz alta..." },
      { name: "microfone utilizado com chat fechado", isListening: true, responseText: "Transcrição anterior" },
      { name: "pesquisa na internet com chat fechado", isResearching: true, isThinking: true, responseText: "Última resposta" },
      { name: "autorização pendente com chat fechado", awaitingPermission: true, responseText: "Texto anterior" },
    ];

    for (const sc of scenarios) {
      const vis = resolveConversationVisibility({
        showConversationBar: false,
        activeStagePresent: false,
        composeOpen: false,
        hasComposer: true,
        ...sc,
      });
      assert.equal(vis.showCompactSideChat, false, `Chat não pode reabrir automaticamente em: ${sc.name}`);
      assert.equal(vis.showLegacyResponsePreview, false, `Balão legado não pode aparecer em: ${sc.name}`);
      assert.equal(vis.showBottomTypingBar, false, `Barra inferior não pode aparecer em: ${sc.name}`);
    }

    // Reabertura do chat preserva histórico (visibilidade controlada unicamente por showConversationBar)
    const reopened = resolveConversationVisibility({
      showConversationBar: true,
      activeStagePresent: false,
      composeOpen: false,
      hasComposer: true,
      responseText: "Histórico preservado",
    });
    assert.equal(reopened.showCompactSideChat, true);
    assert.equal(reopened.showLegacyResponsePreview, false);

    // Reinicialização inicia com chat fechado por padrão
    assert.equal(nixLookFrom().showConversationBar, false);

    // Mudança entre paisagem e retrato com chat fechado mantém rosto centralizado e tamanho original
    const landClosed = computeCompactChatLayout({
      width: 824, height: 384, open: false, safeTop: 0, safeBottom: 14, safeLeft: 16, safeRight: 16, keyboardHeight: 0,
    });
    const portClosed = computeCompactChatLayout({
      width: 384, height: 824, open: false, safeTop: 34, safeBottom: 24, safeLeft: 16, safeRight: 16, keyboardHeight: 0,
    });
    for (const l of [landClosed, portClosed]) {
      assert.equal(l.faceOffsetX, 0);
      assert.equal(l.faceOffsetY, 0);
      assert.equal(l.faceScale, 1.0);
    }

    // Guarda estática: garante remoção definitiva de ResponsePreview na tela principal (MorphableStage.tsx)
    const stageSrc = readFileSync(resolve(process.cwd(), "ui/stage/MorphableStage.tsx"), "utf8");
    assert.ok(!stageSrc.includes("<ResponsePreview"), "MorphableStage.tsx não pode renderizar <ResponsePreview>");
    assert.ok(!stageSrc.includes("showResponsePreview"), "MorphableStage.tsx não pode manter showResponsePreview()");
  });
});
