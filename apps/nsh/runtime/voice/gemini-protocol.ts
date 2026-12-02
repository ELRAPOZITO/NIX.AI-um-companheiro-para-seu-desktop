import { Buffer } from "node:buffer";
import type { NormalizedRealtimeEvent, RealtimeProtocolAdapter } from "./protocol.js";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function string(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function createGeminiLiveProtocol(modelId?: string): RealtimeProtocolAdapter {
  const model = modelId?.trim().replace(/^models\//, "") || "gemini-3.8-live";
  let turn = 0;
  let started = false;
  let userText = "";
  let assistantText = "";
  const toolNames = new Map<string, string>();
  const textInput = (text: string) => ({ realtimeInput: { text } });

  return {
    providerId: "google",
    model,
    inputSampleRate: 16000,
    outputSampleRate: 24000,
    connectTarget: (key) => ({
      url: "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=" + encodeURIComponent(key),
      headers: {},
    }),
    createHandshakeMessages(tools, options) {
      turn = 0;
      started = false;
      userText = "";
      assistantText = "";
      toolNames.clear();
      return [{
        setup: {
          model: `models/${model}`,
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: options?.voiceId || "Aoede" } } },
          },
          systemInstruction: { parts: [{ text: options?.instructions || "Você é Nix. Fale em português do Brasil." }] },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          ...(tools.length && options?.purpose !== "preview" ? {
            tools: [{ functionDeclarations: tools.map(({ name, description, parameters }) => ({
              name, description, parametersJsonSchema: parameters,
            })) }],
          } : {}),
        },
      }];
    },
    encodeInstructionsUpdate: () => null,
    encodeProactiveSpeech: ({ spokenText }) => [textInput(`Fale ao usuário: ${spokenText}`)],
    encodePreviewSpeech: (text) => [textInput(`Leia o texto a seguir em voz alta: ${text}`)],
    encodeAudioAppend: (pcm) => ({
      realtimeInput: { audio: { mimeType: "audio/pcm;rate=16000", data: Buffer.from(pcm).toString("base64") } },
    }),
    encodeMute: (muted) => muted ? { realtimeInput: { audioStreamEnd: true } } : null,
    encodeToolReply(id, output) {
      const name = toolNames.get(id);
      if (!name) return [];
      toolNames.delete(id);
      let result = output;
      if (typeof output === "string") {
        try { result = JSON.parse(output); } catch { /* Remote tool may return plain text. */ }
      }
      return [{ toolResponse: { functionResponses: [{ id, name, response: { result } }] } }];
    },
    encodeInterrupt: () => [],
    encodeSessionClose: () => null,
    // The transport processes all events that share a Gemini WebSocket message.
    parseServerEvent: () => ({ kind: "ignored", rawType: "gemini" }),
    parseServerEvents(raw) {
      const message = raw instanceof Uint8Array
        ? record(JSON.parse(Buffer.from(raw).toString("utf8")))
        : raw;
      if (message.setupComplete) return [{ kind: "session_ready" }];
      if (message.error) {
        const error = record(message.error);
        return [{ kind: "error", message: string(error.message) || "Gemini Live recusou a solicitação.", code: String(error.status ?? error.code ?? "gemini_live") }];
      }
      const events: NormalizedRealtimeEvent[] = [];
      const content = record(message.serverContent);
      const responseId = `gemini-${turn}`;
      const input = string(record(content.inputTranscription).text);
      if (input) {
        if (!userText) events.push({ kind: "user_speech_started" });
        userText += input;
        events.push({ kind: "user_transcription_update", text: userText, itemId: responseId });
      }
      const finishInput = () => {
        if (!userText) return;
        events.push({ kind: "user_speech_stopped", transcript: userText, transcriptionFinal: true, itemId: responseId });
        userText = "";
      };
      const beginResponse = () => {
        if (started) return;
        finishInput();
        started = true;
        events.push({ kind: "response_started", responseId });
      };
      const functionCalls = record(message.toolCall).functionCalls;
      if (Array.isArray(functionCalls)) {
        const calls = functionCalls.flatMap((value) => {
          const call = record(value);
          const name = string(call.name);
          const callId = string(call.id);
          if (!name || !callId) return [];
          toolNames.set(callId, name);
          return [{ callId, name, argumentsJson: JSON.stringify(record(call.args)) }];
        });
        if (calls.length) {
          beginResponse();
          events.push({ kind: "tool_calls", responseId, calls });
        }
      }
      if (!content.interrupted) {
        const parts = record(content.modelTurn).parts;
        if (Array.isArray(parts)) {
          for (const part of parts) {
            const audio = record(record(part).inlineData);
            const data = string(audio.data);
            if (!data || !string(audio.mimeType).startsWith("audio/pcm")) continue;
            beginResponse();
            events.push({ kind: "audio_delta", responseId, pcmBase64: data });
          }
        }
        const output = string(record(content.outputTranscription).text);
        if (output) {
          beginResponse();
          assistantText += output;
          events.push({ kind: "text_delta", responseId, delta: output });
        }
      }
      if (content.turnComplete || content.interrupted) {
        finishInput();
        if (content.interrupted) {
          events.push({ kind: "audio_stop", responseId, reason: "interrupted" });
          events.push({ kind: "response_cancelled", responseId, reason: "interrupted" });
        } else if (started) {
          if (assistantText) events.push({ kind: "text_done", responseId, text: assistantText });
          events.push({ kind: "audio_done", responseId }, { kind: "response_done", responseId });
        }
        started = false;
        assistantText = "";
        turn++;
      }
      return events;
    },
  };
}
