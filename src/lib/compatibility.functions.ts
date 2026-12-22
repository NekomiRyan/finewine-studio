import { createServerFn } from "@tanstack/react-start";
import { responseSchema } from "./compatibility-schema";

export const readCompatibility = createServerFn({ method: "GET" }).handler(async () => {
  const url = process.env["REPORTS_PUBLIC_API_URL"] ?? "https://finewine-compatibility-api.zhouryan16.workers.dev/approvedReports";
  if (!url) return { reports: [], state: "unconfigured" as const, hasMore: false };
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") throw new Error("HTTPS required");
    const res = await fetch(parsed, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`Reports API returned ${res.status}`);
    const data = responseSchema.parse(await res.json());
    return { ...data, state: "ready" as const };
  } catch { return { reports: [], state: "unavailable" as const, hasMore: false }; }
});
