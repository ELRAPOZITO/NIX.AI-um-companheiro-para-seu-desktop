import type { LanguagePreference } from "../i18n";
import { nixPersonalities, type NixPersonality } from "../nix-interactions";
import type { AppearancePreference } from "../store";
import { nixProfileFrom, type NixProfile } from "../nix-profile.js";

export interface FirebaseConfig {
  projectId: string;
  apiKey: string;
  webClientId: string;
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

async function authResponse(response: Response) {
  if (!response.ok) throw await serviceError("Firebase Auth", response);
  return await response.json() as Record<string, string>;
}

async function serviceError(service: string, response: Response): Promise<Error> {
  const body = await response.json().catch(() => undefined) as { error?: { status?: string; message?: string } } | undefined;
  const code = /^(?:[A-Z][A-Z0-9_]+)(?=$|\s|:)/.exec(body?.error?.status ?? body?.error?.message ?? "")?.[0];
  return new Error(`${service} · HTTP ${response.status}${code ? ` · ${code}` : ""}`);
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
  const data = await authResponse(response);
  if (!data.localId || !data.idToken || !data.refreshToken) throw new Error("Firebase Auth · sessão inválida");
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
  if (!response.ok) throw await serviceError("Firebase Auth", response);
  const { users } = await response.json() as { users?: Array<Record<string, string>> };
  const user = users?.find(entry => entry.localId === current.uid);
  if (!user) throw new Error("Firebase Auth · perfil indisponível");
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
  const data = await authResponse(response);
  if (data.user_id !== session.uid || !data.id_token || !data.refresh_token) throw new Error("Firebase Auth · sessão inválida");
  return {
    ...session,
    idToken: data.id_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + Number(data.expires_in) * 1000,
  };
}

type Field = { stringValue?: string; booleanValue?: boolean; integerValue?: string };

export async function cloudNixProfile(config: FirebaseConfig, session: FirebaseSession, profile?: NixProfile): Promise<NixProfile | undefined> {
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
  if (!profile && response.status === 404) return undefined;
  if (!response.ok) throw await serviceError("Firestore · perfil NIX", response);
  const data = await response.json() as { fields?: Record<string, Field> };
  if (data.fields?.schema?.integerValue !== "1") throw new Error("Firestore · perfil incompatível");
  return nixProfileFrom(Object.fromEntries(Object.entries(data.fields).map(([key, field]) => [key, field.stringValue ?? field.integerValue])));
}

export async function cloudPreferences(config: FirebaseConfig, session: FirebaseSession, preferences?: NixPreferences): Promise<NixPreferences | undefined> {
  const url = `https://firestore.googleapis.com/v1/projects/${config.projectId}/databases/(default)/documents/nixPreferences/${encodeURIComponent(session.uid)}`;
  const headers = { Authorization: `Bearer ${session.idToken}`, "Content-Type": "application/json" };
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
  if (!response.ok) throw await serviceError("Firestore", response);
  if (preferences) return preferences;
  const { fields } = await response.json() as { fields?: Record<string, Field> };
  const language = fields?.language?.stringValue;
  const appearance = fields?.appearance?.stringValue;
  const personality = fields?.personality?.stringValue;
  const motion = fields?.motion?.booleanValue;
  if (fields?.schema?.integerValue !== "1"
      || !["system", "pt-BR", "en-US", "zh-CN"].includes(language ?? "")
      || !["system", "light", "dark"].includes(appearance ?? "")
      || !personality || !Object.hasOwn(nixPersonalities, personality) || typeof motion !== "boolean") {
    throw new Error("Firestore · backup incompatível");
  }
  return { schema: 1, language: language as LanguagePreference, appearance: appearance as AppearancePreference, personality: personality as NixPersonality, motion };
}
