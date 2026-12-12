export type ChatMode = 'amber' | 'ai';
export type ChatMessage = { role: 'user' | 'assistant'; content: string };
export type ModelStatus = {
  ready: boolean; runtime: string; model: string; localServer: boolean;
  models: { id: number; name: string; active: boolean }[];
};
export type ChatProgress = { kind: 'loading' | 'thinking' | 'delta'; text?: string };
export type ChatResult = { kind: 'done' | 'error' | 'cancelled'; text?: string };
