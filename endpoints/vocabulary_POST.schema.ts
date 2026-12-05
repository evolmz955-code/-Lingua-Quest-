import { z } from "zod";
import superjson from "superjson";

export const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), spanish: z.string().trim().min(1).max(160), persian: z.string().trim().min(1).max(240), english: z.string().trim().max(240).optional(), example: z.string().trim().max(500).optional(), tag: z.string().trim().max(60).optional() }),
  z.object({ action: z.literal("bulkAdd"), words: z.array(z.object({ spanish: z.string().trim().min(1).max(160), persian: z.string().trim().min(1).max(240), english: z.string().trim().max(240).optional(), example: z.string().trim().max(500).optional(), tag: z.string().trim().max(60).optional() })).min(1).max(30) }),
  z.object({ action: z.literal("delete"), id: z.string().min(1) }),
  z.object({ action: z.literal("review"), id: z.string().min(1), rating: z.enum(["again", "hard", "good", "easy"]) }),
]);

export type InputType = z.infer<typeof schema>;
export type OutputType = { ok: true; id?: string; count?: number };

export const postVocabulary = async (body: InputType): Promise<OutputType> => {
  const response = await fetch("/_api/vocabulary", {
    method: "POST",
    body: superjson.stringify(schema.parse(body)),
    credentials: "include",
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) {
    const result = superjson.parse<{ error?: string }>(await response.text());
    throw new Error(result.error || "ذخیره واژه انجام نشد.");
  }
  return superjson.parse<OutputType>(await response.text());
};