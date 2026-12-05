import { z } from "zod";

export const schema = z.object({
  texts: z.array(z.string().trim().min(1).max(2200)).min(1).max(40),
  contexts: z.array(z.string().trim().max(2200)).max(40).optional(),
  target: z.enum(["fa", "en", "es"]).default("fa"),
}).superRefine((value, context) => {
  if (value.contexts && value.contexts.length !== value.texts.length) {
    context.addIssue({ code: "custom", message: "تعداد متن‌ها و بافت‌های ترجمه باید یکسان باشد." });
  }
});

export type InputType = z.infer<typeof schema>;
