/**
 * Registro transparente e higienizado de atividades do NIX (ferramentas, permissões e fontes).
 *
 * Nunca armazena senhas, API keys, tokens ou conteúdo privado desnecessário.
 */

import {
  redactSensitiveText,
  type DeviceDataCategory,
  type PermissionCategory,
  type PermissionDecisionKind,
  type ToolActivityRecordInput,
  type ToolProcessingMode,
} from "./nix-tool-registry";

export interface NixActivityEntry {
  readonly id: string;
  readonly timestampMs: number;
  readonly taskId: string;
  readonly toolId: string;
  readonly toolName: string;
  readonly category: PermissionCategory;
  readonly deviceSubcategory?: DeviceDataCategory;
  readonly reason: string;
  readonly permissionGrant: PermissionDecisionKind;
  readonly consultedSites: readonly string[];
  readonly status: "success" | "denied" | "cancelled" | "error";
  readonly error?: string;
  readonly processingMode: ToolProcessingMode;
  readonly durationMs: number;
}

const MAX_ACTIVITY_ENTRIES = 120;

export function formatProcessingModeLabel(mode: ToolProcessingMode): string {
  switch (mode) {
    case "offline":
      return "Local (Offline)";
    case "local_connected":
      return "Local conectado (IA local + pesquisa web)";
    case "online":
      return "Online (IA em nuvem)";
  }
}

export function formatPermissionGrantLabel(grant: PermissionDecisionKind): string {
  switch (grant) {
    case "allowed_once":
      return "Permitido uma vez";
    case "allowed_task":
      return "Permitido na tarefa";
    case "allowed_auto":
      return "Autorizado automaticamente";
    case "denied":
      return "Negado pelo usuário";
    case "blocked_policy":
      return "Bloqueado pela política";
  }
}

export class NixActivityLog {
  private entries: NixActivityEntry[] = [];
  private seq = 0;
  private readonly listeners = new Set<(entries: readonly NixActivityEntry[]) => void>();

  record(input: ToolActivityRecordInput): NixActivityEntry {
    const sites = Array.from(
      new Set(
        input.sources
          .map((s) => s.domain || s.url)
          .filter((v): v is string => typeof v === "string" && v.length > 0)
          .map((v) => redactSensitiveText(v).slice(0, 120)),
      ),
    ).slice(0, 8);

    const entry: NixActivityEntry = {
      id: `act-${++this.seq}-${input.timestampMs}`,
      timestampMs: input.timestampMs,
      taskId: input.taskId,
      toolId: input.toolId,
      toolName: input.toolName,
      category: input.category,
      deviceSubcategory: input.deviceSubcategory,
      reason: redactSensitiveText(input.reason).slice(0, 200),
      permissionGrant: input.permissionGrant,
      consultedSites: sites,
      status: input.status,
      error: input.error ? redactSensitiveText(input.error).slice(0, 220) : undefined,
      processingMode: input.processingMode,
      durationMs: Math.max(0, Math.round(input.durationMs)),
    };

    this.entries = [entry, ...this.entries].slice(0, MAX_ACTIVITY_ENTRIES);
    this.notify();
    return entry;
  }

  list(): readonly NixActivityEntry[] {
    return this.entries.slice();
  }

  clear(): void {
    this.entries = [];
    this.notify();
  }

  subscribe(listener: (entries: readonly NixActivityEntry[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  serialize(): string {
    return JSON.stringify(this.entries);
  }

  loadFromJson(json: string | null | undefined): readonly NixActivityEntry[] {
    if (!json) return this.list();
    try {
      const parsed = JSON.parse(json);
      if (!Array.isArray(parsed)) return this.list();
      this.entries = parsed
        .filter((it): it is NixActivityEntry => Boolean(it && typeof it.id === "string" && typeof it.toolId === "string"))
        .slice(0, MAX_ACTIVITY_ENTRIES);
      this.notify();
    } catch {
      // Ignora JSON corrompido
    }
    return this.list();
  }

  private notify(): void {
    const snap = this.list();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        // Isola falhas de listener
      }
    }
  }
}
