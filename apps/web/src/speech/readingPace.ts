// Fork-only read-aloud preferences: reading unread answers when a thread opens, and the
// listener's own reading pace. They live in this device's storage, not in client settings,
// because the installed app's server validates those against the upstream schema.

const STORAGE_KEY = "t3code-fork:read-aloud-pace";

/** How fast a voice speaks at 1×, in words per minute, until a reading measures it. */
export const VOICE_WORDS_PER_MINUTE = 170;
/** Browsers mute audio played faster than 4×. */
export const MAX_PLAYBACK_RATE = 4;
/** A reading shorter than this says too little about a voice's speed. */
const MIN_MEASURED_SECONDS = 8;
/** How much one reading moves a voice's measured speed. */
const VOICE_RATE_WEIGHT = 0.25;
const MIN_WORDS_PER_MINUTE = 80;
const MAX_WORDS_PER_MINUTE = 900;
/** Voices blur well before the browser limit. */
const MAX_PACE = 3;
const MIN_PACE = 0.5;

export interface ReadAloudPace {
  /** Reads the answers that finished since the last visit when a thread opens. */
  readonly autoReadUnread: boolean;
  /** The listener's silent reading speed; null plays voices at their own speed. */
  readonly readingWordsPerMinute: number | null;
  /** Each voice's speed at 1×, measured from finished readings, by `voiceKey`. */
  readonly voiceWordsPerMinute: Readonly<Record<string, number>>;
}

// Off until chosen: with a hosted voice, every thread opened would be a paid request.
export const DEFAULT_READ_ALOUD_PACE: ReadAloudPace = {
  autoReadUnread: false,
  readingWordsPerMinute: null,
  voiceWordsPerMinute: {},
};

/** How much faster than the voice's own speed to play, so speech keeps up with the reader. */
export function paceMultiplier(
  readingWordsPerMinute: number | null,
  voiceWordsPerMinute: number | null,
): number {
  if (readingWordsPerMinute === null) return 1;
  const voice = voiceWordsPerMinute ?? VOICE_WORDS_PER_MINUTE;
  return Math.min(MAX_PACE, Math.max(MIN_PACE, readingWordsPerMinute / voice));
}

/** The playback rate for a speed setting at a pace, kept where browsers still play sound. */
export function pacedRate(rate: number, pace: number): number {
  return Math.min(MAX_PLAYBACK_RATE, rate * pace);
}

/**
 * A voice's speed at 1× from a reading of `words` words that took `seconds` of speech made at
 * `synthesizedSpeed`; null when the reading is too short to say.
 */
export function voiceWordsPerMinuteFromPlayback(
  words: number,
  seconds: number,
  synthesizedSpeed: number,
): number | null {
  if (words <= 0 || !(seconds >= MIN_MEASURED_SECONDS) || !(synthesizedSpeed > 0)) return null;
  return words / (seconds / 60) / synthesizedSpeed;
}

export function blendVoiceRate(previous: number | undefined, measured: number): number {
  return previous === undefined
    ? measured
    : previous * (1 - VOICE_RATE_WEIGHT) + measured * VOICE_RATE_WEIGHT;
}

/** Which voice a speed belongs to: the provider, model and voice that made it. */
export function voiceKey(settings: {
  readonly provider: string;
  readonly model: string;
  readonly voice: string;
}): string {
  return `${settings.provider}:${settings.model}:${settings.voice}`;
}

export function clampWordsPerMinute(value: number): number {
  return Math.round(Math.min(MAX_WORDS_PER_MINUTE, Math.max(MIN_WORDS_PER_MINUTE, value)));
}

/** A reading speed from a timed silent read of `words` words; null when too short to trust. */
export function wordsPerMinuteFromRead(words: number, elapsedMs: number): number | null {
  if (words <= 0 || elapsedMs < 5_000) return null;
  return clampWordsPerMinute(words / (elapsedMs / 60_000));
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function decode(raw: string | null): ReadAloudPace {
  if (!raw) return DEFAULT_READ_ALOUD_PACE;
  try {
    const value = JSON.parse(raw) as Partial<Record<keyof ReadAloudPace, unknown>>;
    const wordsPerMinute = value.readingWordsPerMinute;
    const voices =
      value.voiceWordsPerMinute && typeof value.voiceWordsPerMinute === "object"
        ? Object.fromEntries(
            Object.entries(value.voiceWordsPerMinute).filter(
              (entry): entry is [string, number] =>
                typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] > 0,
            ),
          )
        : {};
    return {
      voiceWordsPerMinute: voices,
      autoReadUnread:
        typeof value.autoReadUnread === "boolean"
          ? value.autoReadUnread
          : DEFAULT_READ_ALOUD_PACE.autoReadUnread,
      readingWordsPerMinute:
        typeof wordsPerMinute === "number" && Number.isFinite(wordsPerMinute)
          ? clampWordsPerMinute(wordsPerMinute)
          : null,
    };
  } catch {
    return DEFAULT_READ_ALOUD_PACE;
  }
}

const listeners = new Set<() => void>();
let current: ReadAloudPace | null = null;

export function getReadAloudPace(): ReadAloudPace {
  current ??= decode(globalThis.localStorage?.getItem(STORAGE_KEY) ?? null);
  return current;
}

export function setReadAloudPace(patch: Partial<ReadAloudPace>) {
  current = { ...getReadAloudPace(), ...patch };
  globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(current));
  for (const listener of listeners) listener();
}

export function subscribeReadAloudPace(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The playback multiplier for the saved reading speed and the measured speed of `voice`. */
export function readAloudPaceMultiplier(voice: string): number {
  const pace = getReadAloudPace();
  return paceMultiplier(pace.readingWordsPerMinute, pace.voiceWordsPerMinute[voice] ?? null);
}

export function recordVoiceSpeed(voice: string, measuredWordsPerMinute: number) {
  const voices = getReadAloudPace().voiceWordsPerMinute;
  setReadAloudPace({
    voiceWordsPerMinute: {
      ...voices,
      [voice]: blendVoiceRate(voices[voice], measuredWordsPerMinute),
    },
  });
}
