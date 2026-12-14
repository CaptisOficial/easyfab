"use client";

import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "info" | "warning" | "success" | "danger";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-kmx-gray-300 bg-kmx-gray-100 text-kmx-gray-600",
  info: "border-kmx-lime/40 bg-kmx-lime-tint text-kmx-carbon",
  warning: "border-kmx-amber/50 bg-kmx-amber-tint text-kmx-carbon",
  success: "border-kmx-lime bg-kmx-lime-tint text-kmx-carbon",
  danger: "border-kmx-red/40 bg-kmx-red-tint text-kmx-red",
};

const STATUS_TONE_MAP: Record<string, BadgeTone> = {
  not_started: "neutral",
  "Not Started": "neutral",
  preparing: "neutral",
  withdrawn: "neutral",
  inactive: "neutral",
  in_progress: "info",
  "In Progress": "info",
  Open: "warning",
  open: "warning",
  submitted: "warning",
  on_hold: "warning",
  "On Hold": "warning",
  Contained: "info",
  contained: "info",
  accepted: "success",
  completed: "success",
  Completed: "success",
  done: "success",
  Resolved: "success",
  resolved: "success",
  active: "success",
  returned: "danger",
  at_risk: "danger",
};

interface StatusBadgeProps {
  status?: string;
  tone?: BadgeTone;
  children?: ReactNode;
  className?: string;
}

export function StatusBadge({
  status,
  tone,
  children,
  className = "",
}: StatusBadgeProps) {
  const resolvedTone: BadgeTone =
    tone ?? (status ? STATUS_TONE_MAP[status] ?? "neutral" : "neutral");

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-xs font-semibold leading-tight ${TONE_CLASSES[resolvedTone]} ${className}`}
    >
      {children ?? status}
    </span>
  );
}
