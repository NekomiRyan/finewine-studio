import { z } from 'zod';
const label = z.string().trim().min(1).max(120).regex(/^[\p{L}\p{N} ._:+()'™®&/–-]+$/u);
export const reportSchema = z.strictObject({
  schemaVersion: z.literal(1),
  fineWineVersion: z.string().min(1).max(64).regex(/^[A-Za-z0-9._+-]+$/),
  game: label, macModel: label, cpu: label, gpu: label,
  ramGB: z.number().int().min(1).max(1024),
  avgFps: z.number().finite().min(0).max(2000).nullable(),
  graphicsDriver: label, d3dLevel: z.enum(['9','10','10.0','10.1','11','11.0','11.1','12','12.0','12.1','12.2']),
  durationSeconds: z.number().int().min(1).max(86400),
});
export const MAX_BYTES = 4096;
export const MAX_PER_MINUTE = 120;
export function validateReport(raw) {
  if (Buffer.byteLength(raw) > MAX_BYTES) throw new Error('size');
  return reportSchema.parse(JSON.parse(raw));
}
export function nextRate(current, minute, limit = MAX_PER_MINUTE) {
  const count = current?.minute === minute ? current.count : 0;
  if (count >= limit) return null;
  return { minute, count: count + 1 };
}
export function publicReport(id, data) {
  if (data.status !== 'approved') return null;
  const r = reportSchema.parse(data.payload);
  return { id, game: { id: Buffer.from(r.game.toLowerCase()).toString('base64url'), name: r.game }, fineWineVersion:r.fineWineVersion, macModel:r.macModel,cpu:r.cpu,gpu:r.gpu,ramGB:r.ramGB,averageFPS:r.avgFps,graphicsDriver:r.graphicsDriver,direct3DLevel:r.d3dLevel,captureDurationSeconds:r.durationSeconds,approvedAt:data.approvedAt.toDate().toISOString() };
}
