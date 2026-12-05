import { z } from "zod";

export const schema = z.object({
  topic: z.string().trim().min(2).max(120),
  notes: z.string().trim().max(1800).optional(),
  level: z.enum(["A1", "A2", "B1", "B2"]).default("A2"),
});

export type InputType = z.infer<typeof schema>;
export type OutputType = {
  id: string;
  title: string;
  subtitle: string;
  duration: string;
  rule: string;
  examples: { es: string; fa: string }[];
  question: string;
  options: string[];
  answer: string;
  explanation: string;
};
