import { z } from "zod";

export const schema = z.object({
  mode: z.enum(["vocabulary", "grammar", "story"]),
  level: z.enum(["A1", "A2", "B1", "B2"]).default("A2"),
  text: z.string().trim().min(80).max(28000).optional(),
  pdfBase64: z.string().min(100).max(4_300_000).optional(),
}).refine(value => Boolean(value.text || value.pdfBase64), { message: "متن یا فایل PDF لازم است." });

export type InputType = z.infer<typeof schema>;