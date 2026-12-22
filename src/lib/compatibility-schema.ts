import { z } from "zod";
export const reportSchema = z.object({
  id: z.string(), game: z.object({ id: z.string(), name: z.string() }),
  fineWineVersion: z.string(), macModel: z.string(), cpu: z.string(), gpu: z.string(),
  ramGB: z.number(), averageFPS: z.number().nullable(), graphicsDriver: z.string(),
  direct3DLevel: z.string(), captureDurationSeconds: z.number(), approvedAt: z.string(),
});
export type Report = z.infer<typeof reportSchema>;
export const responseSchema = z.object({ reports: z.array(reportSchema), hasMore: z.boolean().optional() });
