import test from "node:test";
import assert from "node:assert/strict";
import {
  NixSatelliteProvider,
  normalizeSatelliteEndpoint,
  parseSatelliteStreamLine,
  resolveSatelliteChatUrl,
  sanitizeSatelliteConfig,
} from "../nix-satellite-provider";

test("Modo Satélite aceita apenas endpoints LAN privados (IPs RFC1918 / .local / ws://) e rejeita internet pública", () => {
  assert.equal(normalizeSatelliteEndpoint("192.168.1.42", "http"), "http://192.168.1.42:3939");
  assert.equal(normalizeSatelliteEndpoint("nix-desktop.local:8080", "ws"), "ws://nix-desktop.local:8080");
  assert.equal(normalizeSatelliteEndpoint("http://10.0.0.8:3939/"), "http://10.0.0.8:3939");
  assert.equal(normalizeSatelliteEndpoint("https://api.openai.com/v1"), null);
  assert.equal(normalizeSatelliteEndpoint("http://8.8.8.8:3939"), null);

  const cfgHttp = sanitizeSatelliteConfig({ mode: "prefer_lan", transport: "http", endpointUrl: "192.168.1.42" });
  assert.equal(resolveSatelliteChatUrl(cfgHttp), "http://192.168.1.42:3939/v1/chat/completions");

  const cfgWs = sanitizeSatelliteConfig({ mode: "satellite_only", transport: "ws", endpointUrl: "nix-pc.local" });
  assert.equal(resolveSatelliteChatUrl(cfgWs), "ws://nix-pc.local:3939/ws/satellite");
});

test("parseSatelliteStreamLine interpreta streaming SSE OpenAI e frames JSON NIX Desktop", () => {
  const s1 = parseSatelliteStreamLine('data: {"model":"qwen3","choices":[{"delta":{"content":"Olá "}}]}');
  assert.equal(s1.delta, "Olá ");
  assert.equal(s1.model, "qwen3");

  const s2 = parseSatelliteStreamLine('{"delta":"tudo bem?","expression":"happy"}');
  assert.equal(s2.delta, "tudo bem?");
  assert.equal(s2.expression, "happy");

  const done = parseSatelliteStreamLine("data: [DONE]");
  assert.equal(done.done, true);
});

test("NixSatelliteProvider executa no PC Windows via LAN e faz fallback transparente para llama.cpp local se offline", async () => {
  const tokens: string[] = [];
  const onlineProvider = new NixSatelliteProvider(
    { mode: "prefer_lan", transport: "http", endpointUrl: "192.168.1.100:3939" },
    {
      async sendChat(_endpoint, _payload, opts) {
        opts.onToken?.("Resposta ");
        opts.onToken?.("do PC!");
        return { ok: true, text: "Resposta do PC!", model: "qwen3-14b-desktop", expression: "happy" };
      },
    },
  );

  const okRes = await onlineProvider.runTurn(
    {
      requestId: "r1",
      character: "amber",
      prompt: "Explique a relatividade geral",
      systemPrompt: "Você é a Amber.",
      history: [],
    },
    { onToken: (d) => tokens.push(d) },
  );
  assert.equal(okRes.ok, true);
  assert.equal(okRes.source, "lan_satellite");
  assert.equal(okRes.text, "Resposta do PC!");
  assert.deepEqual(tokens, ["Resposta ", "do PC!"]);

  // Quando o PC Windows está desligado, prefer_lan cai automaticamente para llama.cpp local
  const offlineProvider = new NixSatelliteProvider(
    { mode: "prefer_lan", transport: "http", endpointUrl: "192.168.1.100:3939" },
    {
      async sendChat() {
        throw new Error("ECONNREFUSED");
      },
    },
  );

  const fallbackRes = await offlineProvider.runTurn(
    {
      requestId: "r2",
      character: "nix",
      prompt: "Me ajuda a organizar meu dia",
      systemPrompt: "Você é o NIX.",
      history: [],
    },
    {
      fallbackLocal: async () => "Respondido localmente pelo llama.cpp no celular.",
    },
  );
  assert.equal(fallbackRes.ok, true);
  assert.equal(fallbackRes.source, "local_fallback");
  assert.match(fallbackRes.text, /llama\.cpp/);
});
