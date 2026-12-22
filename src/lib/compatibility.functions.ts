import { createServerFn } from "@tanstack/react-start";
import { responseSchema } from "./compatibility-schema";

export const REPORTS_PUBLIC_API_URL = "https://finewine-compatibility-api.zhouryan16.workers.dev/approvedReports";

export async function fetchCompatibility(url: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new Error("HTTPS required");
  const res = await fetch(parsed, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Reports API returned ${res.status}`);
  return responseSchema.parse(await res.json());
}

export const readCompatibility = createServerFn({ method: "GET" }).handler(async () => {
  const url = process.env["REPORTS_PUBLIC_API_URL"] ?? REPORTS_PUBLIC_API_URL;
  if (!url) return { reports: [], state: "unconfigured" as const, hasMore: false };
  try { return { ...(await fetchCompatibility(url)), state: "ready" as const }; }
  catch { return { reports: [], state: "unavailable" as const, hasMore: false }; }
});

// Firebase Hosting serves the compatibility shell as static HTML, so its browser
// hydration cannot reach the TanStack server-function endpoint. Fall back to the
// approved-only read endpoint in that hosting mode; SSR still uses readCompatibility.
export async function readCompatibilityForClient() {
  try { return await readCompatibility(); }
  catch {
    if (typeof window === "undefined") throw new Error("Compatibility server function unavailable");
    try { return { ...(await fetchCompatibility(REPORTS_PUBLIC_API_URL)), state: "ready" as const }; }
    catch { return { reports: [], state: "unavailable" as const, hasMore: false }; }
  }
}
