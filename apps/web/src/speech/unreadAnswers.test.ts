import * as DateTime from "effect/DateTime";
import { expect, it } from "vite-plus/test";
import { unreadAnswers, type AnswerTurnItem } from "./unreadAnswers";

const user = (position: number, runId: string): AnswerTurnItem => ({
  position,
  item: { type: "user_message", runId, completedAt: null },
});
const assistant = (
  position: number,
  runId: string | null,
  completedAt: DateTime.Utc | null,
  extra: Partial<AnswerTurnItem["item"]> = {},
): AnswerTurnItem => ({
  position,
  item: {
    type: "assistant_message",
    runId,
    messageId: `m${position}`,
    text: `answer ${position}`,
    streaming: false,
    completedAt,
    ...extra,
  },
});

const VISITED = "2026-12-17T10:00:00.000Z";
const BEFORE = DateTime.makeUnsafe("2026-12-17T09:00:00.000Z");
const AFTER = DateTime.makeUnsafe("2026-12-17T11:00:00.000Z");
const LATER = DateTime.makeUnsafe("2026-12-17T12:00:00.000Z");

it("reads each unread turn's answer, not its commentary, oldest first", () => {
  const items = [
    user(0, "r1"),
    assistant(1, "r1", BEFORE),
    user(2, "r2"),
    assistant(3, "r2", AFTER),
    { position: 4, item: { type: "command", runId: "r2", completedAt: AFTER } },
    assistant(5, "r2", AFTER),
    user(6, "r3"),
    assistant(7, "r3", LATER),
  ];
  expect(unreadAnswers(items, VISITED, null).map((answer) => answer.messageId)).toEqual([
    "m5",
    "m7",
  ]);
});

it("leaves out a running turn, a streaming reply, side messages and empty text", () => {
  const items = [
    user(0, "r1"),
    assistant(1, "r1", AFTER, { text: "  " }),
    user(2, "r2"),
    assistant(3, "r2", AFTER),
    assistant(4, "r2", AFTER, { delivery: "async" }),
    user(5, "r3"),
    assistant(6, "r3", null, { streaming: true }),
    user(7, "r4"),
    assistant(8, "r4", AFTER),
  ];
  expect(unreadAnswers(items, VISITED, "r4").map((answer) => answer.messageId)).toEqual(["m3"]);
});

it("keys turns without a run by the user message before them", () => {
  const items = [
    user(0, "x"),
    assistant(1, null, AFTER),
    assistant(2, null, AFTER),
    { position: 3, item: { type: "user_message", runId: null, completedAt: null } },
    assistant(4, null, AFTER),
  ];
  expect(unreadAnswers(items, VISITED, null).map((answer) => answer.messageId)).toEqual([
    "m2",
    "m4",
  ]);
});

it("has nothing unread in a thread never visited", () => {
  expect(unreadAnswers([user(0, "r1"), assistant(1, "r1", AFTER)], undefined, null)).toEqual([]);
  expect(unreadAnswers([user(0, "r1"), assistant(1, "r1", AFTER)], null, null)).toEqual([]);
});

it("counts an answer unread when its turn ended after the visit, as Mark unread leaves it", () => {
  // Mark unread rewinds the visit to just before the run ended, after its answer was written.
  const items = [
    user(0, "r1"),
    assistant(1, "r1", DateTime.makeUnsafe("2026-12-17T10:00:00.651Z")),
    {
      position: 2,
      item: {
        type: "checkpoint",
        runId: "r1",
        completedAt: DateTime.makeUnsafe("2026-12-17T10:00:00.743Z"),
      },
    },
  ];
  expect(
    unreadAnswers(items, "2026-12-17T10:00:00.694Z", null).map((answer) => answer.messageId),
  ).toEqual(["m1"]);
  // Watching the turn finish leaves the visit at its last item: nothing is unread.
  expect(unreadAnswers(items, "2026-12-17T10:00:00.743Z", null)).toEqual([]);
});

it("keeps answers left unread by an interrupted reading, though the visit moved past them", () => {
  const items = [
    user(0, "r1"),
    assistant(1, "r1", AFTER),
    user(2, "r2"),
    assistant(3, "r2", LATER),
  ];
  // The thread was opened since, so its watermark is past both answers.
  const visited = "2026-12-17T13:00:00.000Z";
  expect(unreadAnswers(items, visited, null)).toEqual([]);
  expect(
    unreadAnswers(items, visited, null, new Set(["m3"])).map((answer) => answer.messageId),
  ).toEqual(["m3"]);
});
