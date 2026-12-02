import test from "node:test";
import assert from "node:assert/strict";
import { chooseConnectedModelId, fetchOnlineModels, validateGeminiModel } from "../runtime/model-list.js";
import { acknowledgementLanguage } from "../../../packages/looi-runtime/src/agent/conversation-language.js";

test("reads the signed-in ChatGPT account catalog using visible slugs", async () => {
  const models = await fetchOnlineModels(
    "https://api.openai.com/v1/",
    { Authorization: "Bearer account-token" },
    { fetcher: async (url, options) => {
      assert.equal(url, "https://api.openai.com/v1/models");
      assert.deepEqual(options?.headers, { Authorization: "Bearer account-token" });
      return Response.json({ models: [
        { slug: "gpt-live", display_name: "GPT Live", visibility: "list" },
        { slug: "hidden", display_name: "Hidden", visibility: "hide" },
      ] });
    } },
  );
  assert.deepEqual(models, [{ id: "gpt-live", name: "GPT Live" }]);
});

test("reads an OpenAI-compatible API key catalog", async () => {
  const models = await fetchOnlineModels(
    "https://api.kimi.com/coding/v1",
    { Authorization: "Bearer key" },
    { knownChatIds: new Set(["k3.1-pro"]), fetcher: async (url) => {
      assert.equal(url, "https://api.kimi.com/coding/v1/models");
      return Response.json({ data: [
        { id: "k3.1-pro" }, { id: "image-model" }, { id: "k3.1-pro" },
      ] });
    } },
  );
  assert.deepEqual(models, [{ id: "k3.1-pro", name: "k3.1-pro" }]);
});

test("picks a model actually listed for the connected subscription", () => {
  const accountModels = [{ id: "gpt-6.1-sol", name: "GPT 6.1 Sol" }];
  assert.equal(
    chooseConnectedModelId(accountModels, "", "gpt-5.4", "gpt-5.4"),
    "gpt-6.1-sol",
  );
});

test("validates Gemini access before saving and lists chat models only", async () => {
  const base = "https://generativelanguage.googleapis.com/v1beta";
  const chat = { name: "models/gemini-flash-latest", displayName: "Gemini Flash", supportedGenerationMethods: ["generateContent"] };
  for (const key of ["fixture-key", "AQ.fixture-key"]) {
    await validateGeminiModel(base, key, "gemini-flash-latest", async (url, options) => {
      assert.equal(url, `${base}/models/gemini-flash-latest`);
      assert.deepEqual(options?.headers, { "x-goog-api-key": key });
      return Response.json(chat);
    });
  }
  await assert.rejects(
    validateGeminiModel(base, "AQ.", "gemini-flash-latest", async () => assert.fail("Unexpected fetch")),
    /geminiInvalidKey/,
  );
  await assert.rejects(
    validateGeminiModel(base, "rejected", "gemini-flash-latest", async () => new Response(null, { status: 403 })),
    /geminiValidationFailed.*403/,
  );
  assert.deepEqual(await fetchOnlineModels(base, {}, {
    gemini: true,
    fetcher: async () => Response.json({
      models: [chat, { name: "models/gemini-embedding", supportedGenerationMethods: ["embedContent"] }],
    }),
  }), [{ id: "gemini-flash-latest", name: "Gemini Flash" }]);
});

test("keeps the previous conversation language after a short acknowledgement", () => {
  assert.equal(acknowledgementLanguage("ok", "Tudo certo.", "en-US"), "pt-BR");
  assert.equal(acknowledgementLanguage("beleza", "Hello, how are you?", "pt-BR"), "en-US");
});
