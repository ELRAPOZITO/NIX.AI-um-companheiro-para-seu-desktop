import { spawn } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { dialog, safeStorage } from 'electron';
import type { BrowserWindow } from 'electron';
import type { ChatMessage, ChatMode, ChatProgress, ChatResult, DownloadProgress, HardwareReport, ModelStatus, StoreRuntimeInfo } from './chat-contract.js';
import { activateNixCloud, isNixTicket, nixCloudOrigin } from './nix-cloud.js';

type ModelFile = 'runtime' | 'model';
type ModelPaths = Partial<Record<ModelFile, string>>;
type CloudSession = { origin: string; secret: string; expiresAt: number };
type ModelSettings = ModelPaths & {
  models?: string[]; provider?: 'gemini' | 'nix-cloud'; geminiSecret?: string;
  nixCloud?: CloudSession; nixVerifier?: string;
};
type Pending = { id: number; sent: boolean; progress: (event: ChatProgress) => void; finish: (event: ChatResult) => void };
type PendingHardware = { id: number; resolve: (report: HardwareReport) => void; reject: (err: Error) => void };
type PendingDownload = {
  id: number;
  onProgress: (event: DownloadProgress) => void;
  resolve: (data: { runtime?: string; model?: string }) => void;
  reject: (err: Error) => void;
};
type PendingDelete = {
  id: number;
  resolve: (data: { removed: boolean; distribution?: StoreRuntimeInfo }) => void;
  reject: (err: Error) => void;
};
const localServer = Boolean(process.env.NIX_CHAT_ENDPOINT && process.env.NIX_CHAT_MODEL);
const geminiName = 'Gemini 3.5 Flash-Lite';
const cloudName = 'Gemini 3.5 Flash-Lite · NIX';
const validGeminiKey = /^[A-Za-z0-9._-]{20,512}$/;

function validPath(value: unknown, kind: ModelFile): value is string {
  if (typeof value !== 'string' || value.length > 2048 || !isAbsolute(value)) return false;
  return kind === 'runtime' ? basename(value).toLowerCase() === 'llama-server.exe' : /\.gguf$/i.test(value);
}

function validMessages(value: unknown): value is ChatMessage[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= 20 && value.every(message =>
    message && (message.role === 'user' || message.role === 'assistant')
    && typeof message.content === 'string' && message.content.trim().length > 0 && message.content.length <= 12_000)
    && value.at(-1)?.role === 'user' && value.reduce((sum, message) => sum + message.content.length, 0) <= 20_000;
}

export class CompanionChat {
  private paths: ModelSettings = {};
  private child?: ChildProcessWithoutNullStreams;
  private pending?: Pending;
  private pendingHardware?: PendingHardware;
  private pendingDownload?: PendingDownload;
  private pendingDelete?: PendingDelete;
  private cachedHardware?: HardwareReport;
  private choosing = false;
  private closed = false;
  private nextId = 0;
  private readonly profile: string;
  private readonly settings: string;
  private readonly cloudOrigin = nixCloudOrigin();
  private readonly loaded: Promise<void>;

  constructor(profile: string) {
    this.profile = profile;
    this.settings = join(profile, 'chat-model.json');
    this.loaded = this.load();
  }

  private async load() {
    try {
      const file = JSON.parse(await readFile(this.settings, 'utf8')) as ModelSettings;
      for (const kind of ['runtime', 'model'] as const) {
        if (validPath(file?.[kind], kind)) this.paths[kind] = file[kind];
      }
      const models = Array.isArray(file?.models) ? file.models.filter(path => validPath(path, 'model')) : [];
      this.paths.models = [...new Set(this.paths.model ? [...models, this.paths.model] : models)];
      if (file?.provider === 'gemini' || (file?.provider === 'nix-cloud' && this.cloudOrigin))
        this.paths.provider = file.provider;
      if (typeof file?.geminiSecret === 'string' && file.geminiSecret.length <= 8192)
        this.paths.geminiSecret = file.geminiSecret;
      if (typeof file?.nixCloud?.origin === 'string' && typeof file.nixCloud.secret === 'string'
        && file.nixCloud.secret.length <= 8192 && Number.isSafeInteger(file.nixCloud.expiresAt))
        this.paths.nixCloud = file.nixCloud;
      if (typeof file?.nixVerifier === 'string' && file.nixVerifier.length <= 8192)
        this.paths.nixVerifier = file.nixVerifier;
    } catch { /* um perfil novo começa sem modelo */ }
  }

  async status(): Promise<ModelStatus> {
    await this.loaded;
    const dist = this.cachedHardware?.distribution;
    const bundledRuntime = dist
      ? (this.cachedHardware?.hardware.recommendedBackend === 'vulkan'
        ? dist.bundledVulkanRuntimePath ?? dist.bundledCpuRuntimePath
        : dist.bundledCpuRuntimePath ?? dist.bundledVulkanRuntimePath)
      : null;
    const runtime = this.paths.runtime || bundledRuntime || '';
    const { model = '', models = [], provider, geminiSecret } = this.paths;
    const [files, available] = await Promise.all([
      Promise.all([runtime, model].map(path => stat(path).then(file => file.isFile(), () => false))),
      Promise.all(models.map(path => stat(path).then(file => file.isFile(), () => false))),
    ]);
    const geminiConfigured = Boolean(geminiSecret);
    const nixCloudConfigured = this.nixCloudReady();
    const options: ModelStatus['models'] = localServer
      ? [{ id: 'local', name: process.env.NIX_CHAT_MODEL!, active: !provider }]
      : models.flatMap((path, id) =>
        available[id] ? [{ id, name: basename(path), active: !provider && path === model }] : []);
    if (this.cloudOrigin) options.unshift({ id: 'nix-cloud', name: cloudName, active: provider === 'nix-cloud' });
    options.push({ id: 'gemini', name: geminiName, active: provider === 'gemini' });
    return { localServer, provider: provider ?? 'local', geminiConfigured, nixCloudConfigured,
      ready: provider === 'nix-cloud' ? nixCloudConfigured : provider === 'gemini' ? geminiConfigured : localServer || files.every(Boolean),
      runtime: files[0] ? basename(runtime) : '',
      model: provider === 'nix-cloud' ? cloudName : provider === 'gemini' ? geminiName
        : localServer ? process.env.NIX_CHAT_MODEL! : files[1] ? basename(model) : '',
      models: options,
    };
  }

  private nixCloudReady() {
    const cloud = this.paths.nixCloud;
    return Boolean(cloud && cloud.origin === this.cloudOrigin && cloud.expiresAt > Date.now() / 1000);
  }

  private async save(updated: ModelSettings) {
    await mkdir(dirname(this.settings), { recursive: true });
    await writeFile(this.settings + '.tmp', JSON.stringify(updated), 'utf8');
    await rename(this.settings + '.tmp', this.settings);
    this.paths = updated;
  }

  async select(id: unknown): Promise<ModelStatus> {
    await this.loaded;
    if (this.choosing || this.pending || this.closed) return this.status();
    this.choosing = true;
    try {
      if (id === 'gemini') {
        if (this.paths.geminiSecret && this.paths.provider !== 'gemini')
          await this.save({ ...this.paths, provider: 'gemini' });
        return this.status();
      }
      if (id === 'nix-cloud') {
        if (this.nixCloudReady() && this.paths.provider !== 'nix-cloud')
          await this.save({ ...this.paths, provider: 'nix-cloud' });
        return this.status();
      }
      if (id === 'local' && localServer) {
        if (this.paths.provider) await this.save({ ...this.paths, provider: undefined });
        return this.status();
      }
      if (localServer || typeof id !== 'number' || !Number.isSafeInteger(id) || id < 0) return this.status();
      const path = this.paths.models?.[id];
      if (!path || (path === this.paths.model && !this.paths.provider)) return this.status();
      if (!await stat(path).then(file => file.isFile(), () => false))
        throw new Error('O arquivo desse modelo não está mais disponível.');
      await this.save({ ...this.paths, model: path, provider: undefined });
      return this.status();
    } finally {
      this.choosing = false;
    }
  }

  async configureGemini(key: unknown): Promise<ModelStatus> {
    await this.loaded;
    if (this.choosing || this.pending || this.closed) throw new Error('Aguarde a operação atual terminar.');
    this.choosing = true;
    try {
      if (key === null) {
        const provider = this.paths.provider === 'gemini' ? undefined : this.paths.provider;
        await this.save({ ...this.paths, provider, geminiSecret: undefined });
      } else {
        if (typeof key !== 'string' || !validGeminiKey.test(key))
          throw new Error('Formato de chave inválido.');
        if (process.platform !== 'win32' || !await safeStorage.isAsyncEncryptionAvailable())
          throw new Error('A proteção de credenciais do Windows está indisponível.');
        const encrypted = await safeStorage.encryptStringAsync(key);
        await this.save({ ...this.paths, provider: 'gemini', geminiSecret: encrypted.toString('base64') });
      }
      return this.status();
    } finally {
      this.choosing = false;
    }
  }

  async configureNixCloud(code: unknown): Promise<ModelStatus> {
    await this.loaded;
    if (!this.cloudOrigin || this.choosing || this.pending || this.closed) throw new Error('A ativação está indisponível.');
    this.choosing = true;
    try {
      if (code === null) {
        const provider = this.paths.provider === 'nix-cloud' ? undefined : this.paths.provider;
        await this.save({ ...this.paths, provider, nixCloud: undefined, nixVerifier: undefined });
      } else {
        if (!isNixTicket(code)) throw new Error('Confira o formato do convite NIX.');
        if (process.platform !== 'win32' || !await safeStorage.isAsyncEncryptionAvailable())
          throw new Error('A proteção de credenciais do Windows está indisponível.');
        let verifier = '';
        if (this.paths.nixVerifier) {
          const encrypted = Buffer.from(this.paths.nixVerifier, 'base64');
          verifier = (await safeStorage.decryptStringAsync(encrypted).catch(() => undefined))?.result ?? '';
        }
        if (!/^[A-Za-z0-9_-]{43}$/.test(verifier)) {
          verifier = randomBytes(32).toString('base64url');
          const encrypted = await safeStorage.encryptStringAsync(verifier);
          await this.save({ ...this.paths, nixVerifier: encrypted.toString('base64') });
        }
        const session = await activateNixCloud(this.cloudOrigin, code, verifier);
        const encrypted = await safeStorage.encryptStringAsync(session.token);
        await this.save({ ...this.paths, provider: 'nix-cloud', nixVerifier: undefined,
          nixCloud: { origin: this.cloudOrigin, secret: encrypted.toString('base64'), expiresAt: session.expiresAt } });
      }
      return this.status();
    } finally {
      this.choosing = false;
    }
  }

  async choose(window: BrowserWindow, kind: unknown): Promise<ModelStatus> {
    await this.loaded;
    if ((kind !== 'runtime' && kind !== 'model') || this.choosing || this.pending || this.closed || localServer)
      return this.status();
    this.choosing = true;
    try {
      const choice = await dialog.showOpenDialog(window, {
        title: kind === 'runtime' ? 'Selecionar llama-server.exe' : 'Selecionar modelo GGUF',
        defaultPath: this.paths[kind],
        properties: ['openFile', 'dontAddToRecent'],
        filters: kind === 'runtime' ? [{ name: 'Runtime llama.cpp', extensions: ['exe'] }]
          : [{ name: 'Modelo GGUF', extensions: ['gguf'] }],
      });
      const path = choice.filePaths[0];
      if (!choice.canceled && !this.closed) {
        if (!validPath(path, kind))
          throw new Error(kind === 'runtime' ? 'Selecione o arquivo llama-server.exe.' : 'Selecione um arquivo .gguf.');
        const updated = { ...this.paths, [kind]: path };
        if (kind === 'model') {
          updated.models = [...new Set([...(updated.models ?? []), path])];
          updated.provider = undefined;
        }
        await this.save(updated);
      }
      return this.status();
    } finally {
      this.choosing = false;
    }
  }

  async send(mode: unknown, provider: unknown, messages: unknown, progress: (event: ChatProgress) => void): Promise<ChatResult> {
    if ((mode !== 'amber' && mode !== 'ai') || !validMessages(messages))
      return { kind: 'error', text: 'A mensagem ou o contexto excedeu o limite.' };
    await this.loaded;
    if (this.pending || this.choosing || this.closed)
      return { kind: 'error', text: 'Aguarde a operação atual terminar.' };
    if (provider !== (this.paths.provider ?? 'local'))
      return { kind: 'error', text: 'O modelo mudou. Confira a seleção e envie de novo.' };
    const history = messages.map(({ role, content }) => ({ role, content }));
    const id = ++this.nextId;
    return new Promise(resolve => {
      this.pending = { id, sent: false, progress, finish: resolve };
      void this.start(id, mode, history);
    });
  }

  private async start(id: number, mode: ChatMode, history: ChatMessage[]) {
    let geminiKey: string | undefined;
    let nixCloudToken: string | undefined;
    let nixCloudUrl: string | undefined;
    if (this.paths.provider === 'gemini') {
      try {
        const decrypted = await safeStorage.decryptStringAsync(Buffer.from(this.paths.geminiSecret!, 'base64'));
        if (!validGeminiKey.test(decrypted.result)) throw new Error();
        geminiKey = decrypted.result;
      } catch {
        if (this.pending?.id === id)
          this.finish({ kind: 'error', text: 'Não foi possível ler a chave do Gemini. Salve-a novamente em Inteligência.' });
        return;
      }
    } else if (this.paths.provider === 'nix-cloud') {
      try {
        if (!this.nixCloudReady()) throw new Error();
        const decrypted = await safeStorage.decryptStringAsync(Buffer.from(this.paths.nixCloud!.secret, 'base64'));
        if (!isNixTicket(decrypted.result)) throw new Error();
        nixCloudToken = decrypted.result;
        nixCloudUrl = this.cloudOrigin;
      } catch {
        if (this.pending?.id === id)
          this.finish({ kind: 'error', text: 'Ative o NIX Cloud no seletor de Inteligência.' });
        return;
      }
    } else {
      const status = await this.status();
      if (this.pending?.id !== id) return;
      if (!status.ready) {
        this.finish({ kind: 'error', text: 'Configure um modelo local em Inteligência.' });
        return;
      }
    }
    if (this.pending?.id !== id) return;
    try {
      const child = this.worker();
      this.pending.sent = true;
      this.write(child, { op: 'send', id, mode, messages: history, runtime: this.paths.runtime, model: this.paths.model,
        dataDir: this.profile, geminiKey, nixCloudToken, nixCloudUrl });
    } catch {
      this.finish({ kind: 'error', text: 'Não foi possível iniciar a ponte de conversa.' });
    }
  }

  async hardware(refresh = false): Promise<HardwareReport> {
    if (!refresh && this.cachedHardware) return this.cachedHardware;
    if (this.closed) throw new Error('Aplicativo encerrado.');
    const id = ++this.nextId;
    const child = this.worker();
    const report = await new Promise<HardwareReport>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pendingHardware?.id === id) {
          this.pendingHardware = undefined;
          reject(new Error('Tempo esgotado ao detectar hardware.'));
        }
      }, 15_000);
      this.pendingHardware = {
        id,
        resolve: data => { clearTimeout(timer); resolve(data); },
        reject: err => { clearTimeout(timer); reject(err); },
      };
      this.write(child, { op: 'hardware', id, dataDir: this.profile });
    });
    this.cachedHardware = report;
    return report;
  }

  async downloadRecommended(assetName: unknown, onProgress: (event: DownloadProgress) => void): Promise<ModelStatus> {
    if (typeof assetName !== 'string' || !/^[A-Za-z0-9._-]+\.gguf$/i.test(assetName))
      throw new Error('Nome de modelo inválido.');
    await this.loaded;
    if (this.pendingDownload || this.choosing || this.closed)
      throw new Error('Aguarde a operação atual terminar.');
    const hw = await this.hardware().catch(() => undefined);
    const id = ++this.nextId;
    const child = this.worker();
    const result = await new Promise<{ runtime?: string; model?: string }>((resolve, reject) => {
      this.pendingDownload = { id, onProgress, resolve, reject };
      this.write(child, {
        op: 'download',
        id,
        dataDir: this.profile,
        runtime: this.paths.runtime,
        assetName,
        useVulkan: hw ? hw.hardware.recommendedBackend === 'vulkan' : undefined,
      });
    });
    const updated: ModelSettings = { ...this.paths };
    if (result.runtime && validPath(result.runtime, 'runtime')) updated.runtime = result.runtime;
    if (result.model && validPath(result.model, 'model')) {
      updated.model = result.model;
      updated.models = [...new Set([...(updated.models ?? []), result.model])];
      updated.provider = undefined;
    }
    await this.save(updated);
    this.cachedHardware = undefined;
    return this.status();
  }

  async deleteDownloadedModel(assetName: unknown): Promise<ModelStatus> {
    if (typeof assetName !== 'string' || !/^[A-Za-z0-9._-]+\.gguf$/i.test(assetName))
      throw new Error('Nome de modelo inválido.');
    await this.loaded;
    if (this.pendingDelete || this.pendingDownload || this.choosing || this.closed)
      throw new Error('Aguarde a operação atual terminar.');
    const id = ++this.nextId;
    const child = this.worker();
    await new Promise<{ removed: boolean; distribution?: StoreRuntimeInfo }>((resolve, reject) => {
      this.pendingDelete = { id, resolve, reject };
      this.write(child, { op: 'delete_model', id, dataDir: this.profile, assetName });
    });
    const remaining = (this.paths.models ?? []).filter(p => basename(p).toLowerCase() !== assetName.toLowerCase());
    const activeRemoved = this.paths.model && basename(this.paths.model).toLowerCase() === assetName.toLowerCase();
    await this.save({
      ...this.paths,
      models: remaining,
      model: activeRemoved ? remaining[0] : this.paths.model,
    });
    this.cachedHardware = undefined;
    return this.status();
  }

  cancelDownload() {
    if (this.pendingDownload && this.child) {
      this.write(this.child, { op: 'download_cancel', id: this.pendingDownload.id });
    }
  }

  cancel() {
    if (!this.pending) return;
    if (!this.pending.sent) this.finish({ kind: 'cancelled' });
    else if (this.child) this.write(this.child, { op: 'cancel', id: this.pending.id });
  }

  close() {
    this.closed = true;
    this.finish({ kind: 'cancelled' });
    this.pendingHardware?.reject(new Error('Encerrado.'));
    this.pendingHardware = undefined;
    this.pendingDownload?.reject(new Error('Encerrado.'));
    this.pendingDownload = undefined;
    this.pendingDelete?.reject(new Error('Encerrado.'));
    this.pendingDelete = undefined;
    this.child?.stdin.end();
  }

  private worker() {
    if (this.child) return this.child;
    const child = spawn(join(__dirname, 'intelligence', 'NIX.ChatBridge.exe'), { windowsHide: true });
    this.child = child;
    child.stderr.resume();
    const lines = createInterface({ input: child.stdout });
    lines.on('line', line => {
      if (this.child !== child || line.length > 200_000) return;
      try {
        const event = JSON.parse(line);
        if (this.pendingHardware && event.id === this.pendingHardware.id) {
          const req = this.pendingHardware;
          this.pendingHardware = undefined;
          if (event.kind === 'hardware' && event.data) req.resolve(event.data as HardwareReport);
          else req.reject(new Error(typeof event.text === 'string' ? event.text : 'Falha na leitura do hardware.'));
          return;
        }
        if (this.pendingDownload && event.id === this.pendingDownload.id) {
          if (event.kind === 'download_progress') {
            this.pendingDownload.onProgress({
              text: typeof event.text === 'string' ? event.text : 'Baixando…',
              percent: typeof event.percent === 'number' ? event.percent : 0,
            });
            return;
          }
          const dl = this.pendingDownload;
          this.pendingDownload = undefined;
          if (event.kind === 'download_done' && event.data) dl.resolve(event.data);
          else dl.reject(new Error(typeof event.text === 'string' ? event.text : 'Download interrompido.'));
          return;
        }
        if (this.pendingDelete && event.id === this.pendingDelete.id) {
          const del = this.pendingDelete;
          this.pendingDelete = undefined;
          if (event.kind === 'delete_done' && event.data) del.resolve(event.data);
          else del.reject(new Error(typeof event.text === 'string' ? event.text : 'Não foi possível remover o modelo.'));
          return;
        }
        if (event.id !== this.pending?.id || !this.pending) return;
        const text = typeof event.text === 'string' ? event.text : undefined;
        switch (event.kind) {
          case 'loading': case 'thinking': case 'delta':
            this.pending.progress({ kind: event.kind, text });
            break;
          case 'done': case 'error': case 'cancelled':
            this.finish({ kind: event.kind, text });
            break;
        }
      } catch { /* ignora saída que não pertence ao protocolo */ }
    });
    child.once('error', () => this.workerStopped(child));
    child.once('close', () => this.workerStopped(child));
    child.stdin.on('error', () => this.workerStopped(child));
    return child;
  }

  private write(child: ChildProcessWithoutNullStreams, data: object) {
    child.stdin.write(JSON.stringify(data) + '\n', error => { if (error) this.workerStopped(child); });
  }

  private workerStopped(child: ChildProcessWithoutNullStreams) {
    if (this.child !== child) return;
    this.child = undefined;
    if (this.pendingHardware) {
      this.pendingHardware.reject(new Error('A ponte de conversa foi encerrada.'));
      this.pendingHardware = undefined;
    }
    if (this.pendingDownload) {
      this.pendingDownload.reject(new Error('O download foi interrompido.'));
      this.pendingDownload = undefined;
    }
    if (this.pendingDelete) {
      this.pendingDelete.reject(new Error('A remoção foi interrompida.'));
      this.pendingDelete = undefined;
    }
    if (this.pending?.sent)
      this.finish({ kind: 'error', text: 'A ponte de conversa foi encerrada. Confira se o .NET 10 x64 está disponível.' });
  }

  private finish(event: ChatResult) {
    const pending = this.pending;
    this.pending = undefined;
    pending?.finish(event);
  }
}
