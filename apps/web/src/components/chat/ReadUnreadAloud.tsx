import { useEffect, useSyncExternalStore } from "react";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";

import { useClientSettings, getClientSettings } from "../../hooks/useSettings";
import { getDocumentActivity } from "../../lib/documentActivity";
import { useOwnerWindow } from "../../lib/ownerWindow";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { pendingAnswerIds, savePendingAnswers } from "../../speech/pendingAnswers";
import { getReadAloudPace, subscribeReadAloudPace } from "../../speech/readingPace";
import { readAnswersAloud } from "../../speech/unreadAnswerQueue";
import { unreadAnswers } from "../../speech/unreadAnswers";
import { environmentThreadDetails, environmentThreadShells } from "../../state/threads";

const autoReadUnread = () => getReadAloudPace().autoReadUnread;

/**
 * Reads a thread's unread answers aloud when the user opens it, oldest first, each with the
 * reply's own highlight. Mount it once per opened thread, keyed by the thread.
 */
export function ReadUnreadAloud(props: { readonly threadRef: ScopedThreadRef }) {
  const enabled = useSyncExternalStore(subscribeReadAloudPace, autoReadUnread);
  const speaking = useClientSettings((settings) => settings.readAloud.provider !== "off");
  const view = useOwnerWindow();
  const { threadRef } = props;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Starts speech once the opened thread's shell and replies have loaded; the queue lives outside React.
  useEffect(() => {
    if (!enabled || !speaking) return;
    return readUnreadOnOpen(threadRef, view);
  }, [enabled, speaking, threadRef, view]);
  return null;
}

function readUnreadOnOpen(threadRef: ScopedThreadRef, view: Window): () => void {
  const shellAtom = environmentThreadShells.threadShellAtom(threadRef);
  const itemsAtom = environmentThreadDetails.visibleTurnItemsAtom(threadRef);
  const readingKey = scopedThreadKey(threadRef);
  // Opening the thread moves its visit watermark; what was unread is what finished after the
  // watermark it had before, so it is kept from the first shell this sees.
  let visitedBefore: { readonly at: string | null | undefined } | null = null;
  // Answers an earlier opening left unfinished stay unread until they are read to the end.
  const leftOver = pendingAnswerIds(readingKey);
  const read = new Set<string>();
  let cancelQueue: (() => void) | null = null;
  let unsubscribes: Array<() => void> = [];
  const pending = () => {
    const shell = appAtomRegistry.get(shellAtom);
    if (!shell || !visitedBefore) return [];
    const answers = unreadAnswers(
      appAtomRegistry.get(itemsAtom),
      visitedBefore.at,
      shell.runtime?.activeRunId ?? null,
      leftOver,
    ).filter((answer) => !read.has(answer.messageId));
    savePendingAnswers(
      readingKey,
      answers.map((answer) => answer.messageId),
    );
    return answers;
  };
  const settle = () => {
    for (const unsubscribe of unsubscribes) unsubscribe();
    unsubscribes = [];
  };
  const tryStart = () => {
    const shell = appAtomRegistry.get(shellAtom);
    if (!shell) return;
    visitedBefore ??= { at: shell.lastVisitedAt };
    if (appAtomRegistry.get(itemsAtom).length === 0) return;
    settle();
    // Only a thread the user is looking at speaks; one restored in a background window does not.
    const activity = getDocumentActivity(view);
    if (!activity.visible || !activity.focused || pending().length === 0) return;
    cancelQueue = readAnswersAloud({
      readingId: (messageId) => `${readingKey}:${messageId}`,
      next: (after) => pending().find((answer) => answer.position > after),
      settings: () => getClientSettings().readAloud,
      onRead: (answer) => {
        read.add(answer.messageId);
        pending();
      },
    });
  };
  unsubscribes = [
    appAtomRegistry.subscribe(shellAtom, tryStart),
    appAtomRegistry.subscribe(itemsAtom, tryStart),
  ];
  tryStart();
  return () => {
    settle();
    cancelQueue?.();
  };
}
