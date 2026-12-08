import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeSoftGlowOuterRings,
  DEFAULT_SOFT_GLOW_HIGHLIGHT,
  DEFAULT_SOFT_GLOW_MUTED,
  DEFAULT_SOFT_GLOW_PRIMARY,
  DEFAULT_SOFT_GLOW_SURFACE,
  DEFAULT_SOFT_GLOW_TEXT,
  resolveSoftGlowPalette,
} from "../nix-soft-glow-theme";

describe("NIX Soft Glow — Paleta, Tema Dinâmico e Recorte Anti-Quadrado", () => {
  it("preserva exatamente a paleta de referência padrão e divisórias discretas", () => {
    const p = resolveSoftGlowPalette();
    assert.equal(p.surfaceHex, DEFAULT_SOFT_GLOW_SURFACE);
    assert.equal(p.surfaceHex, "#151321");
    assert.equal(p.highlightHex, DEFAULT_SOFT_GLOW_HIGHLIGHT);
    assert.equal(p.highlightHex, "#B89CFF");
    assert.equal(p.glowHex, DEFAULT_SOFT_GLOW_PRIMARY);
    assert.equal(p.glowHex, "#9D6CFF");
    assert.equal(p.textHex, DEFAULT_SOFT_GLOW_TEXT);
    assert.equal(p.textHex, "#F2EDFF");
    assert.equal(p.mutedHex, DEFAULT_SOFT_GLOW_MUTED);
    assert.equal(p.mutedHex, "#A79DBB");
    const alphaMatch = p.dividerRgba.match(/rgba\(\d+,\s*\d+,\s*\d+,\s*([0-9.]+)\)/);
    assert.ok(alphaMatch && Number(alphaMatch[1]) <= 0.05, `Divisória deve ser sutil (<=0.05), obtido ${p.dividerRgba}`);
  });

  it("adapta o brilho assimétrico à cor de destaque escolhida pelo usuário", () => {
    const cyan = resolveSoftGlowPalette("#22D3EE");
    assert.equal(cyan.glowHex.toLowerCase(), "#22d3ee");
    assert.notEqual(cyan.highlightHex.toLowerCase(), "#b89cff");
    assert.equal(cyan.surfaceHex, "#151321");
    assert.ok(cyan.activeFillRgba.startsWith("rgba(34, 211, 238,"));
  });

  it("garante matematicamente que nenhum anel do brilho externo ultrapassa a borda do Canvas", () => {
    for (const inset of [10, 12, 14, 16]) {
      const rings = computeSoftGlowOuterRings(inset, 1.0, 12);
      assert.ok(rings.length >= 6, `Esperados >= 6 anéis difusos para inset=${inset}`);
      for (const ring of rings) {
        assert.ok(
          ring.outerEdgeDistance < inset - 1.0,
          `Anel ultrapassaria borda do Canvas (outerEdge=${ring.outerEdgeDistance.toFixed(2)} >= inset=${inset})`,
        );
      }
      // Alpha mais externo deve ser bem sutil e crescer suavemente em direção à borda arredondada
      assert.ok(rings[0].alpha < 0.015, `Anel mais externo deve dissipar perto de 0, obtido ${rings[0].alpha}`);
      assert.ok(rings[rings.length - 1].alpha > rings[0].alpha * 5);
    }
  });
});
