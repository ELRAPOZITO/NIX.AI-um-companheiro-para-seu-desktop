import test from "node:test";
import assert from "node:assert/strict";
import {
  buildUniversalNixSystemPrompt,
  classifyModelTier,
  classifyPromptComplexity,
  reconstructConversationContext,
  routeIntelligenceRequest,
  selectContextualMemories,
  tryDirectLocalAnswer,
} from "../nix-intelligence-router.ts";

const MODELS = [
  "Qwen3-0.6B-Q8_0.gguf",
  "Qwen3-4B-Instruct-2507-Q4_0.gguf",
  "gemma-4-E4B-it-Q4_0.gguf",
];

test("classifyModelTier mapeia candidatos iniciais Baixa, Média e Alta corretamente", () => {
  assert.equal(classifyModelTier("Qwen3-0.6B-Q8_0.gguf"), "baixa");
  assert.equal(classifyModelTier("Qwen3-4B-Instruct-2507-Q4_0.gguf"), "media");
  assert.equal(classifyModelTier("gemma-4-E4B-it-Q4_0.gguf"), "alta");
  assert.equal(classifyModelTier("Qwen3-8B-Q4_K_M.gguf"), "alta");
});

test("Modo Automático usa atalho direto sem inferência para horário, bateria e temperatura", () => {
  const directTime = tryDirectLocalAnswer("Que horas são?", {
    nowDate: new Date(2026, 11, 7, 13, 5),
  });
  assert.equal(directTime, "Agora são 13:05.");

  const directBatt = tryDirectLocalAnswer("como está a bateria?", {
    nixBatteryPercent: 84,
    androidBatteryPercent: 21,
    batteryVoltageMv: 4050,
    batteryTempC: 27.4,
  });
  assert.ok(directBatt?.includes("84%") && directBatt.includes("4.05 V") && directBatt.includes("27.4 °C"));

  const routed = routeIntelligenceRequest(
    "automatica",
    "qual a temperatura?",
    {
      availableModels: MODELS,
      loadedModel: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
      loadedTier: "media",
      lastSwitchAtMs: 0,
      nowMs: 100_000,
      ramAvailMb: 5000,
      thermalState: "normal",
      batteryPercent: 80,
      preferredBackend: "auto",
    },
    { batteryTempC: 27.0, cpuTempC: 42.5, npuTempC: 41.0 }
  );
  assert.ok(routed.directAnswer?.includes("27.0 °C"));
  assert.equal(routed.willSwitchModel, false);
});

test("Modo Automático escolhe Baixa/Média/Alta por complexidade e aplica histerese anti-oscilação", () => {
  assert.equal(classifyPromptComplexity("oi"), "baixa");
  assert.equal(classifyPromptComplexity("Me conte sobre a história do café no Brasil"), "media");
  assert.equal(
    classifyPromptComplexity("Monte um plano em 4 etapas e calcule a autonomia de uma bateria de 10000 mAh em 3.8 V"),
    "alta"
  );

  // Com Média carregada há pouco tempo, uma saudação simples não causa troca desnecessária
  const stayOnMedia = routeIntelligenceRequest("automatica", "oi nix", {
    availableModels: MODELS,
    loadedModel: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
    loadedTier: "media",
    lastSwitchAtMs: 100_000,
    nowMs: 115_000,
    ramAvailMb: 4800,
    thermalState: "normal",
    batteryPercent: 75,
    preferredBackend: "auto",
  });
  assert.equal(stayOnMedia.resolvedTier, "media");
  assert.equal(stayOnMedia.willSwitchModel, false);

  // Escolha manual do usuário sempre prevalece sobre histerese
  const forcedHigh = routeIntelligenceRequest("alta", "oi", {
    availableModels: MODELS,
    loadedModel: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
    loadedTier: "media",
    lastSwitchAtMs: 100_000,
    nowMs: 105_000,
    ramAvailMb: 4800,
    thermalState: "normal",
    batteryPercent: 75,
    preferredBackend: "auto",
  });
  assert.equal(forcedHigh.resolvedTier, "alta");
  assert.equal(forcedHigh.selectedModel, "gemma-4-E4B-it-Q4_0.gguf");
  assert.equal(forcedHigh.willSwitchModel, true);
});

test("Guardrails térmicos e de RAM aplicam fallback seguro com aviso ao usuário", () => {
  const thermalDowngrade = routeIntelligenceRequest("alta", "Calcule o circuito passo a passo", {
    availableModels: MODELS,
    loadedModel: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
    loadedTier: "media",
    lastSwitchAtMs: 0,
    nowMs: 100_000,
    ramAvailMb: 5000,
    thermalState: "throttled",
    batteryPercent: 60,
    preferredBackend: "auto",
  });
  assert.equal(thermalDowngrade.resolvedTier, "media");
  assert.equal(thermalDowngrade.fallbackApplied, true);
  assert.ok(thermalDowngrade.notice?.includes("Throttling"));

  const ramDowngrade = routeIntelligenceRequest("alta", "Planeje a arquitetura", {
    availableModels: MODELS,
    loadedModel: null,
    loadedTier: null,
    lastSwitchAtMs: null,
    nowMs: 100_000,
    ramAvailMb: 3000,
    thermalState: "normal",
    batteryPercent: 60,
    preferredBackend: "auto",
  });
  assert.equal(ramDowngrade.resolvedTier, "media");
  assert.equal(ramDowngrade.fallbackApplied, true);
});

test("Memória universal seletiva NÃO injeta jogos, comidas ou frutas irrelevantes", () => {
  const memoryNote = [
    "Usuário gosta de jogar League of Legends com Sona e Briar.",
    "Comida favorita: pizza de calabresa e manga.",
    "Está desenvolvendo o NIX.AI no Samsung Galaxy S23 Ultra com bateria de 10000 mAh.",
  ].join("\n");

  // Pergunta sobre rotina de estudos: ZERO menção a jogos, pizza ou manga!
  const unrelated = selectContextualMemories(
    "Qual a melhor forma de organizar uma rotina de estudos de 1 hora?",
    memoryNote
  );
  assert.equal(unrelated.length, 0);

  // Pergunta sobre a bateria do S23 Ultra: recupera APENAS o fato relevante!
  const relevant = selectContextualMemories(
    "Como calibrar a bateria do Galaxy S23 Ultra?",
    memoryNote
  );
  assert.equal(relevant.length, 1);
  assert.ok(relevant[0].includes("Galaxy S23 Ultra"));
  assert.ok(!relevant[0].includes("pizza"));
  assert.ok(!relevant[0].includes("League"));

  const prompt = buildUniversalNixSystemPrompt({
    nixName: "NIX",
    personality: "calmo",
    userName: "Maicon",
    currentPrompt: "Como organizar minha rotina de estudos?",
    memoryNote,
    tier: "media",
  });
  assert.ok(!prompt.includes("League of Legends"));
  assert.ok(!prompt.includes("manga"));
  assert.ok(prompt.includes("Nunca mencione jogos, comidas, frutas"));
});

test("Reconstrução textual de contexto preserva histórico recente ao trocar de arquitetura", () => {
  const turns = Array.from({ length: 8 }, (_, i) => ({
    user: `Pergunta ${i + 1}`,
    assistant: `Resposta ${i + 1}`,
  }));
  const ctxLow = reconstructConversationContext(turns, "baixa");
  const ctxHigh = reconstructConversationContext(turns, "alta");
  assert.equal(ctxLow.length, 2);
  assert.equal(ctxHigh.length, 6);
  assert.equal(ctxHigh[ctxHigh.length - 1].user, "Pergunta 8");
});

test("Filtro endurecido para Qwen bloqueia jogos/comidas/frutas em notas misturadas por ponto-e-vírgula", () => {
  const mixedNote =
    "Maicon gosta de jogar League of Legends (Sona e Briar); comida favorita pizza de calabresa e manga; estuda sistemas embarcados no NIX.AI.";
  const studyHit = selectContextualMemories(
    "Qual a melhor forma de organizar uma rotina de estudos de 1 hora por dia?",
    mixedNote
  );
  assert.equal(studyHit.length, 0);

  const embeddedHit = selectContextualMemories(
    "Como depurar um driver em sistemas embarcados?",
    mixedNote
  );
  assert.equal(embeddedHit.length, 1);
  assert.ok(embeddedHit[0].includes("sistemas embarcados"));
  assert.ok(!embeddedHit.join(" ").toLowerCase().includes("league"));
  assert.ok(!embeddedHit.join(" ").toLowerCase().includes("pizza"));

  const gameHit = selectContextualMemories("Qual campeã de League of Legends eu curto?", mixedNote);
  assert.equal(gameHit.length, 1);
  assert.ok(gameHit[0].includes("League of Legends"));
});
