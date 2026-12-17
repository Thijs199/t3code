import { useState, useSyncExternalStore } from "react";
import { T, useGT } from "gt-react";

import {
  clampWordsPerMinute,
  countWords,
  getReadAloudPace,
  paceMultiplier,
  voiceKey,
  setReadAloudPace,
  subscribeReadAloudPace,
  wordsPerMinuteFromRead,
} from "../../speech/readingPace";
import { useClientSettings } from "../../hooks/useSettings";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { SettingsRow } from "./settingsLayout";

// Plain prose without names or numbers, so it reads at an everyday pace.
const MEASURE_PASSAGE = `When you open a conversation that finished while you were away, the answers you have not seen yet are read to you, one after another, starting with the oldest. The word being spoken is highlighted, and the view follows it down the page, so your eyes and ears stay on the same place. This only works well when the voice moves at the speed you read. If it is slower, you drift ahead and stop listening. If it is faster, you lose your place and start to skim. To find your own pace, read this paragraph silently, the way you would read a reply that matters to you. Do not rush and do not slow down on purpose. When you reach the end, press the button below. The time you took sets how fast the voice plays from now on, and you can always measure again or type a different number.`;
const MEASURE_WORDS = countWords(MEASURE_PASSAGE);

/** Fork-only rows: reading unread answers on open, and playing speech at the reader's pace. */
export function ReadAloudPaceSettings() {
  const gt = useGT();
  const pace = useSyncExternalStore(subscribeReadAloudPace, getReadAloudPace);
  const [measuringSince, setMeasuringSince] = useState<number | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const wordsPerMinute = pace.readingWordsPerMinute;
  const voice = useClientSettings((settings) => voiceKey(settings.readAloud));
  const multiplier = paceMultiplier(wordsPerMinute, pace.voiceWordsPerMinute[voice] ?? null);
  const finishMeasure = () => {
    if (measuringSince === null) return;
    const measured = wordsPerMinuteFromRead(MEASURE_WORDS, Date.now() - measuringSince);
    // A read too quick to trust keeps the passage open, to read it properly.
    if (measured === null) return;
    setMeasuringSince(null);
    setReadAloudPace({ readingWordsPerMinute: measured });
  };
  const commitDraft = () => {
    if (draft === null) return;
    const value = Number(draft);
    setDraft(null);
    if (draft.trim() === "") setReadAloudPace({ readingWordsPerMinute: null });
    else if (Number.isFinite(value))
      setReadAloudPace({ readingWordsPerMinute: clampWordsPerMinute(value) });
  };
  return (
    <>
      <SettingsRow
        title={gt`Read unread answers on open`}
        description={gt`Opening a thread reads the answers that finished since you last looked, oldest first. An answer you stop or leave stays unread until it is read to the end. With a hosted voice, each answer is a paid request.`}
        control={
          <Switch
            aria-label={gt`Read unread answers when a thread opens`}
            checked={pace.autoReadUnread}
            onCheckedChange={(autoReadUnread) => setReadAloudPace({ autoReadUnread })}
          />
        }
      />
      <SettingsRow
        title={gt`Reading pace`}
        description={
          wordsPerMinute === null
            ? gt`Measure how fast you read so speech keeps up with your eyes. Each voice's own speed is learned from the replies it reads. Until then, voices play at their own speed.`
            : gt`${{ wordsPerMinute }} words per minute: voices play ${{ multiplier: multiplier.toFixed(2) }}× as fast as their own speed, times the speed above.`
        }
        control={
          <div className="flex items-center gap-2">
            <Input
              aria-label={gt`Reading speed in words per minute`}
              className="w-20"
              inputMode="numeric"
              placeholder={gt({ context: "abbreviation of words per minute" })`wpm`}
              value={draft ?? (wordsPerMinute === null ? "" : String(wordsPerMinute))}
              onChange={(event) => setDraft(event.currentTarget.value)}
              onBlur={commitDraft}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitDraft();
              }}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => setMeasuringSince(measuringSince === null ? Date.now() : null)}
            >
              {measuringSince === null
                ? gt({ context: "verb, start a reading-speed test" })`Measure`
                : gt`Cancel`}
            </Button>
          </div>
        }
      >
        {measuringSince === null ? null : (
          <div className="mt-3 flex flex-col gap-3">
            <p className="text-sm leading-relaxed text-foreground">{MEASURE_PASSAGE}</p>
            <div>
              <Button size="sm" onClick={finishMeasure}>
                <T>I have read it</T>
              </Button>
            </div>
          </div>
        )}
      </SettingsRow>
    </>
  );
}
