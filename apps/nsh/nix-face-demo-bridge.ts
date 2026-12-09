/**
 * Ponte leve e temporária para o Modo de Demonstração do NIX Organic Face Physics
 * em Configurações -> Aparência -> Rosto e Física (100% simulado, sem acionar a IA).
 */

export type NixFaceDemoCommand =
  | "blink"
  | "glance"
  | "jiggle"
  | "thinking"
  | "discovery"
  | "speech"
  | "rest"
  | "full_sequence"
  | "online_transition"
  | "sleep_drowsy"
  | "sleep_falling"
  | "sleep_sleeping"
  | "sleep_wakeup"
  | "sleep_full";

type DemoRunner = (command: NixFaceDemoCommand) => void;

let registeredRunner: DemoRunner | null = null;

export function registerOrganicFaceDemoRunner(runner: DemoRunner | null): void {
  registeredRunner = runner;
}

export function triggerOrganicFaceDemo(command: NixFaceDemoCommand): boolean {
  if (!registeredRunner) return false;
  registeredRunner(command);
  return true;
}
