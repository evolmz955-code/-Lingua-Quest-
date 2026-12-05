import { z } from "zod";

export const schema = z.object({
  messages: z.array(z.object({ sender: z.enum(["user", "assistant"]), text: z.string().max(1800) })).min(2).max(40),
});

export type InputType = z.infer<typeof schema>;