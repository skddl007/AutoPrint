import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { IndianRupee, Plus, Sparkles, Store } from "lucide-react";
import { API, type PlatformShopSummary, type PlatformSubscriptionsResponse } from "@/lib/api";
import { formatDateIN, rupees } from "@/lib/utils";
import { PlatformLayout } from "@/components/layouts/PlatformLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Input";

function PlanBadge({ s }: { s: PlatformShopSummary }) {
  if (s.subscription_active) {
    const exp = s.subscription_expires_at
      ? new Date(s.subscription_expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
      : "";
    return (
      <Badge tone="good">
        {s.subscription_plan_name || s.subscription_plan}
        {exp ? ` · ${exp}` : ""}
      </Badge>
    );
  }
  const rem = s.free_prints_remaining ?? 0;
  if (rem > 0) return <Badge tone="warn">Trial: {rem}/{s.free_prints_limit || 10} left</Badge>;
  return <Badge tone="bad">Trial ended</Badge>;
}

export function PlatformShopsPage() {
  const navigate = useNavigate();
  const [shops, setShops] = useState<PlatformShopSummary[]>([]);
  const [subs, setSubs] = useState<PlatformSubscriptionsResponse | null>(null);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, subList] = await Promise.all([API.shops(), API.platformSubscriptions()]);
      setShops(list);
      setSubs(subList);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load platform data");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleAddShop(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setAdding(true);
    try {
      const s = await API.addShop({ name: name.trim(), phone: phone.trim(), address: address.trim() });
      try {
        sessionStorage.setItem("link:" + s.id, s.setup_link);
      } catch {
        // ignore
      }
      navigate("/platform/shop.html?id=" + encodeURIComponent(s.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add shop");
      setAdding(false);
    }
  }

  const liveCount = shops.filter((s) => s.status === "live").length;

  return (
    <PlatformLayout>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold text-zinc-950 sm:text-3xl">Partner shops</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Onboard new print shops, monitor subscriptions, and track platform revenue.
        </p>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Total Shops</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-zinc-950 tabular-nums">{shops.length}</p>
              <p className="mt-0.5 text-xs text-zinc-500">{liveCount} live</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Store className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Paid Subscriptions
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {subs?.count || 0}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500">Active &amp; past renewals</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Sparkles className="h-5 w-5" />
            </div>
          </div>
        </Card>

        <Card className="p-5 border-zinc-800 bg-obsidian-950 text-white">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Platform Revenue
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
                {rupees(subs?.total_revenue || 0)}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">Subscription earnings</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <IndianRupee className="h-5 w-5" />
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>
              <Plus className="h-4 w-4 text-brand-600" />
              Add new shop
            </CardTitle>
          </CardHeader>
          <form onSubmit={handleAddShop} className="space-y-3.5">
            <div>
              <Label htmlFor="name">Shop name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. City Copy Centre"
                required
              />
            </div>
            <div>
              <Label htmlFor="phone">Owner phone</Label>
              <Input
                id="phone"
                inputMode="numeric"
                pattern="[6-9][0-9]{9}"
                title="10-digit Indian mobile number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                required
              />
            </div>
            <div>
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop street / landmark"
                required
              />
            </div>
            <Button type="submit" variant="secondary" fullWidth disabled={adding}>
              {adding ? "Creating…" : "Add shop & generate QR"}
            </Button>
            {error && <AlertBanner tone="err" message={error} />}
          </form>
        </Card>

        <Card className="lg:col-span-8 p-0 overflow-hidden">
          <CardHeader className="mb-0 border-b border-zinc-200 px-6 py-4">
            <CardTitle>All shops</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-paper-50 font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-6 py-3">Shop</th>
                  <th className="px-6 py-3">Phone</th>
                  <th className="px-6 py-3">Plan / Trial</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {shops.map((s) => (
                  <tr key={s.id} className="hover:bg-paper-50">
                    <td className="px-6 py-3.5 font-semibold text-zinc-950">{s.name}</td>
                    <td className="px-6 py-3.5 font-mono text-xs text-zinc-600">{s.phone}</td>
                    <td className="px-6 py-3.5">
                      <PlanBadge s={s} />
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={s.status} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Link
                        to={`/platform/shop.html?id=${encodeURIComponent(s.id)}`}
                        className="font-semibold text-brand-700 hover:underline"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card className="mt-6 p-0 overflow-hidden">
        <CardHeader className="mb-0 border-b border-zinc-200 px-6 py-4">
          <CardTitle>Recent Subscription Payments</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-paper-50 font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3">Shop</th>
                <th className="px-6 py-3">Plan</th>
                <th className="px-6 py-3">Amount</th>
                <th className="px-6 py-3">Payment ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {(subs?.items || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-6 text-center text-xs text-zinc-500">
                    No subscription payments yet.
                  </td>
                </tr>
              ) : (
                subs?.items.map((r) => (
                  <tr key={r.id}>
                    <td className="px-6 py-3.5 text-zinc-700">{formatDateIN(r.created_at)}</td>
                    <td className="px-6 py-3.5">
                      <Link
                        to={`/platform/shop.html?id=${encodeURIComponent(r.shop_id)}`}
                        className="font-semibold text-brand-700 hover:underline"
                      >
                        {r.shop_name}
                      </Link>
                    </td>
                    <td className="px-6 py-3.5">
                      {r.plan_name} {r.promo_code && <Badge tone="good">{r.promo_code}</Badge>}
                    </td>
                    <td className="px-6 py-3.5 font-mono font-semibold text-zinc-950 tabular-nums">
                      {rupees(r.amount)}
                    </td>
                    <td className="px-6 py-3.5">
                      <code className="font-mono text-xs text-zinc-600">{r.rzp_payment_id || "—"}</code>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </PlatformLayout>
  );
}
