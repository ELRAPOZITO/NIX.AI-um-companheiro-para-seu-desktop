/**
 * NIX Unified Face Identity — Fonte única de verdade para geometria facial, paleta,
 * escala proporcional e física de apresentação do NIX.AI.
 *
 * Princípios obrigatórios:
 * - Olhos retangulares verticais arredondados (58x90, raio 19, distância entre centros 102) sem pupilas.
 * - Boca original em formato de pílula horizontal esticada (26x5.2, deslocada 24u abaixo dos olhos).
 * - Paleta creme oficial (#FFF8DB -> #FFF0B1), respeitando personalizações de cor do usuário.
 * - Escala estritamente proporcional ao conjunto — nunca deforma os olhos em círculos ou ovais antigos.
 * - Reutiliza o motor leve `NixOrganicFaceEngine` na tela de apresentação sem inicializar nenhum motor de IA.
 */

import {
  DEFAULT_FACE_GRADIENT_END,
  DEFAULT_FACE_GRADIENT_START,
  DEFAULT_NIX_FACE_CONFIG,
  NixOrganicFaceEngine,
  ORGANIC_EYE_REF,
  resolveOrganicFacePalette,
  type NixFaceConfig,
  type OrganicFacePalette,
} from "./nix-organic-face-physics";

export const UNIFIED_FACE_GEOMETRY = Object.freeze({
  eyeWidth: ORGANIC_EYE_REF.width,                   // 58
  eyeHeight: ORGANIC_EYE_REF.height,                 // 90
  eyeRadius: ORGANIC_EYE_REF.radius,                 // 19
  eyeCenterDistance: ORGANIC_EYE_REF.centerDistance, // 102
  eyeGap: ORGANIC_EYE_REF.centerDistance - ORGANIC_EYE_REF.width, // 44
  eyeAspectRatio: ORGANIC_EYE_REF.width / ORGANIC_EYE_REF.height, // 0.6444...
  eyeRadiusRatio: ORGANIC_EYE_REF.radius / ORGANIC_EYE_REF.width, // 0.3275...
  mouthWidth: 26,
  mouthThickness: 5.2,
  mouthOffsetBelowEyes: 24,
  mouthRadiusRatio: 0.5,
  faceCenterYRatio: 0.455,
  stageScaleDivisor: 142,
  defaultPalette: Object.freeze({
    gradStart: DEFAULT_FACE_GRADIENT_START,          // #FFF8DB
    gradEnd: DEFAULT_FACE_GRADIENT_END,              // #FFF0B1
  }),
});

export interface ProportionalFaceMetrics {
  readonly unit: number;
  readonly eyeWidth: number;
  readonly eyeHeight: number;
  readonly eyeRadius: number;
  readonly eyeGap: number;
  readonly eyeCenterDistance: number;
  readonly mouthWidth: number;
  readonly mouthHeight: number;
  readonly mouthRadius: number;
  readonly mouthOffsetBelowEyes: number;
  readonly eyeAspectRatio: number;
  readonly totalWidth: number;
  readonly totalHeight: number;
}

/**
 * Calcula dimensões estritamente proporcionais do rosto oficial do NIX para qualquer contêiner
 * (tela principal, tela de apresentação, prévia de aparência, seletor de cores ou cabeçalho),
 * garantindo que olhos e boca preservem exatamente as proporções aprovadas em qualquer escala.
 */
export function computeProportionalFaceMetrics(
  containerWidth: number,
  containerHeight: number,
  options?: {
    readonly includeMouth?: boolean;
    readonly paddingRatio?: number;
    readonly eyeScale?: number;
    readonly eyeSpacingScale?: number;
  },
): ProportionalFaceMetrics {
  const w = Math.max(1, containerWidth);
  const h = Math.max(1, containerHeight);
  const includeMouth = options?.includeMouth ?? true;
  const paddingRatio = options?.paddingRatio ?? 0.72;
  const eyeScale = options?.eyeScale ?? 1.0;
  const eyeSpacingScale = options?.eyeSpacingScale ?? 1.0;

  const refSpanX =
    UNIFIED_FACE_GEOMETRY.eyeCenterDistance * eyeSpacingScale * Math.max(0.92, Math.sqrt(eyeScale)) +
    UNIFIED_FACE_GEOMETRY.eyeWidth * eyeScale;
  const refSpanY =
    UNIFIED_FACE_GEOMETRY.eyeHeight * eyeScale +
    (includeMouth
      ? UNIFIED_FACE_GEOMETRY.mouthOffsetBelowEyes + UNIFIED_FACE_GEOMETRY.mouthThickness
      : 0);

  const unit = Math.min((w * paddingRatio) / refSpanX, (h * paddingRatio) / refSpanY);

  const eyeWidth = UNIFIED_FACE_GEOMETRY.eyeWidth * unit * eyeScale;
  const eyeHeight = UNIFIED_FACE_GEOMETRY.eyeHeight * unit * eyeScale;
  const eyeRadius = UNIFIED_FACE_GEOMETRY.eyeRadius * unit * eyeScale;
  const eyeCenterDistance =
    UNIFIED_FACE_GEOMETRY.eyeCenterDistance * unit * eyeSpacingScale * Math.max(0.92, Math.sqrt(eyeScale));
  const eyeGap = Math.max(0, eyeCenterDistance - eyeWidth);

  const mouthWidth = UNIFIED_FACE_GEOMETRY.mouthWidth * unit;
  const mouthHeight = UNIFIED_FACE_GEOMETRY.mouthThickness * unit;
  const mouthRadius = mouthHeight * UNIFIED_FACE_GEOMETRY.mouthRadiusRatio;
  const mouthOffsetBelowEyes = UNIFIED_FACE_GEOMETRY.mouthOffsetBelowEyes * unit;

  return {
    unit,
    eyeWidth,
    eyeHeight,
    eyeRadius,
    eyeGap,
    eyeCenterDistance,
    mouthWidth,
    mouthHeight,
    mouthRadius,
    mouthOffsetBelowEyes,
    eyeAspectRatio: eyeWidth / Math.max(0.0001, eyeHeight),
    totalWidth: eyeCenterDistance + eyeWidth,
    totalHeight: eyeHeight + (includeMouth ? mouthOffsetBelowEyes + mouthHeight : 0),
  };
}

/**
 * Resolve a paleta facial unificada (olhos, boca, linguinha e iluminação) usando a
 * fonte única de verdade do motor principal.
 */
export function resolveUnifiedFacePalette(
  eyeColor?: string | null,
  customHex?: string | null,
): OrganicFacePalette {
  return resolveOrganicFacePalette(eyeColor, customHex);
}

/**
 * Cria uma instância leve do `NixOrganicFaceEngine` exclusivamente para telas de apresentação
 * e boas-vindas — com piscadas naturais, repouso orgânico e física de molas, sem inicializar
 * nenhum motor neural, áudio ou ferramenta de IA e sem entrar em modo dormir durante a apresentação.
 */
export function createPresentationFaceEngine(
  baseConfig?: Partial<NixFaceConfig>,
): NixOrganicFaceEngine {
  return new NixOrganicFaceEngine({
    ...DEFAULT_NIX_FACE_CONFIG,
    ...baseConfig,
    showMouth: true,
    naturalBlinks: baseConfig?.naturalBlinks ?? true,
    physicsEnabled: true,
    sleepModeEnabled: false,
    onlineAwarenessEnabled: false,
  });
}

export { DEFAULT_FACE_GRADIENT_START, DEFAULT_FACE_GRADIENT_END, ORGANIC_EYE_REF };
