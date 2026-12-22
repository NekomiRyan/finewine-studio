import { queryOptions } from "@tanstack/react-query";
import { fetchCompatibility, readCompatibility } from "./compatibility.functions";
import { REPORTS_PUBLIC_API_URL } from "./compatibility.functions";

import type { Report } from "./compatibility-schema";
export type { Report } from "./compatibility-schema";
export const compatibilityQuery = queryOptions({
  queryKey: ["compatibility"],
  queryFn: () => typeof window === "undefined"
    ? readCompatibility()
    : fetchCompatibility(REPORTS_PUBLIC_API_URL).then(data => ({ ...data, state: "ready" as const })).catch(() => ({ reports: [], state: "unavailable" as const, hasMore: false })),
  staleTime: 60_000,
});
export function verdict(fps: number) { return fps >= 60 ? "60+ FPS" : fps >= 30 ? "30–59 FPS" : "Below 30 FPS"; }
function averageFPS(reports: Report[]) {
  const measured = reports.flatMap(r => r.averageFPS === null ? [] : [r.averageFPS]);
  return measured.length ? measured.reduce((sum, fps) => sum + fps, 0) / measured.length : null;
}
export function gamesFromReports(reports: Report[]) {
  const grouped = new Map<string, Report[]>();
  for (const r of reports) grouped.set(r.game.id, [...(grouped.get(r.game.id) ?? []), r]);
  return [...grouped].map(([id, rs]) => ({ id, name: rs[0]!.game.name, reports: rs, fps: averageFPS(rs), latest: rs.reduce((d, r) => r.approvedAt > d ? r.approvedAt : d, "") }));
}
export function performanceGroups(reports: Report[]) {
  const grouped = new Map<string, Report[]>();
  for (const r of reports) { const key = JSON.stringify([r.cpu, r.ramGB, r.graphicsDriver, r.direct3DLevel]); grouped.set(key, [...(grouped.get(key) ?? []), r]); }
  return [...grouped].map(([key, rs]) => ({ key, cpu: rs[0]!.cpu, ramGB: rs[0]!.ramGB, driver: rs[0]!.graphicsDriver, d3d: rs[0]!.direct3DLevel, fps: averageFPS(rs), count: rs.length }));
}
