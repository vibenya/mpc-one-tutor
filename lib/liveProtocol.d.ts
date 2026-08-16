export type LiveCue = {
  id: string;
  title: string;
  instruction: string;
  controls: string[];
  action: "press" | "hold" | "turn" | "tap";
  direction?: "clockwise" | "counterclockwise";
  duration: number;
  note?: string;
};

export function normalizeLiveCue(value: unknown): LiveCue;
export function readLiveToolCall(event: unknown): { callId: string; cue: LiveCue } | null;
export function buildRealtimeSession(): Record<string, unknown>;
