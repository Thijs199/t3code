// Answers a reading on open did not finish, by thread, so reopening the thread reads them
// although its visit watermark moved past them. Kept on this device for a week.

const STORAGE_KEY = "t3code-fork:read-aloud-pending";
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

type Stored = Record<string, { readonly ids: ReadonlyArray<string>; readonly savedAt: number }>;

function read(now: number): Stored {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Stored;
    return Object.fromEntries(
      Object.entries(value).filter(
        ([, entry]) => Array.isArray(entry?.ids) && now - entry.savedAt < KEEP_MS,
      ),
    );
  } catch {
    return {};
  }
}

export function pendingAnswerIds(thread: string): ReadonlySet<string> {
  return new Set(read(Date.now())[thread]?.ids ?? []);
}

export function savePendingAnswers(thread: string, ids: ReadonlyArray<string>) {
  const now = Date.now();
  const stored = read(now);
  if (ids.length) stored[thread] = { ids, savedAt: now };
  else delete stored[thread];
  globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(stored));
}
