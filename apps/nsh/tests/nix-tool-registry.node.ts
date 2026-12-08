import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NixToolRegistry,
  redactSensitiveText,
  validateToolParams,
  type NixToolDefinition,
  type ToolActivityRecordInput,
} from "../nix-tool-registry";

describe("NIX Tool Registry — Validação, Limites, Cancelamento, Timeout e Auditoria", () => {
  const sampleTool: NixToolDefinition = {
    id: "device.sample",
    name: "Consulta de Teste",
    description: "Ferramenta de leitura controlada.",
    category: "device",
    deviceSubcategory: "battery",
    sensitive: false,
    readOnly: true,
    parameters: {
      query: { type: "string", description: "Termo", required: true, maxLength: 32 },
      limit: { type: "number", description: "Limite", min: 1, max: 5 },
    },
    maxExecutionMs: 300,
    maxCallsPerTask: 2,
    activityLabel: "Consultando teste…",
    async execute(params) {
      return { ok: true, summary: `ok:${params.query}`, data: { query: params.query } };
    },
  };

  it("valida parâmetros rigorosamente e rejeita ferramentas desconhecidas ou entradas inválidas", async () => {
    const registry = new NixToolRegistry();
    registry.register(sampleTool);

    assert.equal(validateToolParams(sampleTool, {}).ok, false);
    assert.equal(validateToolParams(sampleTool, { query: "a".repeat(40) }).ok, false);
    assert.equal(validateToolParams(sampleTool, { query: "ok", limit: 99 }).ok, false);
    assert.equal(validateToolParams(sampleTool, { query: "bateria", limit: 3 }).ok, true);

    const unknown = await registry.invoke({
      toolId: "shell.exec_raw",
      params: { cmd: "rm -rf /" },
      taskId: "t1",
      reason: "tentativa arbitrária",
      checkPermission: async () => ({ allowed: true, decision: "allowed_once" }),
    });
    assert.equal(unknown.ok, false);
    assert.equal(unknown.errorCode, "UNKNOWN_TOOL");
  });

  it("aplica limite de execuções por tarefa, verifica permissão e registra atividade sem credenciais", async () => {
    const registry = new NixToolRegistry();
    registry.register(sampleTool);
    const logs: ToolActivityRecordInput[] = [];
    registry.addActivityObserver((rec) => logs.push(rec));

    const allow = async () => ({ allowed: true, decision: "allowed_task" as const });
    const r1 = await registry.invoke({
      toolId: "device.sample",
      params: { query: "bateria" },
      taskId: "task-A",
      reason: "Bearer secret_token_1234567890 verificar bateria",
      checkPermission: allow,
    });
    assert.equal(r1.ok, true);
    const r2 = await registry.invoke({
      toolId: "device.sample",
      params: { query: "bateria" },
      taskId: "task-A",
      reason: "segunda leitura",
      checkPermission: allow,
    });
    assert.equal(r2.ok, true);

    // 3ª chamada excede maxCallsPerTask = 2
    const r3 = await registry.invoke({
      toolId: "device.sample",
      params: { query: "bateria" },
      taskId: "task-A",
      reason: "terceira leitura",
      checkPermission: allow,
    });
    assert.equal(r3.ok, false);
    assert.equal(r3.errorCode, "LIMIT_EXCEEDED");

    assert.equal(logs.length, 3);
    assert.ok(!logs[0].reason.includes("secret_token_1234567890"));
    assert.ok(logs[0].reason.includes("[REDACTED]"));
    assert.equal(redactSensitiveText("api_key=tvly-abcdef123456"), "[REDACTED_CREDENTIAL]");
  });

  it("suporta cancelamento imediato e timeout máximo sem travar o agente", async () => {
    const registry = new NixToolRegistry();
    registry.register({
      ...sampleTool,
      id: "internet.slow",
      category: "internet",
      maxExecutionMs: 260,
      async execute(_params, ctx) {
        await new Promise<void>((resolve) => {
          const id = setTimeout(resolve, 2000);
          ctx.signal.addEventListener("abort", () => {
            clearTimeout(id);
            resolve();
          });
        });
        return { ok: true, summary: "late" };
      },
    });

    // Cancelamento pelo usuário
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 40);
    const cancelled = await registry.invoke({
      toolId: "internet.slow",
      params: { query: "noticia" },
      taskId: "task-cancel",
      reason: "pesquisa cancelada",
      signal: ac.signal,
      checkPermission: async () => ({ allowed: true, decision: "allowed_once" }),
    });
    assert.equal(cancelled.ok, false);
    assert.equal(cancelled.cancelled, true);
    assert.equal(cancelled.errorCode, "CANCELLED");

    // Timeout
    const timedOut = await registry.invoke({
      toolId: "internet.slow",
      params: { query: "noticia" },
      taskId: "task-timeout",
      reason: "pesquisa lenta",
      checkPermission: async () => ({ allowed: true, decision: "allowed_once" }),
    });
    assert.equal(timedOut.ok, false);
    assert.equal(timedOut.errorCode, "TIMEOUT");
  });
});
