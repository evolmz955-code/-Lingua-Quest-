export type ClozeWord = {
  spanish: string;
  persian: string;
  example?: string | null;
};

const isWordCharacter = (character: string | undefined): boolean =>
  Boolean(character && /[\p{L}\p{N}\p{M}]/u.test(character));

/**
 * Build a cloze prompt without ever revealing the expected Spanish answer.
 * Only replace a complete word or phrase; a short entry such as "a" must
 * never match the same letters inside a longer word such as "mañana".
 * When an example does not contain the saved headword, the Persian meaning
 * becomes the clue instead of showing the untouched example or the answer.
 */
export function createClozePrompt(word: ClozeWord | undefined): string {
  if (!word) return "_______";

  const spanish = word.spanish.trim();
  const example = word.example?.trim() || "";
  const lowerExample = example.toLocaleLowerCase();
  const lowerSpanish = spanish.toLocaleLowerCase();
  let index = lowerSpanish ? lowerExample.indexOf(lowerSpanish) : -1;

  while (index >= 0) {
    const before = index > 0 ? example[index - 1] : undefined;
    const after = example[index + spanish.length];
    if (!isWordCharacter(before) && !isWordCharacter(after)) break;
    index = lowerExample.indexOf(lowerSpanish, index + 1);
  }

  if (!example || !spanish || index < 0) {
    return `معنی فارسی: ${word.persian} · _______`;
  }

  return example.slice(0, index)
    + "_______"
    + example.slice(index + spanish.length);
}
