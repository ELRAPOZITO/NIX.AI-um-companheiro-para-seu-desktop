/**
 * Runtime reativo do NIX Organic Personality Engine 1.0.
 *
 * Persiste localmente em `Storage` (sem enviar nada para a nuvem automaticamente):
 * - Configurações e perfis de personalidade (`nix-personality-config-v1`)
 * - Memória Conversacional em 4 camadas (`nix-conversational-memory-v1`)
 * - Configurações de Expressões Contextuais (`nix-contextual-expressions-v1`)
 */

import { signal, Storage } from "nsh";
import {
  applyExpressivityLevelPreset,
  DEFAULT_CONTEXTUAL_EXPRESSION_SETTINGS,
  NixContextualExpressionCoordinator,
  sanitizeContextualExpressionSettings,
  type ContextualExpressionSettings,
  type ContextualExpressionType,
  type ExpressiveDiagnosticRecord,
  type ExpressivityLevel,
} from "./nix-contextual-expressions";
import {
  applyPersonalityPreset,
  DEFAULT_NIX_PERSONALITY_CONFIG,
  NixConversationalMemoryStore,
  sanitizePersonalityConfig,
  type ConversationalMemoryCategory,
  type ConversationalMemorySnapshot,
  type NixPersonalityConfig,
  type NixPersonalityProfileId,
} from "./nix-personality-engine";

const PERSONALITY_KEY = "nix-personality-config-v1";
const CONV_MEMORY_KEY = "nix-conversational-memory-v1";
const EXPRESSIONS_KEY = "nix-contextual-expressions-v1";

export const nixConversationalMemory = new NixConversationalMemoryStore();
export const nixExpressionCoordinator = new NixContextualExpressionCoordinator();

export const nixPersonalityConfig = signal<NixPersonalityConfig>({ ...DEFAULT_NIX_PERSONALITY_CONFIG });
export const nixConversationalMemorySnap = signal<ConversationalMemorySnapshot>(
  nixConversationalMemory.getSnapshot(),
);
export const nixExpressionSettings = signal<ContextualExpressionSettings>({
  ...DEFAULT_CONTEXTUAL_EXPRESSION_SETTINGS,
});
export const nixExpressionDiagnostics = signal<readonly ExpressiveDiagnosticRecord[]>([]);

let previewExpressionCallback: ((type: ContextualExpressionType) => void) | null = null;
let hydrated = false;

nixConversationalMemory.subscribe((snap) => {
  nixConversationalMemorySnap.set(snap);
  void Storage.setItem(CONV_MEMORY_KEY, nixConversationalMemory.serialize()).catch(() => {});
});

nixExpressionCoordinator.subscribe(() => {
  nixExpressionSettings.set(nixExpressionCoordinator.getSettings());
  nixExpressionDiagnostics.set(nixExpressionCoordinator.getDiagnostics());
});

export async function hydrateNixPersonalityRuntime(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const [pJson, mJson, eJson] = await Promise.all([
      Storage.getItem(PERSONALITY_KEY),
      Storage.getItem(CONV_MEMORY_KEY),
      Storage.getItem(EXPRESSIONS_KEY),
    ]);
    if (pJson) {
      const parsed = JSON.parse(pJson) as Partial<NixPersonalityConfig>;
      nixPersonalityConfig.set(sanitizePersonalityConfig(parsed));
    }
    if (mJson) {
      nixConversationalMemory.loadFromJson(mJson);
    }
    if (eJson) {
      const parsed = JSON.parse(eJson) as Partial<ContextualExpressionSettings>;
      nixExpressionCoordinator.updateSettings(parsed);
    }
  } catch {
    // Mantém padrões seguros (NIX Original + Expressividade Natural)
  }
}

export function updateNixPersonalityConfig(patch: Partial<NixPersonalityConfig>): NixPersonalityConfig {
  const next = sanitizePersonalityConfig({ ...nixPersonalityConfig(), ...patch });
  nixPersonalityConfig.set(next);
  void Storage.setItem(PERSONALITY_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export function selectNixPersonalityProfile(profileId: NixPersonalityProfileId): NixPersonalityConfig {
  const next = applyPersonalityPreset(nixPersonalityConfig(), profileId);
  nixPersonalityConfig.set(next);
  void Storage.setItem(PERSONALITY_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export function resetNixPersonalityConfig(): NixPersonalityConfig {
  const next: NixPersonalityConfig = { ...DEFAULT_NIX_PERSONALITY_CONFIG };
  nixPersonalityConfig.set(next);
  void Storage.setItem(PERSONALITY_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export function updateNixExpressionSettings(
  patch: Partial<ContextualExpressionSettings>,
): ContextualExpressionSettings {
  const next = nixExpressionCoordinator.updateSettings(patch);
  void Storage.setItem(EXPRESSIONS_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export function selectNixExpressivityLevel(level: ExpressivityLevel): ContextualExpressionSettings {
  const next = applyExpressivityLevelPreset(nixExpressionCoordinator.getSettings(), level);
  nixExpressionCoordinator.updateSettings(next);
  void Storage.setItem(EXPRESSIONS_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export function resetNixExpressionSettings(): ContextualExpressionSettings {
  const next = nixExpressionCoordinator.resetSettings();
  void Storage.setItem(EXPRESSIONS_KEY, JSON.stringify(next)).catch(() => {});
  return next;
}

export function addUserConversationalMemory(
  category: ConversationalMemoryCategory,
  text: string,
): boolean {
  return nixConversationalMemory.addItem({ category, text }) !== null;
}

export function editUserConversationalMemory(
  id: string,
  text: string,
  category?: ConversationalMemoryCategory,
): boolean {
  return nixConversationalMemory.updateItem(id, { text, category });
}

export function deleteUserConversationalMemory(id: string): boolean {
  return nixConversationalMemory.deleteItem(id);
}

export function registerContextualExpressionPreviewHandler(
  handler: ((type: ContextualExpressionType) => void) | null,
): void {
  previewExpressionCallback = handler;
}

export function triggerContextualExpressionPreview(type: ContextualExpressionType): void {
  previewExpressionCallback?.(type);
}
