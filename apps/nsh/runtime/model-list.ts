import { uiMessage } from "./messages.js";
export interface OnlineModel {
  id: string;
  name: string;
}

export async function validateGeminiModel(
  baseUrl: string,
  apiKey: string,
  modelId: string,
  fetcher: typeof fetch = fetch,
): Promise<void> {
  if (!/^(?:AQ\.)?[A-Za-z0-9_-]+$/.test(apiKey)) {
    throw new Error("@looi:geminiInvalidKey");
  }
  const response = await fetcher(`${baseUrl}/models/${encodeURIComponent(modelId)}`, {
    headers: { "x-goog-api-key": apiKey },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(uiMessage("geminiValidationFailed", { status: response.status }));
  const model = await response.json() as { supportedGenerationMethods?: string[] };
  if (!model?.supportedGenerationMethods?.includes("generateContent")) {
    throw new Error("@looi:geminiModelUnavailable");
  }
}

export function chooseConnectedModelId(
  models: readonly OnlineModel[] | undefined,
  previousId: string,
  defaultId: string,
  fallbackId: string,
): string {
  if (models?.length) {
    if (models.some((model) => model.id === previousId)) return previousId;
    if (models.some((model) => model.id === defaultId)) return defaultId;
    return models[0].id;
  }
  return previousId || defaultId || fallbackId;
}

/** OpenAI subscription returns `models`; OpenAI-compatible APIs return `data`. */
export async function fetchOnlineModels(
  baseUrl: string,
  headers: Record<string, string>,
  options: {
    knownChatIds?: ReadonlySet<string>;
    gemini?: boolean;
    anthropic?: boolean;
    signal?: AbortSignal;
    fetcher?: typeof fetch;
  } = {},
): Promise<OnlineModel[]> {
  const { knownChatIds, gemini, anthropic, signal, fetcher = fetch } = options;
  const response = await fetcher(`${baseUrl.replace(/\/+$/, "")}/models`, {
    headers,
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
      : AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(uiMessage("loadModelsFailed", { status: response.status }));
  const payload: unknown = await response.json();
  const body = payload && typeof payload === "object"
    ? payload as Record<string, unknown>
    : {};
  const subscriptionModels = !gemini && Array.isArray(body.models);
  const entries: unknown = gemini || subscriptionModels ? body.models : body.data;
  if (!Array.isArray(entries)) throw new Error("@looi:runtimeUnsupportedModelListFormat");
  const models = new Map<string, OnlineModel>();
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    if (subscriptionModels && item.visibility !== "list") continue;
    if (gemini && (!Array.isArray(item.supportedGenerationMethods) || !item.supportedGenerationMethods.includes("generateContent"))) continue;
    const id = gemini && typeof item.name === "string" ? item.name.replace(/^models\//, "") : subscriptionModels ? item.slug : item.id;
    if (typeof id !== "string" || !id.trim()) continue;
    if (knownChatIds && !knownChatIds.has(id)) continue;
    const name = gemini ? item.displayName : subscriptionModels || anthropic ? item.display_name : item.name;
    models.set(id, {
      id,
      name: typeof name === "string" && name.trim() ? name : id,
    });
  }
  return [...models.values()];
}
