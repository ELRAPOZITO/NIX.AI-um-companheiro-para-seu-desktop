/**
 * Estado e regras puras do Assistente de Primeira Configuração (8 etapas) do NIX.AI.
 *
 * - Novos usuários passam por um assistente compacto e opcional (sem exigir conta nem API paga).
 * - Usuários existentes que estão apenas atualizando o aplicativo (já possuem modelos locais,
 *   histórico ou configuração prévia) NÃO veem o assistente novamente.
 */

export const NIX_ONBOARDING_STORAGE_KEY = "nix_onboarding_v1_completed";

export const NIX_ONBOARDING_STEPS = [
  { id: 1, key: "welcome", title: "Boas-vindas ao NIX" },
  { id: 2, key: "compatibility", title: "Compatibilidade do aparelho" },
  { id: 3, key: "backend", title: "Backend de execução" },
  { id: 4, key: "model_recommendation", title: "Recomendação de IA" },
  { id: 5, key: "install_components", title: "Instalar modelos" },
  { id: 6, key: "multimodal", title: "Audição, voz e visão (opcional)" },
  { id: 7, key: "permissions", title: "Permissões de acesso" },
  { id: 8, key: "personalize", title: "Personalização do NIX" },
] as const;

export type OnboardingStepKey = (typeof NIX_ONBOARDING_STEPS)[number]["key"];

export interface OnboardingVisibilityInput {
  readonly completedFlagStored: boolean;
  readonly hasInstalledModels: boolean;
  readonly hasExistingConversations: boolean;
  readonly hasCustomLookNameOrPrefs: boolean;
  readonly forceOpenManually?: boolean;
}

/**
 * Decide se o assistente inicial deve abrir automaticamente.
 * Garante que atualizações de instalações existentes (como o Galaxy S23 Ultra já configurado)
 * NUNCA reabram o assistente automaticamente.
 */
export function shouldShowOnboardingWizard(input: OnboardingVisibilityInput): boolean {
  if (input.forceOpenManually) return true;
  if (input.completedFlagStored) return false;
  if (input.hasInstalledModels || input.hasExistingConversations || input.hasCustomLookNameOrPrefs) {
    return false;
  }
  return true;
}

let onboardingOpener: (() => void) | null = null;

export function registerOnboardingOpener(fn: (() => void) | null): void {
  onboardingOpener = fn;
}

export function openOnboardingWizard(): boolean {
  if (!onboardingOpener) return false;
  onboardingOpener();
  return true;
}
