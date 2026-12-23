import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { Check, Sparkles } from "lucide-react";
import { API, launchGatewayCheckout, type SubscriptionStatus } from "@/lib/api";
import { cn, formatDateIN, rupees, rupeesWhole } from "@/lib/utils";
import { AdminLayout } from "@/components/layouts/AdminLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";

export function OwnerSubscriptionPage() {
  const [params] = useSearchParams();
  const [sub, setSub] = useState<SubscriptionStatus | null>(null);
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<"cashfree" | "razorpay" | null>(null);
  const [promoInputs, setPromoInputs] = useState<Record<string, string>>({});
  const [promoErrors, setPromoErrors] = useState<Record<string, string>>({});
  const [appliedPromos, setAppliedPromos] = useState<
    Record<string, { code: string; discount: number; final_amount: number } | null>
  >({});
  const [busy, setBusy] = useState(false);

  const [fakeAmount, setFakeAmount] = useState<number | null>(null);
  const fakeResolveRef = useRef<((ok: boolean) => void) | null>(null);

  const refresh = useCallback(async () => {
    const s = await API.subscription();
    setSub(s);
    const avail = s.available_providers || [];
    setSelectedProvider((prev) => (prev && avail.includes(prev) ? prev : avail[0] || null));
  }, []);

  useEffect(() => {
    const returnCfOrderId = params.get("cf_order_id");
    async function init() {
      if (returnCfOrderId) {
        window.history.replaceState(null, "", window.location.pathname);
        try {
          await API.verifySubscription({ provider: "cashfree", order_id: returnCfOrderId });
          setBanner({ tone: "ok", text: "Subscription payment verified and plan activated!" });
        } catch (err) {
          setBanner({ tone: "err", text: err instanceof Error ? err.message : "Verification failed" });
        }
      }
      await refresh();
    }
    init().catch((err) =>
      setBanner({ tone: "err", text: err instanceof Error ? err.message : "Could not load subscriptions" })
    );
  }, [params, refresh]);

  async function handleApplyPromo(planId: "monthly" | "six_month" | "yearly") {
    const code = (promoInputs[planId] || "").trim().toUpperCase();
    setPromoErrors((prev) => ({ ...prev, [planId]: "" }));
    if (!code) {
      setPromoErrors((prev) => ({ ...prev, [planId]: "Enter a promo code first" }));
      return;
    }
    try {
      const res = await API.checkSubscriptionPromo(planId, code);
      setAppliedPromos((prev) => ({
        ...prev,
        [planId]: { code: res.promo_code, discount: res.discount, final_amount: res.final_amount },
      }));
    } catch (err) {
      setPromoErrors((prev) => ({
        ...prev,
        [planId]: err instanceof Error ? err.message : "Invalid promo code",
      }));
    }
  }

  function askFakeConfirm(amountPaise: number): Promise<boolean> {
    return new Promise((resolve) => {
      fakeResolveRef.current = resolve;
      setFakeAmount(amountPaise);
    });
  }

  async function handleSubscribe(planId: "monthly" | "six_month" | "yearly") {
    if (busy) return;
    const promoToUse = appliedPromos[planId]?.code || (promoInputs[planId] || "").trim().toUpperCase() || null;
    setBusy(true);
    setBanner(null);
    try {
      const order = await API.createSubscriptionOrder(planId, promoToUse, selectedProvider);
      const res = (await launchGatewayCheckout(
        order,
        () => API.fakeSubscriptionPay(order.order_id!),
        askFakeConfirm
      )) as Record<string, unknown> | undefined;

      if (order.mode === "cashfree") {
        await API.verifySubscription({ provider: "cashfree", order_id: order.order_id });
      } else if (order.mode === "razorpay" && res?.razorpay_payment_id) {
        await API.verifySubscription({ provider: "razorpay", ...res });
      }
      setAppliedPromos((prev) => ({ ...prev, [planId]: null }));
      setPromoInputs((prev) => ({ ...prev, [planId]: "" }));
      setPromoErrors((prev) => ({ ...prev, [planId]: "" }));
      setBanner({
        tone: "ok",
        text: `${order.plan_name || "Subscription"} activated! Your shop can now accept customer PDFs and prints.`,
      });
      await refresh();
    } catch (err) {
      setBanner({ tone: "err", text: err instanceof Error ? err.message : "Payment failed" });
    } finally {
      setBusy(false);
    }
  }

  const used = sub?.free_prints_used ?? 0;
  const limit = sub?.free_prints_limit ?? 10;
  const rem = sub?.free_prints_remaining ?? 0;
  const canPay = sub ? ["cashfree", "razorpay", "fake"].includes(sub.payments_mode) : false;
  const avail = sub?.available_providers || [];

  return (
    <AdminLayout active="subscription">
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-950 sm:text-3xl">
            Subscription &amp; Free Trial
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Every new shop gets 10 free trial prints. Subscribe to keep your shop open for customer PDFs and printing.
          </p>
        </div>
        {sub && (
          <Badge tone={sub.subscription_active ? "good" : rem > 0 ? "warn" : "bad"} dot>
            {sub.subscription_active
              ? "Active Subscription"
              : rem > 0
                ? `Free Trial (${rem} left)`
                : "Subscription Required"}
          </Badge>
        )}
      </div>

      {banner && <AlertBanner tone={banner.tone} message={banner.text} className="mb-6" />}

      <Card className="mb-8 space-y-5">
        <div
          className={cn(
            "flex items-start gap-3 rounded-xl border p-4",
            sub?.subscription_active
              ? "border-emerald-200 bg-emerald-50"
              : rem > 0
                ? "border-amber-200 bg-amber-50"
                : "border-rose-200 bg-rose-50"
          )}
        >
          <Sparkles
            className={cn(
              "h-5 w-5 mt-0.5 shrink-0",
              sub?.subscription_active ? "text-emerald-600" : rem > 0 ? "text-amber-600" : "text-rose-600"
            )}
          />
          <div>
            <strong className="block text-sm font-bold text-zinc-950">
              {!sub
                ? "Loading subscription status…"
                : sub.subscription_active
                  ? `${sub.subscription_plan_name || "Subscription"} is active`
                  : rem > 0
                    ? `Free Trial: ${rem} of ${limit} free prints remaining`
                    : "Free trial finished — Subscription required"}
            </strong>
            <span className="text-xs text-zinc-600">
              {!sub
                ? "Checking free trial prints and active plan."
                : sub.subscription_active
                  ? `Valid until ${formatDateIN(sub.subscription_expires_at)}. Renewing early extends your expiry date.`
                  : rem > 0
                    ? "Your shop is live on the 10-print free trial. Subscribe anytime to avoid interruption."
                    : "All 10 free prints have been used. Customers cannot send PDFs or print until you subscribe below."}
            </span>
          </div>
        </div>

        {sub && !sub.subscription_active && (
          <div>
            <div className="mb-1.5 flex items-center justify-between font-mono text-xs font-semibold text-zinc-700">
              <span>Free trial usage</span>
              <span className="tabular-nums">
                {used} / {limit} prints used
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-zinc-200">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, Math.round((used / Math.max(1, limit)) * 100))}%` }}
                transition={{ duration: 0.45, ease: STUDIO_EASE }}
                className={cn("h-full rounded-full", rem > 0 ? "bg-brand-600" : "bg-rose-600")}
              />
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-paper-50 p-3">
            <small className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Customer Upload &amp; Print
            </small>
            <span className="mt-1 block text-sm font-bold text-zinc-950">
              {!sub
                ? "—"
                : sub.subscription_active
                  ? "Enabled (Unlimited prints)"
                  : rem > 0
                    ? `Enabled (${rem} trial prints left)`
                    : "Paused (Subscribe to unlock)"}
            </span>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-paper-50 p-3">
            <small className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Current Plan
            </small>
            <span className="mt-1 block text-sm font-bold text-zinc-950">
              {!sub ? "—" : sub.subscription_active ? sub.subscription_plan_name || sub.subscription_plan : rem > 0 ? "Free Trial" : "None"}
            </span>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-paper-50 p-3">
            <small className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Valid Until
            </small>
            <span className="mt-1 block text-sm font-bold text-zinc-950">
              {!sub
                ? "—"
                : sub.subscription_active
                  ? formatDateIN(sub.subscription_expires_at)
                  : rem > 0
                    ? `${rem} prints left`
                    : "Expired"}
            </span>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-paper-50 p-3">
            <small className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Billing To
            </small>
            <span className="mt-1 block text-sm font-bold text-zinc-950">ScantoAutoPrint Platform Account</span>
          </div>
        </div>
      </Card>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-zinc-950">Choose a Subscription Plan</h2>
        {avail.length > 1 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-zinc-600">Pay via:</span>
            {avail.map((p) => (
              <Button
                key={p}
                size="sm"
                variant={selectedProvider === p ? "secondary" : "outline"}
                onClick={() => setSelectedProvider(p)}
              >
                {p === "cashfree" ? "Cashfree (Recommended)" : "Razorpay"}
              </Button>
            ))}
          </div>
        )}
      </div>

      <div className="mb-8 grid gap-5 lg:grid-cols-3">
        {(sub?.plans || []).map((p) => {
          const featured = p.id === "yearly";
          const supportsPromo = p.id === "monthly" || p.id === "yearly";
          const activeSame = sub?.subscription_active && sub.subscription_plan === p.id;
          const applied = appliedPromos[p.id] || null;
          const promoError = promoErrors[p.id] || "";
          const finalAmt = applied ? applied.final_amount : p.amount;
          const priceLabel = rupeesWhole(finalAmt);
          const origLabel = rupeesWhole(p.amount);

          return (
            <motion.div
              key={p.id}
              whileHover={{ y: -3 }}
              transition={{ duration: 0.18 }}
              className={cn(
                "flex flex-col justify-between rounded-3xl border p-6 shadow-card",
                featured ? "border-zinc-950 bg-obsidian-950 text-white shadow-elevated" : "border-zinc-200 bg-white"
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold">{p.name}</h3>
                  {featured && <Badge tone="good">Best Value</Badge>}
                </div>
                <div className="mt-3 flex items-baseline gap-2">
                  {applied && <s className="text-lg font-semibold text-zinc-400">{origLabel}</s>}
                  <b className="font-display text-3xl font-bold tabular-nums">{priceLabel}</b>
                  <span className={cn("text-sm font-medium", featured ? "text-zinc-400" : "text-zinc-500")}>
                    / {p.duration_label}
                  </span>
                </div>
                <p className={cn("mt-1.5 text-xs", featured ? "text-zinc-300" : "text-zinc-600")}>{p.description}</p>

                <ul
                  className={cn(
                    "mt-5 space-y-2.5 border-t pt-4 text-sm",
                    featured ? "border-zinc-800 text-zinc-200" : "border-zinc-100 text-zinc-700"
                  )}
                >
                  {[
                    "Customer PDF uploads & auto-printing enabled",
                    "UPI + Cash counter orders",
                    "Paid directly to ScantoAutoPrint platform",
                  ].map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <Check
                        className={cn("h-4 w-4 mt-0.5 shrink-0", featured ? "text-emerald-400" : "text-emerald-600")}
                        aria-hidden="true"
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>

                {supportsPromo && (
                  <div
                    className={cn(
                      "mt-5 border-t border-dashed pt-4",
                      featured ? "border-zinc-800" : "border-zinc-200"
                    )}
                  >
                    <label
                      htmlFor={`promo-${p.id}`}
                      className={cn("block text-xs font-semibold mb-1.5", featured ? "text-zinc-300" : "text-zinc-700")}
                    >
                      Promo code ({p.name} only)
                    </label>
                    <div className="flex gap-2">
                      <Input
                        id={`promo-${p.id}`}
                        maxLength={40}
                        value={applied ? applied.code : promoInputs[p.id] || ""}
                        readOnly={Boolean(applied)}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          setPromoInputs((prev) => ({ ...prev, [p.id]: val }));
                          setPromoErrors((prev) => ({ ...prev, [p.id]: "" }));
                        }}
                        placeholder="Enter promo code"
                        className={cn(
                          "py-1.5 text-xs uppercase",
                          featured
                            ? "border-zinc-700 bg-obsidian-900 text-white placeholder:text-zinc-500"
                            : "border-zinc-300 bg-paper-50 text-zinc-950 placeholder:text-zinc-400"
                        )}
                      />
                      {applied ? (
                        <Button
                          size="sm"
                          variant={featured ? "white" : "secondary"}
                          onClick={() => {
                            setAppliedPromos((prev) => ({ ...prev, [p.id]: null }));
                            setPromoInputs((prev) => ({ ...prev, [p.id]: "" }));
                          }}
                        >
                          Remove
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant={featured ? "white" : "secondary"}
                          onClick={() => handleApplyPromo(p.id)}
                        >
                          Apply
                        </Button>
                      )}
                    </div>
                    {applied && (
                      <p
                        className={cn(
                          "mt-1.5 text-xs font-semibold",
                          featured ? "text-emerald-400" : "text-emerald-700"
                        )}
                      >
                        {applied.code} applied · {rupeesWhole(applied.discount)} off
                      </p>
                    )}
                    {promoError && (
                      <p
                        className={cn(
                          "mt-1.5 text-xs font-semibold",
                          featured ? "text-rose-400" : "text-rose-600"
                        )}
                      >
                        {promoError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <Button
                className="mt-6"
                fullWidth
                size="lg"
                variant={featured ? "primary" : "outline"}
                disabled={!canPay || busy}
                onClick={() => handleSubscribe(p.id)}
              >
                {activeSame ? `Extend ${p.duration_label} (${priceLabel})` : `Pay ${priceLabel} & Subscribe`}
              </Button>
            </motion.div>
          );
        })}
      </div>

      <Card className="p-0 overflow-hidden">
        <CardHeader className="mb-0 border-b border-zinc-200 px-6 py-4">
          <CardTitle>Subscription payment history</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-paper-50 font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3">Plan</th>
                <th className="px-6 py-3">Amount</th>
                <th className="px-6 py-3">Valid Until</th>
                <th className="px-6 py-3">Payment ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {(sub?.history || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-6 text-center text-xs text-zinc-500">
                    No paid subscription purchases yet.
                  </td>
                </tr>
              ) : (
                sub?.history.map((h) => (
                  <tr key={h.id}>
                    <td className="px-6 py-3.5 text-zinc-700">{formatDateIN(h.created_at)}</td>
                    <td className="px-6 py-3.5">
                      <strong className="text-zinc-950">{h.plan_name}</strong>{" "}
                      {h.promo_code && <Badge tone="good">{h.promo_code}</Badge>}
                    </td>
                    <td className="px-6 py-3.5 font-mono font-semibold text-zinc-950 tabular-nums">
                      {rupees(h.amount)}
                    </td>
                    <td className="px-6 py-3.5 text-zinc-700">{formatDateIN(h.ends_at)}</td>
                    <td className="px-6 py-3.5">
                      <code className="font-mono text-xs text-zinc-600">{h.payment_id || h.rzp_payment_id || "—"}</code>{" "}
                      {h.provider && <Badge tone="neutral">{h.provider}</Badge>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <ConfirmDialog
        open={fakeAmount !== null}
        onOpenChange={(open) => {
          if (!open && fakeResolveRef.current) {
            fakeResolveRef.current(false);
            fakeResolveRef.current = null;
            setFakeAmount(null);
          }
        }}
        title="Test Mode Subscription Payment"
        description={`Simulate a successful payment of ${rupees(fakeAmount || 0)}?`}
        confirmLabel={`Simulate ${rupees(fakeAmount || 0)}`}
        onConfirm={() => {
          const r = fakeResolveRef.current;
          fakeResolveRef.current = null;
          setFakeAmount(null);
          r?.(true);
        }}
      />
    </AdminLayout>
  );
}
