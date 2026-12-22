import { z } from "zod";

export const ShareSnapshot = z.strictObject({
  version: z.literal(1),
  kind: z.enum(["anime", "manga"]).default("anime"),
  nickname: z.string().trim().min(1).max(24),
  entries: z.array(z.strictObject({
    id: z.number().int().positive(),
    status: z.enum(["COMPLETED", "CURRENT", "DROPPED", "PAUSED", "REPEATING"]),
    score: z.number().int().min(0).max(100),
  })).min(1).max(2000),
});
export type ShareSnapshot = z.infer<typeof ShareSnapshot>;
