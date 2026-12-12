import { spawn } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline';
import { dialog } from 'electron';
import type { BrowserWindow } from 'electron';
import type { ChatMessage, ChatMode, ChatProgress, ChatResult, ModelStatus } from './chat-contract.js';

type ModelFile = 'runtime' | 'model';
type ModelPaths = Partial<Record<ModelFile, string>>;
type ModelSettings = ModelPaths & { models?: string[] };
type Pending = { id: number; sent: boolean; progress: (event: ChatProgress) => void; finish: (event: ChatResult) => void };
const localServer = Boolean(process.env.NIX_CHAT_ENDPOINT && process.env.NIX_CHAT_MODEL);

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
  private choosing = false;
  private closed = false;
  private nextId = 0;
  private readonly settings: string;
  private readonly loaded: Promise<void>;

  constructor(profile: string) {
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
    } catch { /* um perfil novo começa sem modelo */ }
  }

  async status(): Promise<ModelStatus> {
    await this.loaded;
    const runtime = this.paths.runtime ?? '';
    const model = this.paths.model ?? '';
    const models = this.paths.models ?? [];
    const [files, available] = await Promise.all([
      Promise.all([runtime, model].map(path => stat(path).then(file => file.isFile(), () => false))),
      Promise.all(models.map(path => stat(path).then(file => file.isFile(), () => false))),
    ]);
    return { localServer, ready: localServer || files.every(Boolean),
      runtime: files[0] ? basename(runtime) : '',
      model: localServer ? process.env.NIX_CHAT_MODEL ?? '' : files[1] ? basename(model) : '',
      models: localServer ? [] : models.flatMap((path, id) =>
        available[id] ? [{ id, name: basename(path), active: path === model }] : []),
    };
  }

  private async save(updated: ModelSettings) {
    await mkdir(dirname(this.settings), { recursive: true });
    await writeFile(this.settings + '.tmp', JSON.stringify(updated), 'utf8');
    await rename(this.settings + '.tmp', this.settings);
    this.paths = updated;
  }

  async select(id: unknown): Promise<ModelStatus> {
    await this.loaded;
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id < 0
      || this.choosing || this.pending || this.closed || localServer) return this.status();
    const path = this.paths.models?.[id];
    if (!path || path === this.paths.model) return this.status();
    this.choosing = true;
    try {
      if (!await stat(path).then(file => file.isFile(), () => false))
        throw new Error('O arquivo desse modelo não está mais disponível.');
      await this.save({ ...this.paths, model: path });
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
        if (kind === 'model') updated.models = [...new Set([...(updated.models ?? []), path])];
        await this.save(updated);
      }
      return this.status();
    } finally {
      this.choosing = false;
    }
  }

  async send(mode: unknown, messages: unknown, progress: (event: ChatProgress) => void): Promise<ChatResult> {
    if ((mode !== 'amber' && mode !== 'ai') || !validMessages(messages))
      return { kind: 'error', text: 'A mensagem ou o contexto excedeu o limite.' };
    if (this.pending || this.choosing || this.closed)
      return { kind: 'error', text: 'Aguarde a operação atual terminar.' };
    const history = messages.map(({ role, content }) => ({ role, content }));
    const id = ++this.nextId;
    return new Promise(resolve => {
      this.pending = { id, sent: false, progress, finish: resolve };
      void this.start(id, mode, history);
    });
  }

  private async start(id: number, mode: ChatMode, history: ChatMessage[]) {
    const status = await this.status();
    if (this.pending?.id !== id) return;
    if (!status.ready) {
      this.finish({ kind: 'error', text: 'Configure um modelo local em Inteligência.' });
      return;
    }
    const child = this.worker();
    this.pending.sent = true;
    this.write(child, { op: 'send', id, mode, messages: history, runtime: this.paths.runtime, model: this.paths.model });
  }

  cancel() {
    if (!this.pending) return;
    if (!this.pending.sent) this.finish({ kind: 'cancelled' });
    else if (this.child) this.write(this.child, { op: 'cancel', id: this.pending.id });
  }

  close() {
    this.closed = true;
    this.finish({ kind: 'cancelled' });
    this.child?.stdin.end();
  }

  private worker() {
    if (this.child) return this.child;
    const child = spawn(join(__dirname, 'intelligence', 'NIX.ChatBridge.exe'), { windowsHide: true });
    this.child = child;
    child.stderr.resume();
    const lines = createInterface({ input: child.stdout });
    lines.on('line', line => {
      if (this.child !== child || line.length > 80_000) return;
      try {
        const event = JSON.parse(line);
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
    this.finish({ kind: 'error', text: 'O motor local foi encerrado. Confira se o .NET 10 x64 está disponível.' });
  }

  private finish(event: ChatResult) {
    const pending = this.pending;
    this.pending = undefined;
    pending?.finish(event);
  }
}
