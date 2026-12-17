import { expect, it } from "vite-plus/test";
import {
  DEFAULT_READ_ALOUD_PACE,
  MAX_PLAYBACK_RATE,
  VOICE_WORDS_PER_MINUTE,
  blendVoiceRate,
  countWords,
  pacedRate,
  paceMultiplier,
  voiceWordsPerMinuteFromPlayback,
  wordsPerMinuteFromRead,
} from "./readingPace";

it("waits for an explicit opt-in before reading on open", () => {
  // Opening threads must not send replies to a paid voice unasked.
  expect(DEFAULT_READ_ALOUD_PACE.autoReadUnread).toBe(false);
});

it("plays at the voice's own speed until a reading speed is known", () => {
  expect(paceMultiplier(null, null)).toBe(1);
  expect(paceMultiplier(VOICE_WORDS_PER_MINUTE, null)).toBe(1);
  expect(paceMultiplier(VOICE_WORDS_PER_MINUTE * 1.5, null)).toBeCloseTo(1.5);
});

it("scales from the voice's measured speed once it is known", () => {
  // A 200 wpm voice needs 1.5× for a 300 wpm reader, not the 1.76× a 170 wpm guess gives.
  expect(paceMultiplier(300, 200)).toBeCloseTo(1.5);
});

it("keeps the pace where voices stay intelligible", () => {
  expect(paceMultiplier(2_000, null)).toBe(3);
  expect(paceMultiplier(20, null)).toBe(0.5);
});

it("caps the combined rate below where browsers mute audio", () => {
  expect(pacedRate(1.5, 3)).toBe(MAX_PLAYBACK_RATE);
  expect(pacedRate(1.25, 1.6)).toBeCloseTo(2);
});

it("measures a voice from a whole reading and ignores short ones", () => {
  // 300 words in 90 s of audio made at 1.5× is 133 wpm at 1×.
  expect(voiceWordsPerMinuteFromPlayback(300, 90, 1.5)).toBeCloseTo(133.3, 0);
  expect(voiceWordsPerMinuteFromPlayback(10, 3, 1)).toBeNull();
  expect(blendVoiceRate(undefined, 180)).toBe(180);
  expect(blendVoiceRate(160, 200)).toBe(170);
});

it("measures a silent read and ignores one too short to trust", () => {
  expect(wordsPerMinuteFromRead(300, 60_000)).toBe(300);
  expect(wordsPerMinuteFromRead(150, 36_000)).toBe(250);
  expect(wordsPerMinuteFromRead(150, 2_000)).toBeNull();
  expect(wordsPerMinuteFromRead(0, 60_000)).toBeNull();
});

it("counts words across line breaks and repeated spaces", () => {
  expect(countWords("  one two\n\nthree   four ")).toBe(4);
});
