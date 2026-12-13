export type ChatMode = 'amber' | 'ai';
export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type ChatProvider = 'local' | 'gemini' | 'nix-cloud';
export type ModelId = number | ChatProvider;
export type ModelStatus = {
  ready: boolean; runtime: string; model: string; localServer: boolean;
  provider: ChatProvider; geminiConfigured: boolean; nixCloudConfigured: boolean;
  models: { id: ModelId; name: string; active: boolean }[];
};
export type ChatProgress = { kind: 'loading' | 'thinking' | 'delta'; text?: string };
export type ChatResult = { kind: 'done' | 'error' | 'cancelled'; text?: string };
