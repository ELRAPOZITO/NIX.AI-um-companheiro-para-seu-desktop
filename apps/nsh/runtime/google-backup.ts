import { nixProfileFrom, type NixProfile } from "../nix-profile.js";

// Contrato serializável da v1. O serviço não importa a árvore visual do Android.
type LanguagePreference = "system" | "pt-BR" | "en-US" | "zh-CN";
type AppearancePreference = "system" | "light" | "dark";
const personalityKeys = ["calmo","brincalhao","quieto","rabugento","melancolico","ansioso"] as const;
type NixPersonality = typeof personalityKeys[number];

export interface FirebaseConfig {
  projectId: string;
  apiKey: string;
  webClientId: string;
  /** Package ID Android empacotado nesta edição (ex.: com.nixdesk.app.nora ou .universal). */
  configuredPackageId?: string;
  /** True quando o google-services.json possui um app Android registrado exatamente para configuredPackageId. */
  exactPackageRegistered?: boolean;
  /** Impressões SHA-1 (hex minúsculo sem ':') registradas no cliente Android OAuth desta variante. */
  registeredSha1s?: readonly string[];
}

export interface NixPreferences {
  schema: 1;
  language: LanguagePreference;
  appearance: AppearancePreference;
  personality: NixPersonality;
  motion: boolean;
}

export interface FirebaseSession {
  uid: string;
  name: string;
  email?: string;
  photoUrl?: string;
  idToken: string;
  refreshToken: string;
  expiresAt: number;
}

const timeout = () => AbortSignal.timeout(12000);

export function googlePhotoUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && /^lh\d+\.googleusercontent\.com$/i.test(url.hostname)) return url.href;
  } catch { return; }
}

export function sanitizeGoogleDetail(raw: string): string {
  return raw
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/([?&](?:key|id_token|refresh_token|access_token)=)[^&\s]+/gi, "$1[redacted]")
    .replace(/\b(?:AIza[0-9A-Za-z_-]{16,}|ya29\.[0-9A-Za-z._-]{16,}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/g, "[redacted]")
    .trim();
}

type GoogleResponse = Pick<Response, "json" | "ok" | "status">;

async function authResponse(response: GoogleResponse, stage = "firebase.auth") {
  if (!response.ok) throw await serviceError("Firebase Auth", response, stage);
  return await response.json() as Record<string, string>;
}

async function serviceError(service: string, response: GoogleResponse, stage?: string): Promise<Error> {
  const body = await response.json().catch(() => undefined) as { error?: { status?: string; message?: string } } | undefined;
  const code = /^(?:[A-Z][A-Z0-9_]+)(?=$|\s|:)/.exec(body?.error?.status ?? body?.error?.message ?? "")?.[0];
  const stageSuffix = stage ? ` [stage=${stage}]` : "";
  const hint = response.status === 403 && code === "PERMISSION_DENIED" && stage === "firestore.profile"
    ? " — login Google concluído; verifique se apps/nsh/firestore.rules (nixProfiles/{uid}) está publicado no projeto Firebase."
    : "";
  return new Error(sanitizeGoogleDetail(`${service}${stageSuffix} · HTTP ${response.status}${code ? ` · ${code}` : ""}${hint}`));
}

export async function signInWithGoogle(config: FirebaseConfig, googleToken: string): Promise<FirebaseSession> {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=${encodeURIComponent(config.apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requestUri: `https://${config.projectId}.firebaseapp.com`,
      postBody: `id_token=${encodeURIComponent(googleToken)}&providerId=google.com`,
      returnSecureToken: true,
    }),
    signal: timeout(),
  });
  const data = await authResponse(response, "firebase.auth.signin");
  if (!data.localId || !data.idToken || !data.refreshToken) throw new Error("Firebase Auth [stage=firebase.auth.signin] · sessão inválida");
  return {
    uid: data.localId,
    name: data.displayName || data.email || "Google",
    email: data.email,
    photoUrl: googlePhotoUrl(data.photoUrl),
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    expiresAt: Date.now() + Number(data.expiresIn) * 1000,
  };
}

export async function loadGoogleProfile(config: FirebaseConfig, session: FirebaseSession): Promise<FirebaseSession> {
  const current = await refreshGoogleSession(config, session);
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: timeout(),
    body: JSON.stringify({ idToken: current.idToken }),
  });
  if (!response.ok) throw await serviceError("Firebase Auth", response, "firebase.auth.lookup");
  const { users } = await response.json() as { users?: Array<Record<string, string>> };
  const user = users?.find(entry => entry.localId === current.uid);
  if (!user) throw new Error("Firebase Auth [stage=firebase.auth.lookup] · perfil indisponível");
  return { ...current, name: user.displayName || current.name, email: user.email || "", photoUrl: googlePhotoUrl(user.photoUrl) };
}

export async function refreshGoogleSession(config: FirebaseConfig, session: FirebaseSession): Promise<FirebaseSession> {
  if (session.idToken && session.expiresAt > Date.now() + 60_000) return session;
  const response = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(config.apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(session.refreshToken)}`,
    signal: timeout(),
  });
  const data = await authResponse(response, "firebase.auth.refresh");
  if (data.user_id !== session.uid || !data.id_token || !data.refresh_token) throw new Error("Firebase Auth [stage=firebase.auth.refresh] · sessão inválida");
  return {
    ...session,
    idToken: data.id_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + Number(data.expires_in) * 1000,
  };
}

type Field = { stringValue?: string; booleanValue?: boolean; integerValue?: string };

export async function cloudNixProfileWithSession(
  config: FirebaseConfig,
  session: FirebaseSession,
  profile?: NixProfile,
): Promise<{ profile: NixProfile | undefined; session: FirebaseSession }> {
  const current = await refreshGoogleSession(config, session);
  const url = "https://firestore.googleapis.com/v1/projects/" + config.projectId
    + "/databases/(default)/documents/nixProfiles/" + encodeURIComponent(current.uid);
  const headers = { Authorization: "Bearer " + current.idToken, "Content-Type": "application/json" };
  const fields: Record<string, Field> = { schema: { integerValue: "1" } };
  if (profile) {
    for (const [key, value] of Object.entries(nixProfileFrom(profile))) {
      fields[key] = typeof value === "number" ? { integerValue: String(value) } : { stringValue: value };
    }
  }
  const profileUrl = profile ? url + "?" + Object.keys(fields).map(key => "updateMask.fieldPaths=" + encodeURIComponent(key)).join("&") : url;
  const response = await fetch(profileUrl, profile
    ? { method: "PATCH", headers, signal: timeout(), body: JSON.stringify({ fields }) }
    : { headers, signal: timeout() });
  if (!profile && response.status === 404) return { profile: undefined, session: current };
  if (!response.ok) throw await serviceError("Firestore · perfil NIX", response, "firestore.profile");
  const data = await response.json() as { fields?: Record<string, Field> };
  if (data.fields?.schema?.integerValue !== "1") throw new Error("Firestore · perfil NIX [stage=firestore.profile] · perfil incompatível");
  return {
    profile: nixProfileFrom(Object.fromEntries(Object.entries(data.fields).map(([key, field]) => [key, field.stringValue ?? field.integerValue]))),
    session: current,
  };
}

export async function cloudNixProfile(config: FirebaseConfig, session: FirebaseSession, profile?: NixProfile): Promise<NixProfile | undefined> {
  const result = await cloudNixProfileWithSession(config, session, profile);
  return result.profile;
}

export async function cloudPreferences(config: FirebaseConfig, session: FirebaseSession, preferences?: NixPreferences): Promise<NixPreferences | undefined> {
  const current = await refreshGoogleSession(config, session);
  const url = `https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/(default)/documents/nixPreferences/${encodeURIComponent(current.uid)}`;
  const headers = { Authorization: `Bearer ${current.idToken}`, "Content-Type": "application/json" };
  const response = await fetch(url, preferences ? {
    method: "PATCH", headers, signal: timeout(),
    body: JSON.stringify({ fields: {
      schema: { integerValue: "1" },
      language: { stringValue: preferences.language },
      appearance: { stringValue: preferences.appearance },
      personality: { stringValue: preferences.personality },
      motion: { booleanValue: preferences.motion },
    } }),
  } : { headers, signal: timeout() });
  if (!preferences && response.status === 404) return undefined;
  if (!response.ok) throw await serviceError("Firestore · preferências", response, "firestore.preferences");
  if (preferences) return preferences;
  const { fields } = await response.json() as { fields?: Record<string, Field> };
  const language = fields?.language?.stringValue;
  const appearance = fields?.appearance?.stringValue;
  const personality = fields?.personality?.stringValue;
  const motion = fields?.motion?.booleanValue;
  if (fields?.schema?.integerValue !== "1"
      || !["system", "pt-BR", "en-US", "zh-CN"].includes(language ?? "")
      || !["system", "light", "dark"].includes(appearance ?? "")
      || !personality || !personalityKeys.some(id => id === personality) || typeof motion !== "boolean") {
    throw new Error("Firestore · preferências [stage=firestore.preferences] · backup incompatível");
  }
  return { schema: 1, language: language as LanguagePreference, appearance: appearance as AppearancePreference, personality: personality as NixPersonality, motion };
}
