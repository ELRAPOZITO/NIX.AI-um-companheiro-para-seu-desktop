/**
 * NIX Tool Registry — Registro centralizado, modular e extensível de ferramentas do NIX Device Agent.
 *
 * Princípios de segurança inspirados no Codex:
 * 1. A decisão da IA é estritamente separada da autorização e da execução efetiva.
 * 2. Nenhuma string arbitrária gerada pelo modelo é executada como comando de sistema.
 * 3. Toda ferramenta declara identificador único, categoria de permissão, esquema de parâmetros,
 *    limites de execução, timeout e suporte a cancelamento (`AbortSignal`).
 * 4. Toda execução verifica permissão no momento exato da chamada e registra atividade higienizada.
 */

export type PermissionCategory =
  | "internet"
  | "device"
  | "files"
  | "external_sharing";

export type DeviceDataCategory =
  | "device_info"
  | "battery"
  | "thermal_sensors"
  | "cpu"
  | "gpu"
  | "ram"
  | "storage"
  | "network"
  | "npu"
  | "installed_models"
  | "authorized_files"
  | "authorized_media"
  | "apps_info";

export type ToolParamType = "string" | "number" | "boolean";

export interface ToolParameterSpec {
  readonly type: ToolParamType;
  readonly description: string;
  readonly required?: boolean;
  readonly maxLength?: number;
  readonly min?: number;
  readonly max?: number;
  readonly enumValues?: readonly string[];
}

export interface ToolSourceRef {
  readonly title: string;
  readonly url: string;
  readonly domain?: string;
}

export type ToolProcessingMode = "offline" | "local_connected" | "online";

export interface ToolExecutionContext {
  readonly taskId: string;
  readonly reason: string;
  readonly signal: AbortSignal;
  readonly processingMode: ToolProcessingMode;
}

export interface ToolExecutionOutput {
  readonly ok: boolean;
  readonly summary: string;
  readonly data?: Record<string, unknown>;
  readonly sources?: readonly ToolSourceRef[];
  readonly error?: string;
  readonly errorCode?: string;
}

export interface NixToolDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: PermissionCategory;
  readonly deviceSubcategory?: DeviceDataCategory;
  /** Operações destrutivas, escrita crítica ou envio externo exigem confirmação explícita sempre. */
  readonly sensitive: boolean;
  readonly readOnly: boolean;
  readonly parameters: Readonly<Record<string, ToolParameterSpec>>;
  readonly maxExecutionMs: number;
  readonly maxCallsPerTask: number;
  /** Rótulo discreto exibido exclusivamente dentro do Compact Side Chat enquanto executa. */
  readonly activityLabel: string;
  /** Descreve resumidamente quais dados podem sair do aparelho (para diálogo de autorização). */
  readonly describeOutgoingData?: (params: Record<string, unknown>) => string;
  readonly execute: (
    params: Record<string, unknown>,
    ctx: ToolExecutionContext,
  ) => Promise<ToolExecutionOutput>;
}

export type PermissionDecisionKind =
  | "allowed_once"
  | "allowed_task"
  | "allowed_auto"
  | "denied"
  | "blocked_policy";

export interface PermissionCheckRequest {
  readonly taskId: string;
  readonly tool: NixToolDefinition;
  readonly params: Record<string, unknown>;
  readonly reason: string;
  readonly outgoingDataSummary: string;
}

export interface PermissionCheckResult {
  readonly allowed: boolean;
  readonly decision: PermissionDecisionKind;
  readonly message?: string;
}

export type PermissionChecker = (
  req: PermissionCheckRequest,
) => Promise<PermissionCheckResult>;

export interface ToolActivityRecordInput {
  readonly timestampMs: number;
  readonly taskId: string;
  readonly toolId: string;
  readonly toolName: string;
  readonly category: PermissionCategory;
  readonly deviceSubcategory?: DeviceDataCategory;
  readonly reason: string;
  readonly permissionGrant: PermissionDecisionKind;
  readonly sources: readonly ToolSourceRef[];
  readonly status: "success" | "denied" | "cancelled" | "error";
  readonly error?: string;
  readonly processingMode: ToolProcessingMode;
  readonly durationMs: number;
}

export type ToolActivityObserver = (record: ToolActivityRecordInput) => void;

export interface ToolInvocationResult {
  readonly ok: boolean;
  readonly toolId: string;
  readonly category: PermissionCategory;
  readonly summary: string;
  readonly data?: Record<string, unknown>;
  readonly sources: readonly ToolSourceRef[];
  readonly error?: string;
  readonly errorCode?:
    | "UNKNOWN_TOOL"
    | "INVALID_PARAMS"
    | "LIMIT_EXCEEDED"
    | "PERMISSION_DENIED"
    | "CANCELLED"
    | "TIMEOUT"
    | "EXECUTION_ERROR";
  readonly permissionGrant: PermissionDecisionKind;
  readonly durationMs: number;
  readonly cancelled: boolean;
  readonly processingMode: ToolProcessingMode;
}

/**
 * Valida os parâmetros recebidos contra o esquema da ferramenta.
 * Rejeita campos desconhecidos excessivos, tipos incorretos, strings acima do limite
 * e valores numéricos fora do intervalo permitido.
 */
export function validateToolParams(
  tool: NixToolDefinition,
  rawParams: unknown,
): { readonly ok: true; readonly params: Record<string, unknown> } | { readonly ok: false; readonly error: string } {
  if (rawParams !== undefined && (typeof rawParams !== "object" || rawParams === null || Array.isArray(rawParams))) {
    return { ok: false, error: "Os parâmetros da ferramenta devem ser um objeto JSON válido." };
  }
  const input = (rawParams ?? {}) as Record<string, unknown>;
  const cleaned: Record<string, unknown> = {};

  for (const [key, spec] of Object.entries(tool.parameters)) {
    const val = input[key];
    if (val === undefined || val === null || val === "") {
      if (spec.required) {
        return { ok: false, error: `Parâmetro obrigatório ausente: '${key}'.` };
      }
      continue;
    }
    if (spec.type === "string") {
      if (typeof val !== "string") {
        return { ok: false, error: `Parâmetro '${key}' deve ser texto.` };
      }
      const trimmed = val.trim();
      if (spec.required && !trimmed) {
        return { ok: false, error: `Parâmetro obrigatório '${key}' não pode estar vazio.` };
      }
      const maxLen = spec.maxLength ?? 512;
      if (trimmed.length > maxLen) {
        return { ok: false, error: `Parâmetro '${key}' excede o limite de ${maxLen} caracteres.` };
      }
      if (spec.enumValues && !spec.enumValues.includes(trimmed)) {
        return { ok: false, error: `Valor inválido para '${key}'. Permitidos: ${spec.enumValues.join(", ")}.` };
      }
      cleaned[key] = trimmed;
    } else if (spec.type === "number") {
      if (typeof val !== "number" || !Number.isFinite(val)) {
        return { ok: false, error: `Parâmetro '${key}' deve ser número finito.` };
      }
      if (spec.min !== undefined && val < spec.min) {
        return { ok: false, error: `Parâmetro '${key}' abaixo do mínimo (${spec.min}).` };
      }
      if (spec.max !== undefined && val > spec.max) {
        return { ok: false, error: `Parâmetro '${key}' acima do máximo (${spec.max}).` };
      }
      cleaned[key] = val;
    } else if (spec.type === "boolean") {
      if (typeof val !== "boolean") {
        return { ok: false, error: `Parâmetro '${key}' deve ser booleano.` };
      }
      cleaned[key] = val;
    }
  }

  return { ok: true, params: cleaned };
}

/** Remove segredos óbvios (API keys, Bearer tokens) antes de registrar qualquer resumo. */
export function redactSensitiveText(input: string): string {
  if (!input) return "";
  return input
    .replace(/Bearer\s+[A-Za-z0-9._\-]{8,}/gi, "Bearer [REDACTED]")
    .replace(/(?:tvly|sk|AIza|BSA|gsk|xai)-[A-Za-z0-9_\-]{8,}/g, "[REDACTED_KEY]")
    .replace(/(?:api[_-]?key|token|password|senha)\s*[:=]\s*\S+/gi, "[REDACTED_CREDENTIAL]");
}

export class NixToolRegistry {
  private readonly tools = new Map<string, NixToolDefinition>();
  private readonly taskCounters = new Map<string, Map<string, number>>();
  private readonly observers = new Set<ToolActivityObserver>();

  register(tool: NixToolDefinition): void {
    if (!tool.id || !/^[a-z][a-z0-9_.-]{1,63}$/.test(tool.id)) {
      throw new Error(`Identificador de ferramenta inválido: ${tool.id}`);
    }
    this.tools.set(tool.id, tool);
  }

  unregister(toolId: string): boolean {
    return this.tools.delete(toolId);
  }

  get(toolId: string): NixToolDefinition | undefined {
    return this.tools.get(toolId);
  }

  list(): readonly NixToolDefinition[] {
    return Array.from(this.tools.values());
  }

  listByCategory(category: PermissionCategory): readonly NixToolDefinition[] {
    return this.list().filter((t) => t.category === category);
  }

  addActivityObserver(observer: ToolActivityObserver): () => void {
    this.observers.add(observer);
    return () => this.observers.delete(observer);
  }

  resetTaskCounters(taskId: string): void {
    this.taskCounters.delete(taskId);
  }

  private emitActivity(record: ToolActivityRecordInput): void {
    const safeRecord: ToolActivityRecordInput = {
      ...record,
      reason: redactSensitiveText(record.reason).slice(0, 220),
      error: record.error ? redactSensitiveText(record.error).slice(0, 260) : undefined,
    };
    for (const observer of this.observers) {
      try {
        observer(safeRecord);
      } catch {
        // Observador nunca pode quebrar o fluxo principal de ferramentas.
      }
    }
  }

  async invoke(options: {
    readonly toolId: string;
    readonly params?: unknown;
    readonly taskId: string;
    readonly reason: string;
    readonly checkPermission: PermissionChecker;
    readonly signal?: AbortSignal;
    readonly processingMode?: ToolProcessingMode;
    readonly onPhaseChange?: (phase: "permission" | "executing" | "done") => void;
  }): Promise<ToolInvocationResult> {
    const startedAt = Date.now();
    const processingMode: ToolProcessingMode = options.processingMode ?? "offline";
    const tool = this.tools.get(options.toolId);

    if (!tool) {
      return {
        ok: false,
        toolId: options.toolId,
        category: "device",
        summary: `Ferramenta '${options.toolId}' não registrada no NIX.`,
        sources: [],
        error: `Ferramenta '${options.toolId}' não encontrada ou não permitida.`,
        errorCode: "UNKNOWN_TOOL",
        permissionGrant: "blocked_policy",
        durationMs: Date.now() - startedAt,
        cancelled: false,
        processingMode,
      };
    }

    // 1. Validação de entrada
    const validation = validateToolParams(tool, options.params);
    if (!validation.ok) {
      const durationMs = Date.now() - startedAt;
      this.emitActivity({
        timestampMs: startedAt,
        taskId: options.taskId,
        toolId: tool.id,
        toolName: tool.name,
        category: tool.category,
        deviceSubcategory: tool.deviceSubcategory,
        reason: options.reason,
        permissionGrant: "blocked_policy",
        sources: [],
        status: "error",
        error: validation.error,
        processingMode,
        durationMs,
      });
      return {
        ok: false,
        toolId: tool.id,
        category: tool.category,
        summary: validation.error,
        sources: [],
        error: validation.error,
        errorCode: "INVALID_PARAMS",
        permissionGrant: "blocked_policy",
        durationMs,
        cancelled: false,
        processingMode,
      };
    }

    // 2. Limite de chamadas por tarefa
    let perTask = this.taskCounters.get(options.taskId);
    if (!perTask) {
      perTask = new Map<string, number>();
      this.taskCounters.set(options.taskId, perTask);
    }
    const usedCalls = perTask.get(tool.id) ?? 0;
    if (usedCalls >= tool.maxCallsPerTask) {
      const err = `Limite de ${tool.maxCallsPerTask} execução(ões) por tarefa atingido para '${tool.name}'.`;
      const durationMs = Date.now() - startedAt;
      this.emitActivity({
        timestampMs: startedAt,
        taskId: options.taskId,
        toolId: tool.id,
        toolName: tool.name,
        category: tool.category,
        deviceSubcategory: tool.deviceSubcategory,
        reason: options.reason,
        permissionGrant: "blocked_policy",
        sources: [],
        status: "error",
        error: err,
        processingMode,
        durationMs,
      });
      return {
        ok: false,
        toolId: tool.id,
        category: tool.category,
        summary: err,
        sources: [],
        error: err,
        errorCode: "LIMIT_EXCEEDED",
        permissionGrant: "blocked_policy",
        durationMs,
        cancelled: false,
        processingMode,
      };
    }

    // 3. Cancelamento prévio
    if (options.signal?.aborted) {
      const durationMs = Date.now() - startedAt;
      this.emitActivity({
        timestampMs: startedAt,
        taskId: options.taskId,
        toolId: tool.id,
        toolName: tool.name,
        category: tool.category,
        deviceSubcategory: tool.deviceSubcategory,
        reason: options.reason,
        permissionGrant: "denied",
        sources: [],
        status: "cancelled",
        error: "Operação cancelada pelo usuário.",
        processingMode,
        durationMs,
      });
      return {
        ok: false,
        toolId: tool.id,
        category: tool.category,
        summary: "Operação cancelada.",
        sources: [],
        error: "Operação cancelada pelo usuário.",
        errorCode: "CANCELLED",
        permissionGrant: "denied",
        durationMs,
        cancelled: true,
        processingMode,
      };
    }

    // 4. Verificação obrigatória de permissão no momento da execução
    options.onPhaseChange?.("permission");
    const outgoingDataSummary = tool.describeOutgoingData
      ? redactSensitiveText(tool.describeOutgoingData(validation.params))
      : tool.category === "internet"
        ? "Consulta pública de pesquisa (sem envio de arquivos privados ou memórias pessoais)."
        : "Leitura local somente no aparelho (nenhum dado enviado externamente).";

    const perm = await options.checkPermission({
      taskId: options.taskId,
      tool,
      params: validation.params,
      reason: options.reason,
      outgoingDataSummary,
    });

    if (!perm.allowed) {
      const err = perm.message || `Acesso à categoria '${tool.category}' negado pelo usuário.`;
      const durationMs = Date.now() - startedAt;
      this.emitActivity({
        timestampMs: startedAt,
        taskId: options.taskId,
        toolId: tool.id,
        toolName: tool.name,
        category: tool.category,
        deviceSubcategory: tool.deviceSubcategory,
        reason: options.reason,
        permissionGrant: perm.decision,
        sources: [],
        status: "denied",
        error: err,
        processingMode,
        durationMs,
      });
      return {
        ok: false,
        toolId: tool.id,
        category: tool.category,
        summary: err,
        sources: [],
        error: err,
        errorCode: "PERMISSION_DENIED",
        permissionGrant: perm.decision,
        durationMs,
        cancelled: false,
        processingMode,
      };
    }

    // 5. Execução com timeout e suporte a cancelamento
    perTask.set(tool.id, usedCalls + 1);
    options.onPhaseChange?.("executing");

    const controller = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onExternalAbort, { once: true });
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, Math.max(250, tool.maxExecutionMs));

    const effectiveMode: ToolProcessingMode =
      tool.category === "internet" && processingMode === "offline"
        ? "local_connected"
        : processingMode;

    try {
      const execPromise = tool.execute(validation.params, {
        taskId: options.taskId,
        reason: options.reason,
        signal: controller.signal,
        processingMode: effectiveMode,
      });

      const abortPromise = new Promise<ToolExecutionOutput>((_, reject) => {
        if (controller.signal.aborted) {
          reject(new Error(timedOut ? "TOOL_TIMEOUT" : "TOOL_CANCELLED"));
          return;
        }
        controller.signal.addEventListener(
          "abort",
          () => reject(new Error(timedOut ? "TOOL_TIMEOUT" : "TOOL_CANCELLED")),
          { once: true },
        );
      });

      const output = await Promise.race([execPromise, abortPromise]);
      const durationMs = Date.now() - startedAt;
      const sources = output.sources ?? [];

      this.emitActivity({
        timestampMs: startedAt,
        taskId: options.taskId,
        toolId: tool.id,
        toolName: tool.name,
        category: tool.category,
        deviceSubcategory: tool.deviceSubcategory,
        reason: options.reason,
        permissionGrant: perm.decision,
        sources,
        status: output.ok ? "success" : "error",
        error: output.error,
        processingMode: effectiveMode,
        durationMs,
      });

      return {
        ok: output.ok,
        toolId: tool.id,
        category: tool.category,
        summary: output.summary,
        data: output.data,
        sources,
        error: output.error,
        errorCode: output.ok ? undefined : "EXECUTION_ERROR",
        permissionGrant: perm.decision,
        durationMs,
        cancelled: false,
        processingMode: effectiveMode,
      };
    } catch (caught) {
      const durationMs = Date.now() - startedAt;
      const isCancelled = !timedOut && (options.signal?.aborted || (caught instanceof Error && caught.message === "TOOL_CANCELLED"));
      const isTimeout = timedOut || (caught instanceof Error && caught.message === "TOOL_TIMEOUT");
      const errMsg = isCancelled
        ? "Operação cancelada pelo usuário."
        : isTimeout
          ? `Tempo limite excedido (${tool.maxExecutionMs} ms) ao executar '${tool.name}'.`
          : caught instanceof Error
            ? caught.message
            : String(caught);

      this.emitActivity({
        timestampMs: startedAt,
        taskId: options.taskId,
        toolId: tool.id,
        toolName: tool.name,
        category: tool.category,
        deviceSubcategory: tool.deviceSubcategory,
        reason: options.reason,
        permissionGrant: perm.decision,
        sources: [],
        status: isCancelled ? "cancelled" : "error",
        error: errMsg,
        processingMode: effectiveMode,
        durationMs,
      });

      return {
        ok: false,
        toolId: tool.id,
        category: tool.category,
        summary: errMsg,
        sources: [],
        error: errMsg,
        errorCode: isCancelled ? "CANCELLED" : isTimeout ? "TIMEOUT" : "EXECUTION_ERROR",
        permissionGrant: perm.decision,
        durationMs,
        cancelled: isCancelled,
        processingMode: effectiveMode,
      };
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onExternalAbort);
      options.onPhaseChange?.("done");
    }
  }
}
