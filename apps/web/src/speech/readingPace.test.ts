import { expect, it } from "vite-plus/test";
import {
  VOICE_WORDS_PER_MINUTE,
  countWords,
  paceMultiplier,
  wordsPerMinuteFromRead,
} from "./readingPace";

it("plays at the voice's own speed until a reading speed is known", () => {
  expect(paceMultiplier(null)).toBe(1);
  expect(paceMultiplier(VOICE_WORDS_PER_MINUTE)).toBe(1);
  expect(paceMultiplier(VOICE_WORDS_PER_MINUTE * 1.5)).toBeCloseTo(1.5);
});

it("keeps the pace where voices stay intelligible", () => {
  expect(paceMultiplier(2_000)).toBe(3);
  expect(paceMultiplier(20)).toBe(0.5);
});

it("measures a silent read and ignores one too short to trust", () => {
  // 300 words in one minute.
  expect(wordsPerMinuteFromRead(300, 60_000)).toBe(300);
  // 150 words in 36 s is 250 words per minute.
  expect(wordsPerMinuteFromRead(150, 36_000)).toBe(250);
  expect(wordsPerMinuteFromRead(150, 2_000)).toBeNull();
  expect(wordsPerMinuteFromRead(0, 60_000)).toBeNull();
});

it("counts words across line breaks and repeated spaces", () => {
  expect(countWords("  one two\n\nthree   four ")).toBe(4);
});
