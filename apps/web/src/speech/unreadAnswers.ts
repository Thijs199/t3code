import * as DateTime from "effect/DateTime";

/** A thread's visible turn item, as far as picking answers to read needs it. */
export interface AnswerTurnItem {
  readonly position: number;
  readonly item: {
    readonly type: string;
    readonly completedAt: DateTime.Utc | null;
    // Other item types carry these fields with their own types; only answers' are read.
    readonly runId?: unknown;
    readonly messageId?: unknown;
    readonly text?: unknown;
    readonly streaming?: unknown;
    readonly delivery?: unknown;
  };
}

export interface UnreadAnswer {
  readonly position: number;
  readonly messageId: string;
  readonly text: string;
}

/**
 * Answers of turns that ended after `lastVisitedAt`, oldest first: each turn's last assistant
 * message, as the timeline keeps open when it folds a turn. A turn ends with its last item, as
 * Mark unread judges it. Running turns and never-visited threads have no unread answers.
 * `pending` keeps answers an earlier reading did not finish, though the visit moved past them.
 */
export function unreadAnswers(
  items: ReadonlyArray<AnswerTurnItem>,
  lastVisitedAt: string | null | undefined,
  activeRunId: string | null | undefined,
  pending: ReadonlySet<string> = new Set(),
): ReadonlyArray<UnreadAnswer> {
  const visitedAtMs = lastVisitedAt ? Date.parse(lastVisitedAt) : Number.NaN;
  if (Number.isNaN(visitedAtMs) && pending.size === 0) return [];
  const answerByTurn = new Map<string, AnswerTurnItem>();
  const endedAtByTurn = new Map<string, number>();
  let unkeyedTurn = 0;
  for (const entry of items) {
    const { item } = entry;
    const runId = typeof item.runId === "string" ? item.runId : null;
    if (item.type === "user_message") unkeyedTurn += 1;
    const turn = runId ? `run:${runId}` : `unkeyed:${unkeyedTurn}`;
    if (item.completedAt) {
      const completedAtMs = DateTime.toEpochMillis(item.completedAt);
      endedAtByTurn.set(turn, Math.max(endedAtByTurn.get(turn) ?? completedAtMs, completedAtMs));
    }
    if (item.type === "assistant_message" && item.delivery !== "async")
      answerByTurn.set(turn, entry);
  }
  const answers: UnreadAnswer[] = [];
  for (const [turn, { position, item }] of answerByTurn) {
    const text = typeof item.text === "string" ? item.text : "";
    if (item.streaming === true || typeof item.messageId !== "string" || !text.trim()) continue;
    if (activeRunId && item.runId === activeRunId) continue;
    const endedUnseen = (endedAtByTurn.get(turn) ?? Number.NEGATIVE_INFINITY) > visitedAtMs;
    if (!endedUnseen && !pending.has(item.messageId)) continue;
    answers.push({ position, messageId: item.messageId, text });
  }
  return answers.toSorted((a, b) => a.position - b.position);
}
