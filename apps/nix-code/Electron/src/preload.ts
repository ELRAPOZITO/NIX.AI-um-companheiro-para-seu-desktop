import { contextBridge, ipcRenderer } from 'electron';

const material = process.argv.find(argument => argument.startsWith('--nix-material='))?.split('=')[1];
contextBridge.exposeInMainWorld('amberWindow', Object.freeze({
  material: material === 'mica' || material === 'acrylic' ? material : 'none',
  benchmark: process.argv.includes('--nix-benchmark'),
  setMode: (mode: unknown) => mode === 'amber' || mode === 'ai' ? ipcRenderer.invoke('amber:overlay', mode) : Promise.resolve(false),
  close: () => ipcRenderer.invoke('amber:close'),
}));
