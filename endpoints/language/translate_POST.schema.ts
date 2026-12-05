import { z } from "zod";

export const schema = z.object({
  texts: z.array(z.string().trim().min(1).max(2200)).min(1).max(40),
  target: z.enum(["fa", "en", "es"]).default("fa"),
});

export type InputType = z.infer<typeof schema>;