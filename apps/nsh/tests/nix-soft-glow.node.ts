import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeSoftGlowCornerBloom,
  DEFAULT_SOFT_GLOW_HIGHLIGHT,
  DEFAULT_SOFT_GLOW_MUTED,
  DEFAULT_SOFT_GLOW_PRIMARY,
  DEFAULT_SOFT_GLOW_SURFACE,
  DEFAULT_SOFT_GLOW_TEXT,
  resolveSoftGlowPalette,
} from "../nix-soft-glow-theme";

describe("NIX Soft Glow — Paleta, Tema Dinâmico e Halo Circular Anti-Vazamento", () => {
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

  it("garante matematicamente zero recorte de borda e zero vazamento horizontal na base", () => {
    const cases = [
      { label: "botão sliders 44x44", w: 76, h: 76, inset: 16, r: 14 },
      { label: "menu principal 220x188", w: 256, h: 224, inset: 18, r: 18 },
      { label: "submenu 276x320", w: 312, h: 356, inset: 18, r: 18 },
      { label: "dock inferior 240x56", w: 268, h: 84, inset: 14, r: 24 },
    ];
    for (const c of cases) {
      const bloom = computeSoftGlowCornerBloom(c.w, c.h, c.inset, c.r);
      assert.ok(
        bloom.clearanceLeft >= 3.9,
        `${c.label}: folga esquerda insuficiente (${bloom.clearanceLeft.toFixed(2)} px)`,
      );
      assert.ok(
        bloom.clearanceBottom >= 3.9,
        `${c.label}: folga inferior insuficiente (${bloom.clearanceBottom.toFixed(2)} px)`,
      );
      assert.ok(
        bloom.horizontalZeroBeyondCorner <= 22,
        `${c.label}: rastro horizontal excedido (${bloom.horizontalZeroBeyondCorner.toFixed(2)} px)`,
      );
    }
  });
});
