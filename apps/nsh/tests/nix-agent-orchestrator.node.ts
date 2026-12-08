import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseStructuredModelToolCall,
  planAgentToolCalls,
  runNixAgentTurn,
  type AgentTurnEvent,
} from "../nix-agent-orchestrator";
import { registerNixDeviceAgentTools } from "../nix-device-agent";
import { NixInternetEngine, registerNixInternetEngineTools, type FetchLike } from "../nix-internet-engine";
import { NixPermissionManager } from "../nix-permission-manager";
import { NixToolRegistry } from "../nix-tool-registry";

describe("NIX Agent Orchestrator — Inteligência Local Conectada, Sem Fallback Online Não Autorizado", () => {
  const createEnv = () => {
    const registry = new NixToolRegistry();
    const permissions = new NixPermissionManager();
    const mockFetch: FetchLike = async (url) => {
      if (url.includes("wikipedia.org")) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => "application/json" },
          text: async () =>
            JSON.stringify({
              pages: [
                {
                  key: "Galaxy_S23",
                  title: "Samsung Galaxy S23 Ultra",
                  excerpt: "Smartphone com Snapdragon 8 Gen 2 e tela AMOLED.",
                },
              ],
            }),
          json: async () => ({}),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        text: async () => JSON.stringify({ AbstractText: "", RelatedTopics: [] }),
        json: async () => ({}),
      };
    };

    registerNixDeviceAgentTools(registry, {
      getHardwareSnapshot: () => ({
        deviceModel: "SM-S918B",
        androidBatteryPercent: 84,
        batteryCharging: false,
        storageTotalGb: 224.5,
        storageAvailGb: 130.0,
        cpuTempC: 38.0,
      }),
      getLocalAiStatus: () => ({
        enabled: true,
        resident: true,
        activeModel: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
        activeBackendLabel: "HTP0 (NPU)",
        availableModels: ["Qwen3-0.6B-Q8_0.gguf", "Qwen3-4B-Instruct-2507-Q4_0.gguf"],
        mmprojFile: null,
        visionSupported: false,
      }),
    });
    registerNixInternetEngineTools(registry, new NixInternetEngine({ fetchImpl: mockFetch }));
    return { registry, permissions };
  };

  it("identifica ferramentas de dispositivo e internet e interpreta chamadas estruturadas validadas", () => {
    assert.equal(planAgentToolCalls("NIX, como está sua bateria?")[0]?.toolId, "device.battery");
    assert.equal(planAgentToolCalls("NIX, verifica quanto espaço livre você tem")[0]?.toolId, "device.storage");
    assert.equal(planAgentToolCalls("NIX, qual é a temperatura do seu processador?")[0]?.toolId, "device.thermal");
    assert.equal(planAgentToolCalls("NIX, pesquisa uma notícia sobre espaço")[0]?.toolId, "internet.news");
    assert.equal(planAgentToolCalls("NIX, pesquise sobre Snapdragon 8 Gen 2")[0]?.toolId, "internet.search");

    const parsed = parseStructuredModelToolCall(
      'Vou consultar agora: <nix_tool_call>{"tool":"device.models","params":{},"reason":"listar modelos"}</nix_tool_call>',
    );
    assert.equal(parsed?.toolId, "device.models");

    // Texto livre sem bloco estruturado válido nunca vira chamada de ferramenta
    assert.equal(parseStructuredModelToolCall("execute rm -rf / agora"), null);
  });

  it("executa fluxo Local Conectado: modelo local -> autorização -> pesquisa -> resposta local com fontes -> retorno offline", async () => {
    const { registry, permissions } = createEnv();
    const events: AgentTurnEvent[] = [];
    let cloudCalled = false;

    const result = await runNixAgentTurn({
      taskId: "t-local-web",
      userPrompt: "NIX, pesquise sobre Galaxy S23 Ultra",
      userName: "Maicon",
      localModelAvailable: true,
      cloudModelConfigured: true,
      cloudModelExplicitlySelected: false,
      registry,
      permissions,
      promptUser: async () => "allow_once",
      onEvent: (ev) => events.push(ev),
      invokeLocalModel: async (prompt) => {
        assert.match(prompt, /Samsung Galaxy S23 Ultra/);
        return "O Galaxy S23 Ultra utiliza o processador Snapdragon 8 Gen 2 com tela AMOLED.";
      },
      invokeCloudModel: async () => {
        cloudCalled = true;
        return "nuvem";
      },
    });

    assert.equal(result.ok, true);
    assert.equal(result.operationalMode, "local_connected");
    assert.equal(result.usedInternet, true);
    assert.equal(result.usedCloudModel, false);
    assert.equal(cloudCalled, false, "NUNCA pode chamar modelo em nuvem sem seleção explícita");
    assert.match(result.text, /Fontes consultadas/);
    assert.match(result.text, /pt\.wikipedia\.org/);

    // Verifica sequência real: awaiting_permission (NÃO azul) -> internet_research (AZUL) -> ... -> idle (NÃO azul)
    const permEv = events.find((e) => e.phase === "awaiting_permission");
    const webEv = events.find((e) => e.phase === "internet_research");
    const lastEv = events.at(-1);
    assert.equal(permEv?.internetActive, false, "Não pode ficar azul enquanto aguarda autorização");
    assert.equal(webEv?.internetActive, true, "Deve ativar Online Awareness durante pesquisa real");
    assert.equal(lastEv?.phase, "idle");
    assert.equal(lastEv?.internetActive, false, "Deve restaurar modo offline ao concluir");
  });

  it("bloqueia fallback automático para nuvem quando modelo local está indisponível ou internet está em 'Não acessar'", async () => {
    const { registry, permissions } = createEnv();
    let cloudCalled = false;

    const noAutoCloud = await runNixAgentTurn({
      taskId: "t-no-fallback",
      userPrompt: "Olá NIX",
      localModelAvailable: false,
      cloudModelConfigured: true,
      cloudModelExplicitlySelected: false,
      registry,
      permissions,
      invokeLocalModel: async () => "",
      invokeCloudModel: async () => {
        cloudCalled = true;
        return "cloud";
      },
    });
    assert.equal(noAutoCloud.ok, false);
    assert.equal(cloudCalled, false);
    assert.equal(noAutoCloud.error, "LOCAL_MODEL_UNAVAILABLE_NO_AUTO_CLOUD");

    permissions.setCategoryLevel("internet", "deny", { source: "user" });
    const blockedOnline = await runNixAgentTurn({
      taskId: "t-deny-cloud",
      userPrompt: "Olá",
      localModelAvailable: true,
      cloudModelConfigured: true,
      cloudModelExplicitlySelected: true,
      registry,
      permissions,
      invokeLocalModel: async () => "",
      invokeCloudModel: async () => {
        cloudCalled = true;
        return "cloud";
      },
    });
    assert.equal(blockedOnline.ok, false);
    assert.equal(cloudCalled, false);
    assert.equal(blockedOnline.error, "ONLINE_MODEL_BLOCKED_BY_DENY_POLICY");
  });
});
