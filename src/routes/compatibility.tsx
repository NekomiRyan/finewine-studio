import { createFileRoute, Outlet } from "@tanstack/react-router";
import { CompatibilityShell } from "@/components/compatibility-shell";
export const Route = createFileRoute("/compatibility")({ component: () => <CompatibilityShell><Outlet /></CompatibilityShell> });
