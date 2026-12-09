import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeSleepPhaseThresholds,
  NixInactivityController,
  type NixActivityFlags,
} from "../nix-inactivity-controller";
import {
  computeOriginalPillMouthBreathGeometry,
  computeSafeZzzAnchor,
  evaluateOrganicBreathWave,
  NixOrganicFaceEngine,
  ORGANIC_EYE_REF,
  WAKE_UP_DURATION_MS,
} from "../nix-organic-face-physics";
import { nixLookFrom } from "../nix-look";

function createFakeClock(startMs = 1_000) {
  let now = startMs;
  return {
    now: () => now,
    advanceMs: (ms: number) => {
      now += ms;
    },
  };
}

function stepSeconds(engine: NixOrganicFaceEngine, totalSec: number, stepSec = 1 / 60) {
  const steps = Math.max(1, Math.round(totalSec / stepSec));
  let frame = engine.step(0);
  for (let i = 0; i < steps; i++) {
    frame = engine.step(stepSec);
  }
  return frame;
}

describe("NIX Organic Sleeping Mode 1.0 — Inatividade, FSM, Pílula Original, Zzz, Despertar e Integração", () => {
  it("1. mede inatividade por relógio monotônico sem contar piscadas/frames como interação e escala tempos proporcionalmente", () => {
    const def5 = computeSleepPhaseThresholds(5, true);
    assert.equal(def5.drowsyAtMs, 120_000);
    assert.equal(def5.fallingAsleepAtMs, 180_000);
    assert.equal(def5.sleepingAtMs, 300_000);

    const custom10 = computeSleepPhaseThresholds(10, true);
    assert.equal(custom10.drowsyAtMs, 240_000);
    assert.equal(custom10.fallingAsleepAtMs, 360_000);
    assert.equal(custom10.sleepingAtMs, 600_000);

    const noDrowsy = computeSleepPhaseThresholds(5, false);
    assert.equal(noDrowsy.drowsyAtMs, noDrowsy.fallingAsleepAtMs);

    const clock = createFakeClock();
    const engine = new NixOrganicFaceEngine({ sleepAfterMinutes: 5 }, 42, clock.now);
    // Piscadas e frames internos NÃO zeram inatividade
    engine.triggerBlinkNow();
    stepSeconds(engine, 1.0);
    clock.advanceMs(125_000);
    const frame = engine.step(1 / 60);
    assert.equal(frame.sleepPhase, "drowsy");
    assert.ok(engine.getSnapshot().inactiveMs >= 125_000);
  });

  it("2. percorre suavemente Acordado -> Sonolento -> Adormecendo -> Dormindo preservando continuidade das molas", () => {
    const clock = createFakeClock();
    const engine = new NixOrganicFaceEngine({ sleepAfterMinutes: 5 }, 99, clock.now);

    // 0..2 min: Acordado
    let f = stepSeconds(engine, 0.5);
    assert.equal(f.sleepPhase, "awake");
    assert.ok(f.leftEye.scaleY > 0.92);
    assert.equal(f.sleepBreath, 0);
    assert.equal(f.zzzOpacity, 0);

    // 2.5 min: Sonolento (compressão suave + leve assimetria natural entre olhos)
    clock.advanceMs(150_000);
    f = stepSeconds(engine, 1.5);
    assert.equal(f.sleepPhase, "drowsy");
    assert.ok(f.leftEye.scaleY < 0.90 && f.leftEye.scaleY > 0.20);
    assert.ok(Math.abs(f.leftEye.scaleY - f.rightEye.scaleY) > 0.005, "Sonolência deve ter leve assimetria natural");

    // 3.8 min: Adormecendo (fechamento progressivo dos retângulos arredondados)
    const prevLeftSy = f.leftEye.scaleY;
    clock.advanceMs(78_000);
    const firstStepAfterTransition = engine.step(1 / 60);
    // Continuidade de mola: não há salto brusco em um único frame
    assert.ok(Math.abs(firstStepAfterTransition.leftEye.scaleY - prevLeftSy) < 0.08);
    f = stepSeconds(engine, 1.5);
    assert.equal(f.sleepPhase, "falling_asleep");
    assert.ok(f.leftEye.scaleY < 0.65);

    // 5.2 min: Dormindo (olhos fechados em linhas horizontais arredondadas, respiração e Zzz ativos)
    clock.advanceMs(85_000);
    f = stepSeconds(engine, 2.2);
    assert.equal(f.sleepPhase, "sleeping");
    assert.ok(f.leftEye.scaleY <= 0.16 && f.rightEye.scaleY <= 0.16);
    assert.ok(f.zzzOpacity > 0.5, "Zzz devem estar visíveis durante o sono");
    assert.ok(f.sleepBreath > 0.05, "Respiração suave deve estar ativa durante o sono");
  });

  it("3. desperta suavemente por toque, mensagem, microfone e palavra de ativação, sem sorriso obrigatório e sem bloquear requisição", () => {
    // 3A. Despertar por toque no rosto
    const clock = createFakeClock();
    const engine = new NixOrganicFaceEngine({ sleepAfterMinutes: 5 }, 7, clock.now);
    clock.advanceMs(310_000);
    stepSeconds(engine, 2.0);
    assert.equal(engine.getSnapshot().sleepPhase, "sleeping");

    engine.triggerTouchReaction(0);
    const wakeStart = engine.step(1 / 60);
    assert.equal(wakeStart.sleepPhase, "waking_up");
    assert.ok(WAKE_UP_DURATION_MS >= 700 && WAKE_UP_DURATION_MS <= 1200);

    // Durante despertar não impõe sorriso artificial e ao terminar retorna às dimensões exatas de repouso
    const awakeAgain = stepSeconds(engine, 1.6);
    assert.equal(awakeAgain.sleepPhase, "awake");
    assert.ok(awakeAgain.leftEye.scaleY > 0.96 && awakeAgain.rightEye.scaleY > 0.96);
    assert.ok(Math.abs(awakeAgain.mouth.width - 1.0) < 0.02);
    assert.ok(awakeAgain.mouth.openness < 0.02);
    assert.ok(awakeAgain.mouth.curve <= 0.10, "Não deve adicionar sorriso obrigatório ao acordar");
    assert.equal(awakeAgain.sleepBreath, 0);
    assert.equal(awakeAgain.zzzOpacity, 0);

    // 3B. Despertar por mensagem enviada (entra imediatamente em Thinking Mode 3.0)
    clock.advanceMs(310_000);
    stepSeconds(engine, 1.5);
    assert.equal(engine.getSnapshot().sleepPhase, "sleeping");
    engine.onRequestSent(101);
    const afterMsg = stepSeconds(engine, 0.3);
    assert.equal(afterMsg.sleepPhase, "awake");
    assert.equal(afterMsg.phase, "thinking");

    // 3C. Despertar pelo microfone
    engine.onResponseComplete(101);
    clock.advanceMs(310_000);
    stepSeconds(engine, 1.5);
    assert.equal(engine.getSnapshot().sleepPhase, "sleeping");
    engine.recordUserInteraction("mic");
    assert.equal(engine.getSnapshot().sleepPhase, "waking_up");
    stepSeconds(engine, 1.2);
    assert.equal(engine.getSnapshot().sleepPhase, "awake");

    // 3D. Despertar pela palavra de ativação NIX
    clock.advanceMs(310_000);
    stepSeconds(engine, 1.5);
    assert.equal(engine.getSnapshot().sleepPhase, "sleeping");
    engine.recordUserInteraction("wake_word");
    assert.equal(engine.getSnapshot().sleepPhase, "waking_up");
  });

  it("4. impede sono durante todas as atividades reais do NIX e trata cancelamentos corretamente", () => {
    const activityKeys: (keyof NixActivityFlags)[] = [
      "listening",
      "recording",
      "transcribing",
      "thinking",
      "processing",
      "awaitingPermission",
      "deviceQuery",
      "internetResearch",
      "generating",
      "speaking",
      "toolRunning",
      "liveActive",
      "analyzingMedia",
      "receivingMessage",
    ];

    for (const key of activityKeys) {
      const clock = createFakeClock();
      const ctrl = new NixInactivityController(clock.now);
      ctrl.setActivityFlags({ [key]: true });
      clock.advanceMs(600_000); // 10 minutos
      const res = ctrl.evaluate({ sleepModeEnabled: true, sleepAfterMinutes: 5, drowsyPhaseEnabled: true });
      assert.equal(res.targetPhase, "awake", `Atividade ${key} deve impedir sono`);
      assert.equal(res.blockedByActivity, true);
      assert.equal(res.inactiveMs, 0);
    }

    // Cancelamento durante tarefa retorna limpo a awake sem travar
    const clock = createFakeClock();
    const engine = new NixOrganicFaceEngine({ sleepAfterMinutes: 5 }, 55, clock.now);
    engine.setAgentState("internet_research", { turnId: 5, internetActive: true });
    stepSeconds(engine, 0.5);
    engine.onRequestCancelled(5);
    const afterCancel = stepSeconds(engine, 1.2);
    assert.equal(afterCancel.phase, "rest");
    assert.equal(afterCancel.sleepPhase, "awake");
    assert.equal(afterCancel.onlineBlend, 0);
  });

  it("5. preserva exatamente a geometria original da boca em formato de pílula e a restaura ao repouso", () => {
    const unit = 1.25;
    const restPill = computeOriginalPillMouthBreathGeometry(unit, 1.0, 1.0, 0.0, 1.0);
    const expectedRestW = 26 * unit + Math.max(3.2, 5.2 * unit);
    const expectedRestH = Math.max(3.2, 5.2 * unit);
    assert.ok(Math.abs(restPill.width - expectedRestW) < 1e-6);
    assert.ok(Math.abs(restPill.height - expectedRestH) < 1e-6);
    assert.ok(Math.abs(restPill.radius - expectedRestH * 0.5) < 1e-6);

    // Na inspiração (breath = 1): altura aumenta, largura reduz discretamente, mantém proporção horizontal de pílula
    const peakPill = computeOriginalPillMouthBreathGeometry(unit, 1.0, 1.0, 1.0, 1.0);
    assert.ok(peakPill.height > restPill.height * 1.4, "Altura deve expandir suavemente na respiração");
    assert.ok(peakPill.width < restPill.width, "Largura deve retrair discretamente na inspiração");
    assert.ok(peakPill.aspectRatio >= 1.9, "Nunca deve virar círculo ou elipse (deve manter identidade de pílula)");
    assert.ok(Math.abs(peakPill.radius - Math.min(peakPill.width, peakPill.height) * 0.5) < 1e-6);

    // Curva orgânica de respiração tem inspiração, pico e pausa calma em 0
    assert.equal(evaluateOrganicBreathWave(0), 0);
    assert.ok(evaluateOrganicBreathWave(0.45) > 0.92);
    assert.equal(evaluateOrganicBreathWave(0.95), 0);
  });

  it("6. posiciona os Zzz sem sobrepor olhos, boca, botões superiores ou Compact Side Chat em paisagem e retrato", () => {
    const scenarios = [
      // Paisagem S23 Ultra com chat fechado
      { name: "landscape_closed", w: 915, h: 412, faceCx: 457.5, faceCy: 187.5, leftObs: 64, topChrome: 68 },
      // Paisagem S23 Ultra com Compact Side Chat (~35% = 320dp) aberto e rosto deslocado à direita
      { name: "landscape_chat_open", w: 915, h: 412, faceCx: 618, faceCy: 187.5, leftObs: 336, topChrome: 68 },
      // Retrato com chat fechado
      { name: "portrait_closed", w: 412, h: 915, faceCx: 206, faceCy: 416, leftObs: 64, topChrome: 72 },
      // Retrato com chat inferior aberto (rosto elevado)
      { name: "portrait_chat_open", w: 412, h: 915, faceCx: 206, faceCy: 260, leftObs: 64, topChrome: 72 },
    ];

    for (const sc of scenarios) {
      const unit = Math.min(sc.w * 0.58, sc.h * 0.58) / 142;
      const eyeW = ORGANIC_EYE_REF.width * unit;
      const eyeH = ORGANIC_EYE_REF.height * unit;
      const halfDist = (ORGANIC_EYE_REF.centerDistance * 0.5) * unit;
      const anchor = computeSafeZzzAnchor({
        canvasWidth: sc.w,
        canvasHeight: sc.h,
        faceCx: sc.faceCx,
        faceCy: sc.faceCy,
        eyeW,
        eyeH,
        halfEyeDist: halfDist,
        unit,
        leftObstacleWidth: sc.leftObs,
        topChromeInset: sc.topChrome,
        rightSafeInset: 18,
      });

      const rightEyeOuter = sc.faceCx + halfDist + eyeW * 0.5;
      const mouthY = sc.faceCy + eyeH * 0.5 + 24 * unit;

      // Não corta fora da tela
      assert.ok(anchor.maxX <= sc.w - 16, `${sc.name}: Zzz não podem vazar pela borda direita`);
      assert.ok(anchor.minX >= sc.leftObs, `${sc.name}: Zzz não podem invadir chat lateral/menu esquerdo`);
      assert.ok(anchor.minY >= sc.topChrome, `${sc.name}: Zzz não podem cobrir botões superiores`);
      // Não cobrem boca nem olho direito
      assert.ok(anchor.maxY < mouthY, `${sc.name}: Zzz devem permanecer acima da boca`);
      if (anchor.dirX === 1) {
        assert.ok(anchor.anchorX > rightEyeOuter, `${sc.name}: Zzz à direita devem nascer fora do olho direito`);
      }
    }
  });

  it("7. suspende inatividade em segundo plano / tela desligada, persiste preferências e integra com Online Awareness", () => {
    // 7A. Segundo plano e tela desligada
    const clock = createFakeClock();
    const ctrl = new NixInactivityController(clock.now);
    clock.advanceMs(60_000);
    assert.equal(ctrl.getInactiveMs(), 60_000);

    ctrl.setForeground(false);
    clock.advanceMs(600_000); // 10 min em segundo plano não acumulam
    assert.equal(ctrl.getInactiveMs(), 60_000);

    ctrl.setForeground(true);
    ctrl.setScreenOn(false);
    clock.advanceMs(600_000); // 10 min com tela desligada não acumulam
    assert.equal(ctrl.getInactiveMs(), 60_000);

    ctrl.setScreenOn(true);
    clock.advanceMs(65_000);
    assert.equal(ctrl.getInactiveMs(), 125_000);

    // 7B. Persistência das preferências de Sleeping Mode em nixLookFrom
    const defLook = nixLookFrom({});
    assert.equal(defLook.face.sleepModeEnabled, true);
    assert.equal(defLook.face.sleepAfterMinutes, 5);
    assert.equal(defLook.face.sleepShowZzz, true);
    assert.equal(defLook.face.sleepBreathingEnabled, true);
    assert.equal(defLook.face.sleepDrowsyEnabled, true);
    assert.equal(defLook.face.sleepWakeUpEnabled, true);

    const customLook = nixLookFrom({
      face: {
        ...defLook.face,
        sleepModeEnabled: false,
        sleepAfterMinutes: 15,
        sleepShowZzz: false,
        sleepBreathIntensity: 1.3,
        sleepBreathSpeed: 0.8,
        sleepZzzIntensity: 0.7,
      },
    });
    assert.equal(customLook.face.sleepModeEnabled, false);
    assert.equal(customLook.face.sleepAfterMinutes, 15);
    assert.equal(customLook.face.sleepShowZzz, false);
    assert.equal(customLook.face.sleepBreathIntensity, 1.3);
    assert.equal(customLook.face.sleepBreathSpeed, 0.8);
    assert.equal(customLook.face.sleepZzzIntensity, 0.7);

    // 7C. Integração completa com Online Awareness + cadência energética
    const clock2 = createFakeClock();
    const engine = new NixOrganicFaceEngine({ sleepAfterMinutes: 5 }, 11, clock2.now);
    assert.equal(engine.getRecommendedFrameIntervalMs(false), 16);
    clock2.advanceMs(310_000);
    stepSeconds(engine, 2.5);
    assert.equal(engine.getSnapshot().sleepPhase, "sleeping");
    assert.equal(engine.getRecommendedFrameIntervalMs(false), 34, "Sono profundo reduz taxa de atualização para economizar energia");
    assert.equal(engine.getRecommendedFrameIntervalMs(true), 48);

    // Recebe pergunta que exige internet enquanto dormia -> acorda, fica azul-bebê e entra em Thinking Mode 3.0
    engine.setAgentState("internet_research", { turnId: 77, internetActive: true });
    const onlineFrame = stepSeconds(engine, 1.1);
    assert.equal(onlineFrame.sleepPhase, "awake");
    assert.equal(onlineFrame.phase, "thinking");
    assert.ok(onlineFrame.onlineBlend > 0.95, "Deve transicionar para azul-bebê durante pesquisa online");
    assert.equal(engine.getRecommendedFrameIntervalMs(false), 16, "Deve retornar a 60 FPS ao acordar");

    // Retorna à cor original ao concluir
    engine.onResponseComplete(77);
    const backNormal = stepSeconds(engine, 1.2);
    assert.equal(backNormal.phase, "rest");
    assert.equal(backNormal.onlineBlend, 0);
  });
});
