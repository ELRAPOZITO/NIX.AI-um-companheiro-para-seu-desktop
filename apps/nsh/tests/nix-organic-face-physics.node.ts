import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { nixLookFrom } from "../nix-look";
import {
  blendOrganicFacePalettes,
  DEFAULT_FACE_GRADIENT_END,
  DEFAULT_FACE_GRADIENT_START,
  DEFAULT_NIX_FACE_CONFIG,
  DEFAULT_ONLINE_GRADIENT_END,
  DEFAULT_ONLINE_GRADIENT_START,
  DISCOVERY_DURATION_MS,
  extractPresentableTextChunk,
  MAX_HORIZONTAL_STRETCH_DELTA,
  NixOrganicFaceEngine,
  ORGANIC_EYE_REF,
  resolveOnlineAwarenessPalette,
  resolveOrganicFacePalette,
  SPRING_PRESETS,
} from "../nix-organic-face-physics";

function advanceFrames(engine: NixOrganicFaceEngine, seconds: number, fps = 60) {
  const steps = Math.max(1, Math.round(seconds * fps));
  const dt = 1 / fps;
  let frame = engine.step(0);
  for (let i = 0; i < steps; i++) {
    frame = engine.step(dt);
  }
  return frame;
}

describe("NIX Organic Face Physics, Thinking Mode 3.0 e Thinking & Discovery", () => {
  it("preserva proporções oficiais dos olhos, presets de mola e paleta facial unificada (#FFF8DB -> #FFF0B1)", () => {
    assert.deepEqual(ORGANIC_EYE_REF, { width: 58, height: 90, radius: 19, centerDistance: 102 });
    assert.deepEqual(SPRING_PRESETS.leftEye, { stiffness: 190, damping: 15 });
    assert.deepEqual(SPRING_PRESETS.rightEye, { stiffness: 170, damping: 14 });
    assert.deepEqual(SPRING_PRESETS.mouth, { stiffness: 145, damping: 13 });
    assert.deepEqual(SPRING_PRESETS.tongue, { stiffness: 170, damping: 14 });

    const def = resolveOrganicFacePalette("original");
    assert.equal(def.gradStart, DEFAULT_FACE_GRADIENT_START);
    assert.equal(def.gradEnd, DEFAULT_FACE_GRADIENT_END);

    const custom = resolveOrganicFacePalette("custom", "#44d4ff");
    assert.notEqual(custom.gradStart, DEFAULT_FACE_GRADIENT_START);
    assert.notEqual(custom.gradEnd, DEFAULT_FACE_GRADIENT_END);
  });

  it("mantém estabilidade da Spring Physics sob movimentos bruscos, interrupções e limites <= 9%", () => {
    const engine = new NixOrganicFaceEngine({ ...DEFAULT_NIX_FACE_CONFIG, naturalBlinks: false });
    engine.triggerGlanceNow(1);
    let maxStretch = 0;
    for (let i = 0; i < 180; i++) {
      if (i === 18) engine.triggerTouchReaction(-1); // interrupção no meio do voo
      const f = engine.step(1 / 60);
      assert.ok(Number.isFinite(f.leftEye.x) && Number.isFinite(f.rightEye.x));
      assert.ok(Number.isFinite(f.mouth.openness) && Number.isFinite(f.tongue.out));
      maxStretch = Math.max(maxStretch, Math.abs(f.leftEye.scaleX - 1), Math.abs(f.rightEye.scaleX - 1));
    }
    assert.ok(
      maxStretch <= MAX_HORIZONTAL_STRETCH_DELTA + 0.001,
      `Alongamento horizontal excedeu ~9%: ${maxStretch.toFixed(4)}`,
    );
  });

  it("permanece em repouso tranquilo sem língua, sem pontinhos e centralizado quando olhar ocasional está desativado", () => {
    const engine = new NixOrganicFaceEngine({
      ...DEFAULT_NIX_FACE_CONFIG,
      idleGlanceFrequency: "off",
      naturalBlinks: false,
    });
    engine.onUserTyping(); // Estado B: digitar nunca inicia Thinking Mode
    const f = advanceFrames(engine, 25, 60);
    assert.equal(f.phase, "rest");
    assert.equal(f.tongue.out, 0);
    assert.equal(f.dotsOpacity, 0);
    assert.equal(f.leftEye.x, 0);
    assert.equal(f.rightEye.x, 0);
    assert.ok(f.mouth.openness < 0.01);
  });

  it("executa piscadas naturais suaves e olhar ocasional opcional que retorna ao centro", () => {
    const engine = new NixOrganicFaceEngine({
      ...DEFAULT_NIX_FACE_CONFIG,
      idleGlanceFrequency: "occasionally",
    });
    engine.triggerBlinkNow();
    let minEyeSy = 1;
    for (let i = 0; i < 30; i++) {
      minEyeSy = Math.min(minEyeSy, engine.step(1 / 60).leftEye.scaleY);
    }
    assert.ok(minEyeSy < 0.35, `Piscada deve comprimir verticalmente os olhos, obtido ${minEyeSy}`);

    const afterBlink = advanceFrames(engine, 0.8, 60);
    assert.ok(afterBlink.leftEye.scaleY > 0.92, "Olhos devem reabrir suavemente após a piscada");

    engine.triggerGlanceNow(1);
    const midGlance = advanceFrames(engine, 0.35, 60);
    assert.ok(midGlance.leftEye.x > 6, `Olhar lateral deve mover olhos, obtido x=${midGlance.leftEye.x}`);
    const settled = advanceFrames(engine, 2.6, 60);
    assert.ok(Math.abs(settled.leftEye.x) < 1.5, `Olhar ocasional deve retornar ao centro, obtido x=${settled.leftEye.x}`);
  });

  it("sincroniza Thinking Mode 3.0 -> Descoberta única (ignorando <think>) -> Resposta progressiva -> Repouso", () => {
    const engine = new NixOrganicFaceEngine({ ...DEFAULT_NIX_FACE_CONFIG, naturalBlinks: false });

    // Estado B: digitar não ativa Thinking Mode
    engine.onUserTyping();
    assert.equal(engine.getSnapshot().phase, "rest");

    // Estado C -> D: envio real ativa Thinking Mode 3.0 com linguinha e 3 pontinhos
    engine.onRequestSent(10);
    const thinkingFrame = advanceFrames(engine, 0.7, 60);
    assert.equal(thinkingFrame.phase, "thinking");
    assert.ok(thinkingFrame.tongue.out > 0.75, `Linguinha deve sair no Thinking Mode, obtido ${thinkingFrame.tongue.out}`);
    assert.ok(thinkingFrame.dotsOpacity > 0.75, `3 pontinhos devem aparecer, obtido ${thinkingFrame.dotsOpacity}`);
    assert.ok(thinkingFrame.rightEye.scaleY < thinkingFrame.leftEye.scaleY, "Um olho deve ficar levemente mais comprimido");

    // Tokens internos de raciocínio e vazios NÃO disparam descoberta
    assert.equal(extractPresentableTextChunk("<think>planejando resposta</think>"), "");
    assert.equal(extractPresentableTextChunk("<|thought|>raciocínio interno"), "");
    assert.equal(engine.onFirstPresentableChunk(10, "<think>interno</think>"), false);
    assert.equal(engine.onFirstPresentableChunk(10, "   \n  "), false);
    assert.equal(engine.getSnapshot().phase, "thinking");

    // Estado E: primeiro trecho válido dispara Descoberta ("Tive uma ideia!") UMA única vez
    assert.equal(engine.onFirstPresentableChunk(10, "Claro! "), true);
    assert.equal(engine.onFirstPresentableChunk(10, "Aqui está o segundo trecho."), false);
    const discoveryFrame = advanceFrames(engine, 0.25, 60);
    assert.equal(discoveryFrame.phase, "discovery");
    assert.ok(discoveryFrame.mouth.openness > 0.45, `Boca deve abrir em O na descoberta, obtido ${discoveryFrame.mouth.openness}`);
    assert.ok(discoveryFrame.tongue.out < 0.25, "Linguinha deve recolher na descoberta");
    assert.ok(discoveryFrame.dotsOpacity < 0.25, "Pontinhos devem sumir na descoberta");

    // Estado F -> G: após ~740 ms retorna ao repouso sem linguinha durante streaming e conclusão
    advanceFrames(engine, DISCOVERY_DURATION_MS / 1000 + 0.1, 60);
    assert.equal(engine.getSnapshot().phase, "responding");
    engine.onResponseComplete(10);
    const restFrame = advanceFrames(engine, 0.9, 60);
    assert.equal(restFrame.phase, "rest");
    assert.ok(restFrame.tongue.out < 0.02);
    assert.ok(restFrame.dotsOpacity < 0.02);
  });

  it("trata cancelamentos, erros e requisições obsoletas sem simular descoberta", () => {
    const engine = new NixOrganicFaceEngine({ ...DEFAULT_NIX_FACE_CONFIG, naturalBlinks: false });
    engine.onRequestSent(20);
    advanceFrames(engine, 0.4, 60);
    assert.equal(engine.getSnapshot().phase, "thinking");

    // Turno obsoleto não interfere
    assert.equal(engine.onFirstPresentableChunk(19, "velho"), false);
    assert.equal(engine.getSnapshot().phase, "thinking");

    // Cancelamento retorna ao repouso sem descoberta
    engine.onRequestCancelled(20);
    assert.equal(engine.getSnapshot().phase, "rest");
    assert.equal(engine.getSnapshot().discoveryTriggeredForTurn, false);

    // Erro também interrompe pensamento sem descoberta
    engine.onRequestSent(21);
    advanceFrames(engine, 0.3, 60);
    engine.onRequestError(21);
    assert.equal(engine.getSnapshot().phase, "rest");
    assert.equal(engine.getSnapshot().discoveryTriggeredForTurn, false);
  });

  it("sincroniza boca com RMS da fala real, recolhe língua e retorna ao neutro ao calar", () => {
    const engine = new NixOrganicFaceEngine({ ...DEFAULT_NIX_FACE_CONFIG, naturalBlinks: false });
    engine.setSpeakingAudio(true, 0.72, "oh");
    const speakingFrame = advanceFrames(engine, 0.25, 60);
    assert.ok(speakingFrame.mouth.openness > 0.35, `Boca deve abrir com RMS real, obtido ${speakingFrame.mouth.openness}`);
    assert.ok(speakingFrame.tongue.out < 0.01, "Língua não pode sair durante a fala");

    engine.setSpeakingAudio(false, 0);
    const silentFrame = advanceFrames(engine, 0.9, 60);
    assert.ok(silentFrame.mouth.openness < 0.03, `Boca deve voltar ao neutro ao parar áudio, obtido ${silentFrame.mouth.openness}`);
  });

  it("persiste todas as configurações faciais em nixLookFrom com padrões aprovados", () => {
    const def = nixLookFrom();
    assert.equal(def.showConversationBar, false);
    assert.equal(def.face.idleGlanceFrequency, "rarely");
    assert.equal(def.face.physicsEnabled, true);
    assert.equal(def.face.thinkingModeEnabled, true);

    const saved = nixLookFrom({
      showConversationBar: true,
      face: {
        ...DEFAULT_NIX_FACE_CONFIG,
        eyeScale: 1.15,
        eyeSpacingScale: 1.1,
        glowIntensity: 0.6,
        showMouth: false,
        idleGlanceFrequency: "off",
        jiggleIntensity: 0.5,
        showThinkingTongue: false,
      },
    });
    assert.equal(saved.showConversationBar, true);
    assert.equal(saved.face.eyeScale, 1.15);
    assert.equal(saved.face.eyeSpacingScale, 1.1);
    assert.equal(saved.face.glowIntensity, 0.6);
    assert.equal(saved.face.showMouth, false);
    assert.equal(saved.face.idleGlanceFrequency, "off");
    assert.equal(saved.face.jiggleIntensity, 0.5);
    assert.equal(saved.face.showThinkingTongue, false);
  });

  it("NIX Online Awareness: transição suave para azul-bebê (#E0F6FF -> #97D3FF), continuidade de molas e retorno limpo", () => {
    const offline = resolveOrganicFacePalette("original", null);
    const online = resolveOnlineAwarenessPalette(DEFAULT_ONLINE_GRADIENT_START, DEFAULT_ONLINE_GRADIENT_END);
    assert.equal(offline.gradStart, DEFAULT_FACE_GRADIENT_START);
    assert.equal(offline.gradEnd, DEFAULT_FACE_GRADIENT_END);
    assert.equal(online.gradStart.toUpperCase(), "#E0F6FF");
    assert.equal(online.gradEnd.toUpperCase(), "#97D3FF");

    const midPal = blendOrganicFacePalettes(offline, online, 0.5);
    assert.notEqual(midPal.gradStart, offline.gradStart);
    assert.notEqual(midPal.gradStart, online.gradStart);

    const engine = new NixOrganicFaceEngine({ naturalBlinks: false, onlineTransitionMs: 900 });

    // Aguardando autorização NÃO fica azul nem ativa Thinking Mode
    engine.setAgentState("awaiting_permission", { turnId: 42 });
    let f = engine.step(0.5);
    assert.equal(f.onlineBlend, 0);
    assert.equal(f.phase, "rest");

    // Início real de pesquisa na internet -> transição suave para azul-bebê + Thinking Mode 3.0
    engine.setAgentState("internet_research", { turnId: 42, internetActive: true });
    for (let i = 0; i < 27; i++) f = engine.step(1 / 60); // ~450 ms (meio da transição)
    assert.ok(f.onlineBlend > 0.35 && f.onlineBlend < 0.65, `Transição deve ser suave no meio (~0.5), obtido ${f.onlineBlend}`);
    assert.equal(f.phase, "thinking");
    assert.ok(f.tongue.out > 0.5, "Linguinha deve aparecer durante pesquisa");

    for (let i = 0; i < 35; i++) f = engine.step(1 / 60);
    assert.equal(f.onlineBlend, 1);

    // Descoberta -> resposta -> retorno suave à cor original sem travar em azul
    engine.setAgentState("discovery", { turnId: 42, internetActive: false });
    f = engine.step(1 / 60);
    assert.equal(f.phase, "discovery");
    for (let i = 0; i < 65; i++) f = engine.step(1 / 60);
    assert.equal(f.onlineBlend, 0, "Deve retornar completamente à cor original offline");

    // Cancelamento ou erro no meio do azul SEMPRE restaura cor original e repouso
    engine.setAgentState("internet_research", { turnId: 43, internetActive: true });
    for (let i = 0; i < 60; i++) f = engine.step(1 / 60);
    assert.equal(f.onlineBlend, 1);
    engine.setAgentState("error");
    for (let i = 0; i < 65; i++) f = engine.step(1 / 60);
    assert.equal(f.onlineBlend, 0, "Erro nunca pode deixar o rosto preso em azul");
    assert.equal(f.phase, "rest");
  });
});
