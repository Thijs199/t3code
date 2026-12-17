// Fork-only read-aloud preferences: reading unread answers when a thread opens, and the
// listener's own reading pace. They live in this device's storage, not in client settings,
// because the installed app's server validates those against the upstream schema.

const STORAGE_KEY = "t3code-fork:read-aloud-pace";

/** How fast a typical voice speaks at 1×, in words per minute; the pace scales from it. */
export const VOICE_WORDS_PER_MINUTE = 170;
const MIN_WORDS_PER_MINUTE = 80;
const MAX_WORDS_PER_MINUTE = 900;
/** Browsers play audio up to 4× before they mute it; voices blur well before that. */
const MAX_PACE = 3;
const MIN_PACE = 0.5;

export interface ReadAloudPace {
  /** Reads the answers that finished since the last visit when a thread opens. */
  readonly autoReadUnread: boolean;
  /** The listener's silent reading speed; null plays voices at their own speed. */
  readonly readingWordsPerMinute: number | null;
}

export const DEFAULT_READ_ALOUD_PACE: ReadAloudPace = {
  autoReadUnread: true,
  readingWordsPerMinute: null,
};

/** How much faster than the voice's own speed to play, so speech keeps up with the reader. */
export function paceMultiplier(readingWordsPerMinute: number | null): number {
  if (readingWordsPerMinute === null) return 1;
  return Math.min(MAX_PACE, Math.max(MIN_PACE, readingWordsPerMinute / VOICE_WORDS_PER_MINUTE));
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
    return {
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

/** The playback multiplier for the saved reading speed. */
export function readAloudPaceMultiplier(): number {
  return paceMultiplier(getReadAloudPace().readingWordsPerMinute);
}
