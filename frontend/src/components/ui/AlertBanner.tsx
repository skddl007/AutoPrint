import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

type BannerTone = "ok" | "err" | "warn" | "info";

const styles: Record<BannerTone, string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-900",
  err: "border-rose-200 bg-rose-50 text-rose-900",
  warn: "border-amber-200 bg-amber-50 text-amber-900",
  info: "border-blue-200 bg-blue-50 text-blue-900",
};

const icons = {
  ok: CheckCircle2,
  err: AlertCircle,
  warn: AlertTriangle,
  info: Info,
};

export function AlertBanner({
  tone,
  title,
  message,
  action,
  className,
}: {
  tone: BannerTone;
  title?: string;
  message: string;
  action?: React.ReactNode;
  className?: string;
}) {
  if (!message && !title) return null;
  const Icon = icons[tone];
  return (
    <div
      role={tone === "err" ? "alert" : "status"}
      className={cn(
        "flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm",
        styles[tone],
        className
      )}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          {title && <p className="font-semibold leading-snug">{title}</p>}
          {message && <p className={cn("leading-relaxed", title && "mt-0.5 opacity-90")}>{message}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
