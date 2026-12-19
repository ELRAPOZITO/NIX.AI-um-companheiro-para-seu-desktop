import type { ChatMessage, ChatProgress, ChatProvider, ChatResult, DownloadProgress, HardwareReport, ModelId, ModelRecommendation, ModelStatus } from './chat-contract.js';
import { classifyMicroReaction, MICRO_REACTION_META } from './amber-micro-ai.mjs';
import type { MicroReactionId, MicroReactionInput } from './amber-micro-ai.mjs';

type NixMode = 'amber' | 'ai';
type Page = 'home' | 'settings';
type Section = 'general' | 'appearance';

declare const amberWindow: {
  readonly material: 'none' | 'mica' | 'acrylic';
  readonly benchmark: boolean;
  setMode(mode: NixMode): Promise<boolean>;
  close(): Promise<boolean>;
  chatStatus(): Promise<ModelStatus>;
  chooseChatFile(kind: 'runtime' | 'model'): Promise<ModelStatus>;
  selectChatModel(id: ModelId): Promise<ModelStatus>;
  configureGemini(key: string | null): Promise<ModelStatus>;
  configureNixCloud(code: string | null): Promise<ModelStatus>;
  chatSend(mode: NixMode, provider: ChatProvider, messages: ChatMessage[]): Promise<ChatResult>;
  chatCancel(): Promise<void>;
  onChatProgress(notify: (event: ChatProgress) => void): void;
  hardwareReport(refresh?: boolean): Promise<HardwareReport | null>;
  downloadRecommended(assetName: string): Promise<ModelStatus>;
  cancelDownload(): Promise<void>;
  deleteDownloadedModel(assetName: string): Promise<ModelStatus>;
  openNixCode(): Promise<boolean>;
  onDownloadProgress(notify: (event: DownloadProgress) => void): void;
};

function element<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error('Elemento ausente: ' + id);
  return node as T;
}

const root = document.documentElement;
const surface = element('body');
const sidebar = element('sidebar');
const draft = element<HTMLTextAreaElement>('draft');
const reading = element('reading');
const chatScroll = element('chat-scroll');
const transcript = element('transcript');
const chatNotice = element('chat-notice');
const sendButton = element<HTMLButtonElement>('chat-send');
const modelMenu = element('model-menu');
const modelButton = element<HTMLButtonElement>('chat-model');
const modelLabel = element('chat-model-label');
const modelList = element('model-list');
const modelStatus = element('model-status');
const geminiDialog = element<HTMLDialogElement>('gemini-dialog');
const geminiForm = element<HTMLFormElement>('gemini-form');
const geminiKey = element<HTMLInputElement>('gemini-key');
const geminiError = element('gemini-error');
const geminiSave = element<HTMLButtonElement>('gemini-save');
const geminiRemove = element<HTMLButtonElement>('gemini-remove');
const modeButton = element<HTMLButtonElement>('mode');
const chatField = element<HTMLInputElement>('chat-search');
const settingsField = element<HTMLInputElement>('settings-search');
const toolsOption = element<HTMLInputElement>('tools-option');
const motionOption = element<HTMLInputElement>('motion-option');
const microAiOption = element<HTMLInputElement>('micro-ai-option');
const faceStatus = element('face-status');
const hardwareSummary = element('hardware-summary');
const distributionSummary = element('distribution-summary');
const hardwareModels = element('hardware-models');
const downloadBar = element('download-bar');
const downloadStatus = element('download-status');
const recommendedShortcutLabel = element('recommended-shortcut-label');
const glow = element<HTMLInputElement>('glow');
const faceSize = element<HTMLInputElement>('face-size');
const mobile = matchMedia('(max-width: 659px)');
const systemReduce = matchMedia('(prefers-reduced-motion: reduce)');
const drafts: Record<NixMode, string> = { amber: '', ai: '' };
type ChatEntry = ChatMessage & { provider: ChatProvider; cloudSession?: number };
type PendingReply = { mode: NixMode; question: string; text: string; status: string };
type ReplyView = {
  call: PendingReply; question: HTMLElement; answer: HTMLElement;
  body: HTMLParagraphElement; dots: HTMLElement; text: string;
};
const messages: Record<NixMode, ChatEntry[]> = { amber: [], ai: [] };
const notices: Record<NixMode, string> = { amber: '', ai: '' };
let chatProvider: ChatProvider = 'local';
let geminiConfigured = false;
let nixCloudConfigured = false;
let activatingNixCloud = false;
let cloudSession = 0;
let replying: PendingReply | undefined;
let renderedEntries: ChatEntry[] | undefined;
let renderedCount = 0;
let replyView: ReplyView | undefined;
let scheduledChatFrame = 0;
const backPages: Page[] = [];
const forwardPages: Page[] = [];
const tabs = [...document.querySelectorAll<HTMLButtonElement>('[data-tab]')];
const settingsLinks = [...document.querySelectorAll<HTMLButtonElement>('[data-section].nav-button')];
let page: Page = 'home';
let section: Section = 'general';
let mode: NixMode = 'amber';
let sidebarOpen = true;
let overlayOpen = false;
let activeTab = 0;
let faceMix = 0;
let faceFrame = 0;
let faceReady = false;
let reactionResetTimer = 0;
let typingReactionTimer = 0;
let lastTypingReactionId = '';
let lastHardwareReport: HardwareReport | null = null;
let downloadingModel = false;
const activeMenus = new Map<HTMLElement, HTMLElement>();
const benchmark = amberWindow.benchmark;
root.dataset.material = amberWindow.material;

const postFace = (data: object) => document.dispatchEvent(new MessageEvent('message', { data }));
const faceShown = () => page === 'home' && !document.hidden;
const lessMotion = () => motionOption.checked || systemReduce.matches;

function facePreferences() {
  if (!faceReady) return;
  postFace({
    visible: faceShown(), aiPalette: faceMix,
    prefs: {
      glow: glow.valueAsNumber, size: faceSize.valueAsNumber, speed: 100, expression: 85,
      sleep: 5, kawaii: true, reduced: lessMotion(), normalStart: '#FFF8DB', normalEnd: '#FFF0B1',
      onlineStart: '#E0F6FF', onlineEnd: '#97D3FF', executionStart: '#E0FFE8', executionEnd: '#8DE8A7',
    },
  });
}

function defaultFaceCaption() {
  return mode === 'amber' ? 'Pronta para criar.' : 'Pronto para criar.';
}

function playFaceReaction(id: MicroReactionId, duration: number, intensity: number, caption: string) {
  postFace({ faceReaction: { id, duration, intensity } });
  faceStatus.textContent = caption;
  clearTimeout(reactionResetTimer);
  reactionResetTimer = window.setTimeout(() => {
    reactionResetTimer = 0;
    if (!replying) faceStatus.textContent = defaultFaceCaption();
  }, Math.round(duration * 1000));
}

function triggerMicroReaction(input: MicroReactionInput, force = false) {
  if (!force && !microAiOption.checked) return null;
  const normalized: MicroReactionInput = typeof input === 'string'
    ? { text: input, mode }
    : { ...input, mode };
  const result = classifyMicroReaction(normalized);
  if (!result) return null;
  playFaceReaction(result.id, result.duration, result.intensity, result.caption);
  return result;
}

document.addEventListener('nix-face-ready', () => { faceReady = true; facePreferences(); }, { once: true });
document.addEventListener('visibilitychange', () => postFace({ visible: faceShown() }));
draft.addEventListener('input', () => {
  postFace({ interaction: true });
  updateSend();
  clearTimeout(typingReactionTimer);
  const text = draft.value.trim();
  if (!text) {
    lastTypingReactionId = '';
    if (!replying) {
      postFace({ faceReaction: null });
      faceStatus.textContent = defaultFaceCaption();
    }
    return;
  }
  if (!microAiOption.checked || replying) return;
  typingReactionTimer = window.setTimeout(() => {
    const predicted = classifyMicroReaction({ text, mode });
    if (predicted && predicted.id !== lastTypingReactionId) {
      lastTypingReactionId = predicted.id;
      playFaceReaction(predicted.id, predicted.duration, predicted.intensity, predicted.caption);
    }
  }, 260);
});

function setMode(next: NixMode) {
  if (mode === next) return;
  drafts[mode] = draft.value;
  mode = next;
  lastTypingReactionId = '';
  postFace({ faceExpression: 'neutral', faceReaction: null });
  if (!replying) faceStatus.textContent = defaultFaceCaption();
  root.dataset.mode = mode;
  const suffix = mode === 'ai' ? 'Nix' : 'Amber';
  element('mode-label').textContent = suffix;
  modeButton.setAttribute('aria-label', 'Nix & Amber · Alternar modo · ' + (mode === 'ai' ? 'Nix' : 'Amber'));
  document.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.pick === mode));
  });
  draft.value = drafts[mode];
  renderChat(true);
  updateChatFace();
  void amberWindow.setMode(mode);
  cancelAnimationFrame(faceFrame);
  const target = mode === 'ai' ? 1 : 0;
  const initial = faceMix;
  const start = performance.now();
  const animate = !lessMotion();
  const tick = (now: number) => {
    const elapsed = animate ? Math.max(0, Math.min(1, (now - start) / 360)) : 1;
    const mix = elapsed * elapsed * (3 - 2 * elapsed);
    faceMix = initial + (target - initial) * mix;
    postFace({ aiPalette: faceMix });
    if (elapsed < 1) faceFrame = requestAnimationFrame(tick);
  };
  faceFrame = requestAnimationFrame(tick);
  if (mobile.matches) { overlayOpen = false; updateSidebar(); }
  draft.focus();
}

function updateSidebar(animate = false) {
  const visible = mobile.matches ? overlayOpen : sidebarOpen;
  surface.dataset.sidebar = sidebarOpen ? 'open' : 'closed';
  surface.dataset.overlay = overlayOpen ? 'open' : 'closed';
  sidebar.inert = !visible;
  element('side-toggle').setAttribute('aria-expanded', String(visible));
  if (visible && animate) play(sidebar, 'panel-in');
}

function toggleSidebar() {
  if (mobile.matches) overlayOpen = !overlayOpen;
  else sidebarOpen = !sidebarOpen;
  updateSidebar(true);
}

function play(node: HTMLElement, effect: string) {
  node.classList.add(effect);
  for (const animation of node.getAnimations()) {
    if (animation instanceof CSSAnimation && animation.animationName === effect) {
      animation.currentTime = 0;
      animation.play();
    }
  }
}

mobile.addEventListener('change', () => {
  overlayOpen = false;
  updateSidebar();
  dismissMenus(false);
});

function setPage(next: Page, addHistory = true) {
  if (page === next) return;
  if (addHistory) { backPages.push(page); forwardPages.length = 0; }
  page = next;
  element<HTMLButtonElement>('back').disabled = backPages.length === 0;
  element<HTMLButtonElement>('forward').disabled = forwardPages.length === 0;
  const home = element('home-page');
  const settings = element('settings-page');
  home.hidden = page !== 'home';
  settings.hidden = page !== 'settings';
  document.querySelectorAll<HTMLElement>('[data-navigation]').forEach(node => {
    node.hidden = node.dataset.navigation !== page;
  });
  if (mobile.matches) { overlayOpen = false; updateSidebar(); }
  play(page === 'home' ? home : settings, 'page-in');
  postFace({ visible: faceShown() });
  if (page === 'settings' && !mobile.matches && sidebarOpen) settingsField.focus();
  else if (page === 'home') draft.focus();
}

function navigatePage(from: Page[], to: Page[]) {
  const next = from.pop();
  if (next) { to.push(page); setPage(next, false); }
}

function selectSection(next: Section) {
  section = next;
  for (const link of settingsLinks) link.classList.toggle('selected', link.dataset.section === section);
  document.querySelectorAll<HTMLElement>('[data-section-view]').forEach(node => {
    node.hidden = node.dataset.sectionView !== section;
  });
  if (mobile.matches) { overlayOpen = false; updateSidebar(); }
}

function chooseTab(next: number) {
  activeTab = next;
  for (const [index, tab] of tabs.entries()) {
    tab.setAttribute('aria-selected', String(index === activeTab));
    tab.tabIndex = index === activeTab ? 0 : -1;
  }
  const body = element('tool-body');
  const title = document.createElement('strong');
  title.textContent = ['PROJETO', 'ETAPAS', 'ALTERAÇÕES', 'TERMINAL'][activeTab];
  const text = document.createElement('div');
  text.textContent = benchmark && activeTab === 0 ? 'leia-me.md'
    : ['Nenhum projeto aberto.', 'Nenhuma etapa em execução.', 'Nenhuma alteração.', 'Terminal disponível após a integração.'][activeTab];
  body.replaceChildren(title, text);
}

function setTools(visible: boolean) {
  toolsOption.checked = visible;
  element('tools').hidden = !visible;
  element('home-page').classList.toggle('has-tools', visible);
}

function focusSearch() {
  if (mobile.matches) overlayOpen = true;
  else sidebarOpen = true;
  updateSidebar(true);
  if (page === 'settings') settingsField.focus();
  else { element('chat-search-wrap').hidden = false; chatField.focus(); }
}

function newChat() {
  if (replying?.mode === mode) return;
  messages[mode] = [];
  notices[mode] = '';
  draft.value = '';
  setPage('home');
  renderChat(true);
  draft.focus();
}

function updateSend() {
  const active = replying?.mode === mode;
  sendButton.disabled = active ? false : Boolean(replying) || !draft.value.trim();
  sendButton.setAttribute('aria-label', active ? 'Interromper resposta' : 'Enviar mensagem');
  sendButton.querySelector<HTMLElement>('.icon')!.dataset.icon = active ? 'stop' : 'send';
  modelButton.disabled = Boolean(replying);
}

function updateChatFace() {
  if (replying?.mode === mode && !replying.text) {
    postFace({ faceExpression: 'thinking' });
  } else if (!reactionResetTimer) {
    postFace({ faceExpression: 'neutral' });
  }
}

function renderHardwareReport(report: HardwareReport) {
  lastHardwareReport = report;
  const hw = report.hardware;
  const gib = 1024 ** 3;
  const ramGb = hw.totalRamBytes > 0 ? (hw.totalRamBytes / gib).toFixed(1) : '?';
  const gpuText = hw.primaryGpu
    ? hw.primaryGpu.name + (hw.primaryGpu.vramBytes > 0 ? ` (${(hw.primaryGpu.vramBytes / gib).toFixed(1)} GB VRAM)` : '')
    : 'Sem GPU dedicada';
  const engineLabel = hw.recommendedBackend === 'vulkan' ? 'Vulkan GPU' : 'CPU';
  hardwareSummary.textContent = `${hw.cpuName} · ${gpuText} · ${ramGb} GB RAM · Motor ideal: ${engineLabel}`;

  const dist = report.distribution;
  const downloadedSet = new Set((dist?.downloadedModels ?? []).map(m => m.name.toLowerCase()));
  if (dist) {
    const usedGb = (dist.totalModelsBytes / 1e9).toFixed(2);
    const runtimeNote = dist.bundledVulkanRuntimePath || dist.bundledCpuRuntimePath
      ? ' · Runtime llama.cpp embutido'
      : '';
    distributionSummary.textContent = `${dist.updateChannelLabel}${runtimeNote} · Modelos baixados: ${dist.downloadedModels.length} (${usedGb} GB)`;
    element('about-detail').textContent = dist.isPackagedMsix
      ? 'Nix & Amber — Microsoft Store Edition (MSIX x64). IA local-first, Micro-IA facial embutida e atualizações gerenciadas pela Microsoft Store. Licença GPL-3.0.'
      : 'Nix & Amber — Edição Standalone Windows x64. IA local-first, Micro-IA facial embutida, duas personalidades e Organic Face. Licença GPL-3.0.';
    element('pick-runtime').hidden = dist.isPackagedMsix && Boolean(dist.bundledVulkanRuntimePath || dist.bundledCpuRuntimePath);
  }

  const rec = report.models.find(m => m.recommended);
  if (rec) {
    recommendedShortcutLabel.textContent = `★ ${rec.label} (${engineLabel})…`;
  }

  const rows = report.models.map((item: ModelRecommendation) => {
    const row = document.createElement('div');
    row.className = 'hw-model-row';
    row.setAttribute('role', 'listitem');
    row.dataset.recommended = String(item.recommended);

    const info = document.createElement('div');
    info.className = 'hw-model-info';
    const title = document.createElement('div');
    title.className = 'hw-model-title';
    const name = document.createElement('span');
    name.textContent = `${item.label} · ${(item.sizeBytes / 1e9).toFixed(2)} GB`;
    const badge = document.createElement('span');
    badge.className = 'hw-badge';
    badge.dataset.tier = item.tier;
    badge.dataset.fit = item.fit;
    const isDownloaded = downloadedSet.has(item.name.toLowerCase());
    badge.textContent = isDownloaded ? '✓ Baixado'
      : item.recommended ? '★ Recomendado'
      : item.tier === 'fast' ? '⚡ Rápido'
      : item.tier === 'max' ? '🧠 Máxima'
      : item.fit === 'too_heavy' ? '⚠ Pesado p/ PC'
      : item.fit === 'no_disk' ? '⚠ Sem espaço'
      : 'Compatível';
    title.append(name, badge);

    const detail = document.createElement('small');
    detail.textContent = item.reason;
    info.append(title, detail);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'surface-button compact-btn';
    btn.dataset.downloadModel = item.name;
    btn.dataset.modelFit = item.fit;
    btn.dataset.modelGb = (item.sizeBytes / 1e9).toFixed(2);
    btn.disabled = downloadingModel || (!isDownloaded && !item.enoughDisk);
    btn.textContent = isDownloaded ? 'Ativar' : !item.enoughDisk ? 'Sem espaço' : 'Baixar e ativar';

    if (isDownloaded) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'surface-button compact-btn';
      del.dataset.deleteModel = item.name;
      del.disabled = downloadingModel;
      del.textContent = 'Remover';
      row.append(info, btn, del);
    } else {
      row.append(info, btn);
    }
    return row;
  });
  hardwareModels.replaceChildren(...rows);
}

async function removeDownloadedModel(assetName: string) {
  if (downloadingModel) return;
  try {
    const status = await amberWindow.deleteDownloadedModel(assetName);
    showModel(status);
    downloadBar.hidden = false;
    downloadStatus.textContent = `${assetName} removido do armazenamento local.`;
    await loadHardware(true);
  } catch (err) {
    downloadBar.hidden = false;
    downloadStatus.textContent = err instanceof Error ? err.message : 'Não foi possível remover o modelo.';
  }
}

async function loadHardware(refresh = false) {
  try {
    const report = await amberWindow.hardwareReport(refresh);
    if (report) renderHardwareReport(report);
  } catch {
    hardwareSummary.textContent = 'Não foi possível ler o hardware automaticamente.';
  }
}

async function startRecommendedDownload(assetName: string, fit: string, sizeGb: number) {
  if (downloadingModel) return;
  if (fit === 'too_heavy' || fit === 'no_disk') {
    triggerMicroReaction({ modelFit: fit, fileSizeGb: sizeGb });
  }
  downloadingModel = true;
  downloadBar.hidden = false;
  downloadStatus.textContent = `Preparando download verificado de ${assetName}…`;
  if (lastHardwareReport) renderHardwareReport(lastHardwareReport);
  try {
    const status = await amberWindow.downloadRecommended(assetName);
    showModel(status);
    downloadStatus.textContent = `${assetName} baixado, verificado (SHA-256) e ativado!`;
    triggerMicroReaction({ signal: 'success' });
    await loadHardware(true);
  } catch (err) {
    downloadStatus.textContent = err instanceof Error ? err.message : 'Download não concluído.';
    triggerMicroReaction({ signal: 'error' });
  } finally {
    downloadingModel = false;
    if (lastHardwareReport) renderHardwareReport(lastHardwareReport);
  }
}

amberWindow.onDownloadProgress(progress => {
  downloadBar.hidden = false;
  downloadStatus.textContent = progress.text;
});

function modelName(filename: string) {
  const name = filename.replace(/\.gguf$/i, '');
  if (/^qwen2\.5-coder-7b-instruct-q4_k_m$/i.test(name)) return 'Qwen2.5‑Coder 7B';
  return name;
}

function showModelNotice(text: string) {
  modelStatus.textContent = text;
  modelStatus.hidden = !text;
}

function showModel(status: ModelStatus) {
  chatProvider = status.provider;
  geminiConfigured = status.geminiConfigured;
  nixCloudConfigured = status.nixCloudConfigured;
  const name = modelName(status.model);
  modelLabel.textContent = name || 'Inteligência';
  modelButton.title = status.model;
  modelButton.toggleAttribute('data-configured', Boolean(name));
  modelButton.setAttribute('aria-label', name ? 'Selecionar inteligência. Modelo ativo: ' + name : 'Selecionar inteligência');
  showModelNotice(status.provider === 'nix-cloud' ? 'As mensagens passam pelo servidor do NIX e são processadas pelo Google.'
    : status.provider === 'gemini' ? 'As mensagens do Gemini são processadas pelo Google.'
    : status.localServer ? 'Servidor local configurado.'
    : !status.runtime ? 'Configure o llama.cpp para usar um modelo local.' : '');
  element('model-files').hidden = status.localServer;
  element('manage-gemini').hidden = !geminiConfigured;
  element('manage-nix-cloud').hidden = !nixCloudConfigured;
  element('runtime-label').textContent = status.runtime ? 'Trocar runtime llama.cpp…' : 'Configurar llama.cpp…';
  modelList.hidden = !status.models.length;
  const options = status.models.map(model => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'menu-row';
    option.dataset.modelId = String(model.id);
    option.title = model.name;
    option.setAttribute('aria-pressed', String(model.active));
    const label = document.createElement('span');
    label.className = 'model-name';
    label.textContent = modelName(model.name);
    if (model.id === 'gemini' || model.id === 'nix-cloud') {
      const source = document.createElement('small');
      source.className = 'model-source';
      source.textContent = model.id === 'nix-cloud' ? 'Convite NIX' : 'Chave própria';
      label.append(source);
    }
    const check = document.createElement('span');
    check.className = 'icon model-selected';
    check.dataset.icon = 'check';
    check.setAttribute('aria-hidden', 'true');
    option.append(label, check);
    return option;
  });
  const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.modelId : undefined;
  modelList.replaceChildren(...options);
  if (focused) options.find(option => option.dataset.modelId === focused)?.focus({ preventScroll: true });
  if (modelMenu.matches(':popover-open')) positionMenu(modelMenu, modelButton);
}

async function updateModel(request: Promise<ModelStatus>, closeMenu = false) {
  try {
    showModel(await request);
    if (closeMenu) dismiss(modelMenu, true);
  }
  catch {
    showModelNotice('Não foi possível atualizar o modelo. Tente novamente.');
    if (modelMenu.matches(':popover-open')) positionMenu(modelMenu, modelButton);
  }
}

function openGeminiDialog(nix = false) {
  dismiss(modelMenu, true);
  activatingNixCloud = nix;
  geminiError.hidden = true;
  element('gemini-title').textContent = nix ? 'Gemini pelo NIX' : 'Gemini 3.5 Flash-Lite';
  element('gemini-detail').textContent = nix
    ? 'Use o convite do NIX uma vez. As mensagens deste modo passam pelo NIX e pelo Google.'
    : 'Com o Gemini selecionado, suas mensagens e o contexto desta conversa com o Gemini são enviados ao Google.';
  element('gemini-label').textContent = nix ? 'Convite do NIX' : 'Chave da API do Google AI Studio';
  geminiSave.textContent = nix ? 'Ativar e selecionar' : 'Salvar e selecionar';
  geminiRemove.textContent = nix ? 'Desconectar' : 'Remover chave';
  geminiKey.maxLength = nix ? 950 : 512;
  geminiRemove.hidden = nix ? !nixCloudConfigured : !geminiConfigured;
  geminiDialog.showModal();
}

async function updateGeminiKey(key: string | null) {
  if (geminiSave.disabled) return;
  geminiSave.disabled = geminiRemove.disabled = true;
  geminiKey.value = '';
  geminiError.hidden = true;
  try {
    showModel(await (activatingNixCloud ? amberWindow.configureNixCloud(key) : amberWindow.configureGemini(key)));
    if (activatingNixCloud) cloudSession++;
    geminiDialog.close();
  } catch {
    geminiError.textContent = activatingNixCloud
      ? (key === null ? 'Não foi possível desconectar. Tente novamente.'
        : 'Não foi possível ativar. Confira se o convite ainda está válido e se o serviço NIX está online.')
      : (key === null ? 'Não foi possível remover a chave. Tente novamente.'
        : 'Confira a chave copiada do Google AI Studio. Se o erro continuar, confira a proteção de credenciais do Windows.');
    geminiError.hidden = false;
    geminiKey.focus();
  } finally {
    geminiSave.disabled = geminiRemove.disabled = false;
  }
}

geminiForm.addEventListener('submit', event => {
  event.preventDefault();
  void updateGeminiKey(geminiKey.value.trim());
});
geminiDialog.addEventListener('close', () => { geminiKey.value = ''; });
geminiDialog.addEventListener('cancel', event => { if (geminiSave.disabled) event.preventDefault(); });
geminiRemove.addEventListener('click', () => { void updateGeminiKey(null); });
element('gemini-close').addEventListener('click', () => { if (!geminiSave.disabled) geminiDialog.close(); });

function chatMessage(message: ChatMessage) {
  const item = document.createElement('article');
  item.className = 'chat-message ' + message.role;
  const label = document.createElement('strong');
  label.textContent = message.role === 'user' ? 'Você' : mode === 'amber' ? 'Amber' : 'NIX';
  const body = document.createElement('p');
  body.textContent = message.content;
  item.append(label, body);
  return { item, body };
}

function makeReplyView(call: PendingReply): ReplyView {
  const { item: question } = chatMessage({ role: 'user', content: call.question });
  const { item: answer, body } = chatMessage({ role: 'assistant', content: call.text });
  const dots = document.createElement('div');
  dots.className = 'chat-typing';
  dots.setAttribute('aria-hidden', 'true');
  dots.append(document.createElement('span'), document.createElement('span'), document.createElement('span'));
  body.hidden = !call.text;
  dots.hidden = Boolean(call.text);
  answer.append(dots);
  transcript.append(question, answer);
  return { call, question, answer, body, dots, text: call.text };
}

function showReplyText(view: ReplyView, text: string) {
  if (text === view.text) return;
  if (text.startsWith(view.text)) {
    const fragment = document.createElement('span');
    fragment.className = 'chat-reveal';
    fragment.textContent = text.slice(view.text.length);
    view.body.append(fragment);
  } else {
    view.body.textContent = text;
  }
  view.text = text;
  view.body.hidden = !text;
  view.dots.hidden = Boolean(text);
}

function renderChat(forceScroll = false, completed?: PendingReply) {
  const viewport = mode === 'amber' ? chatScroll : reading;
  const offset = viewport.scrollTop;
  const follow = forceScroll || viewport.scrollHeight - offset - viewport.clientHeight < 36;
  const active = replying?.mode === mode ? replying : undefined;
  const entries = messages[mode];
  const notice = active ? active.status : notices[mode] || (replying ? 'Resposta em andamento no outro modo.' : '');
  transcript.hidden = !entries.length && !active;
  chatNotice.hidden = !notice;
  chatNotice.classList.toggle('chat-notice-spoken', Boolean(active));
  if (chatNotice.textContent !== notice) chatNotice.textContent = notice;
  chatScroll.hidden = transcript.hidden && chatNotice.hidden;
  chatScroll.tabIndex = mode === 'amber' && !chatScroll.hidden ? 0 : -1;
  reading.classList.toggle('has-chat', !chatScroll.hidden);
  if (active) transcript.setAttribute('aria-busy', 'true');
  if (renderedEntries !== entries) {
    transcript.replaceChildren();
    renderedEntries = entries;
    renderedCount = 0;
    replyView = undefined;
  }
  if (replyView && replyView.call !== active) {
    if (completed === replyView.call) {
      showReplyText(replyView, completed.text);
      replyView.dots.remove();
      renderedCount += 2;
    } else {
      replyView.question.remove();
      replyView.answer.remove();
    }
    replyView = undefined;
  }
  for (const entry of entries.slice(renderedCount)) transcript.append(chatMessage(entry).item);
  renderedCount = entries.length;
  if (active) {
    replyView ??= makeReplyView(active);
    showReplyText(replyView, active.text);
  }
  if (!active) transcript.setAttribute('aria-busy', 'false');
  viewport.scrollTop = follow ? viewport.scrollHeight : offset;
  updateSend();
}

async function sendChat() {
  if (replying?.mode === mode) { await amberWindow.chatCancel(); return; }
  const question = draft.value.trim();
  if (replying || !question) return;
  const session = mode;
  const provider = chatProvider;
  const cloudContext = provider === 'nix-cloud' ? cloudSession : undefined;
  const call: PendingReply = { mode: session, question, text: '', status: 'Preparando a conversa…' };
  replying = call;
  notices[session] = '';
  draft.value = '';
  lastTypingReactionId = '';
  triggerMicroReaction({ text: question });
  renderChat(true);
  updateChatFace();

  const history: ChatMessage[] = [{ role: 'user', content: question }];
  let size = question.length;
  const entries = messages[session];
  const context = entries.filter(entry => entry.provider === provider && entry.cloudSession === cloudContext);
  for (let index = context.length - 2; index >= 0 && history.length < 19; index -= 2) {
    const pair = context.slice(index, index + 2);
    const length = pair[0].content.length + pair[1].content.length;
    if (size + length > 20_000) break;
    size += length;
    history.unshift(...pair);
  }

  let result: ChatResult;
  try { result = await amberWindow.chatSend(session, provider, history); }
  catch { result = { kind: 'error', text: 'Não foi possível iniciar a conversa.' }; }
  replying = undefined;
  let completed: PendingReply | undefined;
  if (result.kind === 'done' && result.text) {
    call.text = result.text;
    entries.push({ role: 'user', content: question, provider, cloudSession: cloudContext },
      { role: 'assistant', content: result.text, provider, cloudSession: cloudContext });
    completed = call;
    triggerMicroReaction({ text: result.text });
  } else {
    notices[session] = result.kind === 'cancelled' ? 'Resposta interrompida.' : result.text ?? 'Sem resposta do modelo.';
    if (result.kind === 'error') triggerMicroReaction({ signal: 'error' });
    if (mode === session && !draft.value) draft.value = question;
    else if (mode !== session && !drafts[session]) drafts[session] = question;
  }
  renderChat(false, completed);
  updateChatFace();
}

amberWindow.onChatProgress(event => {
  if (!replying) return;
  const firstText = !replying.text && event.kind === 'delta' && Boolean(event.text);
  if (event.kind === 'loading') replying.status = 'Carregando o modelo local…';
  if (event.kind === 'thinking') replying.status = 'Preparando a resposta…';
  if (event.kind === 'delta' && event.text) {
    replying.text += event.text;
    replying.status = '';
  }
  if (replying.mode === mode) {
    if (firstText) updateChatFace();
    if (!scheduledChatFrame) scheduledChatFrame = requestAnimationFrame(() => {
      scheduledChatFrame = 0;
      renderChat();
    });
  }
});

function focusable(menu: HTMLElement) {
  return [...menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
}

function positionMenu(menu: HTMLElement, trigger: HTMLElement) {
  const anchor = trigger.getBoundingClientRect();
  const width = menu.offsetWidth;
  const height = menu.offsetHeight;
  const side = menu.dataset.placement === 'side';
  const end = menu.dataset.placement === 'above-end';
  const above = end || menu.dataset.placement === 'above';
  const suggestedX = side ? (anchor.right + width + 12 <= innerWidth ? anchor.right + 3 : anchor.left - width - 3)
    : end ? anchor.right - width : anchor.left;
  const suggestedY = side ? anchor.top : above ? anchor.top - height - 5 : anchor.bottom + 4;
  menu.style.left = Math.max(7, Math.min(innerWidth - width - 7, suggestedX)) + 'px';
  menu.style.top = Math.max(7, Math.min(innerHeight - height - 7, suggestedY)) + 'px';
}

function dismiss(menu: HTMLElement, restore: boolean) {
  const trigger = activeMenus.get(menu);
  if (!trigger) return;
  activeMenus.delete(menu);
  menu.hidePopover();
  trigger.setAttribute('aria-expanded', 'false');
  if (restore) trigger.focus();
}

function dismissMenus(restore: boolean) {
  const current = [...activeMenus.keys()].reverse();
  for (const [index, menu] of current.entries()) dismiss(menu, restore && index === current.length - 1);
}

function openMenu(id: string, trigger: HTMLElement) {
  const menu = element(id);
  if (activeMenus.has(menu)) { dismiss(menu, true); return; }
  if (!menu.classList.contains('nested-menu')) dismissMenus(false);
  activeMenus.set(menu, trigger);
  menu.showPopover();
  positionMenu(menu, trigger);
  trigger.setAttribute('aria-expanded', 'true');
  const selectedModel = menu === modelMenu ? modelList.querySelector<HTMLElement>('[aria-pressed="true"]') : null;
  (selectedModel ?? focusable(menu)[0] ?? menu).focus({ preventScroll: true });
}

document.querySelectorAll<HTMLElement>('.menu').forEach(menu => {
  menu.tabIndex = -1;
  menu.addEventListener('toggle', () => {
    if (menu.matches(':popover-open')) return;
    const trigger = activeMenus.get(menu);
    activeMenus.delete(menu);
    trigger?.setAttribute('aria-expanded', 'false');
    if (!menu.classList.contains('nested-menu')) {
      for (const open of [...activeMenus.keys()]) {
        if (open.classList.contains('nested-menu')) dismiss(open, false);
      }
    }
  });
  menu.addEventListener('keydown', event => {
    const links = focusable(menu);
    const current = links.indexOf(document.activeElement as HTMLButtonElement);
    if (!links.length) return;
    switch (event.key) {
      case 'ArrowDown': links[(current + 1) % links.length].focus(); break;
      case 'ArrowUp': links[(current + links.length - 1) % links.length].focus(); break;
      case 'Home': links[0].focus(); break;
      case 'End': links.at(-1)?.focus(); break;
      case 'ArrowRight': {
        const selected = links[current];
        if (selected?.dataset.menu) openMenu(selected.dataset.menu, selected);
        else return;
        break;
      }
      case 'ArrowLeft':
        if (!menu.classList.contains('nested-menu')) return;
        dismiss(menu, true);
        break;
      default: return;
    }
    event.preventDefault();
  });
});

window.addEventListener('resize', () => dismissMenus(false));
document.addEventListener('pointerdown', event => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  if (mobile.matches && overlayOpen && !sidebar.contains(target)
    && !target.closest('.menu, .chrome, .categories')) { overlayOpen = false; updateSidebar(); }
});

function action(name: string) {
  switch (name) {
    case 'tools': setTools(!toolsOption.checked); break;
    case 'sidebar': toggleSidebar(); break;
    case 'new': newChat(); break;
    case 'open-nix-code': void amberWindow.openNixCode(); break;
    case 'select': draft.focus(); draft.select(); break;
    case 'about': element<HTMLDialogElement>('about').showModal(); break;
    case 'dismiss': element<HTMLDialogElement>('about').close(); break;
    case 'exit': void amberWindow.close(); break;
  }
}

document.addEventListener('click', event => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const button = target.closest('button');
  if (!button || button.disabled) return;
  const data = button.dataset;
  if (data.modelId !== undefined) {
    if (data.modelId === 'nix-cloud' && !nixCloudConfigured) openGeminiDialog(true);
    else if (data.modelId === 'gemini' && !geminiConfigured) openGeminiDialog();
    else {
      const id = data.modelId === 'local' || data.modelId === 'gemini' || data.modelId === 'nix-cloud'
        ? data.modelId : Number(data.modelId);
      void updateModel(amberWindow.selectChatModel(id), true);
    }
    return;
  }
  if (button.id === 'manage-gemini') { openGeminiDialog(); return; }
  if (button.id === 'manage-nix-cloud') { openGeminiDialog(true); return; }
  if (button.id === 'open-hardware-models') {
    dismiss(modelMenu, false);
    setPage('settings');
    selectSection('general');
    void loadHardware(false);
    return;
  }
  if (button.id === 'hardware-refresh') {
    void loadHardware(true);
    return;
  }
  if (button.id === 'download-cancel') {
    void amberWindow.cancelDownload();
    return;
  }
  if (data.downloadModel) {
    void startRecommendedDownload(data.downloadModel, data.modelFit ?? 'ideal', Number(data.modelGb ?? 0));
    return;
  }
  if (data.deleteModel) {
    void removeDownloadedModel(data.deleteModel);
    return;
  }
  if (button.id === 'pick-model' || button.id === 'pick-runtime') {
    void updateModel(amberWindow.chooseChatFile(button.id === 'pick-model' ? 'model' : 'runtime'), button.id === 'pick-model');
    return;
  }
  if (button === modelButton) {
    const opening = !activeMenus.has(modelMenu);
    openMenu('model-menu', button);
    if (opening) void updateModel(amberWindow.chatStatus());
    return;
  }
  if (data.menu) { openMenu(data.menu, button); return; }
  if (button.closest('[popover]')) dismissMenus(false);
  if (data.page === 'home' || data.page === 'settings') setPage(data.page);
  if (data.section === 'general' || data.section === 'appearance') selectSection(data.section);
  if (data.pick === 'amber' || data.pick === 'ai') setMode(data.pick);
  if (data.action) action(data.action);
  if (data.faceExpression) postFace({ faceExpression: data.faceExpression, facePreview: true });
  if (data.faceReaction && Object.hasOwn(MICRO_REACTION_META, data.faceReaction)) {
    const id = data.faceReaction as MicroReactionId;
    const meta = MICRO_REACTION_META[id];
    playFaceReaction(id, meta.duration, 0.92, mode === 'ai' ? meta.captionAi : meta.captionAmber);
  }
  if (data.tab !== undefined) chooseTab(Number(data.tab));
  switch (button.id) {
    case 'chat-send': void sendChat(); break;
    case 'side-toggle':
    case 'categories': toggleSidebar(); break;
    case 'back': navigatePage(backPages, forwardPages); break;
    case 'forward': navigatePage(forwardPages, backPages); break;
    case 'chat-search-button': focusSearch(); break;
    case 'new-chat': newChat(); break;
  }
});

draft.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (!replying) void sendChat();
});

document.addEventListener('keydown', event => {
  if (geminiDialog.open) return;
  if (event.key === 'Escape') {
    const menu = [...activeMenus.keys()].at(-1);
    if (menu) { event.preventDefault(); dismiss(menu, true); }
    else if (document.activeElement === chatField) {
      chatField.value = '';
      element('chat-search-wrap').hidden = true;
      element('chat-search-button').focus();
    } else if (mobile.matches && overlayOpen) {
      overlayOpen = false; updateSidebar(); element('side-toggle').focus();
    }
    return;
  }
  if (!event.ctrlKey || event.altKey || event.metaKey) return;
  switch (event.key.toLowerCase()) {
    case 'n': newChat(); break;
    case 'k': focusSearch(); break;
    case 'l': setPage('home'); draft.focus(); break;
    case ',': setPage('settings'); break;
    default: return;
  }
  event.preventDefault();
});

chatField.addEventListener('input', () => {
  const q = chatField.value.trim();
  element('chat-results').textContent = q ? 'Nenhuma conversa encontrada nesta prévia.' : '';
  if (q && microAiOption.checked) triggerMicroReaction({ signal: 'web_search' });
});
microAiOption.addEventListener('change', () => {
  if (!microAiOption.checked) {
    postFace({ faceReaction: null });
    if (!replying) faceStatus.textContent = defaultFaceCaption();
  }
});
settingsField.addEventListener('input', () => {
  const needle = settingsField.value.trim().toLocaleLowerCase('pt-BR');
  for (const link of settingsLinks) link.hidden = !link.textContent.toLocaleLowerCase('pt-BR').includes(needle);
});
toolsOption.addEventListener('change', () => setTools(toolsOption.checked));
motionOption.addEventListener('change', () => {
  root.dataset.motion = motionOption.checked ? 'reduced' : 'normal';
  facePreferences();
});
systemReduce.addEventListener('change', facePreferences);
glow.addEventListener('input', facePreferences);
faceSize.addEventListener('input', facePreferences);
updateSidebar();
setTools(benchmark);
chooseTab(0);
void updateModel(amberWindow.chatStatus());
void loadHardware(false);
