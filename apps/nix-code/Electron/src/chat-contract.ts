export type ChatMode = 'amber' | 'ai';
export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type ChatProvider = 'local' | 'gemini';
export type ModelId = number | 'local' | 'gemini';
export type ModelStatus = {
  ready: boolean; runtime: string; model: string; localServer: boolean;
  provider: ChatProvider; geminiConfigured: boolean;
  models: { id: ModelId; name: string; active: boolean }[];
};
export type ChatProgress = { kind: 'loading' | 'thinking' | 'delta'; text?: string };
export type ChatResult = { kind: 'done' | 'error' | 'cancelled'; text?: string };
