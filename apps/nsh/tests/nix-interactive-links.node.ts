import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NIX_LINK_COLOR,
  parseLineIntoSegments,
  parseRichMessage,
  validateClickableUrl,
} from "../nix-interactive-links";

describe("NIX Interactive Links — HTTP/HTTPS, Markdown, Fontes, Streaming e Bloqueio de Esquemas Perigosos", () => {
  it("valida HTTP e HTTPS e bloqueia javascript:, file:, intent:, data: e URLs malformadas", () => {
    assert.equal(NIX_LINK_COLOR, "#97D3FF");
    assert.equal(validateClickableUrl("https://github.com/ELRAPOZITO").ok, true);
    assert.equal(validateClickableUrl("http://example.org/docs").ok, true);

    const blocked = [
      "javascript:alert(1)",
      "JAVASCRIPT:void(0)",
      "file:///etc/passwd",
      "intent://scan/#Intent;scheme=zxing;end",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "content://com.android.contacts/contacts",
      "not a url",
      "https://localhost/internal",
    ];
    for (const bad of blocked) {
      assert.equal(validateClickableUrl(bad).ok, false, `Esquema/URL perigosa deveria ser bloqueada: ${bad}`);
    }
  });

  it("interpreta URLs diretas, links Markdown com título personalizado e múltiplos links mantendo texto intacto", () => {
    const segs = parseLineIntoSegments(
      "Confira [GitHub](https://github.com) e também https://open-meteo.com/en/docs.",
    );
    const links = segs.filter((s) => s.kind === "link");
    assert.equal(links.length, 2);
    assert.equal(links[0].label, "GitHub");
    assert.equal(links[0].url, "https://github.com/");
    assert.equal(links[0].domain, "github.com");
    assert.equal(links[1].url, "https://open-meteo.com/en/docs");
    assert.equal(links[1].domain, "open-meteo.com");

    // Link malicioso em Markdown permanece texto inerte (nunca vira link clicável)
    const evil = parseLineIntoSegments("Clique em [aqui](javascript:alert(1)) ou [arq](file:///sdcard/a)");
    assert.equal(evil.filter((s) => s.kind === "link").length, 0);
  });

  it("não transforma URL incompleta em link durante streaming progressivo", () => {
    const partial = parseLineIntoSegments("Veja https://github.co", { streaming: true, isLastLine: true });
    assert.equal(partial.filter((s) => s.kind === "link").length, 0);

    const finished = parseLineIntoSegments("Veja https://github.com ", { streaming: true, isLastLine: true });
    assert.equal(finished.filter((s) => s.kind === "link").length, 1);
  });

  it("extrai seção compacta de Fontes consultadas com título, domínio e URL clicável", () => {
    const msg = [
      "Amanhã em Curitiba há chance de chuva leve.",
      "",
      "Fontes consultadas (Processado localmente com pesquisa na internet):",
      "1. Open-Meteo — Curitiba — https://open-meteo.com/",
      "2. [GitHub Docs](https://docs.github.com/pt)",
    ].join("\n");

    const parsed = parseRichMessage(msg);
    assert.equal(parsed.bodyLines.length, 1);
    assert.equal(parsed.sources.length, 2);
    assert.equal(parsed.sources[0].title, "Open-Meteo — Curitiba");
    assert.equal(parsed.sources[0].domain, "open-meteo.com");
    assert.equal(parsed.sources[1].title, "GitHub Docs");
    assert.equal(parsed.sources[1].domain, "docs.github.com");
  });
});
