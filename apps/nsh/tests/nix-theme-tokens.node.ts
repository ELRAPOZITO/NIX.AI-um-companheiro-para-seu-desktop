import test from "node:test";
import assert from "node:assert/strict";
import {
  connectedCardRadius,
  connectedPillRadius,
  lerpHexColor,
  NIX_METRICS,
  resolveNixSurfacePalette,
  sanitizeBackgroundStyle,
  segmentPositionForIndex,
} from "../nix-theme-tokens";

test("resolveNixSurfacePalette gera paletas distintas para NIX (lilás) e Amber (rosé) e suporta Preto Puro OLED", () => {
  const nix = resolveNixSurfacePalette({ character: "nix", pureBlackOled: false });
  const amber = resolveNixSurfacePalette({ character: "amber", pureBlackOled: false });
  const oled = resolveNixSurfacePalette({ character: "amber", pureBlackOled: true });

  assert.equal(nix.primary, "#cabaff");
  assert.equal(amber.primary, "#f7c3d6");
  assert.notEqual(nix.glowColor, amber.glowColor);
  assert.notEqual(nix.background, "#000000");

  assert.equal(oled.pureBlackOled, true);
  assert.equal(oled.background, "#000000");
  assert.equal(oled.surface, "#000000");
  assert.equal(oled.surfaceDim, "#000000");
});

test("connectedCardRadius aplica 20 px externos e 4 px internos nos grupos conectados", () => {
  const top = connectedCardRadius("top");
  const mid = connectedCardRadius("middle");
  const bot = connectedCardRadius("bottom");
  const single = connectedCardRadius("single");

  assert.deepEqual(top, {
    topLeft: NIX_METRICS.cornerCard,
    topRight: NIX_METRICS.cornerCard,
    bottomLeft: NIX_METRICS.cornerInner,
    bottomRight: NIX_METRICS.cornerInner,
  });
  assert.deepEqual(mid, {
    topLeft: NIX_METRICS.cornerInner,
    topRight: NIX_METRICS.cornerInner,
    bottomLeft: NIX_METRICS.cornerInner,
    bottomRight: NIX_METRICS.cornerInner,
  });
  assert.deepEqual(bot, {
    topLeft: NIX_METRICS.cornerInner,
    topRight: NIX_METRICS.cornerInner,
    bottomLeft: NIX_METRICS.cornerCard,
    bottomRight: NIX_METRICS.cornerCard,
  });
  assert.deepEqual(single, {
    topLeft: NIX_METRICS.cornerCard,
    topRight: NIX_METRICS.cornerCard,
    bottomLeft: NIX_METRICS.cornerCard,
    bottomRight: NIX_METRICS.cornerCard,
  });

  assert.equal(segmentPositionForIndex(0, 1), "single");
  assert.equal(segmentPositionForIndex(0, 3), "top");
  assert.equal(segmentPositionForIndex(1, 3), "middle");
  assert.equal(segmentPositionForIndex(2, 3), "bottom");
});

test("connectedPillRadius arredonda item selecionado em pílula e lerpHexColor interpola NIX <-> Amber", () => {
  const sel = connectedPillRadius(0, 2, true);
  const unsel = connectedPillRadius(1, 2, false);
  assert.equal(sel.topRight, 999);
  assert.equal(unsel.topLeft, 6);
  assert.equal(unsel.topRight, 999);

  assert.equal(lerpHexColor("#000000", "#ffffff", 0), "#000000");
  assert.equal(lerpHexColor("#000000", "#ffffff", 1), "#ffffff");
  assert.equal(lerpHexColor("#000000", "#ffffff", 0.5), "#808080");
  assert.equal(sanitizeBackgroundStyle("rings"), "rings");
  assert.equal(sanitizeBackgroundStyle("invalido"), "circles");
});
