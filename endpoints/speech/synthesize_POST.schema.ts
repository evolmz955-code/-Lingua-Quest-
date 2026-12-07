import { z } from "zod";

export const schema = z.object({
  text: z.string().trim().min(1, "متن برای تبدیل به گفتار خالی است.").max(1200, "هر بار حداکثر ۱۲۰۰ نویسه بفرست."),
  gender: z.enum(["female", "male"]),
  rate: z.number().min(0.65).max(1.15).default(0.92),
});

export type InputType = z.infer<typeof schema>;
