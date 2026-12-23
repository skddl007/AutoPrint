import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import {
  BarChart3,
  ClipboardList,
  CreditCard,
  Download,
  IndianRupee,
  LogOut,
  Menu,
  Printer,
  QrCode,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { API, apiUrl } from "@/lib/api";
import { cn } from "@/lib/utils";
import { CommandPalette } from "@/components/CommandPalette";
import { SeoHead } from "@/components/SeoHead";
import { CmykRegistration } from "@/components/ui/MotionPrimitives";

const adminNavItems = [
  { key: "orders", label: "Orders", href: "/admin/orders.html", icon: ClipboardList },
  { key: "revenue", label: "Revenue", href: "/admin/revenue.html", icon: BarChart3 },
  { key: "pricing", label: "Pricing", href: "/admin/pricing.html", icon: IndianRupee },
  { key: "qr", label: "Shop QR", href: "/admin/qr.html", icon: QrCode },
  { key: "payments", label: "Payments", href: "/admin/payments.html", icon: CreditCard },
  { key: "subscription", label: "Plans", href: "/admin/subscription.html", icon: Sparkles },
  { key: "agent", label: "Print Agent", href: "/admin/agent.html", icon: Printer },
] as const;

export function AdminLayout({
  active,
  children,
}: {
  active: (typeof adminNavItems)[number]["key"];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  async function handleLogout() {
    try {
      await API.logout();
    } catch {
      // ignore
    }
    navigate("/admin/login.html");
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      <SeoHead
        title="Owner Dashboard — ScantoAutoPrint"
        description="Manage print orders, INR pricing, shop QR, UPI payments, and Windows Print Agent."
        path={pathname}
        noindex
      />
      {/* Desktop Left Studio Sidebar */}
      <aside className="noprint hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between border-r border-zinc-200/80 bg-white px-4 py-5">
        <div className="space-y-6">
          <div className="flex items-center justify-between px-2">
            <Link to="/admin/orders.html" className="flex items-center gap-2">
              <img src="/images/logo.png" alt="ScantoAutoPrint" className="h-7 w-auto" />
              <span className="sr-only">ScantoAutoPrint</span>
            </Link>
            <span className="rounded-md border border-blue-200 bg-brand-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-brand-700">
              Owner
            </span>
          </div>

          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="flex w-full items-center justify-between rounded-xl border border-zinc-200 bg-paper-50 px-3 py-2 text-xs text-zinc-500 hover:border-zinc-300 hover:text-zinc-800 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Quick jump…</span>
            </span>
            <kbd className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
              ⌘K
            </kbd>
          </button>

          <nav className="space-y-1" aria-label="Owner dashboard">
            {adminNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.key === active || pathname === item.href;
              return (
                <Link
                  key={item.key}
                  to={item.href}
                  className={cn(
                    "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive ? "text-zinc-950 font-semibold" : "text-zinc-600 hover:bg-paper-100 hover:text-zinc-950"
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="admin-sidebar-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-brand-50 border border-blue-200/80 -z-0"
                    />
                  )}
                  <Icon className={cn("relative z-10 h-4 w-4", isActive && "text-brand-600")} aria-hidden="true" />
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-zinc-100 pt-4">
          <a
            href={apiUrl("/download/agent.zip")}
            download="agent.zip"
            className="flex w-full items-center gap-2.5 rounded-xl border border-zinc-200 bg-paper-50 px-3 py-2.5 text-xs font-semibold text-zinc-800 hover:bg-paper-100 transition-colors"
          >
            <Download className="h-4 w-4 text-brand-600" aria-hidden="true" />
            <span>Download Windows Agent</span>
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Log out</span>
          </button>
          <div className="flex items-center justify-between px-2 pt-2">
            <span className="font-mono text-[10px] text-zinc-400">COUNTER CONSOLE</span>
            <CmykRegistration />
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="noprint sticky top-0 z-40 flex h-14 items-center justify-between border-b border-zinc-200/80 bg-white/90 px-4 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-2.5">
            <Link to="/admin/orders.html" className="flex items-center gap-2">
              <img src="/images/logo.png" alt="ScantoAutoPrint" className="h-7 w-auto" />
            </Link>
            <span className="rounded-md border border-blue-200 bg-brand-50 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-brand-700">
              Owner
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Quick search"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 text-zinc-700"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-label="Toggle dashboard navigation"
              aria-expanded={open}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 text-zinc-700"
            >
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {open && (
          <div className="noprint border-b border-zinc-200 bg-white px-4 py-3 lg:hidden">
            <nav className="grid grid-cols-2 gap-1.5" aria-label="Owner mobile menu">
              {adminNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = item.key === active;
                return (
                  <Link
                    key={item.key}
                    to={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium",
                      isActive ? "bg-brand-50 text-brand-700 font-semibold" : "text-zinc-700 hover:bg-paper-100"
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 flex items-center gap-2 border-t border-zinc-100 pt-3">
              <a
                href={apiUrl("/download/agent.zip")}
                download="agent.zip"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Agent</span>
              </a>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log out</span>
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>

      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
    </div>
  );
}
