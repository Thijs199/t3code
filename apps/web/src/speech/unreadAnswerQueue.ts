import type { ReadAloudSettings } from "@t3tools/contracts";
import { readAloudController } from "./readAloud";
import { returnToReadAloud } from "./readAloudHighlight";
import type { UnreadAnswer } from "./unreadAnswers";

/**
 * Reads answers one after another, each from its own reply so the reply's highlight and
 * player work as when its button is pressed. `next` names the answer after a position, read
 * fresh each time so an answer that finishes meanwhile is still read. A stop, a pause that is
 * never resumed, or reading anything else ends the queue; so does the returned cancel.
 */
export function readAnswersAloud(options: {
  readonly readingId: (messageId: string) => string;
  readonly next: (afterPosition: number) => UnreadAnswer | undefined;
  readonly settings: () => ReadAloudSettings;
  /** Called once an answer was read to its end. */
  readonly onRead: (answer: UnreadAnswer) => void;
}): () => void {
  let cancelled = false;
  const run = async () => {
    let after = -1;
    for (;;) {
      const answer = options.next(after);
      if (cancelled || !answer) return;
      const id = options.readingId(answer.messageId);
      const unreveal = revealOnFirstWord(id);
      const finished = await readAloudController.start(id, answer.text, options.settings());
      unreveal();
      if (!finished) return;
      options.onRead(answer);
      if (cancelled) return;
      after = answer.position;
    }
  };
  void run();
  return () => {
    cancelled = true;
  };
}

// An answer above the newest one may be virtualized out of the timeline; bring it in once the
// highlight knows which reply is read, after the highlight has painted.
function revealOnFirstWord(id: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const unsubscribe = readAloudController.subscribeHighlight(() => {
    if (readAloudController.getHighlight()?.id !== id) return;
    unsubscribe();
    timer = setTimeout(returnToReadAloud, 0);
  });
  return () => {
    unsubscribe();
    if (timer !== undefined) clearTimeout(timer);
  };
}
