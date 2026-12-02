export const sketchExpressions = {
  curious: "curious",
  delighted: "happy_squint",
  surprised: "shocked",
  playful: "mischievous",
  thoughtful: "thinking",
} as const;

export type SketchResult =
  | { kind: "accepted"; reaction: keyof typeof sketchExpressions; text: string }
  | { kind: "unclear" }
  | { kind: "refused" };

export function parseSketchResult(text: string): SketchResult | undefined {
  const source = text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1");
  let data: { verdict?: unknown; reaction?: unknown; text?: unknown } | null;
  try {
    data = JSON.parse(source);
  } catch {
    return undefined;
  }
  if (!data || typeof data !== "object") return undefined;
  if (data.verdict === "refused" || data.verdict === "unclear") return { kind: data.verdict };
  if (data.verdict !== "accepted" || typeof data.text !== "string" || !data.text.trim()
      || typeof data.reaction !== "string" || !Object.hasOwn(sketchExpressions, data.reaction)) return undefined;
  return { kind: "accepted", reaction: data.reaction as keyof typeof sketchExpressions, text: data.text.trim().slice(0, 240) };
}
