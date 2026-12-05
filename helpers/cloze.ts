export type ClozeWord = {
  spanish: string;
  persian: string;
  example?: string | null;
};

/**
 * Build a cloze prompt without ever revealing the expected Spanish answer.
 * When an example does not contain the saved headword, the Persian meaning
 * becomes the clue instead of showing the untouched example or the answer.
 */
export function createClozePrompt(word: ClozeWord | undefined): string {
  if (!word) return "_______";

  const spanish = word.spanish.trim();
  const example = word.example?.trim() || "";
  const index = example.toLocaleLowerCase().indexOf(spanish.toLocaleLowerCase());

  if (!example || !spanish || index < 0) {
    return `معنی فارسی: ${word.persian} · _______`;
  }

  return example.slice(0, index)
    + "_______"
    + example.slice(index + spanish.length);
}
