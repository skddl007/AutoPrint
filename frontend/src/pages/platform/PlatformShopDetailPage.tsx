import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Download, ExternalLink, RefreshCw } from "lucide-react";
import { API, fetchProtectedBlob, type PlatformShopDetail } from "@/lib/api";
import { formatDateIN } from "@/lib/utils";
import { PlatformLayout } from "@/components/layouts/PlatformLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { StatusBadge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialog";

export function PlatformShopDetailPage() {
  const [params] = useSearchParams();
  const id = params.get("id") || "";

  const [shop, setShop] = useState<PlatformShopDetail | null>(null);
  const [qrSrc, setQrSrc] = useState<string>("");
  const [setupLink, setSetupLink] = useState<string | null>(() => {
    if (!id) return null;
    try {
      return sessionStorage.getItem("link:" + id);
    } catch {
      return null;
    }
  });
  const [error, setError] = useState("");
  const [grantPlan, setGrantPlan] = useState<string | null>(null);
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!id) return;
    try {
      const s = await API.shop(id);
      setShop(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load shop");
    }
  }, [id]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (!id) return;
    let objectUrl = "";
    let cancelled = false;
    fetchProtectedBlob(`/platform/shops/${encodeURIComponent(id)}/qr`)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setQrSrc(objectUrl);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  async function runAction(fn: () => Promise<unknown>) {
    setError("");
    setBusy(true);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PlatformLayout>
      <div className="mb-4">
        <Link
          to="/platform/shops.html"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-950"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to all shops
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-2xl font-bold text-zinc-950 sm:text-3xl">
              {shop ? shop.name : "Loading…"}
            </h1>
            {shop && <StatusBadge status={shop.status} />}
          </div>
          {shop && (
            <p className="mt-1 text-sm text-zinc-600">
              {shop.phone} · {shop.address || "No address provided"}
            </p>
          )}
        </div>
      </div>

      {error && <AlertBanner tone="err" message={error} className="mb-6" />}

      {shop && (
        <div className="grid gap-6 lg:grid-cols-2 items-start">
          <Card className="flex flex-col items-center text-center">
            <CardHeader className="w-full justify-center">
              <CardTitle>Shop QR</CardTitle>
            </CardHeader>
            {qrSrc ? (
              <img
                src={qrSrc}
                alt="Shop QR code"
                width={200}
                height={200}
                className="rounded-xl border border-zinc-200 p-2"
              />
            ) : (
              <div className="h-[200px] w-[200px] animate-pulse rounded-xl border border-zinc-200 bg-zinc-100" />
            )}
            <p className="mt-3 break-all font-mono text-xs text-zinc-500">{shop.url}</p>
            {qrSrc && (
              <a
                href={qrSrc}
                download="shop-qr.png"
                className={buttonVariants({ variant: "outline", className: "mt-4" })}
              >
                <Download className="h-4 w-4" />
                <span>Download PNG</span>
              </a>
            )}
          </Card>

          <div className="space-y-6">
            <Card className="space-y-4">
              <CardHeader className="mb-0">
                <CardTitle>Owner setup link</CardTitle>
              </CardHeader>
              <p className="break-all rounded-xl border border-zinc-200 bg-paper-50 p-3 font-mono text-xs text-zinc-700">
                {setupLink ||
                  "Setup links are shown only once. Click New link to create one (this also resets a forgotten owner password)."}
              </p>
              <div className="flex flex-wrap gap-2.5">
                {setupLink && (
                  <a
                    href={`https://wa.me/91${shop.phone}?text=${encodeURIComponent(
                      "Set up your print shop account: " + setupLink
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonVariants({ variant: "secondary" })}
                  >
                    <span>Send on WhatsApp</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      const res = await API.invite(id);
                      setSetupLink(res.setup_link);
                    })
                  }
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>New link</span>
                </Button>
              </div>
            </Card>

            <Card className="space-y-4">
              <CardHeader className="mb-0">
                <CardTitle>Subscription &amp; Free Trial</CardTitle>
              </CardHeader>
              <p className="text-sm text-zinc-600">
                {shop.subscription_active
                  ? `Active: ${shop.subscription_plan_name || shop.subscription_plan} (valid until ${formatDateIN(
                      shop.subscription_expires_at
                    )}) · Trial prints used: ${shop.free_prints_used}/${shop.free_prints_limit}`
                  : `Free Trial: ${shop.free_prints_used}/${shop.free_prints_limit} prints used (${shop.free_prints_remaining} remaining)`}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setGrantPlan("monthly")}>
                  Activate 1 Month (₹99)
                </Button>
                <Button size="sm" variant="outline" onClick={() => setGrantPlan("six_month")}>
                  Activate 6 Months (₹549)
                </Button>
                <Button size="sm" variant="outline" onClick={() => setGrantPlan("yearly")}>
                  Activate 1 Year (₹999)
                </Button>
              </div>
            </Card>

            <Card className="space-y-4">
              <CardHeader className="mb-0">
                <CardTitle>Go-live checklist</CardTitle>
              </CardHeader>
              <ul className="space-y-2 text-sm text-zinc-700">
                {[
                  ["Owner set a password", shop.owner_set],
                  ["Rates set", shop.rates_set],
                  ["Online payments connected (optional)", shop.payments],
                  ["Print agent online", shop.agent_online],
                  ["Test page printed", shop.test_printed],
                ].map(([label, ok]) => (
                  <li key={String(label)}>
                    {ok ? "✅" : "⬜"} {label}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3 pt-2">
                <Button
                  variant="secondary"
                  disabled={busy || shop.status === "live" || !(shop.owner_set && shop.rates_set && shop.test_printed)}
                  onClick={() => runAction(() => API.activate(id))}
                >
                  Go live
                </Button>
                <Button
                  variant="danger"
                  disabled={busy || shop.status !== "live"}
                  onClick={() => setConfirmSuspend(true)}
                >
                  Suspend
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(grantPlan)}
        onOpenChange={(open) => !open && setGrantPlan(null)}
        title="Grant subscription plan?"
        description="Activate or extend this subscription plan for this shop?"
        confirmLabel="Activate plan"
        busy={busy}
        onConfirm={() => {
          const p = grantPlan;
          setGrantPlan(null);
          if (p) runAction(() => API.grantSubscription(id, p));
        }}
      />

      <ConfirmDialog
        open={confirmSuspend}
        onOpenChange={setConfirmSuspend}
        title="Suspend shop?"
        description="Stop new customer orders for this shop?"
        confirmLabel="Suspend shop"
        variant="danger"
        busy={busy}
        onConfirm={() => {
          setConfirmSuspend(false);
          runAction(() => API.suspend(id));
        }}
      />
    </PlatformLayout>
  );
}
