import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import {
  Banknote,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  IndianRupee,
  RotateCcw,
  Search,
  Smartphone,
  TrendingUp,
  X,
} from "lucide-react";
import {
  API,
  apiFetch,
  type RevenueBreakdownItem,
  type RevenueDashboardResponse,
  type RevenueGranularity,
  type RevenueMethodFilter,
} from "@/lib/api";
import { cn, formatDateIN, formatTimeIN, rupees } from "@/lib/utils";
import { AdminLayout } from "@/components/layouts/AdminLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";

const PAGE_SIZE = 50;

function istTodayString(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function shiftDate(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function periodBounds(key: string, granularity: RevenueGranularity): { from: string; to: string } {
  if (granularity === "day") return { from: key, to: key };
  if (granularity === "month") {
    const [y, m] = key.split("-").map(Number);
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${key}-01`, to: `${key}-${String(lastDay).padStart(2, "0")}` };
  }
  return { from: `${key}-01-01`, to: `${key}-12-31` };
}

function providerLabel(provider: string | null, method: string): string {
  if (method === "cash" || method === "pending_cash" || provider === "cash") return "Cash counter";
  if (provider === "cashfree") return "Cashfree";
  if (provider === "razorpay") return "Razorpay";
  if (provider === "fake") return "Test mode";
  return "Online";
}

function MethodBadge({ method }: { method: string }) {
  if (method === "online") return <Badge tone="good">Online</Badge>;
  if (method === "cash") return <Badge tone="brand">Cash</Badge>;
  if (method === "refunded") return <Badge tone="bad">Refunded</Badge>;
  if (method === "pending_cash") return <Badge tone="warn">Pending Cash</Badge>;
  return <Badge tone="neutral">{method}</Badge>;
}

export function OwnerRevenuePage() {
  const today = useMemo(() => istTodayString(), []);

  const [granularity, setGranularity] = useState<RevenueGranularity>("day");
  const [method, setMethod] = useState<RevenueMethodFilter>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [offset, setOffset] = useState(0);

  const [data, setData] = useState<RevenueDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setOffset(0);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadRevenue = useCallback(async () => {
    setError("");
    try {
      const res = await API.revenue({
        granularity,
        method,
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
        q: debouncedQuery || undefined,
        limit: PAGE_SIZE,
        offset,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load revenue data");
    } finally {
      setLoading(false);
    }
  }, [granularity, method, fromDate, toDate, debouncedQuery, offset]);

  useEffect(() => {
    loadRevenue();
  }, [loadRevenue]);

  function applyPreset(preset: "all" | "today" | "7d" | "month" | "year") {
    setOffset(0);
    if (preset === "all") {
      setFromDate("");
      setToDate("");
    } else if (preset === "today") {
      setFromDate(today);
      setToDate(today);
      setGranularity("day");
    } else if (preset === "7d") {
      setFromDate(shiftDate(today, -6));
      setToDate(today);
      setGranularity("day");
    } else if (preset === "month") {
      setFromDate(`${today.slice(0, 7)}-01`);
      setToDate(today);
      setGranularity("day");
    } else {
      setFromDate(`${today.slice(0, 4)}-01-01`);
      setToDate(today);
      setGranularity("month");
    }
  }

  function handleSelectPeriod(item: RevenueBreakdownItem) {
    const bounds = periodBounds(item.key, granularity);
    setFromDate(bounds.from);
    setToDate(bounds.to);
    setOffset(0);
  }

  async function handleExportCsv() {
    if (exporting) return;
    setExporting(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (method) qs.set("method", method);
      if (fromDate) qs.set("from_date", fromDate);
      if (toDate) qs.set("to_date", toDate);
      if (debouncedQuery) qs.set("q", debouncedQuery);
      const res = await apiFetch(`/admin/revenue/export?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed to export CSV");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `revenue-${fromDate || "all"}-${toDate || "all"}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  const cal = data?.calendar;
  const filtered = data?.filtered;
  const breakdown = data?.breakdown || [];
  const chartRows = useMemo(() => [...breakdown].slice(0, 14).reverse(), [breakdown]);
  const chartMax = useMemo(
    () => Math.max(1, ...chartRows.map((r) => r.total_amount)),
    [chartRows]
  );

  const onlinePct =
    filtered && filtered.total_amount > 0
      ? Math.round((filtered.online_amount / filtered.total_amount) * 100)
      : 0;
  const cashPct = filtered && filtered.total_amount > 0 ? 100 - onlinePct : 0;

  const hasDateFilter = Boolean(fromDate || toDate);
  const totalTx = data?.total_transactions ?? 0;
  const pageStart = totalTx === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(totalTx, offset + (data?.transactions.length ?? 0));

  return (
    <AdminLayout active="revenue">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-950 sm:text-3xl">
            Revenue &amp; Transactions
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Track day-wise, month-wise, and year-wise earnings across Cash and Online (UPI/Card) orders in IST.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={exporting || loading}>
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{exporting ? "Exporting…" : "Export CSV"}</span>
        </Button>
      </div>

      {error && <AlertBanner tone="err" message={error} className="mb-6" />}

      {/* Calendar Snapshot KPI Cards */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: STUDIO_EASE }}
        className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Today (IST)
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {rupees(cal?.today.total_amount ?? 0)}
              </p>
              <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                Cash {rupees(cal?.today.cash_amount ?? 0)} · Online {rupees(cal?.today.online_amount ?? 0)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
                {cal?.today.total_orders ?? 0} orders
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Calendar className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                This Month
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {rupees(cal?.this_month.total_amount ?? 0)}
              </p>
              <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                Cash {rupees(cal?.this_month.cash_amount ?? 0)} · Online {rupees(cal?.this_month.online_amount ?? 0)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
                {cal?.this_month.total_orders ?? 0} orders
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <TrendingUp className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                This Year ({today.slice(0, 4)})
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold text-zinc-950 tabular-nums">
                {rupees(cal?.this_year.total_amount ?? 0)}
              </p>
              <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                Cash {rupees(cal?.this_year.cash_amount ?? 0)} · Online {rupees(cal?.this_year.online_amount ?? 0)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
                {cal?.this_year.total_orders ?? 0} orders
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Banknote className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 border-zinc-800 bg-obsidian-950 text-white">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                All-Time Net Revenue
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
                {rupees(cal?.all_time.total_amount ?? 0)}
              </p>
              <p className="mt-1 text-xs text-zinc-300 tabular-nums">
                Cash {rupees(cal?.all_time.cash_amount ?? 0)} · Online {rupees(cal?.all_time.online_amount ?? 0)}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
                {cal?.all_time.total_orders ?? 0} paid/approved orders
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <IndianRupee className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Date Range Filters + Cash/Online Split Summary */}
      <Card className="mb-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "all" as const, label: "All Time", active: !fromDate && !toDate },
              { id: "today" as const, label: "Today", active: fromDate === today && toDate === today },
              {
                id: "7d" as const,
                label: "Last 7 Days",
                active: fromDate === shiftDate(today, -6) && toDate === today,
              },
              {
                id: "month" as const,
                label: "This Month",
                active: fromDate === `${today.slice(0, 7)}-01` && toDate === today,
              },
              {
                id: "year" as const,
                label: "This Year",
                active: fromDate === `${today.slice(0, 4)}-01-01` && toDate === today,
              },
            ].map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant={p.active ? "secondary" : "outline"}
                onClick={() => applyPreset(p.id)}
              >
                {p.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label htmlFor="rev-from" className="block font-mono text-[10px] font-semibold uppercase text-zinc-500 mb-1">
                From (IST)
              </label>
              <Input
                id="rev-from"
                type="date"
                value={fromDate}
                max={toDate || today}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setOffset(0);
                }}
                className="h-9 w-36 py-1 text-xs"
              />
            </div>
            <div>
              <label htmlFor="rev-to" className="block font-mono text-[10px] font-semibold uppercase text-zinc-500 mb-1">
                To (IST)
              </label>
              <Input
                id="rev-to"
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setOffset(0);
                }}
                className="h-9 w-36 py-1 text-xs"
              />
            </div>
            {hasDateFilter && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => applyPreset("all")}
                className="h-9"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </Button>
            )}
          </div>
        </div>

        {/* Cash vs Online Proportion Strip */}
        <div className="rounded-2xl border border-zinc-200 bg-paper-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <span className="block font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  {hasDateFilter ? "Selected Range Revenue" : "Overall Net Revenue"}
                </span>
                <strong className="font-display text-xl font-bold text-zinc-950 tabular-nums">
                  {rupees(filtered?.total_amount ?? 0)}
                </strong>
                <span className="ml-2 text-xs text-zinc-500 tabular-nums">
                  ({filtered?.total_orders ?? 0} orders · {filtered?.total_pages ?? 0} pages)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block text-xs font-semibold text-zinc-900 tabular-nums">
                    Online: {rupees(filtered?.online_amount ?? 0)} ({onlinePct}%)
                  </span>
                  <span className="block text-[11px] text-zinc-500 tabular-nums">
                    {filtered?.online_orders ?? 0} UPI/Card orders
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-brand-700">
                  <Banknote className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block text-xs font-semibold text-zinc-900 tabular-nums">
                    Cash: {rupees(filtered?.cash_amount ?? 0)} ({cashPct}%)
                  </span>
                  <span className="block text-[11px] text-zinc-500 tabular-nums">
                    {filtered?.cash_orders ?? 0} counter orders
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">
                B&amp;W {rupees(filtered?.bw_amount ?? 0)} · Colour {rupees(filtered?.color_amount ?? 0)}
              </Badge>
              {(filtered?.pending_cash_orders ?? 0) > 0 && (
                <Badge tone="warn">
                  Pending Cash: {rupees(filtered?.pending_cash_amount ?? 0)} ({filtered?.pending_cash_orders})
                </Badge>
              )}
              {(filtered?.refunded_orders ?? 0) > 0 && (
                <Badge tone="bad">
                  Refunded: {rupees(filtered?.refunded_amount ?? 0)} ({filtered?.refunded_orders})
                </Badge>
              )}
            </div>
          </div>

          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-zinc-200 flex">
            {onlinePct > 0 && (
              <div
                style={{ width: `${onlinePct}%` }}
                className="h-full bg-emerald-500 transition-all duration-300"
                title={`Online: ${onlinePct}%`}
              />
            )}
            {cashPct > 0 && (
              <div
                style={{ width: `${cashPct}%` }}
                className="h-full bg-brand-600 transition-all duration-300"
                title={`Cash: ${cashPct}%`}
              />
            )}
          </div>
        </div>
      </Card>

      {/* Period Breakdown (Chart + Table) */}
      <Card className="mb-6 p-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3.5 sm:px-6">
          <div>
            <CardTitle>Period Breakdown</CardTitle>
            <p className="text-xs text-zinc-500">
              Click any {granularity} row or bar to filter transactions below.
            </p>
          </div>
          <div className="flex gap-1 rounded-xl bg-paper-100 p-1" role="tablist" aria-label="Revenue granularity">
            {[
              { key: "day" as const, label: "Day-wise" },
              { key: "month" as const, label: "Month-wise" },
              { key: "year" as const, label: "Year-wise" },
            ].map((g) => {
              const active = granularity === g.key;
              return (
                <button
                  key={g.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setGranularity(g.key);
                    setOffset(0);
                  }}
                  className={cn(
                    "relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    active ? "bg-zinc-950 text-white" : "text-zinc-700 hover:text-zinc-950"
                  )}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Stacked Bar Chart */}
        {chartRows.length > 0 && (
          <div className="border-b border-zinc-100 bg-paper-50/70 px-4 py-5 sm:px-6">
            <div className="mb-3 flex items-center justify-between text-xs text-zinc-500">
              <span>Latest {chartRows.length} {granularity === "day" ? "days" : granularity === "month" ? "months" : "years"}</span>
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" aria-hidden="true" />
                  Online
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-brand-600" aria-hidden="true" />
                  Cash
                </span>
              </div>
            </div>
            <div className="grid grid-flow-col auto-cols-fr items-end gap-2 h-40 pt-4">
              {chartRows.map((item) => {
                const totalH = Math.max(4, Math.round((item.total_amount / chartMax) * 100));
                const onlineShare = item.total_amount > 0 ? Math.round((item.online_amount / item.total_amount) * 100) : 0;
                const cashShare = 100 - onlineShare;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelectPeriod(item)}
                    title={`${item.label}\nTotal: ${rupees(item.total_amount)} (${item.total_orders} orders)\nOnline: ${rupees(item.online_amount)} · Cash: ${rupees(item.cash_amount)}`}
                    className="group flex h-full flex-col items-center justify-end gap-1.5 focus:outline-none"
                  >
                    <span className="font-mono text-[10px] font-semibold text-zinc-500 opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                      {rupees(item.total_amount)}
                    </span>
                    <div
                      style={{ height: `${totalH}%` }}
                      className="w-full max-w-[38px] overflow-hidden rounded-t-lg bg-zinc-200 flex flex-col justify-end transition-transform group-hover:scale-x-105"
                    >
                      {cashShare > 0 && (
                        <div style={{ height: `${cashShare}%` }} className="w-full bg-brand-600" />
                      )}
                      {onlineShare > 0 && (
                        <div style={{ height: `${onlineShare}%` }} className="w-full bg-emerald-500" />
                      )}
                    </div>
                    <span className="w-full truncate text-center font-mono text-[10px] text-zinc-500 group-hover:text-zinc-950">
                      {granularity === "day" ? item.key.slice(5) : item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Period Table */}
        {loading ? (
          <div className="p-8 text-center text-sm text-zinc-500">Loading revenue breakdown…</div>
        ) : breakdown.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            No cash or online revenue recorded in this period yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 border-b border-zinc-200 bg-paper-50 font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-3 sm:px-6">{granularity === "day" ? "Date" : granularity === "month" ? "Month" : "Year"}</th>
                  <th className="px-4 py-3">Orders</th>
                  <th className="px-4 py-3">Cash</th>
                  <th className="px-4 py-3">Online</th>
                  <th className="px-4 py-3">Net Revenue</th>
                  <th className="px-4 py-3 sm:pr-6">Refunded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {breakdown.map((row) => (
                  <tr
                    key={row.key}
                    onClick={() => handleSelectPeriod(row)}
                    className="cursor-pointer hover:bg-brand-50/40 transition-colors"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-zinc-950 sm:px-6">
                      {row.label}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-zinc-700 tabular-nums">
                      {row.total_orders} ({row.cash_orders} cash / {row.online_orders} online)
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-brand-700 tabular-nums">
                      {rupees(row.cash_amount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                      {rupees(row.online_amount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-zinc-950 tabular-nums">
                      {rupees(row.total_amount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-zinc-500 sm:pr-6 tabular-nums">
                      {row.refunded_orders > 0 ? `${rupees(row.refunded_amount)} (${row.refunded_orders})` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* All Transactions Ledger */}
      <Card className="p-0 overflow-hidden">
        <CardHeader className="mb-0 flex flex-col gap-3 border-b border-zinc-200 px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <div>
              <CardTitle>Transaction Details</CardTitle>
              <p className="text-xs text-zinc-500">
                Complete audit log of print job payments, gateway IDs, and counter cash approvals.
              </p>
            </div>
            {hasDateFilter && (
              <button
                type="button"
                onClick={() => applyPreset("all")}
                className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-blue-100"
              >
                <span>
                  {fromDate || "Start"} → {toDate || "Now"}
                </span>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between w-full">
            <div className="flex flex-wrap gap-1 rounded-xl bg-paper-100 p-1" role="tablist" aria-label="Payment method filter">
              {[
                { key: "all" as const, label: "All Revenue" },
                { key: "online" as const, label: "Online" },
                { key: "cash" as const, label: "Cash" },
                { key: "refunded" as const, label: "Refunded" },
                { key: "pending_cash" as const, label: "Pending Cash" },
              ].map((t) => {
                const active = method === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setMethod(t.key);
                      setOffset(0);
                    }}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                      active ? "bg-zinc-950 text-white" : "text-zinc-700 hover:text-zinc-950"
                    )}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
              <Input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search file, payment or order ID…"
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>
        </CardHeader>

        {loading ? (
          <div className="p-8 text-center text-sm text-zinc-500">Loading transactions…</div>
        ) : (data?.transactions.length ?? 0) === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-paper-100 text-zinc-400">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <strong className="mt-3 text-sm font-bold text-zinc-900">No matching transactions</strong>
            <p className="mt-1 text-xs text-zinc-500">
              Try clearing the date range, payment method filter, or search query.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-paper-50 font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-4 py-3 sm:px-6">Date &amp; Time</th>
                    <th className="px-4 py-3">Document / Job</th>
                    <th className="px-4 py-3">Payment Method</th>
                    <th className="px-4 py-3">Gateway / Ref ID</th>
                    <th className="px-4 py-3">Order Status</th>
                    <th className="px-4 py-3 text-right sm:pr-6">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {data?.transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-paper-50 transition-colors">
                      <td className="whitespace-nowrap px-4 py-3.5 sm:px-6">
                        <div className="font-medium text-zinc-950 tabular-nums">{formatDateIN(tx.created_at)}</div>
                        <div className="font-mono text-xs text-zinc-500 tabular-nums">{formatTimeIN(tx.created_at)}</div>
                      </td>
                      <td className="px-4 py-3.5 max-w-[220px]">
                        <div className="truncate font-medium text-zinc-900" title={tx.file_name || tx.id}>
                          {tx.file_name || `Order ${tx.id.slice(0, 8)}`}
                        </div>
                        <div className="text-xs text-zinc-500 tabular-nums">
                          {tx.pages}p × {tx.copies} {tx.copies === 1 ? "copy" : "copies"} ·{" "}
                          {tx.mode === "color" ? "Colour" : "B&W"}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <MethodBadge method={tx.method} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="text-xs font-semibold text-zinc-800">
                          {providerLabel(tx.provider, tx.method)}
                        </div>
                        <code className="font-mono text-[11px] text-zinc-500">
                          {tx.payment_id || `ord_${tx.id.slice(0, 8)}`}
                        </code>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <StatusBadge status={tx.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-bold tabular-nums sm:pr-6">
                        <span className={tx.method === "refunded" ? "text-rose-600 line-through" : "text-zinc-950"}>
                          {rupees(tx.amount)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 px-4 py-3 sm:px-6">
              <span className="font-mono text-xs text-zinc-500 tabular-nums">
                Showing {pageStart}–{pageEnd} of {totalTx}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={offset === 0}
                  onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={offset + PAGE_SIZE >= totalTx}
                  onClick={() => setOffset((o) => o + PAGE_SIZE)}
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </AdminLayout>
  );
}
