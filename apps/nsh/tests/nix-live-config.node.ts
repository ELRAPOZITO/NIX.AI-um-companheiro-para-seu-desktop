import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCloudLiveContextNote,
  DEFAULT_NIX_LIVE_CONFIG,
  evaluateLiveStartGuard,
  ONLINE_LIVE_PROVIDERS,
  sanitizeNixLiveConfig,
} from "../nix-live-config";

describe("NIX Live — IA Local (Offline) & IA Online (Realtime)", () => {
  it("inicia em IA Local 100% offline, bloqueia fallback automático à nuvem e protege memórias", () => {
    assert.equal(DEFAULT_NIX_LIVE_CONFIG.mode, "local");
    assert.equal(DEFAULT_NIX_LIVE_CONFIG.allowAutoCloudFallback, false);
    assert.equal(DEFAULT_NIX_LIVE_CONFIG.sendPersonalMemoriesToCloud, false);
    assert.equal(DEFAULT_NIX_LIVE_CONFIG.online.onlineAuthorized, false);
    assert.equal(DEFAULT_NIX_LIVE_CONFIG.autoCollapseMenuOnStart, true);
    assert.equal(ONLINE_LIVE_PROVIDERS.length, 2);
    assert.ok(ONLINE_LIVE_PROVIDERS.some((p) => p.id === "google" && p.models.length >= 2));
    assert.ok(ONLINE_LIVE_PROVIDERS.some((p) => p.id === "openai" && p.models.length >= 2));
  });

  it("NUNCA alterna automaticamente para processamento online quando IA Local falha", () => {
    const decision = evaluateLiveStartGuard({
      config: DEFAULT_NIX_LIVE_CONFIG,
      micAllowed: true,
      localEngineReady: false,
      onlineKeyConfigured: true,
    });
    assert.equal(decision.allowed, false);
    assert.equal(decision.effectiveMode, "local");
    assert.match(decision.reason ?? "", /não alterna automaticamente para a nuvem/i);
  });

  it("exige autorização explícita e credencial segura no Vault para NIX Live Online", () => {
    const unauth = sanitizeNixLiveConfig({
      mode: "online",
      online: { providerId: "google", modelId: "gemini-3.8-live", onlineAuthorized: false },
    });
    const d1 = evaluateLiveStartGuard({
      config: unauth,
      micAllowed: true,
      localEngineReady: true,
      onlineKeyConfigured: true,
    });
    assert.equal(d1.allowed, false);

    const authNoKey = sanitizeNixLiveConfig({
      mode: "online",
      online: { providerId: "openai", modelId: "gpt-realtime-2.1-mini", onlineAuthorized: true },
    });
    const d2 = evaluateLiveStartGuard({
      config: authNoKey,
      micAllowed: true,
      localEngineReady: true,
      onlineKeyConfigured: false,
    });
    assert.equal(d2.allowed, false);

    const authReady = evaluateLiveStartGuard({
      config: authNoKey,
      micAllowed: true,
      localEngineReady: true,
      onlineKeyConfigured: true,
    });
    assert.equal(authReady.allowed, true);
    assert.equal(authReady.effectiveMode, "online");
    assert.equal(authReady.shouldCollapseMenu, true);
  });

  it("preserva identidade e contexto no modo Online sem enviar memórias pessoais desnecessárias", () => {
    const noCloudMem = buildCloudLiveContextNote({
      nixName: "NIX",
      personality: "Companheiro bem-humorado e direto",
      userName: "Maicon",
      recentTurns: [{ user: "Vamos revisar meu código", assistant: "Claro, me diz por onde começamos." }],
      currentTopic: "Vamos revisar meu código",
      memoryNote: "Gosta de pizza de calabresa; joga futebol aos domingos; trabalha com eletrônica",
      sendPersonalMemoriesToCloud: false,
    });
    assert.match(noCloudMem, /NIX/);
    assert.match(noCloudMem, /Vamos revisar meu código/);
    assert.ok(!noCloudMem.includes("pizza"));
    assert.ok(!noCloudMem.includes("futebol"));

    // Mesmo quando autorizado, aplica seleção estritamente contextual (não envia pizza/futebol em tópico neutro)
    const selectiveCloudMem = buildCloudLiveContextNote({
      nixName: "NIX",
      personality: "Direto",
      recentTurns: [],
      currentTopic: "Qual resistor usar em 5V?",
      memoryNote: "Gosta de pizza; joga futebol; trabalha com eletrônica",
      sendPersonalMemoriesToCloud: true,
    });
    assert.ok(!selectiveCloudMem.includes("pizza"));
    assert.ok(!selectiveCloudMem.includes("futebol"));
  });
});
