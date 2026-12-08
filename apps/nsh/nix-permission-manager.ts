/**
 * NIX Permission Manager — Controle granular e persistente de permissões de acesso do NIX.AI.
 *
 * Categorias independentes:
 * - internet: Acesso à internet (pesquisa e páginas públicas)
 * - device: Acesso aos dados do dispositivo (com 13 subcategorias configuráveis individualmente)
 * - files: Acesso a arquivos e documentos autorizados via SAF/seletor oficial
 * - external_sharing: Compartilhamento de informações externas (sempre exige confirmação específica)
 *
 * Níveis por categoria:
 * - "deny": Não acessar
 * - "ask": Perguntar sempre (PADRÃO INICIAL)
 * - "allow_all": Acesso a tudo (somente categorias/ferramentas previamente autorizadas;
 *   NUNCA autoriza operações sensíveis, envio de arquivos privados, credenciais ou memórias pessoais)
 */

import type {
  DeviceDataCategory,
  PermissionCategory,
  PermissionCheckRequest,
  PermissionCheckResult,
} from "./nix-tool-registry";

export type PermissionAccessLevel = "deny" | "ask" | "allow_all";

export type PermissionPromptChoice =
  | "allow_once"
  | "allow_task"
  | "deny"
  | "allow_permanent";

export interface NixPermissionPolicy {
  readonly internet: PermissionAccessLevel;
  readonly device: PermissionAccessLevel;
  readonly files: PermissionAccessLevel;
  readonly external_sharing: PermissionAccessLevel;
  readonly deviceCategories: Readonly<Record<DeviceDataCategory, boolean>>;
  readonly allowPrivateDataToInternet: false;
}

export const ALL_DEVICE_DATA_CATEGORIES: readonly {
  readonly id: DeviceDataCategory;
  readonly label: string;
  readonly description: string;
  readonly defaultEnabled: boolean;
}[] = [
  { id: "device_info", label: "Informações do dispositivo", description: "Modelo, Android, One UI, hardware público e tempo de atividade", defaultEnabled: true },
  { id: "battery", label: "Bateria", description: "Porcentagem informada pelo Android, estado e carregamento", defaultEnabled: true },
  { id: "thermal_sensors", label: "Temperatura e sensores disponíveis", description: "Estado térmico e zonas térmicas disponibilizadas pelo Android", defaultEnabled: true },
  { id: "cpu", label: "CPU", description: "Núcleos, frequências e limitação térmica da CPU", defaultEnabled: true },
  { id: "gpu", label: "GPU", description: "Modelo Adreno, clock e ocupação da GPU", defaultEnabled: true },
  { id: "ram", label: "Memória RAM", description: "Memória física total e memória disponível (sem confundir com RAM Plus)", defaultEnabled: true },
  { id: "storage", label: "Armazenamento", description: "Espaço total, usado, livre, tamanho dos modelos e arquivos do NIX", defaultEnabled: true },
  { id: "network", label: "Estado da rede", description: "Conectividade Wi-Fi/rede local somente leitura", defaultEnabled: true },
  { id: "npu", label: "Motor NPU", description: "Disponibilidade do backend Hexagon HTP / QNN quando presente", defaultEnabled: true },
  { id: "installed_models", label: "Modelos de inteligência instalados", description: "Lista de modelos GGUF locais, níveis e modelo ativo", defaultEnabled: true },
  { id: "authorized_files", label: "Arquivos e documentos autorizados", description: "Arquivos, PDFs e pastas selecionados explicitamente via SAF", defaultEnabled: true },
  { id: "authorized_media", label: "Imagens e vídeos autorizados", description: "Mídias selecionadas explicitamente pelo usuário", defaultEnabled: true },
  { id: "apps_info", label: "Informações legítimas de aplicativos", description: "Somente metadados disponibilizados legitimamente pelo Android", defaultEnabled: false },
];

function buildDefaultDeviceCategories(): Record<DeviceDataCategory, boolean> {
  const out = {} as Record<DeviceDataCategory, boolean>;
  for (const item of ALL_DEVICE_DATA_CATEGORIES) {
    out[item.id] = item.defaultEnabled;
  }
  return out;
}

export const DEFAULT_NIX_PERMISSION_POLICY: NixPermissionPolicy = {
  internet: "ask",
  device: "ask",
  files: "ask",
  external_sharing: "ask",
  deviceCategories: buildDefaultDeviceCategories(),
  allowPrivateDataToInternet: false,
};

function sanitizeLevel(raw: unknown, fallback: PermissionAccessLevel = "ask"): PermissionAccessLevel {
  return raw === "deny" || raw === "ask" || raw === "allow_all" ? raw : fallback;
}

export function sanitizePermissionPolicy(raw?: unknown): NixPermissionPolicy {
  if (!raw || typeof raw !== "object") {
    return {
      ...DEFAULT_NIX_PERMISSION_POLICY,
      deviceCategories: { ...DEFAULT_NIX_PERMISSION_POLICY.deviceCategories },
    };
  }
  const obj = raw as Record<string, unknown>;
  const rawCats = obj.deviceCategories && typeof obj.deviceCategories === "object"
    ? (obj.deviceCategories as Record<string, unknown>)
    : {};
  const deviceCategories = buildDefaultDeviceCategories();
  for (const item of ALL_DEVICE_DATA_CATEGORIES) {
    if (typeof rawCats[item.id] === "boolean") {
      deviceCategories[item.id] = rawCats[item.id] as boolean;
    }
  }
  return {
    internet: sanitizeLevel(obj.internet, "ask"),
    device: sanitizeLevel(obj.device, "ask"),
    files: sanitizeLevel(obj.files, "ask"),
    external_sharing: sanitizeLevel(obj.external_sharing, "ask"),
    deviceCategories,
    allowPrivateDataToInternet: false,
  };
}

export interface PendingPermissionPrompt {
  readonly id: string;
  readonly taskId: string;
  readonly category: PermissionCategory;
  readonly deviceSubcategory?: DeviceDataCategory;
  readonly toolId: string;
  readonly toolName: string;
  readonly sensitive: boolean;
  readonly headline: string;
  readonly reason: string;
  readonly accessedInfo: string;
  readonly outgoingDataSummary: string;
  readonly allowPermanentOption: boolean;
}

export type PermissionPromptHandler = (
  prompt: PendingPermissionPrompt,
) => Promise<PermissionPromptChoice>;

export interface PolicyMutationActor {
  readonly source: "user" | "model" | "web" | "document";
}

export function permissionLevelLabel(level: PermissionAccessLevel): string {
  switch (level) {
    case "deny":
      return "Não acessar";
    case "ask":
      return "Perguntar sempre";
    case "allow_all":
      return "Acesso a tudo";
  }
}

export function permissionCategoryLabel(cat: PermissionCategory): string {
  switch (cat) {
    case "internet":
      return "Acesso à internet";
    case "device":
      return "Acesso ao dispositivo";
    case "files":
      return "Acesso aos arquivos";
    case "external_sharing":
      return "Compartilhamento externo";
  }
}

export function buildPermissionHeadline(
  userName: string | undefined,
  category: PermissionCategory,
  toolName: string,
  sensitive: boolean,
): string {
  const prefix = userName && userName.trim() ? `${userName.trim()}, ` : "";
  if (sensitive || category === "external_sharing") {
    return `${prefix}esta operação sensível (${toolName}) exige sua confirmação explícita. Você permite?`;
  }
  switch (category) {
    case "internet":
      return `${prefix}preciso acessar a internet para encontrar essa informação. Você permite?`;
    case "files":
      return `${prefix}preciso consultar os arquivos autorizados para atender seu pedido. Você permite?`;
    case "device":
      return `${prefix}preciso consultar informações locais do aparelho (${toolName}). Você permite?`;
  }
}

export class NixPermissionManager {
  private policy: NixPermissionPolicy;
  private readonly taskCategoryGrants = new Map<string, Set<PermissionCategory>>();
  private readonly listeners = new Set<(policy: NixPermissionPolicy) => void>();
  private promptSeq = 0;

  constructor(initialPolicy?: unknown) {
    this.policy = sanitizePermissionPolicy(initialPolicy);
  }

  getPolicy(): NixPermissionPolicy {
    return {
      ...this.policy,
      deviceCategories: { ...this.policy.deviceCategories },
    };
  }

  subscribe(listener: (policy: NixPermissionPolicy) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    const snap = this.getPolicy();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        // Listener nunca pode interromper o gerenciador de permissões.
      }
    }
  }

  /**
   * Somente ações iniciadas explicitamente pelo usuário podem modificar permissões.
   * Modelos de IA, páginas da internet e documentos são estritamente bloqueados.
   */
  setCategoryLevel(
    category: PermissionCategory,
    level: PermissionAccessLevel,
    actor: PolicyMutationActor = { source: "user" },
  ): boolean {
    if (actor.source !== "user") {
      return false;
    }
    this.policy = {
      ...this.policy,
      [category]: sanitizeLevel(level),
    };
    if (level === "deny") {
      this.revokeCategoryTaskGrants(category);
    }
    this.notify();
    return true;
  }

  setDeviceSubcategoryEnabled(
    subcategory: DeviceDataCategory,
    enabled: boolean,
    actor: PolicyMutationActor = { source: "user" },
  ): boolean {
    if (actor.source !== "user") {
      return false;
    }
    this.policy = {
      ...this.policy,
      deviceCategories: {
        ...this.policy.deviceCategories,
        [subcategory]: Boolean(enabled),
      },
    };
    this.notify();
    return true;
  }

  revokeTaskGrants(taskId: string): void {
    this.taskCategoryGrants.delete(taskId);
  }

  revokeCategoryTaskGrants(category: PermissionCategory): void {
    for (const grants of this.taskCategoryGrants.values()) {
      grants.delete(category);
    }
  }

  /** Revoga todas as autorizações automáticas/temporárias, retornando tudo para "Perguntar sempre". */
  revokeAll(actor: PolicyMutationActor = { source: "user" }): boolean {
    if (actor.source !== "user") {
      return false;
    }
    this.taskCategoryGrants.clear();
    this.policy = {
      ...this.policy,
      internet: "ask",
      device: "ask",
      files: "ask",
      external_sharing: "ask",
    };
    this.notify();
    return true;
  }

  serialize(): string {
    return JSON.stringify(this.getPolicy());
  }

  loadFromJson(json: string | null | undefined): NixPermissionPolicy {
    if (!json) return this.getPolicy();
    try {
      this.policy = sanitizePermissionPolicy(JSON.parse(json));
      this.notify();
    } catch {
      // Mantém política segura atual se JSON estiver corrompido.
    }
    return this.getPolicy();
  }

  async check(
    req: PermissionCheckRequest,
    options: {
      readonly userName?: string;
      readonly promptUser?: PermissionPromptHandler;
    } = {},
  ): Promise<PermissionCheckResult> {
    const { tool, taskId, reason, outgoingDataSummary } = req;
    const category = tool.category;
    const level = this.policy[category];

    // 1. Verifica se a subcategoria de dados do dispositivo está desativada pelo usuário
    if (tool.deviceSubcategory && !this.policy.deviceCategories[tool.deviceSubcategory]) {
      const catInfo = ALL_DEVICE_DATA_CATEGORIES.find((c) => c.id === tool.deviceSubcategory);
      return {
        allowed: false,
        decision: "blocked_policy",
        message: `A categoria '${catInfo?.label ?? tool.deviceSubcategory}' está desativada em Permissões de acesso.`,
      };
    }

    // 2. Nível "Não acessar" bloqueia imediatamente sem consultar externamente
    if (level === "deny") {
      return {
        allowed: false,
        decision: "blocked_policy",
        message: `${permissionCategoryLabel(category)} está definido como "Não acessar". A inteligência local continua disponível offline.`,
      };
    }

    // 3. Operações sensíveis ou compartilhamento externo SEMPRE exigem confirmação específica,
    //    mesmo quando o nível estiver em "Acesso a tudo".
    const mustAskExplicitly = tool.sensitive || category === "external_sharing";

    if (!mustAskExplicitly) {
      if (level === "allow_all") {
        return { allowed: true, decision: "allowed_auto" };
      }
      if (this.taskCategoryGrants.get(taskId)?.has(category)) {
        return { allowed: true, decision: "allowed_task" };
      }
    }

    // 4. Sem manipulador interativo -> falha fechada (nunca autoriza silenciosamente)
    if (!options.promptUser) {
      return {
        allowed: false,
        decision: "denied",
        message: `Autorização necessária para ${tool.name}, mas nenhuma confirmação interativa foi recebida.`,
      };
    }

    const subcatInfo = tool.deviceSubcategory
      ? ALL_DEVICE_DATA_CATEGORIES.find((c) => c.id === tool.deviceSubcategory)
      : undefined;

    const prompt: PendingPermissionPrompt = {
      id: `perm-${++this.promptSeq}-${Date.now()}`,
      taskId,
      category,
      deviceSubcategory: tool.deviceSubcategory,
      toolId: tool.id,
      toolName: tool.name,
      sensitive: mustAskExplicitly,
      headline: buildPermissionHeadline(options.userName, category, tool.name, mustAskExplicitly),
      reason,
      accessedInfo: subcatInfo
        ? `${permissionCategoryLabel(category)} · ${subcatInfo.label}`
        : permissionCategoryLabel(category),
      outgoingDataSummary,
      allowPermanentOption: !mustAskExplicitly,
    };

    const choice = await options.promptUser(prompt);

    if (choice === "allow_once") {
      return { allowed: true, decision: "allowed_once" };
    }
    if (choice === "allow_task" && !mustAskExplicitly) {
      let set = this.taskCategoryGrants.get(taskId);
      if (!set) {
        set = new Set<PermissionCategory>();
        this.taskCategoryGrants.set(taskId, set);
      }
      set.add(category);
      return { allowed: true, decision: "allowed_task" };
    }
    if (choice === "allow_task" && mustAskExplicitly) {
      // Operações sensíveis nunca viram concessão automática de tarefa
      return { allowed: true, decision: "allowed_once" };
    }
    if (choice === "allow_permanent" && !mustAskExplicitly) {
      this.setCategoryLevel(category, "allow_all", { source: "user" });
      return { allowed: true, decision: "allowed_auto" };
    }

    return {
      allowed: false,
      decision: "denied",
      message: `Permissão negada para ${tool.name}.`,
    };
  }
}
