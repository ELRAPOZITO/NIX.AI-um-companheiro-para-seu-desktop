import { contextBridge, ipcRenderer } from 'electron';
import type { ChatProgress } from './chat-contract.js';

const material = process.argv.find(argument => argument.startsWith('--nix-material='))?.split('=')[1];
contextBridge.exposeInMainWorld('amberWindow', Object.freeze({
  material: material === 'mica' || material === 'acrylic' ? material : 'none',
  benchmark: process.argv.includes('--nix-benchmark'),
  setMode: (mode: unknown) => mode === 'amber' || mode === 'ai' ? ipcRenderer.invoke('amber:overlay', mode) : Promise.resolve(false),
  close: () => ipcRenderer.invoke('amber:close'),
  chatStatus: () => ipcRenderer.invoke('amber:chat-status'),
  chooseChatFile: (kind: unknown) => ipcRenderer.invoke('amber:chat-choose', kind),
  selectChatModel: (id: unknown) => ipcRenderer.invoke('amber:chat-select', id),
  configureGemini: (key: unknown) => ipcRenderer.invoke('amber:chat-gemini-key', key),
  configureNixCloud: (code: unknown) => ipcRenderer.invoke('amber:chat-nix-cloud', code),
  chatSend: (mode: unknown, provider: unknown, messages: unknown) => ipcRenderer.invoke('amber:chat-send', mode, provider, messages),
  chatCancel: () => ipcRenderer.invoke('amber:chat-cancel'),
  onChatProgress: (notify: (event: ChatProgress) => void) =>
    ipcRenderer.on('amber:chat-progress', (_event, progress: ChatProgress) => notify(progress)),
}));
