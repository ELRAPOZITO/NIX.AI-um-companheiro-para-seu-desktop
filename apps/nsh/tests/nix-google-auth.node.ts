import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  classifyGoogleAuthError,
  evaluateGoogleAuthDiagnostics,
  GOOGLE_AUTH_PRIVACY_POLICY,
  isSessionExpiredOrRevokedError,
  maskWebClientId,
  normalizeSha1Hex,
} from "../nix-google-auth.ts";
import type { FirebaseConfig } from "../runtime/google-backup.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

const sampleNpuConfig: FirebaseConfig = {
  projectId: "nix-desk",
  apiKey: "AIzaSyPublicFirebaseConfigKeyExample12345",
  webClientId: "231394661324-examplewebclient.apps.googleusercontent.com",
  configuredPackageId: "com.nixdesk.app.nora",
  exactPackageRegistered: true,
  registeredSha1s: ["15d8080187c774333af7e0204f23ef26a12ea4a1"],
};

console.log("Running nix-google-auth.node.ts...");

test("Privacy policy guarantees optional login, zero auto-sync, basic scopes only, and no free Gemini claim", () => {
  assert.equal(GOOGLE_AUTH_PRIVACY_POLICY.requiredForOfflineFeatures, false);
  assert.equal(GOOGLE_AUTH_PRIVACY_POLICY.autoSyncCloudOnSignIn, false);
  assert.equal(GOOGLE_AUTH_PRIVACY_POLICY.grantsFreeGeminiApi, false);
  assert.deepEqual([...GOOGLE_AUTH_PRIVACY_POLICY.requestedScopes], ["openid", "email", "profile"]);
  for (const blocked of ["gmail", "drive", "photos", "contacts", "calendar"] as const) {
    assert.ok(GOOGLE_AUTH_PRIVACY_POLICY.blockedAutoScopes.includes(blocked));
  }
});

test("Error taxonomy maps all required failure scenarios to specific, actionable messages", () => {
  const cases: Array<[string, string | null, string]> = [
    ["offline", "No validated internet connection", "offline"],
    ["gms_unavailable", "Google Play Services disabled", "gms_unavailable"],
    ["android_below_14", "Android API 33", "android_below_14"],
    ["no_provider", "CredentialManager unavailable", "no_provider"],
    ["cancelled", null, "cancelled"],
    ["cert_mismatch", "28436 DEVELOPER_ERROR", "cert_mismatch"],
    ["timeout", "Account selector did not respond", "timeout"],
    ["interrupted", null, "interrupted"],
    ["Firebase Auth HTTP 400 INVALID_REFRESH_TOKEN", null, "session_expired"],
    ["Firebase Auth HTTP 400 USER_DISABLED", null, "token_revoked"],
    ["service_unavailable", "HTTP 503", "service_unavailable"],
  ];

  for (const [rawCode, detail, expectedCode] of cases) {
    const c = classifyGoogleAuthError(rawCode, detail, { firebaseConfig: sampleNpuConfig });
    assert.equal(c.code, expectedCode, `Expected ${expectedCode} for ${rawCode}`);
    assert.ok(c.userMessagePt.length > 20);
    assert.ok(c.userMessageEn.length > 20);
    assert.equal(
      c.userMessagePt.includes("Login Google indisponível nesta versão"),
      false,
      "Must replace legacy generic unavailable message",
    );
    if (expectedCode === "cancelled") {
      assert.equal(c.isCancellation, true);
    } else {
      assert.equal(c.isCancellation, false);
    }
  }
});

test("Missing Firebase config returns explicit missing_config error instead of generic dead-end", () => {
  const c = classifyGoogleAuthError("missing_config", null, { firebaseConfig: null });
  assert.equal(c.code, "missing_config");
  assert.match(c.userMessagePt, /google-services\.json/i);
});

test("NO_CREDENTIAL automatically detects unregistered package or mismatched SHA-1", () => {
  const unregisteredCfg: FirebaseConfig = {
    ...sampleNpuConfig,
    configuredPackageId: "com.nixdesk.app.nora.universal",
    exactPackageRegistered: false,
    registeredSha1s: [],
  };
  const c = classifyGoogleAuthError("no_credential", "TYPE_NO_CREDENTIAL", {
    firebaseConfig: unregisteredCfg,
    probe: {
      packageName: "com.nixdesk.app.nora.universal",
      signingCertSha1: "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD",
    },
  });
  assert.equal(c.code, "oauth_misconfigured");
  assert.match(c.userMessagePt, /Package ID.*SHA-1/i);
});

test("Sanitization redacts JWTs, API keys, and OAuth tokens in technical hints", () => {
  const leaky = "Failed with AIzaSySecretKey1234567890123456 and eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature123 and ya29.a0AfH6SMExampleToken1234567890";
  const c = classifyGoogleAuthError("temporary_failure", leaky, { firebaseConfig: sampleNpuConfig });
  assert.equal(c.technicalHint.includes("AIzaSy"), false);
  assert.equal(c.technicalHint.includes("eyJhbGci"), false);
  assert.equal(c.technicalHint.includes("ya29."), false);
  assert.equal(maskWebClientId(sampleNpuConfig.webClientId), "231394661324….apps.googleusercontent.com");
});

test("Diagnostics accurately evaluates NPU and Universal readiness across all conditions", () => {
  const ready = evaluateGoogleAuthDiagnostics(sampleNpuConfig, {
    sdkInt: 36,
    packageName: "com.nixdesk.app.nora",
    networkOnline: true,
    gmsInstalled: true,
    gmsEnabled: true,
    gmsVersionName: "25.05.33",
    credentialManagerAvailable: true,
    signingCertSha1: "15:D8:08:01:87:C7:74:33:3A:F7:E0:20:4F:23:EF:26:A1:2E:A4:A1",
    signingCertSha256: "A2:3E:45:37:72:75:04:F0:EF:14:75:FD:D0:6D:A0:E8:B9:E9:65:DA:16:74:7C:57:27:E1:31:F1:05:32:E9:91",
  });
  assert.equal(ready.readiness, "ready");
  assert.equal(ready.signingCertMatched, true);
  assert.equal(ready.exactPackageRegistered, true);
  assert.equal(normalizeSha1Hex(ready.signingCertSha1), "15d8080187c774333af7e0204f23ef26a12ea4a1");

  const certMismatch = evaluateGoogleAuthDiagnostics(sampleNpuConfig, {
    sdkInt: 36,
    packageName: "com.nixdesk.app.nora",
    networkOnline: true,
    gmsInstalled: true,
    gmsEnabled: true,
    credentialManagerAvailable: true,
    signingCertSha1: "FF:FF:FF:FF:FF:FF:FF:FF:FF:FF:FF:FF:FF:FF:FF:FF:FF:FF:FF:FF",
  });
  assert.equal(certMismatch.readiness, "cert_mismatch");
  assert.equal(certMismatch.signingCertMatched, false);

  const unregisteredUniversal = evaluateGoogleAuthDiagnostics(
    {
      ...sampleNpuConfig,
      configuredPackageId: "com.nixdesk.app.nora.universal",
      exactPackageRegistered: false,
      registeredSha1s: [],
    },
    {
      sdkInt: 35,
      packageName: "com.nixdesk.app.nora.universal",
      networkOnline: true,
      gmsInstalled: true,
      gmsEnabled: true,
      credentialManagerAvailable: true,
    },
  );
  assert.equal(unregisteredUniversal.readiness, "package_unregistered");

  const noGms = evaluateGoogleAuthDiagnostics(sampleNpuConfig, {
    sdkInt: 35,
    packageName: "com.nixdesk.app.nora.universal",
    networkOnline: true,
    gmsInstalled: false,
    gmsEnabled: false,
  });
  assert.equal(noGms.readiness, "gms_unavailable");

  const oldAndroid = evaluateGoogleAuthDiagnostics(sampleNpuConfig, {
    sdkInt: 33,
    packageName: "com.nixdesk.app.nora.universal",
    networkOnline: true,
    gmsInstalled: true,
    gmsEnabled: true,
  });
  assert.equal(oldAndroid.readiness, "android_below_14");

  const offline = evaluateGoogleAuthDiagnostics(sampleNpuConfig, {
    sdkInt: 36,
    packageName: "com.nixdesk.app.nora",
    networkOnline: false,
    gmsInstalled: true,
    gmsEnabled: true,
    signingCertSha1: "15:D8:08:01:87:C7:74:33:3A:F7:E0:20:4F:23:EF:26:A1:2E:A4:A1",
  });
  assert.equal(offline.readiness, "offline");
});

test("Session expiration detector distinguishes auth revocations from transient offline errors", () => {
  assert.equal(isSessionExpiredOrRevokedError("Firebase Auth · HTTP 400 · TOKEN_EXPIRED"), true);
  assert.equal(isSessionExpiredOrRevokedError("Firebase Auth · HTTP 400 · INVALID_REFRESH_TOKEN"), true);
  assert.equal(isSessionExpiredOrRevokedError("Firebase Auth · HTTP 400 · USER_DISABLED"), true);
  assert.equal(isSessionExpiredOrRevokedError("Firebase Auth · HTTP 401"), true);
  assert.equal(isSessionExpiredOrRevokedError("TypeError: Failed to fetch"), false);
  assert.equal(isSessionExpiredOrRevokedError("The operation was aborted due to timeout"), false);
});

test("NixGoogleAccountSettings does NOT auto-sync cloud profile on sign-in and includes Switch/Continue-without-account", () => {
  const uiSrc = fs.readFileSync(
    path.join(repoRoot, "apps/nsh/ui/NixGoogleAccountSettings.tsx"),
    "utf8",
  );
  assert.ok(uiSrc.includes("nix-google-signin"));
  assert.ok(uiSrc.includes("nix-google-continue-without"));
  assert.ok(uiSrc.includes("nix-google-switch-account"));
  assert.ok(uiSrc.includes("nix-google-signout"));
  assert.ok(uiSrc.includes("nix-google-auth-diagnostics-toggle"));
  assert.ok(uiSrc.includes('action="clear"'));
  assert.ok(uiSrc.includes('action="probe"'));
  assert.equal(
    uiSrc.includes("Login Google indisponível nesta versão."),
    false,
    "Legacy generic unavailable message must be removed from NixGoogleAccountSettings.tsx",
  );
  // Ensure sign-in onResult block does not automatically call cloudNixProfileWithSession
  const signInBlockStart = uiSrc.indexOf('action="signin"');
  assert.ok(signInBlockStart > 0);
  const signInBlock = uiSrc.slice(signInBlockStart, signInBlockStart + 1800);
  assert.equal(
    signInBlock.includes("cloudNixProfileWithSession"),
    false,
    "Sign-in handler must NEVER automatically upload/sync user profile to cloud",
  );
});

test("Native GoogleCredential.java and plugins.json support probe, clear, preflight checks, and signing cert hashes", () => {
  const javaSrc = fs.readFileSync(
    path.join(repoRoot, "apps/nsh/native/android/com/superlooi/nsh/GoogleCredential.java"),
    "utf8",
  );
  assert.ok(javaSrc.includes("GetSignInWithGoogleOption"));
  assert.ok(javaSrc.includes("ClearCredentialStateRequest"));
  assert.ok(javaSrc.includes("ConnectivityManager"));
  assert.ok(javaSrc.includes("com.google.android.gms"));
  assert.ok(javaSrc.includes("GET_SIGNING_CERTIFICATES"));
  assert.ok(javaSrc.includes("signingCertSha1"));
  assert.ok(javaSrc.includes("signingCertSha256"));

  const pluginsJson = fs.readFileSync(
    path.join(repoRoot, "apps/nsh/native/plugins.json"),
    "utf8",
  );
  assert.ok(pluginsJson.includes("android.permission.ACCESS_NETWORK_STATE"));
});

console.log(`ALL ${passed} GOOGLE AUTH TESTS PASSED.`);
