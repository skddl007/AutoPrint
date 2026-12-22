import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  CheckCircle2,
  Clock,
  FileText,
  IndianRupee,
  Printer,
  QrCode,
  Sparkles,
} from "lucide-react";
import { API, apiFetch, apiUrl, type AdminOrder, type SetupStatus } from "@/lib/api";
import { cn, formatTimeIN, rupees } from "@/lib/utils";
import { AdminLayout } from "@/components/layouts/AdminLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";

type FilterKey = "all" | "action" | "active" | "done";

function matchesFilter(o: AdminOrder, f: FilterKey) {
  if (f === "action") return o.status === "NEEDS_APPROVAL" || o.status === "NEEDS_REVIEW";
  if (f === "active") return o.status === "QUEUED" || o.status === "PRINTING" || o.status === "PENDING_PAYMENT";
  if (f === "done") return o.status === "SENT_TO_PRINTER" || o.status === "COLLECTED";
  return true;
}

function getOrderActions(o: AdminOrder) {
  const list: { act: string; label: string; tone: "primary" | "outline" | "dangerOutline" }[] = [];
  const f = o.has_file;
  const s = o.status;

  if (s === "NEEDS_APPROVAL") {
    if (f) list.push({ act: "approve", label: o.paid ? "Approve" : "Cash received, print", tone: "primary" });
    list.push(o.paid ? { act: "refund", label: "Refund", tone: "dangerOutline" } : { act: "cancel", label: "Cancel", tone: "dangerOutline" });
  }
  if (s === "NEEDS_REVIEW") {
    if (f) list.push({ act: "reprint", label: "Reprint", tone: "primary" });
    list.push({ act: "ready", label: "It printed fine", tone: "outline" });
    list.push(o.paid ? { act: "refund", label: "Refund", tone: "dangerOutline" } : { act: "cancel", label: "Cancel", tone: "dangerOutline" });
  }
  if (s === "SENT_TO_PRINTER") {
    list.push({ act: "collected", label: "Collected", tone: "primary" });
    if (f) list.push({ act: "reprint", label: "Reprint", tone: "outline" });
    if (o.paid) list.push({ act: "refund", label: "Refund", tone: "dangerOutline" });
  }
  if (s === "COLLECTED" && f) {
    list.push({ act: "reprint", label: "Reprint", tone: "outline" });
  }
  if (s === "QUEUED" && o.paid) {
    list.push({ act: "refund", label: "Refund", tone: "dangerOutline" });
  }
  if (f && ["NEEDS_REVIEW", "SENT_TO_PRINTER", "COLLECTED", "QUEUED"].includes(s)) {
    list.push({ act: "browser", label: "Browser print", tone: "outline" });
  }
  return list;
}

export function OwnerOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [statusInfo, setStatusInfo] = useState<SetupStatus | null>(null);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [updatedAt, setUpdatedAt] = useState<string>("Updating…");
  const [actionError, setActionError] = useState("");
  const [loading, setLoading] = useState(true);

  const [pendingConfirm, setPendingConfirm] = useState<{
    id: string;
    act: "refund" | "reprint";
    title: string;
    description: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const refreshOrders = useCallback(async () => {
    try {
      const rows = await API.orders();
      setOrders(rows);
      setUpdatedAt(
        `Updated ${new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })}`
      );
    } catch {
      // handled by http() 401 redirect or next tick
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const s = await API.me();
      setStatusInfo(s);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshOrders();
    refreshStatus();
    const t1 = window.setInterval(refreshOrders, 3000);
    const t2 = window.setInterval(refreshStatus, 15000);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
    };
  }, [refreshOrders, refreshStatus]);

  async function browserPrint(id: string) {
    const r = await apiFetch(`/admin/orders/${id}/file`);
    if (!r.ok) {
      const err = await r.json().catch(() => null);
      throw new Error(err?.detail || "Could not load file");
    }
    const url = URL.createObjectURL(await r.blob());
    const frame = document.createElement("iframe");
    Object.assign(frame.style, { position: "fixed", width: "0", height: "0", border: "0" });
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    };
    frame.src = url;
    document.body.appendChild(frame);
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 300000);
  }

  async function executeAction(id: string, act: string) {
    setActionError("");
    setBusyAction(true);
    try {
      if (act === "browser") await browserPrint(id);
      else await API.orderAction(id, act);
      await refreshOrders();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyAction(false);
      setPendingConfirm(null);
    }
  }

  function handleActionClick(id: string, act: string) {
    if (act === "refund") {
      setPendingConfirm({
        id,
        act: "refund",
        title: "Refund this order?",
        description: "This will initiate a full refund to the customer's original payment method.",
      });
      return;
    }
    if (act === "reprint") {
      setPendingConfirm({
        id,
        act: "reprint",
        title: "Reprint entire job?",
        description: "Check the printer first: this prints the whole job again from the beginning.",
      });
      return;
    }
    executeAction(id, act);
  }

  const counts = useMemo(() => {
    const action = orders.filter((o) => matchesFilter(o, "action")).length;
    const active = orders.filter((o) => matchesFilter(o, "active")).length;
    const done = orders.filter((o) => matchesFilter(o, "done")).length;
    const queue = orders.filter((o) => o.status === "QUEUED" || o.status === "PRINTING").length;
    const paidVol = orders
      .filter((o) => o.paid && o.status !== "REFUNDED" && o.status !== "CANCELLED")
      .reduce((sum, o) => sum + (o.amount || 0), 0);
    return { all: orders.length, action, active, done, queue, paidVol };
  }, [orders]);

  const visible = useMemo(() => orders.filter((o) => matchesFilter(o, filter)), [orders, filter]);

  return (
    <AdminLayout active="orders">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-950 sm:text-3xl">Print orders</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Monitor incoming customer jobs, approve cash/large prints, and reprint if needed.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-mono text-xs font-semibold text-emerald-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
            Live queue · 3s
          </span>
          <Link to="/admin/qr.html" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View shop QR</span>
          </Link>
        </div>
      </div>

      {/* Actionable Status Banners */}
      <div className="mb-6 space-y-3">
        {statusInfo && !statusInfo.can_accept_prints && (
          <AlertBanner
            tone="err"
            title="Free trial ended — Subscription required"
            message={`All ${statusInfo.free_prints_limit || 10} free prints used. Customers cannot send PDFs or print until you subscribe (from ₹99/month).`}
            action={
              <Link to="/admin/subscription.html" className={buttonVariants({ variant: "primary", size: "sm" })}>
                Subscribe now
              </Link>
            }
          />
        )}

        {statusInfo && statusInfo.can_accept_prints && !statusInfo.subscription_active && (
          <AlertBanner
            tone="warn"
            title={`Free Trial: ${statusInfo.free_prints_remaining ?? 0} of ${statusInfo.free_prints_limit || 10} free prints remaining`}
            message="Choose a plan (₹99/mo, ₹549/6 mo, ₹999/yr) anytime to keep printing uninterrupted."
            action={
              <Link to="/admin/subscription.html" className={buttonVariants({ variant: "outline", size: "sm" })}>
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>View plans</span>
              </Link>
            }
          />
        )}

        {statusInfo && !statusInfo.agent_online && (
          <AlertBanner
            tone="err"
            title="Windows print agent is offline"
            message="Paid jobs will wait in queue until your shop PC is online."
            action={
              <Link to="/admin/agent.html" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Pair agent
              </Link>
            }
          />
        )}

        {statusInfo && (!statusInfo.rates_set || !statusInfo.payments) && (
          <AlertBanner
            tone="info"
            title={!statusInfo.rates_set ? "Print pricing not configured" : "Online payments not connected"}
            message={
              !statusInfo.rates_set
                ? "Set your B&W and colour per-page rates to finish shop setup."
                : "Connect Cashfree or Razorpay so customers can pay online via UPI & cards."
            }
            action={
              <Link
                to={!statusInfo.rates_set ? "/admin/pricing.html" : "/admin/payments.html"}
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                {!statusInfo.rates_set ? "Set pricing" : "Setup payments"}
              </Link>
            }
          />
        )}

        {actionError && <AlertBanner tone="err" message={actionError} />}
      </div>

      {/* KPI Cards */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: STUDIO_EASE }}
        className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Needs action</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-zinc-950 tabular-nums">{counts.action}</p>
              <p className="mt-0.5 text-xs text-zinc-500">Approval or review</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">In queue</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-zinc-950 tabular-nums">{counts.queue}</p>
              <p className="mt-0.5 text-xs text-zinc-500">Queued or printing</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Printer className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">Completed</p>
              <p className="mt-1.5 font-display text-2xl font-bold text-zinc-950 tabular-nums">{counts.done}</p>
              <p className="mt-0.5 text-xs text-zinc-500">Printed &amp; collected</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>

        <Card className="p-4 sm:p-5 border-zinc-800 bg-obsidian-950 text-white">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Paid volume (Online)
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
                {rupees(counts.paidVol)}
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">
                {counts.all} {counts.all === 1 ? "order" : "orders"} listed
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <IndianRupee className="h-5 w-5" aria-hidden="true" />
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Orders Table Card */}
      <Card className="p-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-paper-100 p-1" role="tablist" aria-label="Filter orders">
            {[
              { key: "all" as const, label: "All", count: counts.all },
              { key: "action" as const, label: "Needs Action", count: counts.action },
              { key: "active" as const, label: "In Progress", count: counts.active },
              { key: "done" as const, label: "Completed", count: counts.done },
            ].map((tab) => {
              const active = filter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.key)}
                  className={cn(
                    "relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                    active ? "text-white" : "text-zinc-700 hover:text-zinc-950"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="orders-filter-pill"
                      transition={{ type: "spring", stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-zinc-950"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                  <span
                    className={cn(
                      "relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums",
                      active ? "bg-white/20 text-white" : "bg-white text-zinc-600"
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="font-mono text-xs text-zinc-500">{updatedAt}</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-zinc-500">Loading print queue…</div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-paper-100 text-zinc-400">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </div>
            <strong className="mt-3 text-sm font-bold text-zinc-900">
              {orders.length === 0 ? "No orders yet" : "No orders in this filter"}
            </strong>
            <p className="mt-1 text-xs text-zinc-500">
              {orders.length === 0
                ? "Share or scan your shop QR code to receive your first print job."
                : "Switch tabs above to view other orders."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 bg-paper-50 font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-3 sm:px-6">Time</th>
                  <th className="px-4 py-3">File Name</th>
                  <th className="px-4 py-3">Print Job</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 sm:pr-6">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visible.map((o) => {
                  const actions = getOrderActions(o);
                  const fileLabel = o.file_name || (o.has_file ? "View PDF" : "");
                  return (
                    <tr key={o.id} className="hover:bg-paper-50 transition-colors">
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-medium text-zinc-700 sm:px-6 tabular-nums">
                        {formatTimeIN(o.created_at)}
                      </td>
                      <td className="px-4 py-3.5 max-w-[200px]">
                        {o.has_file ? (
                          <a
                            href={apiUrl(`/admin/orders/${encodeURIComponent(o.id)}/file`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={`Open ${fileLabel}`}
                            className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline max-w-full"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{fileLabel}</span>
                          </a>
                        ) : fileLabel ? (
                          <span
                            title={`${fileLabel} (file deleted)`}
                            className="inline-flex items-center gap-1.5 text-zinc-400 line-through max-w-full"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{fileLabel}</span>
                          </span>
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="font-semibold text-zinc-950 tabular-nums">
                          {o.pages}p × {o.copies} {o.copies === 1 ? "copy" : "copies"}
                        </div>
                        <div className="text-xs text-zinc-500">{o.mode === "color" ? "Colour" : "B&W"}</div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-mono font-semibold text-zinc-950 tabular-nums">
                        {rupees(o.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        {o.paid ? <Badge tone="good">Online</Badge> : <Badge tone="neutral">Cash</Badge>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <StatusBadge status={o.status} />
                      </td>
                      <td className="px-4 py-3.5 sm:pr-6">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {actions.map((a) => (
                            <Button
                              key={a.act}
                              size="sm"
                              variant={a.tone}
                              onClick={() => handleActionClick(o.id, a.act)}
                            >
                              {a.label}
                            </Button>
                          ))}
                          {!o.has_file && <span className="text-xs text-zinc-400">file deleted</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        onOpenChange={(open) => !open && setPendingConfirm(null)}
        title={pendingConfirm?.title || ""}
        description={pendingConfirm?.description || ""}
        confirmLabel={pendingConfirm?.act === "refund" ? "Confirm refund" : "Reprint job"}
        variant={pendingConfirm?.act === "refund" ? "danger" : "primary"}
        busy={busyAction}
        onConfirm={() => pendingConfirm && executeAction(pendingConfirm.id, pendingConfirm.act)}
      />
    </AdminLayout>
  );
}
