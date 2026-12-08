import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_SOFT_GLOW_HIGHLIGHT,
  DEFAULT_SOFT_GLOW_MUTED,
  DEFAULT_SOFT_GLOW_PRIMARY,
  DEFAULT_SOFT_GLOW_SURFACE,
  DEFAULT_SOFT_GLOW_TEXT,
  resolveSoftGlowPalette,
} from "../nix-soft-glow-theme";

describe("NIX Soft Glow — Paleta e Tema Dinâmico", () => {
  it("preserva exatamente a paleta de referência padrão", () => {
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
  });

  it("adapta o brilho assimétrico à cor de destaque escolhida pelo usuário", () => {
    const cyan = resolveSoftGlowPalette("#22D3EE");
    assert.equal(cyan.glowHex.toLowerCase(), "#22d3ee");
    assert.notEqual(cyan.highlightHex.toLowerCase(), "#b89cff");
    assert.equal(cyan.surfaceHex, "#151321");
    assert.ok(cyan.activeFillRgba.startsWith("rgba(34, 211, 238,"));
  });
});
