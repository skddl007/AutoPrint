import { useMemo, useRef, useState, useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  FileText,
  Lock,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react";
import { API, launchGatewayCheckout, type CreateOrderResponse, type PublicShop } from "@/lib/api";
import { SeoHead } from "@/components/SeoHead";
import { cn, rupees } from "@/lib/utils";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { CmykRegistration, STUDIO_EASE } from "@/components/ui/MotionPrimitives";

async function countPdfOrImagePages(f: File): Promise<number> {
  if (f.type.startsWith("image/")) return 1;
  const text = new TextDecoder("latin1").decode(await f.arrayBuffer());
  return (text.match(/\/Type\s*\/Page(?![s\w])/g) || []).length || 0;
}

export function CustomerShopPage() {
  const [params] = useSearchParams();
  const { slug: routeSlug } = useParams<{ slug?: string }>();
  const slug = routeSlug || params.get("slug") || "";

  const [shop, setShop] = useState<PublicShop | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);

  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState(0);
  const [mode, setMode] = useState<"bw" | "color">("bw");
  const [copies, setCopies] = useState(1);
  const [order, setOrder] = useState<CreateOrderResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const [fakePromptAmount, setFakePromptAmount] = useState<number | null>(null);
  const fakeResolveRef = useRef<((ok: boolean) => void) | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!slug) {
      setLoadError("Shop code not found. Scan the shop's QR code again.");
      setLoading(false);
      return;
    }
    setLoading(true);
    API.getShop(slug)
      .then((s) => {
        setShop(s);
        setLoadError("");
      })
      .catch((e: Error) => setLoadError(e.message))
      .finally(() => setLoading(false));
  }, [slug]);

  const rate = useMemo(() => {
    if (!shop) return 0;
    return mode === "color" ? shop.color_rate : shop.bw_rate;
  }, [shop, mode]);

  const totalPaise = pages > 0 && copies >= 1 && copies <= 100 ? pages * copies * rate : 0;
  const canSubmit = Boolean(file && copies >= 1 && copies <= 100 && !busy);

  async function processFile(f: File | undefined) {
    setFile(null);
    setPages(0);
    setOrder(null);
    setError("");
    if (!f) return;
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) {
      setError("Only PDF, JPG or PNG files are supported");
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      setError("File is larger than 20 MB");
      return;
    }
    const n = await countPdfOrImagePages(f);
    setFile(f);
    setPages(n);
  }

  function askFakeConfirm(amountPaise: number): Promise<boolean> {
    return new Promise((resolve) => {
      fakeResolveRef.current = resolve;
      setFakePromptAmount(amountPaise);
    });
  }

  async function submitOrder(method: "online" | "cash") {
    if (!file || !shop) return;
    setBusy(true);
    setError("");
    try {
      let currentOrder = order;
      if (!currentOrder) {
        currentOrder = await API.createOrder(slug, { file, copies, mode });
        setOrder(currentOrder);
        if (currentOrder.pages !== pages) {
          setPages(currentOrder.pages);
          setBusy(false);
          setError(
            `Your file has ${currentOrder.pages} page(s). Total is ${rupees(currentOrder.amount)}. Tap a payment button again to continue.`
          );
          return;
        }
      }

      const checkoutSession = await API.pay(currentOrder.token, method);
      if (checkoutSession.mode !== "cash") {
        if (checkoutSession.mode === "cashfree" && checkoutSession.order_id) {
          try {
            sessionStorage.setItem("cf_track_" + checkoutSession.order_id, currentOrder.token);
          } catch {
            // ignore
          }
        }
        const res = (await launchGatewayCheckout(
          checkoutSession,
          () => API.fakePay(currentOrder!.token),
          askFakeConfirm
        )) as Record<string, unknown> | undefined;

        if (checkoutSession.mode === "cashfree") {
          const vr = await API.verifyPay(currentOrder.token, {
            provider: "cashfree",
            order_id: checkoutSession.order_id,
          });
          if (!vr?.ok) {
            throw new Error(
              "Payment not completed yet. If you were debited, refresh the tracking page in a few seconds."
            );
          }
        } else if (checkoutSession.mode === "razorpay" && res?.razorpay_payment_id) {
          await API.verifyPay(currentOrder.token, { provider: "razorpay", ...res });
        }
      }
      window.location.href = "/track.html#" + currentOrder.token;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not process order");
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 px-4 py-6 sm:py-10">
      <SeoHead
        title={shop ? `${shop.name} — Instant QR Print | ScantoAutoPrint` : "Print Shop — ScantoAutoPrint"}
        description="Upload your PDF or image document, pay via UPI or cash, and auto-print at the shop counter."
        path={slug ? `/s/${slug}` : "/shop"}
        noindex
      />
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link to="/index.html" className="flex items-center gap-2">
            <img src="/images/logo.png" alt="ScantoAutoPrint" className="h-7 w-auto" />
            <span className="sr-only">ScantoAutoPrint</span>
            <CmykRegistration />
          </Link>
          <Badge tone="good" dot>
            Instant Print
          </Badge>
        </div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: STUDIO_EASE }} className="mb-5">
          <h1 className="font-display text-2xl font-bold text-zinc-950 sm:text-3xl">
            {loading ? "Loading shop…" : loadError ? "Shop unavailable" : shop?.name}
          </h1>
          {shop?.address && shop.accepting && <p className="mt-1 text-sm text-zinc-500">{shop.address}</p>}
        </motion.div>

        {loading && (
          <Card className="space-y-4">
            <div className="h-36 animate-pulse rounded-xl bg-paper-100" />
            <div className="h-12 animate-pulse rounded-xl bg-paper-100" />
            <div className="h-12 animate-pulse rounded-xl bg-paper-100" />
          </Card>
        )}

        {!loading && loadError && <AlertBanner tone="err" title="Could not open shop" message={loadError} />}

        {!loading && !loadError && shop && !shop.accepting && (
          <AlertBanner
            tone="warn"
            title="Orders paused"
            message={
              shop.subscription_expired
                ? "This shop's print subscription is currently inactive. PDF uploads and printing are unavailable right now."
                : "This shop is not accepting orders right now."
            }
          />
        )}

        {!loading && !loadError && shop && shop.accepting && (
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: STUDIO_EASE }}>
            <Card className="space-y-5">
              {/* Upload Dropzone */}
              <div>
                <label htmlFor="file" className="block font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-2">
                  01 · Upload document (PDF, JPG or PNG · max 20 MB)
                </label>

                <input
                  ref={fileInputRef}
                  id="file"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => processFile(e.target.files?.[0])}
                  className="sr-only"
                />

                <AnimatePresence mode="wait">
                  {!file ? (
                    <motion.button
                      key="dropzone"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.2 }}
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOver(false);
                        processFile(e.dataTransfer.files?.[0]);
                      }}
                      className={cn(
                        "flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors",
                        dragOver
                          ? "border-brand-600 bg-brand-50/80"
                          : "border-zinc-300 bg-paper-50 hover:border-brand-500 hover:bg-brand-50/40"
                      )}
                    >
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-200 bg-brand-50 text-brand-600">
                        <UploadCloud className="h-6 w-6" aria-hidden="true" />
                      </div>
                      <span className="mt-3 text-sm font-bold text-zinc-950">Tap to choose PDF or photo</span>
                      <span className="mt-1 text-xs text-zinc-500">or drag &amp; drop here · Max 20 MB</span>
                    </motion.button>
                  ) : (
                    <motion.div
                      key="file-pill"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2 }}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-brand-50/60 p-3.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-white text-brand-600">
                          <FileText className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-zinc-950">{file.name}</p>
                          <p className="text-xs text-zinc-600">
                            {pages
                              ? `${pages} page${pages > 1 ? "s" : ""} × ${rupees(rate)} per page`
                              : "Pages will be counted after upload."}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Remove file"
                        onClick={() => {
                          setFile(null);
                          setPages(0);
                          setOrder(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-white hover:text-zinc-900"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Mode + Copies */}
              <div className="space-y-4">
                <div>
                  <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-500 mb-2">
                    02 · Print type
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { id: "bw" as const, title: "Black & white", rateVal: shop.bw_rate },
                      { id: "color" as const, title: "Colour", rateVal: shop.color_rate },
                    ].map((opt) => {
                      const active = mode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setMode(opt.id);
                            setOrder(null);
                          }}
                          className={cn(
                            "relative flex flex-col items-start rounded-2xl border p-3.5 text-left transition-colors",
                            active
                              ? "border-zinc-950 bg-paper-50"
                              : "border-zinc-200 bg-white hover:border-zinc-300"
                          )}
                        >
                          {active && (
                            <motion.span
                              layoutId="shop-print-mode"
                              transition={{ type: "spring", stiffness: 420, damping: 32 }}
                              className="absolute inset-0 rounded-2xl ring-2 ring-brand-600/20 pointer-events-none"
                            />
                          )}
                          <div className="flex w-full items-center justify-between">
                            <span className="text-sm font-bold text-zinc-950">{opt.title}</span>
                            {active && <CheckCircle2 className="h-4 w-4 text-brand-600" aria-hidden="true" />}
                          </div>
                          <span className="mt-1 font-mono text-xs font-semibold text-zinc-600 tabular-nums">
                            {rupees(opt.rateVal)} / page
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-paper-50 px-4 py-3">
                  <div>
                    <label htmlFor="copies" className="block text-sm font-bold text-zinc-950">
                      Copies
                    </label>
                    <span className="text-xs text-zinc-500">1 to 100 copies</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease copies"
                      onClick={() => {
                        setCopies((c) => Math.max(1, c - 1));
                        setOrder(null);
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 active:scale-95 transition-transform"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      id="copies"
                      type="number"
                      min={1}
                      max={100}
                      value={copies}
                      onChange={(e) => {
                        setCopies(Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 1)));
                        setOrder(null);
                      }}
                      className="w-14 rounded-xl border border-zinc-200 bg-white py-1.5 text-center font-mono text-sm font-bold text-zinc-950 tabular-nums"
                    />
                    <button
                      type="button"
                      aria-label="Increase copies"
                      onClick={() => {
                        setCopies((c) => Math.min(100, c + 1));
                        setOrder(null);
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 active:scale-95 transition-transform"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Perforated Receipt Total Box */}
              <div className="receipt-divider pt-4">
                <div className="flex items-center justify-between rounded-2xl border border-zinc-800 bg-obsidian-950 px-5 py-4 text-white">
                  <div>
                    <span className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Total payable
                    </span>
                    <span className="text-xs text-zinc-300">
                      {pages ? `${pages}p × ${copies} ${copies === 1 ? "copy" : "copies"}` : "Select a file to calculate"}
                    </span>
                  </div>
                  <motion.b
                    key={totalPaise}
                    initial={{ scale: 0.94, opacity: 0.7 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.18 }}
                    className="font-display text-2xl font-bold tabular-nums"
                  >
                    {pages ? rupees(totalPaise) : "—"}
                  </motion.b>
                </div>
              </div>

              {/* Payment Buttons */}
              <div className="space-y-2.5">
                <Button
                  fullWidth
                  size="lg"
                  disabled={!canSubmit || !shop.online_payment}
                  onClick={() => submitOrder("online")}
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  <span>{busy ? "Processing…" : "Pay online & print"}</span>
                </Button>

                <Button
                  fullWidth
                  size="lg"
                  variant="outline"
                  disabled={!canSubmit}
                  onClick={() => submitOrder("cash")}
                >
                  <Banknote className="h-4 w-4" aria-hidden="true" />
                  <span>Pay cash at counter</span>
                </Button>
              </div>

              {!shop.online_payment && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>Online payment is unavailable right now. You can pay cash at the counter.</span>
                </div>
              )}

              {error && <AlertBanner tone="err" message={error} />}
            </Card>
          </motion.div>
        )}

        <div className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-zinc-500">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Protected by ScantoAutoPrint · Files auto-delete 30 minutes after printing.</span>
        </div>

        <div className="mt-2 flex items-center justify-center gap-4 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" /> No login needed</span>
          <span className="inline-flex items-center gap-1"><Printer className="h-3.5 w-3.5" /> Auto counter print</span>
        </div>
      </div>

      <ConfirmDialog
        open={fakePromptAmount !== null}
        onOpenChange={(open) => {
          if (!open && fakeResolveRef.current) {
            fakeResolveRef.current(false);
            fakeResolveRef.current = null;
            setFakePromptAmount(null);
          }
        }}
        title="Test Mode Payment"
        description={`Simulate a successful payment of ${rupees(fakePromptAmount || 0)}?`}
        confirmLabel={`Simulate ${rupees(fakePromptAmount || 0)}`}
        onConfirm={() => {
          const r = fakeResolveRef.current;
          fakeResolveRef.current = null;
          setFakePromptAmount(null);
          r?.(true);
        }}
      />
    </div>
  );
}
