import superjson from "superjson";

export type VocabularyItem = {
  id: string;
  spanish: string;
  persian: string;
  english: string | null;
  example: string | null;
  tag: string;
  createdAt: Date;
  nextReviewAt: Date;
  intervalDays: number;
  repetitions: number;
  correctCount: number;
  incorrectCount: number;
};

export type OutputType = { words: VocabularyItem[] };

export const getVocabulary = async (init?: RequestInit): Promise<OutputType> => {
  const response = await fetch("/_api/vocabulary", {
    method: "GET",
    ...init,
    credentials: "include",
  });
  if (!response.ok) {
    const body = superjson.parse<{ error?: string }>(await response.text());
    throw new Error(body.error || "Could not load vocabulary");
  }
  return superjson.parse<OutputType>(await response.text());
};