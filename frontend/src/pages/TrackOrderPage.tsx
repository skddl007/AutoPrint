import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Clock, Lock, Plus, Printer, RefreshCw } from "lucide-react";
import { API, type TrackOrder } from "@/lib/api";
import { SeoHead } from "@/components/SeoHead";
import { cn, rupees } from "@/lib/utils";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CmykRegistration, STUDIO_EASE } from "@/components/ui/MotionPrimitives";

const STATUS_MSG: Record<string, string> = {
  PENDING_PAYMENT: "Waiting for payment.",
  NEEDS_APPROVAL: "Waiting for the shop to approve your order.",
  QUEUED: "You are in the print queue.",
  PRINTING: "Your document is printing now.",
  SENT_TO_PRINTER: "Sent to the printer. Please collect it from the counter.",
  NEEDS_REVIEW: "There was a problem printing. The shop is checking it.",
  COLLECTED: "Order complete. Thank you!",
  REFUNDED: "This order was refunded.",
  CANCELLED: "This order was cancelled.",
  EXPIRED: "This order expired. Please upload again.",
};

const STEPS = [
  { key: "PAY", label: "Order placed" },
  { key: "QUEUED", label: "In print queue" },
  { key: "PRINTING", label: "Printing" },
  { key: "DONE", label: "Ready at counter" },
];

function stepIndex(status: string): number {
  if (status === "PENDING_PAYMENT" || status === "NEEDS_APPROVAL") return 0;
  if (status === "QUEUED") return 1;
  if (status === "PRINTING") return 2;
  if (status === "SENT_TO_PRINTER" || status === "COLLECTED") return 3;
  return -1;
}

export function TrackOrderPage() {
  const [params] = useSearchParams();
  const cfOrderId = params.get("cf_order_id");

  const [token] = useState<string>(() => {
    const hashTok = window.location.hash.slice(1);
    if (hashTok) return hashTok;
    if (cfOrderId) {
      try {
        return sessionStorage.getItem("cf_track_" + cfOrderId) || "";
      } catch {
        return "";
      }
    }
    return "";
  });

  const [order, setOrder] = useState<TrackOrder | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [lastShopSlug] = useState<string>(() => {
    try {
      return sessionStorage.getItem("last_shop_slug") || "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    let active = true;
    let timer: number | undefined;

    async function initAndPoll() {
      if (!token) {
        setError("Order tracking token not found.");
        setLoading(false);
        return;
      }

      if (cfOrderId) {
        try {
          await API.verifyPay(token, { provider: "cashfree", order_id: cfOrderId });
        } catch {
          // rely on polling
        }
        try {
          sessionStorage.removeItem("cf_track_" + cfOrderId);
        } catch {
          // ignore
        }
        window.history.replaceState(null, "", window.location.pathname + "#" + token);
      }

      const fetchOnce = async () => {
        try {
          const res = await API.track(token);
          if (!active) return;
          setOrder(res);
          setError("");
        } catch (e) {
          if (!active) return;
          setError(e instanceof Error ? e.message : "Could not fetch order");
        } finally {
          if (active) setLoading(false);
        }
      };

      await fetchOnce();
      timer = window.setInterval(fetchOnce, 2000);
    }

    initAndPoll();
    return () => {
      active = false;
      if (timer) clearInterval(timer);
    };
  }, [token, cfOrderId]);

  const idx = order ? stepIndex(order.status) : -1;

  return (
    <div className="min-h-[100dvh] bg-slate-50 text-slate-900 px-3.5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-10">
      <SeoHead
        title="Track Your Print Order — ScantoAutoPrint"
        description="Live print queue status for your ScantoAutoPrint order."
        path="/track"
        noindex
      />
      <div className="mx-auto max-w-lg">
        <div className="mb-4 sm:mb-6 flex items-center justify-between gap-3">
          <Link to="/index.html" className="flex items-center gap-2">
            <img src="/images/logo.png" alt="ScantoAutoPrint" className="h-6 sm:h-7 w-auto" />
            <span className="sr-only">ScantoAutoPrint</span>
            <CmykRegistration />
          </Link>
          <Badge tone="brand" dot>
            Live Status · 2s
          </Badge>
        </div>

        <div className="mb-4 sm:mb-5">
          <h1 className="font-display text-xl font-bold text-zinc-950 sm:text-3xl">Your print order</h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-500">This page updates automatically every few seconds.</p>
        </div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: STUDIO_EASE }}>
          <Card>
            {loading && (
              <div className="flex items-center gap-3 py-6 text-sm text-zinc-600">
                <RefreshCw className="h-4 w-4 animate-spin text-brand-600" />
                <span>Checking your order status…</span>
              </div>
            )}

            {!loading && error && <AlertBanner tone="err" message={error} />}

            {!loading && !error && order && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status={order.status} />
                  <span className="font-mono text-xs font-medium text-zinc-500">
                    {order.pages} page(s) × {order.copies} {order.copies === 1 ? "copy" : "copies"} ·{" "}
                    {order.mode === "color" ? "Colour" : "B&W"}
                  </span>
                </div>

                <div className="flex items-start gap-3.5">
                  <div
                    className={cn(
                      "mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                      order.status === "SENT_TO_PRINTER" || order.status === "COLLECTED"
                        ? "bg-emerald-50 text-emerald-600"
                        : order.status === "NEEDS_REVIEW" || order.status === "CANCELLED" || order.status === "EXPIRED"
                          ? "bg-rose-50 text-rose-600"
                          : "bg-brand-50 text-brand-600"
                    )}
                  >
                    {order.status === "SENT_TO_PRINTER" || order.status === "COLLECTED" ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : order.status === "NEEDS_REVIEW" || order.status === "CANCELLED" || order.status === "EXPIRED" ? (
                      <AlertTriangle className="h-5 w-5" />
                    ) : order.status === "PRINTING" || order.status === "QUEUED" ? (
                      <Printer className="h-5 w-5" />
                    ) : (
                      <Clock className="h-5 w-5" />
                    )}
                  </div>
                  <motion.h2
                    key={order.status}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="font-display text-lg font-bold leading-snug text-zinc-950"
                  >
                    {STATUS_MSG[order.status] || order.status}
                  </motion.h2>
                </div>

                {idx >= 0 && (
                  <div className="grid grid-cols-4 gap-2 pt-2">
                    {STEPS.map((st, i) => {
                      const done = i <= idx;
                      return (
                        <div key={st.key} className="space-y-1.5">
                          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200">
                            <motion.div
                              initial={false}
                              animate={{ width: done ? "100%" : "0%" }}
                              transition={{ duration: 0.35, ease: STUDIO_EASE }}
                              className="h-full bg-brand-600"
                            />
                          </div>
                          <span
                            className={cn(
                              "block text-[11px] font-medium leading-tight",
                              done ? "text-zinc-950 font-semibold" : "text-zinc-400"
                            )}
                          >
                            {st.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="receipt-divider pt-4">
                  <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-obsidian-950 px-5 py-4 text-white">
                    <span className="font-mono text-xs font-medium text-zinc-300">
                      {order.paid ? "Paid online" : "Pay at counter"}
                    </span>
                    <b className="font-display text-xl font-bold tabular-nums">{rupees(order.amount)}</b>
                  </div>
                </div>

                {lastShopSlug && (
                  <Link to={`/shop.html?slug=${encodeURIComponent(lastShopSlug)}`} className="block pt-1">
                    <Button variant="outline" fullWidth className="min-h-[44px] touch-manipulation">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Print another document</span>
                    </Button>
                  </Link>
                )}
              </div>
            )}
          </Card>
        </motion.div>

        <div className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-zinc-500">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>ScantoAutoPrint · Files are automatically deleted 30 minutes after your order finishes.</span>
        </div>
      </div>
    </div>
  );
}
