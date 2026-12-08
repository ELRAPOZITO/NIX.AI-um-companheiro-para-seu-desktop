import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NixActivityLog } from "../nix-activity-log";
import {
  classifySmartRouting,
  runNixAgentTurn,
  type AgentTurnEvent,
  type ConversationContextTurn,
} from "../nix-agent-orchestrator";
import { resolveConversationVisibility } from "../nix-compact-chat";
import { registerNixDeviceAgentTools } from "../nix-device-agent";
import { buildUniversalNixSystemPrompt } from "../nix-intelligence-router";
import {
  NixInternetEngine,
  registerNixInternetEngineTools,
  type FetchLike,
} from "../nix-internet-engine";
import { NixOrganicFaceEngine } from "../nix-organic-face-physics";
import { NixPermissionManager } from "../nix-permission-manager";
import { NixToolRegistry } from "../nix-tool-registry";

function createSimulatedFetch(opts: { failAll?: boolean; emptySearch?: boolean } = {}): FetchLike {
  return async (url: string) => {
    if (opts.failAll) throw new Error("Falha de rede simulada");

    if (url.includes("geocoding-api.open-meteo.com")) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        text: async () =>
          JSON.stringify({
            results: [{ name: "Curitiba", admin1: "Paraná", country: "Brasil", latitude: -25.43, longitude: -49.27 }],
          }),
        json: async () => ({}),
      };
    }
    if (url.includes("api.open-meteo.com/v1/forecast")) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        text: async () =>
          JSON.stringify({
            current: {
              time: "2026-12-08T19:00",
              temperature_2m: 21.5,
              apparent_temperature: 22.0,
              relative_humidity_2m: 74,
              weather_code: 61,
              wind_speed_10m: 12.4,
            },
            daily: {
              time: ["2026-12-08", "2026-12-09", "2026-12-10"],
              weather_code: [61, 80, 1],
              temperature_2m_min: [16.0, 15.2, 14.8],
              temperature_2m_max: [23.4, 21.8, 25.6],
              precipitation_probability_max: [80, 75, 15],
            },
          }),
        json: async () => ({}),
      };
    }
    if (url.includes("news.google.com/rss")) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/rss+xml" },
        text: async () => `<?xml version="1.0" encoding="UTF-8"?><rss><channel>
          <item><title>Avanços em IA local em smartphones ganham destaque</title><link>https://example.com/ia-local</link><pubDate>Tue, 08 Dec 2026 15:00:00 GMT</pubDate><source>Tech BR</source></item>
          <item><title>Previsão indica semana chuvosa no Sul do Brasil</title><link>https://example.com/clima-sul</link><pubDate>Tue, 08 Dec 2026 14:00:00 GMT</pubDate><source>Clima Hoje</source></item>
        </channel></rss>`,
        json: async () => ({}),
      };
    }
    if (opts.emptySearch) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        text: async () => JSON.stringify({ pages: [], AbstractText: "", RelatedTopics: [] }),
        json: async () => ({}),
      };
    }
    if (url.includes("wikipedia.org")) {
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        text: async () =>
          JSON.stringify({
            pages: [
              {
                key: "Snapdragon_8_Elite",
                title: "Snapdragon 8 Elite",
                excerpt: "Processador móvel mais recente com núcleos Oryon e maior desempenho multi-core.",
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
}

function createFullStack(opts: {
  internetLevel?: "deny" | "ask" | "allow_all";
  deviceLevel?: "deny" | "ask" | "allow_all";
  defaultWeatherCity?: string;
  provider?: "wikipedia_duckduckgo" | "tavily";
  failNetwork?: boolean;
  emptySearch?: boolean;
} = {}) {
  const registry = new NixToolRegistry();
  const permissions = new NixPermissionManager();
  permissions.setCategoryLevel("internet", opts.internetLevel ?? "allow_all", { source: "user" });
  permissions.setCategoryLevel("device", opts.deviceLevel ?? "allow_all", { source: "user" });
  permissions.setCategoryLevel("files", "allow_all", { source: "user" });

  const activityLog = new NixActivityLog();
  registry.addActivityObserver((rec) => activityLog.record(rec));

  const internetEngine = new NixInternetEngine({
    config: {
      provider: opts.provider ?? "wikipedia_duckduckgo",
      defaultWeatherCity: opts.defaultWeatherCity ?? "Curitiba",
    },
    fetchImpl: createSimulatedFetch({
      failAll: opts.failNetwork,
      emptySearch: opts.emptySearch,
    }),
  });

  registerNixDeviceAgentTools(registry, {
    getHardwareSnapshot: () => ({
      deviceModel: "SM-S918B",
      deviceManufacturer: "samsung",
      androidRelease: "15",
      oneUiVersion: "7.0",
      socModel: "Snapdragon 8 Gen 2 (SM8550)",
      androidBatteryPercent: 82,
      batteryCharging: false,
      batteryTempC: -20.0,
      batteryThermistorValid: false,
      cpuCores: 8,
      gpuModel: "Adreno 740",
      ramTotalMb: 11264,
      ramAvailMb: 6200,
      storageTotalGb: 224.5,
      storageUsedGb: 95.0,
      storageAvailGb: 129.5,
      cpuTempC: 37.8,
      backendHexagonRpcAvailable: true,
      backendQnnHtpBundled: true,
    }),
    getLocalAiStatus: () => ({
      enabled: true,
      resident: true,
      activeModel: "Qwen3-4B-Instruct-2507-Q4_0.gguf",
      activeBackendLabel: "HTP0 (NPU)",
      availableModels: ["Qwen3-0.6B-Q8_0.gguf", "Qwen3-4B-Instruct-2507-Q4_0.gguf", "gemma-4-E4B-it-Q4_0.gguf"],
      mmprojFile: null,
      visionSupported: false,
    }),
  });
  registerNixInternetEngineTools(registry, internetEngine);
  const faceEngine = new NixOrganicFaceEngine({ naturalBlinks: false, onlineTransitionMs: 900 });

  return { registry, permissions, activityLog, internetEngine, faceEngine };
}

describe("NIX Smart Automatic Routing — Integração Completa (12 Perguntas Reais + Cenários de Borda)", () => {
  it("system prompt dinâmico reflete capacidades reais e NUNCA diz 100% offline quando internet está habilitada", () => {
    const promptEnabled = buildUniversalNixSystemPrompt({
      nixName: "NIX",
      userName: "Maicon",
      currentPrompt: "Qual é a previsão do tempo?",
      tier: "media",
      capabilities: {
        internetLevel: "allow_all",
        deviceLevel: "allow_all",
        filesLevel: "ask",
        searchProviderLabel: "Wikipedia + DuckDuckGo (Básico gratuito)",
        weatherToolReady: true,
        newsToolReady: true,
        defaultWeatherCity: "Curitiba",
        includeToolCallSyntax: true,
      },
    });
    assert.ok(!/rodando 100% offline/i.test(promptEnabled));
    assert.match(promptEnabled, /funciona prioritariamente no próprio dispositivo/i);
    assert.match(promptEnabled, /previsão do tempo real \(Open-Meteo\)/i);
    assert.match(promptEnabled, /<nix_tool_call>/);

    const promptDenied = buildUniversalNixSystemPrompt({
      nixName: "NIX",
      currentPrompt: "Qual é a previsão do tempo?",
      tier: "media",
      capabilities: {
        internetLevel: "deny",
        deviceLevel: "ask",
        filesLevel: "ask",
      },
    });
    assert.match(promptDenied, /DESATIVADO pelo usuário/i);
  });

  it("valida integralmente todas as 12 perguntas oficiais (intenção, ferramenta, permissão, modelo, resposta e face)", async () => {
    const { registry, permissions, activityLog, faceEngine } = createFullStack({
      internetLevel: "allow_all",
      deviceLevel: "allow_all",
      defaultWeatherCity: "Curitiba",
    });

    const history: ConversationContextTurn[] = [];
    const cases: readonly {
      id: number;
      prompt: string;
      expectedCategory: string;
      expectedTools: readonly string[];
      expectBluePeak: boolean;
      simulatedLocalAnswer: (grounded: string) => string;
    }[] = [
      {
        id: 1,
        prompt: "Qual é a previsão do tempo para amanhã?",
        expectedCategory: "updated_info",
        expectedTools: ["internet.weather"],
        expectBluePeak: true,
        simulatedLocalAnswer: (g) => {
          assert.match(g, /Curitiba/);
          assert.match(g, /Open-Meteo/);
          return "Amanhã em Curitiba há 75% de chance de pancadas de chuva, entre 15,2°C e 21,8°C.";
        },
      },
      {
        id: 2,
        prompt: "Vai chover hoje?",
        expectedCategory: "updated_info",
        expectedTools: ["internet.weather"],
        expectBluePeak: true,
        simulatedLocalAnswer: () => "Sim, hoje há 80% de chance de chuva leve em Curitiba.",
      },
      {
        id: 3,
        prompt: "Preciso levar guarda-chuva?",
        expectedCategory: "updated_info",
        expectedTools: ["internet.weather"],
        expectBluePeak: true,
        simulatedLocalAnswer: () => "Recomendo levar guarda-chuva, pois a chance de chuva hoje é de 80%.",
      },
      {
        id: 4,
        prompt: "Quais são as notícias de hoje?",
        expectedCategory: "updated_info",
        expectedTools: ["internet.news"],
        expectBluePeak: true,
        simulatedLocalAnswer: (g) => {
          assert.match(g, /IA local em smartphones/);
          return "Os destaques de hoje incluem avanços em IA local em smartphones e previsão de semana chuvosa no Sul.";
        },
      },
      {
        id: 5,
        prompt: "Quanto custa uma RTX 5090?",
        expectedCategory: "updated_info",
        expectedTools: ["internet.search"],
        expectBluePeak: true,
        simulatedLocalAnswer: () => "Consultei a busca disponível para RTX 5090 e apresentei as fontes encontradas.",
      },
      {
        id: 6,
        prompt: "Quanto é 25 vezes 32?",
        expectedCategory: "local",
        expectedTools: [],
        expectBluePeak: false,
        simulatedLocalAnswer: () => "25 vezes 32 é igual a 800.",
      },
      {
        id: 7,
        prompt: "Quanto de bateria você tem?",
        expectedCategory: "device_info",
        expectedTools: ["device.battery"],
        expectBluePeak: false,
        simulatedLocalAnswer: (g) => {
          assert.match(g, /82%/);
          return "O Android informa 82% de bateria no momento (medição do sistema, não externa).";
        },
      },
      {
        id: 8,
        prompt: "Quanto espaço livre você tem?",
        expectedCategory: "device_info",
        expectedTools: ["device.storage"],
        expectBluePeak: false,
        simulatedLocalAnswer: (g) => {
          assert.match(g, /129\.5 GB/);
          return "Tenho 129,5 GB livres de 224,5 GB de armazenamento.";
        },
      },
      {
        id: 9,
        prompt: "Me conte uma piada.",
        expectedCategory: "local",
        expectedTools: [],
        expectBluePeak: false,
        simulatedLocalAnswer: () => "Por que o bit foi ao médico? Porque estava se sentindo meio zero hoje!",
      },
      {
        id: 10,
        prompt: "Você lembra da nossa conversa?",
        expectedCategory: "local",
        expectedTools: [],
        expectBluePeak: false,
        simulatedLocalAnswer: () => "Sim, lembro! Estávamos verificando a previsão do tempo, sua bateria e armazenamento.",
      },
      {
        id: 11,
        prompt: "E amanhã?",
        expectedCategory: "updated_info",
        expectedTools: ["internet.weather"],
        expectBluePeak: true,
        simulatedLocalAnswer: (g) => {
          assert.match(g, /Curitiba/);
          return "Amanhã segue com previsão de pancadas de chuva (75%) e máxima de 21,8°C em Curitiba.";
        },
      },
      {
        id: 12,
        prompt: "Compare seu processador com um modelo mais recente.",
        expectedCategory: "hybrid",
        expectedTools: ["device.compute", "device.system_info", "internet.search"],
        expectBluePeak: true,
        simulatedLocalAnswer: (g) => {
          assert.match(g, /SM-S918B/);
          assert.match(g, /Snapdragon 8 Elite/);
          return "Meu Snapdragon 8 Gen 2 (Adreno 740) ainda entrega ótima eficiência, enquanto o Snapdragon 8 Elite traz núcleos Oryon mais recentes.";
        },
      },
    ];

    for (const tc of cases) {
      // Para o teste 11 ("E amanhã?"), assegura que o turno imediatamente anterior foi previsão do tempo
      const ctxForCase =
        tc.id === 11
          ? [{ user: "Vai chover hoje em Curitiba?", assistant: "Sim, 80%.", toolsUsed: ["internet.weather"] }]
          : history.slice(-4);

      let sawBlue = false;
      const res = await runNixAgentTurn({
        taskId: `int-${tc.id}`,
        userPrompt: tc.prompt,
        recentTurns: ctxForCase,
        userName: "Maicon",
        localModelAvailable: true,
        cloudModelConfigured: false,
        cloudModelExplicitlySelected: false,
        registry,
        permissions,
        onEvent: (ev: AgentTurnEvent) => {
          faceEngine.setAgentState(ev.phase, { turnId: tc.id, internetActive: ev.internetActive });
          for (let i = 0; i < 65; i++) faceEngine.step(1 / 60);
          if (faceEngine.getSnapshot().onlineBlend > 0.9) sawBlue = true;
        },
        invokeLocalModel: async (prompt) => tc.simulatedLocalAnswer(prompt),
      });

      assert.equal(res.ok, true, `Caso #${tc.id} falhou: ${res.error}`);
      assert.equal(res.routing.category, tc.expectedCategory, `Categoria incorreta no caso #${tc.id}`);
      assert.deepEqual(
        res.toolResults.map((r) => r.toolId),
        tc.expectedTools,
        `Ferramentas incorretas no caso #${tc.id}`,
      );
      assert.equal(sawBlue, tc.expectBluePeak, `Online Awareness incorreto no caso #${tc.id}`);
      assert.equal(faceEngine.getSnapshot().onlineBlend, 0, `Rosto deve voltar à cor original no caso #${tc.id}`);
      assert.equal(res.usedCloudModel, false, `Modelo local deve permanecer no controle no caso #${tc.id}`);

      history.push({
        user: tc.prompt,
        assistant: res.text,
        toolsUsed: res.toolResults.map((r) => r.toolId),
      });
    }

    // Confirma que todas as ferramentas executadas ficaram registradas no histórico de atividades
    assert.ok(activityLog.list().length >= 10);
  });

  it("valida cenários de borda: internet desativada, perguntar sempre, provedor sem chave, falha de rede, cidade ausente, cancelamento e chat fechado", async () => {
    // 1. Internet desativada ("Não acessar")
    const sDeny = createFullStack({ internetLevel: "deny" });
    const denied = await runNixAgentTurn({
      taskId: "edge-deny",
      userPrompt: "Vai chover hoje?",
      localModelAvailable: true,
      cloudModelConfigured: false,
      cloudModelExplicitlySelected: false,
      registry: sDeny.registry,
      permissions: sDeny.permissions,
      invokeLocalModel: async () => "não deveria chamar modelo para inventar clima",
    });
    assert.equal(denied.ok, true);
    assert.equal(denied.usedInternet, false);
    assert.match(denied.text, /Essa informação precisa ser consultada na internet, mas o acesso está desativado/);

    // 2. Perguntar sempre ("ask"): pergunta -> não fica azul aguardando -> autoriza -> executa tarefa original automaticamente
    const sAsk = createFullStack({ internetLevel: "ask", defaultWeatherCity: "Curitiba" });
    let askedHeadline = "";
    let blueWhileWaiting = false;
    const askRes = await runNixAgentTurn({
      taskId: "edge-ask",
      userPrompt: "Preciso levar guarda-chuva?",
      userName: "Maicon",
      localModelAvailable: true,
      cloudModelConfigured: false,
      cloudModelExplicitlySelected: false,
      registry: sAsk.registry,
      permissions: sAsk.permissions,
      promptUser: async (p) => {
        askedHeadline = p.headline;
        if (sAsk.faceEngine.getSnapshot().onlineActive) blueWhileWaiting = true;
        return "allow_once";
      },
      onEvent: (ev) => sAsk.faceEngine.setAgentState(ev.phase, { internetActive: ev.internetActive }),
      invokeLocalModel: async () => "Leve guarda-chuva hoje em Curitiba.",
    });
    assert.match(askedHeadline, /Maicon, posso acessar a internet para verificar essa informação\?/);
    assert.equal(blueWhileWaiting, false, "Não pode ficar azul enquanto aguarda autorização");
    assert.equal(askRes.ok, true);
    assert.equal(askRes.usedInternet, true);
    assert.equal(askRes.toolResults[0]?.toolId, "internet.weather");

    // 3. Localização ausente (sem cidade na pergunta e sem cidade padrão) -> não usa GPS, solicita cidade
    const sNoCity = createFullStack({ internetLevel: "allow_all", defaultWeatherCity: "" });
    const noCity = await runNixAgentTurn({
      taskId: "edge-nocity",
      userPrompt: "Vai chover amanhã?",
      localModelAvailable: true,
      cloudModelConfigured: false,
      cloudModelExplicitlySelected: false,
      registry: sNoCity.registry,
      permissions: sNoCity.permissions,
      invokeLocalModel: async (prompt) => {
        assert.match(prompt, /Nenhuma cidade foi informada/i);
        return "Para verificar a previsão do tempo sem usar GPS, me diga sua cidade ou configure uma cidade padrão em Menu Rápido → Internet.";
      },
    });
    assert.equal(noCity.toolResults[0]?.data?.missingLocation, true);

    // 4. Provedor pago sem chave configurada (Tavily) + Falha de conexão + Pesquisa sem resultados
    const sNoKey = createFullStack({ internetLevel: "allow_all", provider: "tavily" });
    const noKeyRes = await runNixAgentTurn({
      taskId: "edge-nokey",
      userPrompt: "Quanto custa uma RTX 5090?",
      localModelAvailable: true,
      cloudModelConfigured: false,
      cloudModelExplicitlySelected: false,
      registry: sNoKey.registry,
      permissions: sNoKey.permissions,
      invokeLocalModel: async (prompt) => {
        assert.match(prompt, /Chave da Tavily.*ausente/i);
        return "A chave da Tavily Search API ainda não foi configurada.";
      },
    });
    assert.equal(noKeyRes.toolResults[0]?.ok, false);

    const sEmpty = createFullStack({ internetLevel: "allow_all", emptySearch: true });
    const emptyRes = await runNixAgentTurn({
      taskId: "edge-empty",
      userPrompt: "Quanto custa uma RTX 5090?",
      localModelAvailable: true,
      cloudModelConfigured: false,
      cloudModelExplicitlySelected: false,
      registry: sEmpty.registry,
      permissions: sEmpty.permissions,
      invokeLocalModel: async (prompt) => {
        assert.match(prompt, /Tavily.*Brave Search.*SearXNG/i);
        return "Não encontrei preço verificado no provedor básico gratuito; configure Tavily, Brave ou SearXNG em Menu Rápido → Internet.";
      },
    });
    assert.equal(emptyRes.toolResults[0]?.data?.fullWebSearchNotConfigured, true);

    const sFailNet = createFullStack({ internetLevel: "allow_all", failNetwork: true });
    const failNetRes = await runNixAgentTurn({
      taskId: "edge-netfail",
      userPrompt: "Quais são as notícias de hoje?",
      localModelAvailable: true,
      cloudModelConfigured: false,
      cloudModelExplicitlySelected: false,
      registry: sFailNet.registry,
      permissions: sFailNet.permissions,
      onEvent: (ev) => sFailNet.faceEngine.setAgentState(ev.phase, { internetActive: ev.internetActive }),
      invokeLocalModel: async () => "Sem conexão no momento para buscar notícias.",
    });
    assert.equal(failNetRes.toolResults[0]?.ok, false);
    for (let i = 0; i < 65; i++) sFailNet.faceEngine.step(1 / 60);
    assert.equal(sFailNet.faceEngine.getSnapshot().onlineBlend, 0, "Falha de rede nunca pode deixar rosto azul");

    // 5. Cancelamento imediato
    const sCancel = createFullStack({ internetLevel: "allow_all" });
    const ac = new AbortController();
    ac.abort();
    const cancelled = await runNixAgentTurn({
      taskId: "edge-cancel",
      userPrompt: "Quais são as notícias de hoje?",
      localModelAvailable: true,
      cloudModelConfigured: false,
      cloudModelExplicitlySelected: false,
      registry: sCancel.registry,
      permissions: sCancel.permissions,
      signal: ac.signal,
      onEvent: (ev) => sCancel.faceEngine.setAgentState(ev.phase, { internetActive: ev.internetActive }),
      invokeLocalModel: async () => "",
    });
    assert.equal(cancelled.cancelled, true);
    assert.equal(sCancel.faceEngine.getSnapshot().onlineActive, false);

    // 6. Chat fechado durante pesquisa/resposta -> zero balão legado + classificação indireta via <nix_tool_call>
    const visClosed = resolveConversationVisibility({
      showConversationBar: false,
      hasComposer: true,
      isResearching: true,
      isResponding: true,
      responseText: "Chuva prevista para amanhã.",
    });
    assert.equal(visClosed.showCompactSideChat, false);
    assert.equal(visClosed.showLegacyResponsePreview, false);

    // 7. Entrada indireta resolvida pelo próprio modelo local via <nix_tool_call> validado
    const sIndirect = createFullStack({ internetLevel: "allow_all", defaultWeatherCity: "Curitiba" });
    let localCalls = 0;
    const indirectRes = await runNixAgentTurn({
      taskId: "edge-indirect",
      userPrompt: "Será que dá pra lavar roupa e secar no varal hoje?",
      localModelAvailable: true,
      cloudModelConfigured: false,
      cloudModelExplicitlySelected: false,
      registry: sIndirect.registry,
      permissions: sIndirect.permissions,
      invokeLocalModel: async (prompt) => {
        localCalls++;
        if (localCalls === 1) {
          return '<nix_tool_call>{"tool":"internet.weather","params":{"city":"Curitiba"},"reason":"verificar chance de chuva para secar roupa"}</nix_tool_call>';
        }
        assert.match(prompt, /Curitiba/);
        return "Melhor evitar o varal aberto hoje: há 80% de chance de chuva leve em Curitiba.";
      },
    });
    assert.equal(classifySmartRouting("Será que dá pra lavar roupa e secar no varal hoje?").category, "local");
    assert.equal(localCalls, 2);
    assert.equal(indirectRes.ok, true);
    assert.equal(indirectRes.usedInternet, true);
    assert.equal(indirectRes.toolResults[0]?.toolId, "internet.weather");
    assert.match(indirectRes.text, /Fontes consultadas/);
  });
});
