import data from "./nix-catalog-data.json";
import { nixEyeAnimations, sampleNixEyes, type NixEyeAnimation, type NixEyePose } from "./nix-eye-animation";

// The inventory contains timing, directions and aggregated motion measurements.
// A row never supplies the shapes or images drawn by the face renderer.
type CatalogRow = readonly [
  ref: string,
  sourceMs: number,
  style: NixEyeAnimation,
  authored: 0 | 1,
  directions: readonly number[],
  outlineSamples: readonly number[],
  cadence: readonly number[],
];

export type NixCatalogId = `catalog:${string}`;
export interface NixCatalogEntry {
  readonly id: NixCatalogId;
  readonly ref: string;
  readonly ms: number;
  readonly style: NixEyeAnimation;
  readonly authored: boolean;
  readonly directions: readonly number[];
  readonly motion: readonly number[];
  readonly cadence: readonly number[];
  readonly ordinal: number;
}

export const nixCatalog: readonly NixCatalogEntry[] = (data as unknown as readonly CatalogRow[]).map(
  ([ref, sourceMs, style, authored, directions, motion, cadence], ordinal) => ({
    id: `catalog:${ref}`,
    ref,
    ms: authored
      ? nixEyeAnimations[style].ms
      : Math.round(Math.max(950, sourceMs > 13_000 ? 13_000 + 1750 * Math.log(sourceMs / 13_000) : sourceMs)),
    style,
    authored: authored === 1,
    directions,
    motion,
    cadence,
    ordinal,
  }),
);

const catalogById = new Map<string, NixCatalogEntry>(nixCatalog.map((entry) => [entry.id, entry]));
export function findNixCatalogEntry(id: string): NixCatalogEntry | undefined {
  return catalogById.get(id);
}

export function createCatalogRotation(): () => NixCatalogEntry {
  const entries = [...nixCatalog];
  let last: NixCatalogEntry | undefined;
  let offset = entries.length;
  return () => {
    if (offset === entries.length) {
      for (let i = entries.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [entries[i], entries[j]] = [entries[j], entries[i]];
      }
      if (entries[0] === last) [entries[0], entries[1]] = [entries[1], entries[0]];
      offset = 0;
    }
    last = entries[offset++];
    return last;
  };
}

const gazeTargets = [
  [-.75, .52], [0, .73], [.75, .52], [-.87, .03], [.87, .03], [-.75, -.52], [0, -.66], [.75, -.52],
] as const;
const clamp = (v: number, lower: number, upper: number) => Math.min(upper, Math.max(lower, v));
const interpolate = (a: number, b: number, amount: number) => a + (b - a) * amount;

function envelope(values: readonly number[], progress: number, channel = 0, stride = 1): number {
  if (values.length < stride) return 0;
  const last = values.length / stride - 1;
  const cursor = progress * last;
  const before = Math.floor(cursor);
  const after = Math.min(last, before + 1);
  return interpolate(values[before * stride + channel], values[after * stride + channel], cursor - before) / 100;
}

export function sampleCatalogEyes(entry: NixCatalogEntry, progress: number, mirror = false): NixEyePose {
  const recipe = nixEyeAnimations[entry.style];
  if (entry.authored) return sampleNixEyes(recipe.beats, progress, mirror);
  const phase = clamp(progress, 0, 1);
  const accent = envelope(entry.cadence, phase);
  const character = ((entry.ordinal % 23) - 11) / 11;
  const tempo = ((entry.ordinal % 17) - 8) / 8;
  const midpointFlex = Math.sin(phase * Math.PI);
  const drivenPhase = clamp(phase + (accent - .25) * .08 * midpointFlex + tempo * .065 * Math.sin(phase * 2 * Math.PI), 0, 1);
  const pose = sampleNixEyes(recipe.beats, drivenPhase);
  const path = entry.directions;
  const from = phase * Math.max(0, path.length - 1);
  const index = Math.floor(from);
  const fraction = from - index;
  const eased = fraction * fraction * (3 - 2 * fraction);
  const before = gazeTargets[path[index]];
  const after = gazeTargets[path[Math.min(path.length - 1, index + 1)]];
  const aimX = before && after ? interpolate(before[0], after[0], eased) * midpointFlex : pose.gaze.x;
  const aimY = before && after ? interpolate(before[1], after[1], eased) * midpointFlex : pose.gaze.y;
  const driftX = envelope(entry.motion, phase, 0, 3) * .52 * midpointFlex;
  const driftY = envelope(entry.motion, phase, 1, 3) * .52 * midpointFlex;
  const squash = envelope(entry.motion, phase, 2, 3) * .26 * midpointFlex;
  const x = clamp(aimX * (.78 + .14 * character) + driftX + character * .14 * midpointFlex, -1, 1);
  const y = clamp(aimY * .78 + driftY + tempo * .1 * midpointFlex, -1, 1);
  const blink = (accent * .088 + character * .037) * midpointFlex;
  const left = clamp(pose.openness[0] + squash - blink, .06, 1.17);
  const right = clamp(pose.openness[1] + squash - blink + .075 * character * midpointFlex, .06, 1.17);
  const tilt = clamp(pose.tilt + .1 * driftX + .024 * character * midpointFlex, -.28, .28);
  return {
    gaze: { x: mirror ? -x : x, y },
    openness: mirror ? [right, left] : [left, right],
    tilt: mirror ? -tilt : tilt,
    lift: clamp(pose.lift + (squash + accent * midpointFlex) * 2.8, -6, 7),
  };
}
