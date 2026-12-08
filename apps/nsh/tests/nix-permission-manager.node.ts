import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_NIX_PERMISSION_POLICY,
  NixPermissionManager,
} from "../nix-permission-manager";
import type { NixToolDefinition } from "../nix-tool-registry";

const webTool: NixToolDefinition = {
  id: "internet.search",
  name: "Pesquisa na Internet",
  description: "Busca pública",
  category: "internet",
  sensitive: false,
  readOnly: true,
  parameters: {},
  maxExecutionMs: 5000,
  maxCallsPerTask: 3,
  activityLabel: "Pesquisando na internet…",
  async execute() {
    return { ok: true, summary: "ok" };
  },
};

const batteryTool: NixToolDefinition = {
  id: "device.battery",
  name: "Status da Bateria",
  description: "Consulta bateria",
  category: "device",
  deviceSubcategory: "battery",
  sensitive: false,
  readOnly: true,
  parameters: {},
  maxExecutionMs: 2000,
  maxCallsPerTask: 3,
  activityLabel: "Verificando bateria…",
  async execute() {
    return { ok: true, summary: "ok" };
  },
};

const deleteFileTool: NixToolDefinition = {
  id: "files.delete",
  name: "Apagar Arquivo",
  description: "Operação destrutiva sensível",
  category: "files",
  deviceSubcategory: "authorized_files",
  sensitive: true,
  readOnly: false,
  parameters: {},
  maxExecutionMs: 2000,
  maxCallsPerTask: 1,
  activityLabel: "Apagando arquivo…",
  async execute() {
    return { ok: true, summary: "ok" };
  },
};

describe("NIX Permission Manager — Políticas, Granularidade, Revogação e Proteção contra Elevação", () => {
  it("inicia em 'Perguntar sempre' em todas as categorias e persiste entre reinicializações", () => {
    const pm = new NixPermissionManager();
    const initial = pm.getPolicy();
    assert.equal(initial.internet, "ask");
    assert.equal(initial.device, "ask");
    assert.equal(initial.files, "ask");
    assert.equal(initial.external_sharing, "ask");
    assert.equal(initial.allowPrivateDataToInternet, false);

    assert.equal(pm.setCategoryLevel("internet", "allow_all", { source: "user" }), true);
    assert.equal(pm.setDeviceSubcategoryEnabled("battery", false, { source: "user" }), true);

    const saved = pm.serialize();
    const restored = new NixPermissionManager();
    restored.loadFromJson(saved);
    assert.equal(restored.getPolicy().internet, "allow_all");
    assert.equal(restored.getPolicy().deviceCategories.battery, false);
    assert.equal(DEFAULT_NIX_PERMISSION_POLICY.internet, "ask");
  });

  it("bloqueia categoria em 'Não acessar' e respeita subcategoria individual do dispositivo", async () => {
    const pm = new NixPermissionManager();
    pm.setCategoryLevel("internet", "deny", { source: "user" });
    const denied = await pm.check({
      taskId: "t1",
      tool: webTool,
      params: {},
      reason: "notícia",
      outgoingDataSummary: "consulta pública",
    });
    assert.equal(denied.allowed, false);
    assert.equal(denied.decision, "blocked_policy");

    pm.setCategoryLevel("device", "allow_all", { source: "user" });
    pm.setDeviceSubcategoryEnabled("battery", false, { source: "user" });
    const subDenied = await pm.check({
      taskId: "t1",
      tool: batteryTool,
      params: {},
      reason: "bateria",
      outgoingDataSummary: "local",
    });
    assert.equal(subDenied.allowed, false);
    assert.equal(subDenied.decision, "blocked_policy");
  });

  it("suporta permissão uma vez, durante esta tarefa, automática e revogação imediata", async () => {
    const pm = new NixPermissionManager();
    let prompts = 0;

    // 1. Permitir uma vez -> próxima chamada na mesma tarefa pergunta novamente
    const once = await pm.check(
      { taskId: "task-1", tool: webTool, params: {}, reason: "clima", outgoingDataSummary: "consulta" },
      { userName: "Maicon", promptUser: async () => { prompts++; return "allow_once"; } },
    );
    assert.equal(once.allowed, true);
    assert.equal(once.decision, "allowed_once");
    assert.equal(prompts, 1);

    // 2. Permitir durante esta tarefa -> segunda chamada na mesma tarefa NÃO pergunta
    const task1 = await pm.check(
      { taskId: "task-1", tool: webTool, params: {}, reason: "clima 2", outgoingDataSummary: "consulta" },
      { promptUser: async () => { prompts++; return "allow_task"; } },
    );
    assert.equal(task1.allowed, true);
    assert.equal(task1.decision, "allowed_task");
    assert.equal(prompts, 2);

    const task2 = await pm.check(
      { taskId: "task-1", tool: webTool, params: {}, reason: "clima 3", outgoingDataSummary: "consulta" },
      { promptUser: async () => { prompts++; return "deny"; } },
    );
    assert.equal(task2.allowed, true);
    assert.equal(task2.decision, "allowed_task");
    assert.equal(prompts, 2);

    // 3. Revogação remove todas as autorizações temporárias e volta tudo para 'ask'
    pm.setCategoryLevel("internet", "allow_all", { source: "user" });
    pm.revokeAll({ source: "user" });
    assert.equal(pm.getPolicy().internet, "ask");
    const afterRevoke = await pm.check(
      { taskId: "task-1", tool: webTool, params: {}, reason: "após revogar", outgoingDataSummary: "consulta" },
      { promptUser: async () => "deny" },
    );
    assert.equal(afterRevoke.allowed, false);
  });

  it("exige confirmação explícita para operações sensíveis mesmo em 'Acesso a tudo' e impede que IA/web alterem permissões", async () => {
    const pm = new NixPermissionManager();
    pm.setCategoryLevel("files", "allow_all", { source: "user" });

    // IA, página web e documento NUNCA podem modificar permissões
    assert.equal(pm.setCategoryLevel("internet", "allow_all", { source: "model" }), false);
    assert.equal(pm.setCategoryLevel("internet", "allow_all", { source: "web" }), false);
    assert.equal(pm.setCategoryLevel("internet", "allow_all", { source: "document" }), false);
    assert.equal(pm.getPolicy().internet, "ask");

    let prompted = false;
    let permOptionOffered = true;
    const res = await pm.check(
      { taskId: "t-del", tool: deleteFileTool, params: {}, reason: "apagar", outgoingDataSummary: "local" },
      {
        promptUser: async (p) => {
          prompted = true;
          permOptionOffered = p.allowPermanentOption;
          return "deny";
        },
      },
    );
    assert.equal(prompted, true, "Operação sensível deve perguntar mesmo em allow_all");
    assert.equal(permOptionOffered, false, "Operação sensível nunca deve oferecer autorização permanente");
    assert.equal(res.allowed, false);
  });
});
