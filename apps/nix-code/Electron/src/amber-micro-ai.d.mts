export type MicroReactionId =
  | 'web_search'
  | 'scared_horror'
  | 'scared_heavy'
  | 'coding_focus'
  | 'bug_dizzy'
  | 'idea_spark'
  | 'celebrate_win'
  | 'affection_kawaii'
  | 'amused_laugh'
  | 'curious_tilt'
  | 'empathy_soft'
  | 'vibing_music'
  | 'night_sleepy'
  | 'hardware_proud';

export type MicroReactionResult = {
  id: MicroReactionId;
  confidence: number;
  intensity: number;
  duration: number;
  label: string;
  caption: string;
};

export type MicroReactionInput = string | {
  text?: string;
  mode?: 'amber' | 'ai';
  fileSizeGb?: number;
  modelFit?: 'ideal' | 'hybrid' | 'cpu_ok' | 'too_heavy' | 'no_disk';
  signal?: 'web_search' | 'error' | 'success' | 'hardware_strong' | 'downloading' | 'idle_night';
};

export declare const MICRO_REACTION_IDS: readonly MicroReactionId[];
export declare const MICRO_REACTION_META: Readonly<Record<MicroReactionId, {
  label: string;
  duration: number;
  captionAmber: string;
  captionAi: string;
}>>;
export declare function extractMentionedGigabytes(raw: string): number;
export declare function classifyMicroReaction(input?: MicroReactionInput): MicroReactionResult | null;
