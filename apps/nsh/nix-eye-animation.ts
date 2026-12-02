import type { FaceExpression } from "./ui/face-recipes";

export interface NixEyePose {
  gaze: { x: number; y: number };
  openness: readonly [left: number, right: number];
  tilt: number;
  lift: number;
}

type EyeBeat = readonly [at: number, pose: NixEyePose];
type EyeAnimation = {
  expression: FaceExpression;
  ms: number;
  beats: readonly EyeBeat[];
};

function beat(at: number, x = 0, y = 0, left = 1, right = left, tilt = 0, lift = 0): EyeBeat {
  return [at, { gaze: { x, y }, openness: [left, right], tilt, lift }];
}

const start = beat(0);
const end = beat(1);

const eyeGestures = {
  orient: [start, beat(.16, .67, .19, 1.08, .99, .06, 2), beat(.58, .58, .17, 1, .92), end],
  recoil: [start, beat(.11, -.47, -.18, 1.15, 1.1, -.13, 4), beat(.26, -.32, -.08, .81),
    beat(.45, .54, .12, 1.01, .92, .07), beat(.72, .52, .12, .96, .88), end],
  acknowledge: [start, beat(.15, .28, .22, 1.03), beat(.29, .27, -.16, .09, .16, .02, -3),
    beat(.40, .24, .12, .97), beat(.60, .20, .09), end],
  doubleTake: [start, beat(.13, .55, .08, .92), beat(.26, -.34, -.12, .84, .94, -.1),
    beat(.39, .83, .13, 1.14, .94, .12, 4), beat(.70, .73, .15, 1.02, .82, .08), end],
  sideEye: [start, beat(.19, .62, .07, .91, .55, .13), beat(.65, .66, .05, .87, .51, .12), end],
  lookUp: [start, beat(.18, .46, .48, .88, .95, .07), beat(.53, .44, .46, .83, .94, .07),
    beat(.72, -.31, .33, .87, .95, -.05), end],
  weigh: [start, beat(.19, .48, -.28, .75, .97, .09), beat(.43, .48, -.28, .74, .95, .09),
    beat(.59, -.41, .22, .96, .74, -.08), beat(.79, -.41, .22, .92, .74, -.08), end],
  focus: [start, beat(.2, 0, -.04, .82, .87), beat(.77, .04, -.04, .79, .86), end],
  realize: [start, beat(.25, .15, -.27, .78, .88, .02, -2), beat(.39, .31, .47, 1.17, 1.1, .06, 6),
    beat(.72, .25, .35, 1.08, 1.04, .03, 3), end],
  brighten: [start, beat(.15, .27, .26, 1.13, 1.06, .06, 3), beat(.44, .25, .23, .82, .75, .05, 2),
    beat(.57, .23, .20, 1.05), end],
  pause: [start, beat(.38, .08, -.04, .9, .88), beat(.47, .08, -.05, .08, .11),
    beat(.55, .08, -.04, .92, .94), beat(.84, .06, -.02, .96, .93), end],
  glance: [start, beat(.18, .53, .14, .98, .9, .06), beat(.57, .54, .13, .95, .88, .06), end],
  drowsy: [start, beat(.29, .09, -.11, .73, .69, .025, -1), beat(.62, .08, -.18, .47, .43, .025, -3),
    beat(.77, .04, -.12, .6, .57, .01, -2), end],
} as const satisfies Record<string, readonly EyeBeat[]>;

const eyeVariations = {
  touch: ["orient", "recoil", "acknowledge", "doubleTake", "sideEye"],
  idle: ["pause", "glance", "drowsy", "focus"],
  attention: ["orient", "acknowledge", "focus"],
  thinking: ["lookUp", "weigh", "focus"],
  discovery: ["realize", "brighten"],
  joy: ["brighten", "acknowledge"],
} as const satisfies Record<string, readonly (keyof typeof eyeGestures)[]>;

export const nixConversationEyeIntents = ["attention", "thinking", "discovery", "joy"] as const;
type NixConversationEyeIntent = (typeof nixConversationEyeIntents)[number];
type EyeSituation = keyof typeof eyeVariations;
export type NixEyePerformance = {
  gesture: keyof typeof eyeGestures;
  duration: number;
  conversation: boolean;
  beats: readonly EyeBeat[];
};

export function isNixConversationEyeIntent(value: unknown): value is NixConversationEyeIntent {
  return nixConversationEyeIntents.some((intent) => intent === value);
}

export function createNixEyePerformer(random = Math.random) {
  const previous = new Map<"touch" | "idle" | "conversation", NixEyePerformance["gesture"]>();
  return (situation: EyeSituation): NixEyePerformance => {
    const group = situation === "touch" || situation === "idle" ? situation : "conversation";
    const choices = eyeVariations[situation].filter((gesture) => gesture !== previous.get(group));
    const gesture = choices[Math.floor(random() * choices.length)];
    previous.set(group, gesture);
    const baseDuration = gesture === "drowsy" ? 3300 : gesture === "lookUp" || gesture === "weigh" ? 2500 :
      gesture === "pause" || gesture === "focus" ? 2100 : 1550;
    return {
      gesture,
      duration: Math.round(baseDuration * (.88 + random() * .24)),
      conversation: group === "conversation",
      beats: eyeGestures[gesture],
    };
  };
}

// Reference pacing: a blink takes a fraction of a second, a quick look about
// three seconds, and a slow search or drowsy sequence noticeably longer.
export const nixEyeAnimations = {
  wink: {
    expression: "neutral", ms: 1050,
    beats: [start, beat(.12, .23, .05), beat(.24, .32, .1, 1.04, .12, .08, 2),
      beat(.39, .32, .1, 1.03, .16, .08, 2), beat(.58, .31, .12, .98, 1.07), end],
  },
  double_blink: {
    expression: "neutral", ms: 1350,
    beats: [start, beat(.12, 0, 0, .07, .12), beat(.26, 0, 0, 1.08),
      beat(.39, 0, 0, .13, .07), beat(.58, .08, .13, 1.08, 1.05, 0, 2), end],
  },
  peek: {
    expression: "neutral", ms: 3200,
    beats: [start, beat(.08, -.15, -.12, .83), beat(.18, .85, .27, 1.04, .72, .11, 3),
      beat(.52, .78, .26, 1, .82, .08), beat(.63, .41, .02, .15, .25),
      beat(.73, -.27, -.17, .92, .97), end],
  },
  double_take: {
    expression: "neutral", ms: 3750,
    beats: [start, beat(.15, .64, -.22, .88), beat(.31, .1, 0, .86),
      beat(.38, .91, -.13, 1.12, 1.07, .11, 5), beat(.60, .82, -.1, 1.05, .93),
      beat(.72, .14, .06, .75, .59), end],
  },
  chirpy: {
    expression: "neutral", ms: 3100,
    beats: [start, beat(.12, -.08, -.23, .75, .66, -.08, -2),
      beat(.23, .32, .29, 1.10, .99, .10, 7), beat(.36, .21, -.04, .61, .71, .04, -1),
      beat(.48, -.2, .22, .94, 1.06, -.08, 5), beat(.67, -.09, 0, .8, .86), end],
  },
  chuckle: {
    expression: "neutral", ms: 3200,
    beats: [start, beat(.16, .2, -.05, .5, .72, .14, 4), beat(.26, .18, -.14, .31, .44, .12, 0),
      beat(.36, .10, .04, .57, .65, .08, 5), beat(.45, .06, -.14, .32, .35, .06, -1),
      beat(.54, -.06, .11, .61, .66, -.06, 3), beat(.71, -.23, .06, .89, .69), end],
  },
  who_me: {
    expression: "neutral", ms: 4200,
    beats: [start, beat(.11, .12, .36, 1.08, .93, .1, 4),
      beat(.25, -.52, .12, .79, 1.04, -.12), beat(.39, .54, .09, 1.06, .84, .10),
      beat(.47, 0, -.11, .35, .43, 0, -2), beat(.71, 0, -.28, .79, .65), end],
  },
  scan_room: {
    expression: "neutral", ms: 7300,
    beats: [start, beat(.16, -.7, .27, .94, .86, -.09), beat(.31, -.72, .22, .91, .83, -.07),
      beat(.47, -.07, .39, 1.02, .94, 0, 3), beat(.59, .73, .14, .86, .96, .09),
      beat(.76, .72, .06, .85, .95, .09), beat(.87, .11, -.35, .77, .81), end],
  },
  daydream: {
    expression: "neutral", ms: 9500,
    beats: [start, beat(.16, -.26, .33, .91, .93, -.04), beat(.34, -.58, .58, .78, .86, -.1, 4),
      beat(.52, -.12, .7, .89, .92, -.05, 5), beat(.67, .46, .53, .92, .84, .08, 3),
      beat(.83, .29, .13, .62, .72), end],
  },
  heavy_lids: {
    expression: "neutral", ms: 11000,
    beats: [start, beat(.19, .18, -.26, .72, .66, .04), beat(.34, .21, -.42, .42, .33, .05, -3),
      beat(.43, .19, -.42, .16, .22, .05, -4), beat(.50, .1, -.36, .42, .5, 0, -2),
      beat(.63, -.22, -.4, .30, .38, -.05, -3), beat(.76, -.15, -.26, .57, .65, -.05), end],
  },
  sleepy_jolt: {
    expression: "neutral", ms: 8000,
    beats: [start, beat(.20, -.2, -.41, .53, .62, -.09, -3),
      beat(.40, -.28, -.58, .19, .13, -.12, -4), beat(.50, -.28, -.58, .10, .13, -.12, -4),
      beat(.54, .27, .29, 1.13, 1.14, .07, 7), beat(.65, .14, .17, .84, .96, .05),
      beat(.80, -.13, -.20, .71, .81, -.05), end],
  },
  curious_tilt: {
    expression: "neutral", ms: 5700,
    beats: [start, beat(.13, .48, .22, 1.04, .76, .12, 1),
      beat(.34, .63, .20, 1.06, .66, .20, 2), beat(.51, .58, .15, 1.04, .73, .18),
      beat(.60, .47, .07, .31, .52, .08), beat(.78, -.25, .24, .83, 1.06, -.10), end],
  },
  suspicious: {
    expression: "neutral", ms: 5400,
    beats: [start, beat(.14, .64, .03, .68, .92, -.12),
      beat(.33, .77, .08, .59, .86, -.15), beat(.49, .78, .05, .59, .84, -.14),
      beat(.57, -.72, .01, .85, .57, .14), beat(.79, -.66, -.11, .9, .65, .12), end],
  },
  thinking: {
    expression: "neutral", ms: 9700,
    beats: [start, beat(.14, 0, -.28, .79, .76), beat(.24, .58, .47, .89, .80, .12, 2),
      beat(.42, .61, .51, .90, .76, .13, 3), beat(.53, .11, .64, .78, .89, -.07, 4),
      beat(.73, -.38, .47, .86, .80, -.12, 2), beat(.85, -.03, -.17, .82, .88), end],
  },
  eureka: {
    expression: "neutral", ms: 4600,
    beats: [start, beat(.19, .27, -.32, .65, .73, .11),
      beat(.36, .21, -.17, .51, .63, .08, -3), beat(.43, .1, .57, 1.16, 1.12, .03, 7),
      beat(.54, .1, .45, .96, .94, .02, 4), beat(.66, .18, .19, .79, .95, .05, 2), end],
  },
  bashful: {
    expression: "neutral", ms: 5500,
    beats: [start, beat(.12, .06, .13, 1.07, .97, .06),
      beat(.29, -.47, -.38, .64, .75, -.13, -3), beat(.44, -.55, -.43, .56, .72, -.15, -4),
      beat(.62, -.31, -.21, .68, .46, -.08), beat(.80, .2, .09, .93, .76, .06), end],
  },
  slow_sigh: {
    expression: "neutral", ms: 6400,
    beats: [start, beat(.16, -.14, .28, 1.04, .98, -.05, 3),
      beat(.38, -.23, -.26, .45, .51, -.08, -4), beat(.53, -.2, -.34, .38, .45, -.07, -4),
      beat(.74, .04, -.21, .71, .63, 0, -2), end],
  },
  nervous_glances: {
    expression: "neutral", ms: 5100,
    beats: [start, beat(.13, -.71, .09, 1.07, .89, -.12, 1), beat(.25, -.59, .11, .99, .86, -.11),
      beat(.34, .67, -.13, .91, 1.1, .12, 1), beat(.49, .63, -.19, .85, .98, .09),
      beat(.54, -.45, .28, 1.07, .94, -.11, 4), beat(.67, -.15, -.12, .38, .44, -.06), end],
  },
  patient_stare: {
    expression: "neutral", ms: 5900,
    beats: [start, beat(.15, .16, .09, .91, 1.03, .04), beat(.33, .16, .09, .90, 1.01, .04),
      beat(.36, .16, .09, .14, .21, .04), beat(.41, .15, .07, .93, .99, .04),
      beat(.66, .11, .06, .89, .96, .025), beat(.82, -.19, -.13, .83, .91), end],
  },
  eye_roll: {
    expression: "neutral", ms: 5000,
    beats: [start, beat(.13, -.31, -.1, .70, .85, -.09), beat(.29, .04, .61, .69, .70, 0, 4),
      beat(.41, .54, .34, .79, .60, .13, 2), beat(.59, .51, -.06, .59, .68, .11),
      beat(.77, .18, -.29, .54, .58, .04, -2), end],
  },
} as const satisfies Record<string, EyeAnimation>;

export type NixEyeAnimation = keyof typeof nixEyeAnimations;

export const nixTapAnimations: readonly NixEyeAnimation[] = [
  "wink", "peek", "double_take", "double_blink", "who_me", "chirpy", "chuckle",
];
export const nixStandbyAnimations: readonly NixEyeAnimation[] = [
  "scan_room", "daydream", "heavy_lids", "sleepy_jolt", "curious_tilt", "suspicious",
  "thinking", "eureka", "bashful", "slow_sigh", "nervous_glances", "patient_stare", "eye_roll",
];

export const nixMotionEyes = {
  dizzy: [start, beat(.13, .46, .24, .72, .49, .25, 4), beat(.26, -.42, .36, .51, .76, -.20, 2),
    beat(.44, -.35, -.29, .65, .79, -.21, -2), beat(.60, .4, -.13, .76, .57, .18),
    beat(.78, .16, .08, .88, .81, .06), end],
  grumpy: [start, beat(.16, -.31, -.03, .56, .92, -.16), beat(.39, -.4, -.13, .49, .82, -.16),
    beat(.60, .07, -.27, .47, .54, .07, -3), beat(.77, .13, -.1, .73, .62), end],
  surprised: [start, beat(.10, 0, .33, 1.13, 1.15, .07, 7), beat(.29, .22, .22, 1.09, 1.03, .06, 3),
    beat(.39, .22, .11, .28, .53, .04), beat(.52, -.18, .06, .95, 1.05, -.07), end],
  relieved: [start, beat(.18, .09, .15, .81, .91, .06, 3), beat(.40, -.08, -.28, .51, .61, -.05, -4),
    beat(.62, -.12, -.26, .58, .68, -.06, -2), end],
  waking: [start, beat(.14, .11, -.25, .20, .69, .12, -2), beat(.33, .34, .23, 1.05, .87, .08, 5),
    beat(.50, .40, .18, .64, .71, .08, 2), beat(.71, -.06, .11, .91, 1.09, -.03), end],
} as const satisfies Record<string, readonly EyeBeat[]>;

export function sampleNixEyes(beats: readonly EyeBeat[], progress: number, mirror = false): NixEyePose {
  const index = beats.findIndex(([at], index) => index > 0 && at >= progress);
  const [startAt, from] = beats[Math.max(0, index - 1)];
  const [endAt, to] = beats[index < 0 ? beats.length - 1 : index];
  const phase = Math.max(0, Math.min(1, (progress - startAt) / (endAt - startAt)));
  const eased = phase * phase * (3 - 2 * phase);
  const blend = (a: number, b: number) => a + (b - a) * eased;
  const direction = mirror ? -1 : 1;
  const left = mirror ? 1 : 0;
  const right = mirror ? 0 : 1;
  return {
    gaze: { x: direction * blend(from.gaze.x, to.gaze.x), y: blend(from.gaze.y, to.gaze.y) },
    openness: [blend(from.openness[left], to.openness[left]), blend(from.openness[right], to.openness[right])],
    tilt: direction * blend(from.tilt, to.tilt),
    lift: blend(from.lift, to.lift),
  };
}
