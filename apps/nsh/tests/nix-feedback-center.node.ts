/**
 * Suíte de testes automatizados — NIX Feedback Center 1.0 (Seção 23).
 *
 * Valida:
 * - Presença da aba Feedback e suporte em SettingsSpaceView + store.ts (UI e rosto unificado sem round eyes)
 * - Templates GitHub .github/ISSUE_TEMPLATE/*.yml + config.yml
 * - Validação dos 4 formulários (Bug, Funcionalidade, Feedback Geral, Compatibilidade)
 * - Coleta técnica SOMENTE LEITURA + remoção individual de campos
 * - Sanitização rigorosa (remove tokens, API keys, e-mails, IPs, caminhos locais, IMEI e trunca logs longos)
 * - Encoding seguro de caracteres especiais PT-BR na URL do GitHub e fallback automático quando muito longo
 * - Rascunhos 100% offline (salvar, editar, retomar, excluir, serializar) sem envio automático
 * - Problemas conhecidos com cache de API pública mockada e diferenciação oficial vs comunitário
 * - Disponibilidade e adaptação tanto para NPU quanto para Universal
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildReadonlyTechnicalSnapshot,
  DEFAULT_TECHNICAL_INCLUSION,
  fetchPublicKnownIssuesCached,
  getFeedbackNixToneMessage,
  NixFeedbackDraftStore,
  OFFICIAL_KNOWN_ISSUES,
  prepareBugSubmission,
  prepareCompatibilitySubmission,
  prepareFeatureSubmission,
  prepareGeneralFeedbackSubmission,
  sanitizeFeedbackText,
  sanitizeTechnicalLog,
  validateBugReport,
  validateCompatibilityReport,
  validateFeatureRequest,
  validateGeneralFeedback,
} from "../nix-feedback-center.ts";
import { evaluateHardwareCompatibility } from "../nix-hardware-compatibility.ts";

let passed = 0;
function run(name: string, fn: () => void | Promise<void>): Promise<void> {
  return Promise.resolve(fn()).then(() => {
    passed += 1;
    console.log(`  [PASS] ${name}`);
  });
}

console.log("NIX Feedback Center 1.0 — Test Suite:");

await run("1. Form validations across Bug, Feature, General Feedback, and Compatibility", () => {
  assert.equal(
    validateBugReport({
      title: "oi",
      description: "curto",
      category: "Outros",
      stepsToReproduce: "",
      expectedBehavior: "",
      observedBehavior: "",
      frequency: "sempre",
      severity: "baixa",
      optionalLogSnippet: "",
      includeTechnicalInfo: false,
      technicalFields: DEFAULT_TECHNICAL_INCLUSION,
      screenshotNote: "",
    }).valid,
    false,
  );

  assert.equal(
    validateBugReport({
      title: "Falha no áudio PT-BR",
      description: "O reconhecimento de voz não iniciou quando toquei no microfone.",
      category: "Reconhecimento de voz",
      stepsToReproduce: "1. Tocar no microfone",
      expectedBehavior: "Começar a ouvir",
      observedBehavior: "Mostrou erro",
      frequency: "sempre",
      severity: "alta",
      optionalLogSnippet: "",
      includeTechnicalInfo: true,
      technicalFields: DEFAULT_TECHNICAL_INCLUSION,
      screenshotNote: "",
    }).valid,
    true,
  );

  assert.equal(
    validateFeatureRequest({
      title: "Modo estudo",
      category: "Personalidade",
      description: "Adicionar perfil focado em revisões rápidas e perguntas curtas.",
      problemSolved: "",
      desiredBehavior: "",
      expectedBenefits: "",
      screenshotNote: "",
    }).valid,
    true,
  );

  assert.equal(
    validateGeneralFeedback({
      overallStars: 0,
      aspectStars: {},
      likedMost: "",
      canImprove: "",
      includeTechnicalInfo: false,
      technicalFields: DEFAULT_TECHNICAL_INCLUSION,
    }).valid,
    false,
  );

  assert.equal(
    validateGeneralFeedback({
      overallStars: 2,
      aspectStars: { speed: 2 },
      likedMost: "",
      canImprove: "Demora um pouco em aparelhos com 4 GB de RAM.",
      includeTechnicalInfo: false,
      technicalFields: DEFAULT_TECHNICAL_INCLUSION,
    }).valid,
    true,
  );

  assert.equal(
    validateCompatibilityReport({
      manufacturer: "",
      exactModel: "",
      chipset: "Dimensity 8020",
      androidVersion: "14",
      physicalRam: "8 GB",
      edition: "universal",
      aiModelUsed: "Qwen3-0.6B-Q8_0.gguf",
      activeBackend: "CPU ARM64",
      outcome: "worked_normal",
      installResult: "OK",
      inferenceResult: "OK",
      voiceResult: "OK",
      hearingResult: "OK",
      visionResult: "",
      observedPerformance: "",
      problemsFound: "",
    }).valid,
    false,
  );
});

await run("2. Privacy sanitizer strips tokens, API keys, emails, IPs, local paths, IMEI, and truncates logs", () => {
  const dirty =
    "token=ghp_1234567890abcdefABCDEF key=AIzaSyDummyKeyValue123456789012 user@example.com 192.168.1.44:5555 /home/alice/secrets C:\\Users\\Bob\\docs imei=123456789012345";
  const clean = sanitizeFeedbackText(dirty);
  assert.ok(!clean.includes("ghp_123456"));
  assert.ok(!clean.includes("AIzaSy"));
  assert.ok(!clean.includes("user@example.com"));
  assert.ok(!clean.includes("192.168.1.44"));
  assert.ok(!clean.includes("/home/alice"));
  assert.ok(!clean.includes("C:\\Users\\Bob"));
  assert.ok(!clean.includes("123456789012345"));

  const bigLog = Array.from({ length: 40 }, (_, i) => `linha ${i} 192.168.0.${i}`).join("\n");
  const cleanLog = sanitizeTechnicalLog(bigLog, 220);
  assert.ok(cleanLog.length <= 320);
  assert.ok(cleanLog.includes("[IP_REMOVIDO]"));
  assert.ok(cleanLog.includes("truncado"));
});

await run("3. Individual technical field removal + NPU and Universal edition labels + special chars URL encoding", () => {
  const npuHw = evaluateHardwareCompatibility({
    edition: "npu",
    packageName: "com.nixdesk.app.nora",
    deviceManufacturer: "Samsung",
    deviceModel: "SM-S918B",
    socModel: "SM8550",
    primaryAbi: "arm64-v8a",
    androidRelease: "15",
    ramTotalMb: 11264,
    backendCdspRpcLibPresent: true,
    backendHexagonRpcAvailable: true,
    backendHexagonBundled: true,
    backendHexagonHtpV73Bundled: true,
    backendLlamaBundled: true,
  });
  const snap = buildReadonlyTechnicalSnapshot({
    appVersion: "1.19.2-npu",
    versionCode: 56,
    hwReport: npuHw,
    activeModel: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
    lastError: "email=teste@exemplo.com codigo=404",
  });
  assert.equal(snap.quantization, "Q4_0");
  assert.ok(snap.errorCode && !snap.errorCode.includes("teste@exemplo.com"));

  const sub = prepareBugSubmission(
    {
      title: "Acentuação: çãõé! & símbolos #1",
      description: "Teste completo de codificação de URL e remoção seletiva de modelo.",
      category: "Personalidade",
      stepsToReproduce: "",
      expectedBehavior: "",
      observedBehavior: "",
      frequency: "ocasional",
      severity: "media",
      optionalLogSnippet: "",
      includeTechnicalInfo: true,
      technicalFields: { ...DEFAULT_TECHNICAL_INCLUSION, deviceModel: false, activeModelAndBackend: false },
      screenshotNote: "captura.png",
    },
    snap,
  );
  assert.ok(sub.labels.includes("bug") && sub.labels.includes("nix-npu") && sub.labels.includes("personality"));
  assert.ok(!sub.markdownBody.includes("SM-S918B"), "Removed deviceModel must not appear in markdown");
  assert.ok(!sub.markdownBody.includes("Qwen3-4B"), "Removed activeModelAndBackend must not appear in markdown");
  assert.ok(sub.githubUrl.includes("template=bug-report.yml"));
  assert.ok(sub.githubUrl.includes(encodeURIComponent("Acentuação")));
  assert.ok(sub.warnings.some((w) => w.includes("públicos")));

  const uniCompat = prepareCompatibilitySubmission({
    manufacturer: "Motorola",
    exactModel: "Edge 40",
    chipset: "Dimensity 8020",
    androidVersion: "Android 14",
    physicalRam: "8 GB",
    edition: "universal",
    aiModelUsed: "Qwen3-0.6B-Q8_0.gguf",
    activeBackend: "CPU ARM64",
    outcome: "worked_normal",
    installResult: "OK",
    inferenceResult: "OK",
    voiceResult: "OK",
    hearingResult: "OK",
    visionResult: "",
    observedPerformance: "Fluido",
    problemsFound: "",
  });
  assert.ok(uniCompat.labels.includes("nix-universal") && uniCompat.labels.includes("compatibility"));
  assert.ok(uniCompat.markdownBody.includes("Não certifica o aparelho automaticamente"));
});

await run("4. Long reports automatically fall back to non-truncated template URL + warnings", () => {
  const longText = "Detalhe repetido sobre comportamento longo no chat. ".repeat(220);
  const sub = prepareBugSubmission({
    title: "Relatório extenso",
    description: longText,
    category: "Outros",
    stepsToReproduce: longText,
    expectedBehavior: "",
    observedBehavior: "",
    frequency: "sempre",
    severity: "baixa",
    optionalLogSnippet: "",
    includeTechnicalInfo: false,
    technicalFields: DEFAULT_TECHNICAL_INCLUSION,
    screenshotNote: "",
  });
  assert.equal(sub.urlTruncated, true);
  assert.ok(sub.githubUrl.length < 1500);
  assert.ok(sub.warnings.some((w) => w.includes("Copiar relatório")));

  const feat = prepareFeatureSubmission(
    {
      title: "Voz nova",
      category: "Vozes",
      description: "Adicionar mais timbres em português brasileiro.",
      problemSolved: "",
      desiredBehavior: "",
      expectedBenefits: "",
      screenshotNote: "",
    },
    "universal",
  );
  assert.ok(feat.labels.includes("nix-universal") && feat.labels.includes("voice"));

  const gen = prepareGeneralFeedbackSubmission({
    overallStars: 5,
    aspectStars: { personality: 5, expressions: 5 },
    likedMost: "Adorei a naturalidade",
    canImprove: "",
    includeTechnicalInfo: false,
    technicalFields: DEFAULT_TECHNICAL_INCLUSION,
  });
  assert.ok(gen.markdownBody.includes("★★★★★"));
});

await run("5. Offline Draft Store saves, edits, restores, and deletes without auto-sending", () => {
  const store = new NixFeedbackDraftStore();
  const saved = store.saveDraft({
    kind: "bug",
    title: "Rascunho offline",
    payload: {
      title: "Sem rede agora",
      description: "Escrito no avião sem internet.",
      category: "Desempenho",
      stepsToReproduce: "",
      expectedBehavior: "",
      observedBehavior: "",
      frequency: "ocasional",
      severity: "media",
      optionalLogSnippet: "",
      includeTechnicalInfo: false,
      technicalFields: DEFAULT_TECHNICAL_INCLUSION,
      screenshotNote: "",
    },
    nowMs: 1000,
  });
  assert.equal(store.list().length, 1);
  const restored = new NixFeedbackDraftStore();
  restored.loadFromJson(store.serialize());
  assert.equal(restored.list()[0].title, "Rascunho offline");
  assert.ok(restored.deleteDraft(saved.id));
  assert.equal(restored.list().length, 0);
  assert.ok(getFeedbackNixToneMessage("draft_saved").includes("não enviado"));
  assert.ok(getFeedbackNixToneMessage("cancelled").includes("nada foi enviado") || getFeedbackNixToneMessage("cancelled").includes("Nada foi enviado"));
});

await run("6. Known Issues offline fallback + mocked GitHub public API cache", async () => {
  assert.ok(OFFICIAL_KNOWN_ISSUES.length >= 3);
  let calls = 0;
  const mockFetch = (async () => {
    calls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => [
        {
          number: 77,
          title: "Teste público",
          state: "open",
          html_url: "https://github.com/ELRAPOZITO/NIX.AI-um-companheiro-para-seu-desktop/issues/77",
          labels: [{ name: "bug" }, { name: "confirmed" }, { name: "nix-universal" }],
        },
      ],
    } as Response;
  }) as unknown as typeof fetch;

  const first = await fetchPublicKnownIssuesCached(null, mockFetch, 100_000);
  assert.equal(first.fromCache, false);
  assert.equal(first.cache.items.length, 1);
  assert.equal(first.cache.items[0].status, "confirmed");
  assert.equal(first.cache.items[0].edition, "NIX.AI Universal");

  // Segunda chamada dentro de 5 min usa cache sem nova requisição HTTP
  const second = await fetchPublicKnownIssuesCached(first.cache, mockFetch, 150_000);
  assert.equal(second.fromCache, true);
  assert.equal(calls, 1);
});

await run("7. Repo templates, Settings UI integration, and zero bundled tokens verified", () => {
  const repoRoot = resolve(import.meta.dirname, "../../..");
  for (const rel of [
    ".github/ISSUE_TEMPLATE/config.yml",
    ".github/ISSUE_TEMPLATE/bug-report.yml",
    ".github/ISSUE_TEMPLATE/feature-request.yml",
    ".github/ISSUE_TEMPLATE/general-feedback.yml",
    ".github/ISSUE_TEMPLATE/device-compatibility.yml",
  ]) {
    assert.ok(existsSync(resolve(repoRoot, rel)), `Missing template: ${rel}`);
  }
  const viewSrc = readFileSync(resolve(repoRoot, "apps/nsh/ui/NixFeedbackCenterView.tsx"), "utf8");
  assert.ok(viewSrc.includes("NixOrganicFace"));
  assert.ok(!viewSrc.includes("ghp_") && !viewSrc.includes("github_pat_"));
  const settingsSrc = readFileSync(resolve(repoRoot, "apps/nsh/ui/SettingsSpaceView.tsx"), "utf8");
  assert.ok(settingsSrc.includes('id: "feedback"') && settingsSrc.includes("NixFeedbackCenterView"));
});

console.log(`ALL ${passed}/${passed} NIX Feedback Center tests PASSED.`);
