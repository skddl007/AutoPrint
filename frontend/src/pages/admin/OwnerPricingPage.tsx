import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, Eye, IndianRupee } from "lucide-react";
import { API } from "@/lib/api";
import { AdminLayout } from "@/components/layouts/AdminLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Label } from "@/components/ui/Input";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";

export function OwnerPricingPage() {
  const [bw, setBw] = useState("2");
  const [color, setColor] = useState("10");
  const [maxPages, setMaxPages] = useState("50");
  const [ratesSet, setRatesSet] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    API.me().then((s) => {
      setBw(String(s.bw_rate / 100));
      setColor(String(s.color_rate / 100));
      setMaxPages(String(s.auto_print_max_pages));
      setRatesSet(s.rates_set);
    });
  }, []);

  const bwNum = parseFloat(bw) || 0;
  const colNum = parseFloat(color) || 0;
  const maxNum = parseInt(maxPages, 10) || 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await API.savePricing({
        bw_rate: Math.round(bwNum * 100),
        color_rate: Math.round(colNum * 100),
        auto_print_max_pages: maxNum,
      });
      setRatesSet(true);
      setMsg({ tone: "ok", text: "Pricing saved. New customer orders will use these rates." });
    } catch (err) {
      setMsg({ tone: "err", text: err instanceof Error ? err.message : "Failed to save pricing" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminLayout active="pricing">
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-950 sm:text-3xl">Print pricing</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Set your per-page rates and safety limit for automatic background printing.
          </p>
        </div>
        {ratesSet === null ? (
          <Badge tone="neutral">Loading rates…</Badge>
        ) : ratesSet ? (
          <Badge tone="good" dot>Rates configured</Badge>
        ) : (
          <Badge tone="warn" dot>Rates not saved yet</Badge>
        )}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: STUDIO_EASE }}
        className="grid gap-6 lg:grid-cols-2"
      >
        <Card>
          <CardHeader>
            <CardTitle>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <IndianRupee className="h-4 w-4" aria-hidden="true" />
              </span>
              Rate &amp; safety settings
            </CardTitle>
          </CardHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="bw">Black &amp; white rate (₹ per page)</Label>
              <Input
                id="bw"
                type="number"
                min={0}
                max={1000}
                step="0.5"
                value={bw}
                onChange={(e) => {
                  setBw(e.target.value);
                  setMsg(null);
                }}
                placeholder="2.00"
                required
              />
              <p className="mt-1 text-xs text-zinc-500">
                Charged for each page printed on your monochrome / B&amp;W printer.
              </p>
            </div>

            <div>
              <Label htmlFor="color">Colour rate (₹ per page)</Label>
              <Input
                id="color"
                type="number"
                min={0}
                max={1000}
                step="0.5"
                value={color}
                onChange={(e) => {
                  setColor(e.target.value);
                  setMsg(null);
                }}
                placeholder="10.00"
                required
              />
              <p className="mt-1 text-xs text-zinc-500">
                Charged for each page printed on your colour printer.
              </p>
            </div>

            <div>
              <Label htmlFor="max">Auto-print page threshold (pages max)</Label>
              <Input
                id="max"
                type="number"
                min={1}
                max={50000}
                value={maxPages}
                onChange={(e) => {
                  setMaxPages(e.target.value);
                  setMsg(null);
                }}
                placeholder="50"
                required
              />
              <p className="mt-1 text-xs text-zinc-500">
                Paid jobs exceeding this total page count wait for your manual approval in Orders.
              </p>
            </div>

            <Button type="submit" variant="secondary" fullWidth size="lg" disabled={saving}>
              {saving ? "Saving…" : "Save pricing"}
            </Button>

            {msg && <AlertBanner tone={msg.tone} message={msg.text} />}
          </form>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <Eye className="h-4 w-4" aria-hidden="true" />
              </span>
              Live customer preview
            </CardTitle>
          </CardHeader>

          <div className="divide-y divide-zinc-800 rounded-2xl bg-obsidian-950 px-5 text-white">
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-zinc-300">1 page · Black &amp; white</span>
              <b className="font-mono font-bold text-white tabular-nums">₹{bwNum.toFixed(2)}</b>
            </div>
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-zinc-300">5 pages × 2 copies · B&amp;W</span>
              <b className="font-mono font-bold text-white tabular-nums">₹{(bwNum * 10).toFixed(2)}</b>
            </div>
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-zinc-300">3 pages × 1 copy · Colour</span>
              <b className="font-mono font-bold text-white tabular-nums">₹{(colNum * 3).toFixed(2)}</b>
            </div>
            <div className="flex items-center justify-between py-3.5 text-sm">
              <span className="text-zinc-300">Auto-print limit</span>
              <b className="font-mono font-bold text-emerald-400 tabular-nums">
                {maxNum > 0 ? `${maxNum} ${maxNum === 1 ? "page" : "pages"}` : "—"}
              </b>
            </div>
          </div>

          <ul className="mt-6 space-y-3 text-sm text-zinc-600">
            {[
              "Customers see exact totals before paying—no hidden platform markup.",
              "Updates apply immediately to new customer uploads on your QR link.",
              "Supports ₹0.50 increments (e.g., ₹1.50 or ₹2.50 per page).",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <Check className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </Card>
      </motion.div>
    </AdminLayout>
  );
}
