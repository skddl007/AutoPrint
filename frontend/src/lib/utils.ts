import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function rupees(paise: number): string {
  return "₹" + (Number(paise || 0) / 100).toFixed(2);
}

export function rupeesWhole(paise: number): string {
  const value = rupees(paise);
  return value.endsWith(".00") ? value.slice(0, -3) : value;
}

export function formatDateIN(iso?: string | null, opts?: Intl.DateTimeFormatOptions): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...opts,
  });
}

export function formatTimeIN(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export type BadgeTone = "good" | "warn" | "bad" | "brand" | "neutral";

export function statusTone(status: string): BadgeTone {
  switch (status) {
    case "live":
    case "SENT_TO_PRINTER":
    case "COLLECTED":
    case "connected":
      return "good";
    case "onboarding":
    case "QUEUED":
    case "PRINTING":
    case "NEEDS_APPROVAL":
    case "PENDING_PAYMENT":
      return "warn";
    case "NEEDS_REVIEW":
    case "suspended":
    case "revoked":
      return "bad";
    default:
      return "neutral";
  }
}

export function statusLabel(status: string): string {
  return status.replace(/_/g, " ");
}
