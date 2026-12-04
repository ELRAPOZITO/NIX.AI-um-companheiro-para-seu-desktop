import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeColorPickerLayout,
  hexToHsv,
  hsvToHex,
  hsToWheelPoint,
  parseCssColorToHex,
  wheelPointToHs,
} from "../nix-color-wheel.js";
import { nixCustomEyePalette, nixFaceEyeDiameter, nixFaceEyeGap } from "../nix-eye-style.js";
import { nixLookFrom } from "../nix-look.js";
import { nixProfileContext, nixProfileFrom } from "../nix-profile.js";
import { cloudNixProfileWithSession, sanitizeGoogleDetail, type FirebaseConfig, type FirebaseSession } from "../runtime/google-backup.js";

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

test("color wheel converts hex/css/hsv and maps wheel points accurately", () => {
  assert.equal(parseCssColorToHex("#ABC"), "#aabbcc");
  assert.equal(parseCssColorToHex("rgb(224, 209, 180)"), "#e0d1b4");
  assert.equal(parseCssColorToHex("rgba(120, 187, 254, 0.5)"), "#78bbfe");
  assert.equal(parseCssColorToHex("invalid", "#123456"), "#123456");

  for (const hex of ["#ff0000", "#00ff00", "#0000ff", "#78bbfe", "#e0d1b4", "#a882ff", "#1a1625"]) {
    const hsv = hexToHsv(hex);
    const roundTrip = hsvToHex(hsv.h, hsv.s, hsv.v);
    assert.equal(roundTrip, hex);
  }

  const size = 200;
  const pt = hsToWheelPoint(210, 0.75, size);
  const back = wheelPointToHs(pt.x, pt.y, size);
  assert.ok(Math.abs(back.h - 210) < 0.5, `hue=${back.h}`);
  assert.ok(Math.abs(back.s - 0.75) < 0.01, `sat=${back.s}`);
  // Pontos fora do disco são limitados à saturação 1.
  assert.equal(wheelPointToHs(999, 100, size).s, 1);
});

test("color picker dialog fits completely inside portrait and landscape screens (Moto G84 & S23 Ultra)", () => {
  const viewports = [
    { name: "Moto G84 paisagem", w: 800, h: 360, expectedSideBySide: true },
    { name: "Moto G84 retrato", w: 360, h: 800, expectedSideBySide: false },
    { name: "Galaxy S23 Ultra paisagem", w: 915, h: 412, expectedSideBySide: true },
    { name: "Galaxy S23 Ultra retrato", w: 412, h: 915, expectedSideBySide: false },
  ];
  for (const vp of viewports) {
    const layout = computeColorPickerLayout(vp.w, vp.h, { top: 12, bottom: 16, left: 16, right: 16 }, 0);
    assert.equal(layout.sideBySide, vp.expectedSideBySide, vp.name);
    assert.ok(layout.dialogWidth <= vp.w - 32, `${vp.name}: width ${layout.dialogWidth}`);
    assert.ok(layout.dialogHeight <= vp.h - 28, `${vp.name}: height ${layout.dialogHeight}`);
    assert.ok(layout.wheelSize >= 124 && layout.wheelSize <= layout.dialogWidth - 32, `${vp.name}: wheel ${layout.wheelSize}`);
    assert.ok(layout.wheelSize <= layout.dialogHeight - 80, `${vp.name}: wheel fits vertically`);
  }
});

test("Firestore 403 PERMISSION_DENIED keeps stage/code/cause and redacts credentials", async () => {
  assert.equal(
    sanitizeGoogleDetail("Bearer ya29.secretToken1234567890 ?key=AIzaSyFakeSecretKey1234567890"),
    "Bearer [redacted] ?key=[redacted]",
  );
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({ error: { code: 403, status: "PERMISSION_DENIED", message: "Missing or insufficient permissions." } }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    )) as typeof fetch;
  try {
    const config: FirebaseConfig = { projectId: "nix-desk-test", apiKey: "AIzaSyTestFakeKey123456789", webClientId: "test.apps.googleusercontent.com" };
    const session: FirebaseSession = {
      uid: "uid-123",
      name: "Teste",
      email: "teste@example.com",
      idToken: "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1aWQtMTIzIn0.signaturefake",
      refreshToken: "refresh-fake",
      expiresAt: Date.now() + 300_000,
    };
    await assert.rejects(
      () => cloudNixProfileWithSession(config, session, { name: "Teste" }),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /Firestore · perfil NIX \[stage=firestore\.profile\] · HTTP 403 · PERMISSION_DENIED/);
        assert.match(error.message, /nixProfiles\/\{uid\}/);
        assert.ok(!error.message.includes(session.idToken));
        assert.ok(!error.message.includes(config.apiKey));
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
