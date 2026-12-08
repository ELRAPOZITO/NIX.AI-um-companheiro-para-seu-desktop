import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatPermissionGrantLabel,
  formatProcessingModeLabel,
  NixActivityLog,
} from "../nix-activity-log";

describe("NIX Activity Log — Transparência, Higienização de Credenciais e Limpeza", () => {
  it("registra atividades sem vazar credenciais, persiste e limpa corretamente", () => {
    const log = new NixActivityLog();
    const rec = log.record({
      timestampMs: 1700000000000,
      taskId: "t1",
      toolId: "internet.search",
      toolName: "Pesquisa na Internet",
      category: "internet",
      reason: "Buscar notícias com api_key=tvly-1234567890abcdef",
      permissionGrant: "allowed_once",
      sources: [
        { title: "Wiki", url: "https://pt.wikipedia.org/wiki/IA", domain: "pt.wikipedia.org" },
      ],
      status: "success",
      processingMode: "local_connected",
      durationMs: 420,
    });

    assert.ok(!rec.reason.includes("tvly-1234567890abcdef"));
    assert.deepEqual(rec.consultedSites, ["pt.wikipedia.org"]);
    assert.equal(formatProcessingModeLabel("local_connected"), "Local conectado (IA local + pesquisa web)");
    assert.equal(formatPermissionGrantLabel("allowed_once"), "Permitido uma vez");

    const serialized = log.serialize();
    const restored = new NixActivityLog();
    restored.loadFromJson(serialized);
    assert.equal(restored.list().length, 1);
    assert.equal(restored.list()[0].toolId, "internet.search");

    restored.clear();
    assert.equal(restored.list().length, 0);
  });
});
