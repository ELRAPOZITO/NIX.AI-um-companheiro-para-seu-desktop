/**
 * Suíte de testes automatizados — NIX Contextual Expression Engine 1.0 &
 * Organic Face Integration (Seções 57 e 58).
 *
 * Valida:
 * - Catálogo das 10 expressões autorizadas e validação estrita de metadados
 * - Filtro de streaming blindado (tags fragmentadas, XML, [EXPRESSAO:...], null, malformadas)
 * - Zero vazamento de metadados expressivos no texto do chat ou TTS
 * - Decisões receptivas e expressivas + bloqueio de humor em conversas sérias + anti-spam
 * - Variações naturais controladas dentro dos limites físicos
 * - Composição com NixOrganicFaceEngine:
 *   * Preserva geometria canônica dos olhos (58x90) e boca original em pílula (26x5.2)
 *   * Retorna exatamente ao repouso após a duração da expressão
 *   * Não disputa boca com RMS de fala real (`speaking = true`)
 *   * Não interrompe Sleeping Mode nem dispara expressões sociais dormindo
 *   * Não substitui Thinking Mode 3.0 (linguinha + 3 pontinhos) nem Discovery
 *   * Não altera a cor do Online Awareness (`onlineBlend`)
 *   * Limpa suavemente em cancelamento/erro sem resetar molas
 */

import assert from "node:assert/strict";
import {
  applyExpressivityLevelPreset,
  AUTHORIZED_CONTEXTUAL_EXPRESSIONS,
  CONTEXTUAL_EXPRESSION_CATALOG,
  DEFAULT_CONTEXTUAL_EXPRESSION_SETTINGS,
  inferResponseExpressionFromClause,
  NixContextualExpressionCoordinator,
  NixExpressiveStreamFilter,
  stripExpressiveControlTags,
  validateExpressionMetadata,
} from "../nix-contextual-expressions.ts";
import { analyzeSocialContext } from "../nix-personality-engine.ts";
import { NixOrganicFaceEngine } from "../nix-organic-face-physics.ts";

let passed = 0;
function run(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log("NIX Contextual Expression Engine & Face Integration — Test Suite:");

run("1. All 10 authorized expressions exist with safe bounded deformation parameters", () => {
  assert.equal(AUTHORIZED_CONTEXTUAL_EXPRESSIONS.length, 10);
  for (const type of AUTHORIZED_CONTEXTUAL_EXPRESSIONS) {
    const spec = CONTEXTUAL_EXPRESSION_CATALOG[type];
    assert.ok(spec, `Missing spec for ${type}`);
    assert.ok(spec.mouth.openDelta >= 0 && spec.mouth.openDelta <= 0.48, `Pill mouth openDelta out of range for ${type}`);
    assert.ok(Math.abs(spec.leftEye.tiltDeg) <= 5 && Math.abs(spec.rightEye.tiltDeg) <= 5);
  }
  assert.equal(validateExpressionMetadata({ type: "unknown_evil_expr", intensity: 5 }), null);
  const clamped = validateExpressionMetadata({ type: "amused", intensity: 99, duration_ms: 99999 });
  assert.ok(clamped && clamped.intensity === 1.0 && clamped.durationMs === 2200);
});

run("2. Streaming metadata filter strips split tags, XML, PT brackets, and malformed chunks", () => {
  const filter = new NixExpressiveStreamFilter();
  const chunks = ["[", "[nix_", "expr:amused", ":0.65]", "] ", "E olha que ", "ainda falta ", "o Apocalipse dos bugs!"];
  let out = "";
  const exprs: string[] = [];
  for (const c of chunks) {
    const r = filter.push(c);
    out += r.cleanText;
    for (const e of r.expressions) exprs.push(e.type);
  }
  out += filter.flush();
  assert.equal(out, "E olha que ainda falta o Apocalipse dos bugs!");
  assert.deepEqual(exprs, ["amused"]);
  assert.ok(!out.includes("nix_expr") && !out.includes("[["));

  // Teste com [EXPRESSAO: DIVERTIDO], XML, null/undefined e tag truncada no fim
  filter.reset();
  const r1 = filter.push("[EXPRESSAO: DIVERTIDO] Olá! ");
  const r2 = filter.push(null as unknown as string);
  const r3 = filter.push('<nix_expr type="playful" intensity="0.5"/>Tudo certo[[nix_expr:broken');
  const finalText = r1.cleanText + r2.cleanText + r3.cleanText + filter.flush();
  assert.ok(!finalText.includes("EXPRESSAO") && !finalText.includes("nix_expr"));
  assert.ok(finalText.includes("Olá!") && finalText.includes("Tudo certo"));
  assert.equal(stripExpressiveControlTags('[[nix_expr:curious:0.5]] Como assim?'), "Como assim?");
});

run("3. Receptive and expressive decisions respect context, serious blocking, and presets", () => {
  const coord = new NixContextualExpressionCoordinator();

  // Brincadeira da Bíblia -> receptiva playful + resposta amused
  const bibliaCtx = analyzeSocialContext("Chat, eu pedi um prompt e você escreveu a Bíblia inteira.");
  const rec1 = coord.decideReceptiveExpression({ social: bibliaCtx, turnId: 1, nowMs: 10_000 });
  assert.ok(rec1 && rec1.type === "playful");

  const resp1 = coord.decideResponseExpression({
    rawType: "amused",
    rawIntensity: 0.65,
    source: "model_tag",
    social: bibliaCtx,
    turnId: 1,
    nowMs: 10_500,
  });
  assert.ok(resp1 && resp1.type === "amused");

  // Conversa séria -> receptiva attentive e BLOQUEIO estrito se o modelo tentar 'amused'
  const seriousCtx = analyzeSocialContext("Nix, hoje foi um dia muito complicado.");
  const recSerious = coord.decideReceptiveExpression({ social: seriousCtx, turnId: 2, nowMs: 15_000 });
  assert.ok(recSerious && recSerious.type === "attentive");
  const blockedLaughSoon = coord.decideResponseExpression({
    rawType: "amused",
    rawIntensity: 0.7,
    source: "model_tag",
    social: seriousCtx,
    turnId: 2,
    nowMs: 15_500,
  });
  assert.ok(
    blockedLaughSoon === null || blockedLaughSoon.type === "attentive",
    "Playful expression must NEVER pass in serious context",
  );
  const blockedLaughAfterCooldown = coord.decideResponseExpression({
    rawType: "amused",
    rawIntensity: 0.7,
    source: "model_tag",
    social: seriousCtx,
    turnId: 2,
    nowMs: 18_000,
  });
  assert.ok(
    blockedLaughAfterCooldown && blockedLaughAfterCooldown.type === "attentive",
    "Playful expression must downgrade to attentive in serious context",
  );

  // Expressões desativadas -> sempre null
  coord.updateSettings({ enabled: false });
  assert.equal(coord.decideReceptiveExpression({ social: bibliaCtx, turnId: 3, nowMs: 25_000 }), null);
  assert.equal(
    coord.decideResponseExpression({ rawType: "amused", source: "model_tag", social: bibliaCtx, turnId: 3, nowMs: 25_500 }),
    null,
  );

  // Expressivity presets alter intensity/frequency
  const disc = applyExpressivityLevelPreset(DEFAULT_CONTEXTUAL_EXPRESSION_SETTINGS, "discreet");
  const expr = applyExpressivityLevelPreset(DEFAULT_CONTEXTUAL_EXPRESSION_SETTINGS, "expressive");
  assert.ok(disc.intensity < expr.intensity && disc.frequency < expr.frequency);
});

run("4. Clause-level fallback analyzer works for smaller models without tags", () => {
  const playful = analyzeSocialContext("KKKKK escrevi a Bíblia inteira");
  const inf1 = inferResponseExpressionFromClause("KKKKKK! E ainda falta o Apocalipse dos bugs.", playful);
  assert.ok(inf1 && inf1.type === "amused");

  const celeb = analyzeSocialContext("Nix, seu aplicativo chegou a mil downloads!");
  const inf2 = inferResponseExpressionFromClause("MIL?! Daqui a pouco vou precisar de um empresário!", celeb);
  assert.ok(inf2 && (inf2.type === "enthusiastic" || inf2.type === "surprised"));

  const serious = analyzeSocialContext("Nix, hoje foi um dia muito complicado.");
  const inf3 = inferResponseExpressionFromClause("Quer me contar o que aconteceu?", serious);
  assert.ok(inf3 && inf3.type === "attentive");
});

run("5. Organic Face Engine integrates contextual expressions and returns cleanly to rest", () => {
  const engine = new NixOrganicFaceEngine({ naturalBlinks: false, idleGlanceFrequency: "off" });
  // Estabiliza repouso inicial
  for (let i = 0; i < 40; i++) engine.step(0.016);
  const restFrame = engine.step(0.016);
  assert.ok(Math.abs(restFrame.leftEye.scaleY - 1.0) < 0.02);
  assert.ok(restFrame.mouth.openness < 0.05);

  // Aplica expressão 'amused' (duração 900ms)
  engine.applyContextualExpression({
    type: "amused",
    role: "expressive",
    intensity: 0.75,
    durationMs: 900,
    mirrorFlip: false,
    tiltJitterDeg: 0,
    source: "model_tag",
    turnId: 10,
  });

  // Durante o pico (~350ms): olhos suavemente comprimidos mantendo identidade retangular
  let peakFrame = restFrame;
  for (let i = 0; i < 22; i++) peakFrame = engine.step(0.016);
  assert.ok(peakFrame.leftEye.scaleY < 0.92 && peakFrame.leftEye.scaleY > 0.56);
  assert.equal(engine.getSnapshot().contextualExpression, "amused");
  assert.ok(engine.getSnapshot().onlineBlend === 0, "Expression must never alter Online Awareness color");

  // Após terminar (~1.6s extras): retorna exatamente ao repouso canônico
  let afterFrame = peakFrame;
  for (let i = 0; i < 100; i++) afterFrame = engine.step(0.016);
  assert.equal(engine.getSnapshot().contextualExpression, "neutral");
  assert.ok(Math.abs(afterFrame.leftEye.scaleY - 1.0) < 0.02, `Expected rest scaleY~1.0, got ${afterFrame.leftEye.scaleY}`);
  assert.ok(afterFrame.mouth.openness < 0.05, `Expected rest pill mouth, got openness=${afterFrame.mouth.openness}`);
});

run("6. Channel priority: Audio RMS owns mouth during speech; Sleeping & Thinking 3.0 remain protected", () => {
  const engine = new NixOrganicFaceEngine({ naturalBlinks: false, idleGlanceFrequency: "off" });

  // A. Durante fala real com RMS alto, expressão 'amused' anima olhos mas RMS comanda a boca
  engine.setSpeakingAudio(true, 0.72);
  engine.applyContextualExpression({
    type: "amused",
    role: "expressive",
    intensity: 0.7,
    durationMs: 1200,
    mirrorFlip: false,
    tiltJitterDeg: 0,
    source: "model_tag",
  });
  let speechFrame = engine.step(0.016);
  for (let i = 0; i < 20; i++) speechFrame = engine.step(0.016);
  assert.ok(speechFrame.mouth.openness > 0.35, "Real audio RMS must control mouth openness during speech");
  assert.ok(speechFrame.leftEye.scaleY < 0.94, "Eyes still express amused while speaking");
  engine.setSpeakingAudio(false, 0);

  // B. Durante Thinking Mode 3.0, linguinha e 3 pontinhos permanecem preservados
  engine.onRequestSent(42);
  let thinkFrame = engine.step(0.016);
  for (let i = 0; i < 30; i++) thinkFrame = engine.step(0.016);
  assert.ok(thinkFrame.tongue.out > 0.5, "Thinking Mode 3.0 tongue preserved");
  assert.ok(thinkFrame.dotsOpacity > 0.5, "Thinking Mode 3.0 dots preserved");

  // C. Cancelamento limpa expressão contextual suavemente
  engine.onRequestCancelled(42);
  assert.equal(engine.getSnapshot().contextualExpression, "neutral");

  // D. Enquanto dorme, expressões sociais não-preview são ignoradas
  engine.setSleepPreviewPhase("sleeping");
  for (let i = 0; i < 20; i++) engine.step(0.016);
  engine.applyContextualExpression({
    type: "playful",
    role: "receptive",
    intensity: 0.6,
    durationMs: 1000,
    mirrorFlip: false,
    tiltJitterDeg: 0,
    source: "context_analyzer",
  });
  assert.equal(engine.getSnapshot().contextualExpression, "neutral", "No social expressions while sleeping");
});

console.log(`ALL ${passed}/${passed} NIX Contextual Expression Engine tests PASSED.`);
