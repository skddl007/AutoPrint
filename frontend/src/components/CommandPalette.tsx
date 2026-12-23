import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  BarChart3,
  ClipboardList,
  CreditCard,
  Download,
  IndianRupee,
  Printer,
  QrCode,
  Search,
  Sparkles,
} from "lucide-react";
import { apiUrl } from "@/lib/api";
import { cn } from "@/lib/utils";

const COMMANDS = [
  { label: "Orders Queue", hint: "Approve, reprint, or refund", href: "/admin/orders.html", icon: ClipboardList },
  { label: "Revenue & Transactions", hint: "Cash, online, day/month/year reports", href: "/admin/revenue.html", icon: BarChart3 },
  { label: "Print Pricing", hint: "B&W, Colour & page threshold", href: "/admin/pricing.html", icon: IndianRupee },
  { label: "Shop QR Poster", hint: "Download PNG or print standee", href: "/admin/qr.html", icon: QrCode },
  { label: "Payments Setup", hint: "Cashfree & Razorpay gateways", href: "/admin/payments.html", icon: CreditCard },
  { label: "Subscription Plans", hint: "10 free prints & INR plans", href: "/admin/subscription.html", icon: Sparkles },
  { label: "Windows Print Agent", hint: "8-digit pairing code & printers", href: "/admin/agent.html", icon: Printer },
  { label: "Download Windows Agent", hint: "agent.zip installer", href: "/download/agent.zip", icon: Download, external: true },
];

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMANDS;
    return COMMANDS.filter((c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q));
  }, [query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  function runCommand(item: (typeof COMMANDS)[number]) {
    onOpenChange(false);
    setQuery("");
    if (item.external) {
      window.location.href = apiUrl(item.href);
    } else {
      navigate(item.href);
    }
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-xs" />
        <DialogPrimitive.Content
          aria-label="Quick command palette"
          className="fixed left-1/2 top-[18%] z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-elevated focus:outline-none"
        >
          <div className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3">
            <Search className="h-4 w-4 text-zinc-400" aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveIndex((i) => Math.max(0, i - 1));
                } else if (e.key === "Enter" && filtered[activeIndex]) {
                  e.preventDefault();
                  runCommand(filtered[activeIndex]);
                }
              }}
              placeholder="Jump to Orders, Pricing, QR, Payments, Plans, Agent…"
              className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
            />
            <kbd className="rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-500">
              ESC
            </kbd>
          </div>

          <div className="max-h-72 overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-zinc-500">No matching dashboard sections.</p>
            ) : (
              filtered.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === activeIndex;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => runCommand(item)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors",
                      active ? "bg-brand-50 text-brand-700" : "text-zinc-700 hover:bg-zinc-50"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <div>
                        <span className="block text-sm font-semibold">{item.label}</span>
                        <span className="block text-xs text-zinc-500">{item.hint}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
