import assert from "node:assert/strict";
import { test } from "node:test";
import { nixCustomEyePalette, nixFaceEyeDiameter, nixFaceEyeGap } from "../nix-eye-style.js";
import { nixLookFrom } from "../nix-look.js";
import { nixProfileContext, nixProfileFrom } from "../nix-profile.js";

test("keeps only valid appearance values and normalizes custom eye colors", () => {
  const look = nixLookFrom({ colors: { eyes: "#78bbfE", background: "bogus" }, font: "serif", scale: 125, name: " Meu NIX " });
  assert.deepEqual(look.colors, { eyes: "#78bbfe" });
  assert.equal(look.font, "serif");
  assert.equal(look.scale, 125);
  assert.equal(look.name, "Meu NIX");
  assert.equal(nixCustomEyePalette(look.colors.eyes!)?.core, "rgb(120, 187, 254)");
  assert.equal(nixCustomEyePalette("bad"), undefined);
  assert.equal(nixFaceEyeDiameter(200), 52);
  assert.equal(nixFaceEyeDiameter(400), 94);
  assert.equal(nixFaceEyeDiameter(840), 108);
  assert.equal(nixFaceEyeGap(300), 28);
  assert.equal(nixFaceEyeGap(840), 60);
});

test("validates profile answers and keeps age and gender out of model context", () => {
  const profile = nixProfileFrom({ name: " Dani ", gender: "não binário", age: "31", fruit: "manga", unknown: "not a field" });
  assert.deepEqual(profile, { name: "Dani", gender: "não binário", age: 31, fruit: "manga" });
  assert.deepEqual(nixProfileFrom({ age: "3.5", name: " ", game: "" }), {});
  assert.match(nixProfileContext(profile), /Dani.*manga/);
  assert.doesNotMatch(nixProfileContext(profile), /não binário|31|gender|age/);
  assert.equal(nixProfileContext({ age: 31 }), "");
});
