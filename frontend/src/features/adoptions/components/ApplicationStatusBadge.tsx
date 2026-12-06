import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function ApplicationStatusBadge({
  status,
  className,
}: { status: string } & HTMLAttributes<HTMLSpanElement>) {
  const map: Record<string, string> = {
    pending: "badge--neutral",
    accepted: "badge--sage",
    rejected: "badge--emergency",
  };
  return (
    <span
      className={cn("badge", map[status] ?? "badge--neutral", className)}
    >
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}
