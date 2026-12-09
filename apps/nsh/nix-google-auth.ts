/**
 * NIX Google Account Integration 1.0 — Diagnóstico, classificação de erros e políticas de privacidade.
 *
 * Princípios obrigatórios:
 * - Login com Google é 100% opcional (IA local, voz, audição, visão, memórias e histórico funcionam offline sem conta).
 * - Login com Google solicita apenas identificação básica (openid, email, profile) — nunca Gmail/Drive/Fotos/Agenda automaticamente.
 * - Login com Google NÃO ativa sincronização em nuvem automaticamente e NÃO concede acesso gratuito à API do Gemini.
 * - Nunca grava senhas nem expõe tokens ou chaves em logs ou telas de diagnóstico.
 */

import { sanitizeGoogleDetail, type FirebaseConfig } from "./runtime/google-backup";

export type GoogleAuthErrorCode =
  | "offline"
  | "gms_unavailable"
  | "android_below_14"
  | "no_provider"
  | "no_credential"
  | "cancelled"
  | "interrupted"
  | "cert_mismatch"
  | "oauth_misconfigured"
  | "missing_config"
  | "service_unavailable"
  | "session_expired"
  | "token_revoked"
  | "timeout"
  | "temporary_failure";

export interface GoogleAuthPreflightProbe {
  readonly sdkInt?: number;
  readonly packageName?: string;
  readonly networkOnline?: boolean;
  readonly gmsInstalled?: boolean;
  readonly gmsEnabled?: boolean;
  readonly gmsVersionName?: string;
  readonly credentialManagerAvailable?: boolean;
  readonly signingCertSha1?: string;
  readonly signingCertSha256?: string;
}

export interface ClassifiedGoogleAuthError {
  readonly code: GoogleAuthErrorCode;
  readonly isCancellation: boolean;
  readonly recoverable: boolean;
  readonly userMessagePt: string;
  readonly userMessageEn: string;
  readonly userMessageZh: string;
  readonly technicalHint: string;
}

export type GoogleAuthReadinessState =
  | "ready"
  | "missing_config"
  | "package_unregistered"
  | "cert_mismatch"
  | "gms_unavailable"
  | "android_below_14"
  | "offline"
  | "non_android";

export interface GoogleAuthDiagnosticReport {
  readonly readiness: GoogleAuthReadinessState;
  readonly readinessLabelPt: string;
  readonly firebaseConfigured: boolean;
  readonly projectId: string | null;
  readonly webClientIdMasked: string | null;
  readonly packageName: string | null;
  readonly exactPackageRegistered: boolean;
  readonly signingCertSha1: string | null;
  readonly signingCertSha256: string | null;
  readonly signingCertMatched: boolean | null;
  readonly sdkInt: number | null;
  readonly gmsAvailable: boolean | null;
  readonly gmsVersionName: string | null;
  readonly networkOnline: boolean | null;
  readonly credentialManagerAvailable: boolean | null;
  readonly lastErrorCode: GoogleAuthErrorCode | null;
  readonly lastTechnicalDetail: string | null;
}

export const GOOGLE_AUTH_PRIVACY_POLICY = Object.freeze({
  requiredForOfflineFeatures: false,
  autoSyncCloudOnSignIn: false,
  grantsFreeGeminiApi: false,
  requestedScopes: ["openid", "email", "profile"] as const,
  blockedAutoScopes: ["gmail", "drive", "photos", "contacts", "calendar"] as const,
});

export function normalizeSha1Hex(raw?: string | null): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/[^0-9a-fA-F]/g, "").toLowerCase();
}

export function maskWebClientId(clientId?: string | null): string | null {
  if (typeof clientId !== "string" || !clientId.trim()) return null;
  const trimmed = clientId.trim();
  const suffix = ".apps.googleusercontent.com";
  if (trimmed.endsWith(suffix) && trimmed.length > suffix.length + 10) {
    return `${trimmed.slice(0, 12)}…${suffix}`;
  }
  return trimmed.length > 14 ? `${trimmed.slice(0, 8)}…${trimmed.slice(-4)}` : trimmed;
}

export function isSessionExpiredOrRevokedError(message: string): boolean {
  const upper = (message || "").toUpperCase();
  return (
    upper.includes("TOKEN_EXPIRED") ||
    upper.includes("USER_DISABLED") ||
    upper.includes("USER_NOT_FOUND") ||
    upper.includes("INVALID_REFRESH_TOKEN") ||
    upper.includes("INVALID_ID_TOKEN") ||
    upper.includes("CREDENTIAL_TOO_OLD_LOGIN_AGAIN") ||
    upper.includes("REVOKED") ||
    upper.includes("HTTP 401")
  );
}

export function classifyGoogleAuthError(
  rawCode?: string | null,
  rawDetail?: string | null,
  context?: {
    readonly firebaseConfig?: FirebaseConfig | null;
    readonly probe?: GoogleAuthPreflightProbe | null;
  },
): ClassifiedGoogleAuthError {
  const codeText = (rawCode ?? "").trim();
  const detailText = sanitizeGoogleDetail(rawDetail ?? "");
  const combined = `${codeText} ${detailText}`.toLowerCase();

  const make = (
    code: GoogleAuthErrorCode,
    pt: string,
    en: string,
    zh: string,
    opts?: { isCancellation?: boolean; recoverable?: boolean; hint?: string },
  ): ClassifiedGoogleAuthError => ({
    code,
    isCancellation: opts?.isCancellation ?? false,
    recoverable: opts?.recoverable ?? true,
    userMessagePt: pt,
    userMessageEn: en,
    userMessageZh: zh,
    technicalHint: sanitizeGoogleDetail(opts?.hint ?? (detailText || codeText || code)),
  });

  if (codeText === "cancelled" || combined.includes("type_user_canceled") || combined.includes("user canceled")) {
    return make(
      "cancelled",
      "Login cancelado. Você pode continuar usando o NIX normalmente sem conta.",
      "Sign-in cancelled. You can continue using NIX normally without an account.",
      "已取消登录。无需账号也可正常使用 NIX。",
      { isCancellation: true, recoverable: true, hint: "user_cancelled" },
    );
  }

  if (codeText === "missing_config" || !context?.firebaseConfig) {
    return make(
      "missing_config",
      "A configuração OAuth/Firebase não foi incluída nesta compilação. Instale uma build oficial com google-services.json configurado ou continue no modo local.",
      "OAuth/Firebase configuration was not bundled in this build. Use an official build configured with google-services.json or continue offline.",
      "此构建未包含 OAuth/Firebase 配置。请使用已配置的正式版本，或在本地模式下继续。",
      { recoverable: false, hint: "firebase_config_missing" },
    );
  }

  if (
    codeText === "offline" ||
    combined.includes("failed to fetch") ||
    combined.includes("networkerror") ||
    combined.includes("unable to resolve host") ||
    combined.includes("network")
  ) {
    return make(
      "offline",
      "Sem conexão com a internet para conectar sua conta Google. Conecte-se a uma rede e tente novamente — todos os recursos locais continuam disponíveis offline.",
      "No internet connection available to sign in with Google. Connect to a network and try again — all local features stay available offline.",
      "当前无网络连接，无法登录 Google。联网后重试，本地功能可继续离线使用。",
      { hint: detailText || "network_offline" },
    );
  }

  if (codeText === "gms_unavailable" || combined.includes("play services")) {
    return make(
      "gms_unavailable",
      "Google Play Services está ausente ou desativado neste dispositivo. O login Google exige serviços do Google, mas o NIX funciona completamente offline sem conta.",
      "Google Play Services is missing or disabled on this device. Google sign-in requires Google services, while NIX works fully offline without an account.",
      "设备缺少或禁用了 Google Play 服务。Google 登录依赖此服务，但 NIX 仍可完全离线使用。",
      { recoverable: false, hint: detailText || "gms_unavailable" },
    );
  }

  if (codeText === "android_below_14" || codeText === "unsupported") {
    return make(
      "android_below_14",
      "O seletor nativo Android Credential Manager exige Android 14 ou superior nesta compilação. Você pode continuar usando todas as funções locais do NIX sem login.",
      "Native Android Credential Manager sign-in requires Android 14 or higher in this build. All local NIX features remain available without signing in.",
      "此版本的原生 Android Credential Manager 登录需要 Android 14 及以上版本。无需登录仍可使用全部本地功能。",
      { recoverable: false, hint: detailText || "android_sdk_below_34" },
    );
  }

  if (codeText === "no_provider") {
    return make(
      "no_provider",
      "Este dispositivo não possui um provedor de credenciais Google ativo. Verifique os serviços do Google ou continue usando o NIX no modo local.",
      "No active Google credential provider was found on this device. Check Google services or continue using NIX locally.",
      "未找到可用的 Google 凭据提供程序。请检查 Google 服务或在本地模式下继续。",
      { recoverable: false, hint: detailText || "no_credential_provider" },
    );
  }

  if (isSessionExpiredOrRevokedError(combined)) {
    const revoked = combined.includes("revoked") || combined.includes("user_disabled");
    return make(
      revoked ? "token_revoked" : "session_expired",
      revoked
        ? "O acesso da sua conta Google foi revogado. Entre novamente se desejar reconectar; seus dados locais foram preservados."
        : "Sua sessão Google expirou. Toque em Entrar com o Google para renovar; seus dados locais permanecem intactos.",
      revoked
        ? "Access for your Google account was revoked. Sign in again to reconnect; your local data is preserved."
        : "Your Google session expired. Tap Sign in with Google to renew; your local data remains intact.",
      revoked
        ? "Google 账号授权已被撤销。如需重新连接请再次登录，本地数据已保留。"
        : "Google 会话已过期。请重新登录以刷新，本地数据保持不变。",
      { hint: detailText || codeText },
    );
  }

  if (
    codeText === "cert_mismatch" ||
    combined.includes("28436") ||
    combined.includes("developer_error") ||
    combined.includes("sha-1") ||
    combined.includes("sha1") ||
    combined.includes("fingerprint") ||
    combined.includes("not authorized")
  ) {
    return make(
      "cert_mismatch",
      "O certificado de assinatura ou o pacote desta edição ainda não está autorizado no projeto OAuth do Google. Confira o SHA-1 e o Package ID em Diagnóstico.",
      "This edition's signing certificate or package ID is not authorized in the Google OAuth project yet. Check SHA-1 and Package ID in Diagnostics.",
      "此版本的签名证书或包名尚未在 Google OAuth 项目中授权。请在诊断中核对 SHA-1 与包名。",
      { recoverable: false, hint: detailText || "cert_or_package_mismatch" },
    );
  }

  if (codeText === "no_credential" || combined.includes("type_no_credential")) {
    const cfg = context?.firebaseConfig;
    const pkgUnregistered = cfg && cfg.exactPackageRegistered === false;
    const probeSha1 = normalizeSha1Hex(context?.probe?.signingCertSha1);
    const certUnmatched =
      Boolean(probeSha1) &&
      Array.isArray(cfg?.registeredSha1s) &&
      (cfg!.registeredSha1s!.length === 0 ||
        !cfg!.registeredSha1s!.some((h) => normalizeSha1Hex(h) === probeSha1));

    if (pkgUnregistered || certUnmatched) {
      return make(
        "oauth_misconfigured",
        "Nenhuma credencial OAuth correspondente foi autorizada para este pacote/certificado. Cadastre o Package ID e o SHA-1 exibidos em Diagnóstico no Console do Firebase/Google Cloud.",
        "No matching OAuth client is authorized for this package/certificate. Register the Package ID and SHA-1 shown in Diagnostics in Firebase/Google Cloud Console.",
        "此包名或签名尚未匹配到已授权的 OAuth 客户端。请在 Firebase/Google Cloud 控制台登记诊断页中的包名和 SHA-1。",
        { recoverable: false, hint: detailText || "oauth_client_unregistered_for_apk" },
      );
    }
    return make(
      "no_credential",
      "Nenhuma conta Google disponível para seleção neste aparelho. Adicione uma conta Google nas configurações do Android ou verifique a configuração OAuth em Diagnóstico.",
      "No Google account is available for selection on this device. Add a Google account in Android settings or inspect OAuth diagnostics.",
      "此设备上没有可供选择的 Google 账号。请在 Android 设置中添加 Google 账号或查看诊断信息。",
      { hint: detailText || "no_credential" },
    );
  }

  if (codeText === "timeout" || combined.includes("timed out") || combined.includes("aborted")) {
    return make(
      "timeout",
      "O login com o Google demorou além do esperado para responder. Verifique sua conexão e tente novamente.",
      "Google sign-in timed out. Check your connection and try again.",
      "Google 登录响应超时。请检查网络后重试。",
      { hint: detailText || "timeout" },
    );
  }

  if (codeText === "interrupted" || combined.includes("interrupted")) {
    return make(
      "interrupted",
      "A autenticação foi interrompida antes de concluir. Tente novamente quando desejar.",
      "Authentication was interrupted before completing. Please try again.",
      "登录过程被中断，请稍后重试。",
      { hint: detailText || "interrupted" },
    );
  }

  if (
    codeText === "service_unavailable" ||
    combined.includes("http 500") ||
    combined.includes("http 503") ||
    combined.includes("invalid_idp_response") ||
    combined.includes("operation_not_allowed")
  ) {
    const oauthConfigIssue =
      combined.includes("operation_not_allowed") ||
      combined.includes("invalid_idp_response") ||
      combined.includes("api_key_invalid");
    return make(
      oauthConfigIssue ? "oauth_misconfigured" : "service_unavailable",
      oauthConfigIssue
        ? "Configuração OAuth/Firebase recusada pelo servidor do Google. Confira o provedor Google e o Web Client ID no projeto Firebase."
        : "O serviço de autenticação do Google está temporariamente indisponível. Tente novamente em alguns instantes.",
      oauthConfigIssue
        ? "OAuth/Firebase configuration was rejected by Google servers. Check Google provider and Web Client ID in the Firebase project."
        : "Google authentication service is temporarily unavailable. Please try again shortly.",
      oauthConfigIssue
        ? "Google 服务器拒绝了 OAuth/Firebase 配置。请检查 Firebase 项目中的 Google 提供商与 Web Client ID。"
        : "Google 身份验证服务暂时不可用，请稍后重试。",
      { hint: detailText || codeText },
    );
  }

  return make(
    "temporary_failure",
    "Não foi possível concluir o login com o Google agora. Tente novamente ou continue usando o NIX no modo local.",
    "Could not complete Google sign-in right now. Try again or continue using NIX locally.",
    "暂时无法完成 Google 登录。请重试或在本地模式下继续使用 NIX。",
    { hint: detailText || codeText || "temporary_failure" },
  );
}

export function evaluateGoogleAuthDiagnostics(
  config: FirebaseConfig | null,
  probe: GoogleAuthPreflightProbe | null,
  options?: {
    readonly isAndroid?: boolean;
    readonly fallbackPackageName?: string | null;
    readonly lastErrorCode?: GoogleAuthErrorCode | null;
    readonly lastTechnicalDetail?: string | null;
  },
): GoogleAuthDiagnosticReport {
  const isAndroid = options?.isAndroid ?? true;
  const packageName = probe?.packageName || config?.configuredPackageId || options?.fallbackPackageName || null;
  const firebaseConfigured = Boolean(config?.projectId && config?.apiKey && config?.webClientId);
  const exactPackageRegistered = Boolean(config?.exactPackageRegistered);
  const signingCertSha1 = probe?.signingCertSha1?.trim() || null;
  const signingCertSha256 = probe?.signingCertSha256?.trim() || null;

  let signingCertMatched: boolean | null = null;
  if (signingCertSha1 && config) {
    const normProbe = normalizeSha1Hex(signingCertSha1);
    const registered = (config.registeredSha1s ?? []).map(normalizeSha1Hex).filter(Boolean);
    signingCertMatched = registered.length > 0 ? registered.includes(normProbe) : false;
  }

  const sdkInt = typeof probe?.sdkInt === "number" ? probe.sdkInt : null;
  const gmsAvailable =
    typeof probe?.gmsInstalled === "boolean"
      ? Boolean(probe.gmsInstalled && probe.gmsEnabled !== false)
      : null;
  const networkOnline = typeof probe?.networkOnline === "boolean" ? probe.networkOnline : null;
  const credentialManagerAvailable =
    typeof probe?.credentialManagerAvailable === "boolean" ? probe.credentialManagerAvailable : null;

  let readiness: GoogleAuthReadinessState = "ready";
  let readinessLabelPt = "Pronto para autenticação com Google";

  if (!isAndroid) {
    readiness = "non_android";
    readinessLabelPt = "Disponível na versão Android";
  } else if (!firebaseConfigured) {
    readiness = "missing_config";
    readinessLabelPt = "Configuração Firebase/OAuth ausente nesta build";
  } else if (gmsAvailable === false) {
    readiness = "gms_unavailable";
    readinessLabelPt = "Google Play Services indisponível neste dispositivo";
  } else if (sdkInt !== null && sdkInt < 34) {
    readiness = "android_below_14";
    readinessLabelPt = `Android API ${sdkInt} (Credential Manager nativo requer Android 14+)`;
  } else if (!exactPackageRegistered) {
    readiness = "package_unregistered";
    readinessLabelPt = `Pacote ${packageName ?? "atual"} pendente de registro OAuth no Firebase Console`;
  } else if (signingCertMatched === false) {
    readiness = "cert_mismatch";
    readinessLabelPt = "Certificado SHA-1 do APK não registrado no cliente OAuth Android";
  } else if (networkOnline === false) {
    readiness = "offline";
    readinessLabelPt = "Sem conexão com a internet (modo offline ativo)";
  }

  return {
    readiness,
    readinessLabelPt,
    firebaseConfigured,
    projectId: config?.projectId ?? null,
    webClientIdMasked: maskWebClientId(config?.webClientId),
    packageName,
    exactPackageRegistered,
    signingCertSha1,
    signingCertSha256,
    signingCertMatched,
    sdkInt,
    gmsAvailable,
    gmsVersionName: probe?.gmsVersionName?.trim() || null,
    networkOnline,
    credentialManagerAvailable,
    lastErrorCode: options?.lastErrorCode ?? null,
    lastTechnicalDetail: options?.lastTechnicalDetail ? sanitizeGoogleDetail(options.lastTechnicalDetail) : null,
  };
}
