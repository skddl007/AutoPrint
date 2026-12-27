import { useMemo, useRef, useState, useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  Banknote,
  Camera,
  CheckCircle2,
  CreditCard,
  Crop,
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
import { ImageCropModal, type ImageCropResult } from "@/components/ImageCropModal";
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
  const [rawImageFile, setRawImageFile] = useState<File | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [cropPreviewUrl, setCropPreviewUrl] = useState("");
  const [cropSummary, setCropSummary] = useState("");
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
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (cropPreviewUrl) URL.revokeObjectURL(cropPreviewUrl);
    };
  }, [cropPreviewUrl]);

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
        try {
          sessionStorage.setItem("last_shop_slug", slug);
        } catch {
          // ignore
        }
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

  function clearSelectedFile() {
    setFile(null);
    setRawImageFile(null);
    setCropSummary("");
    setCropPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return "";
    });
    setPages(0);
    setOrder(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  async function processFile(f: File | undefined) {
    setError("");
    if (!f) return;
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) {
      clearSelectedFile();
      setError("Only PDF, JPG or PNG files are supported");
      return;
    }
    if (f.size > 20 * 1024 * 1024) {
      clearSelectedFile();
      setError("File is larger than 20 MB");
      return;
    }
    if (/\.(jpe?g|png)$/i.test(f.name)) {
      setOrder(null);
      setRawImageFile(f);
      setCropModalOpen(true);
      return;
    }
    clearSelectedFile();
    const n = await countPdfOrImagePages(f);
    setFile(f);
    setPages(n);
  }

  function handleCropApply(result: ImageCropResult) {
    setCropPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return result.previewUrl;
    });
    setFile(result.file);
    setPages(1);
    setOrder(null);
    setCropSummary(result.summaryLabel);
    setCropModalOpen(false);
  }

  function handleUseOriginalImage(orig: File) {
    const preview = URL.createObjectURL(orig);
    setCropPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return preview;
    });
    setFile(orig);
    setPages(1);
    setOrder(null);
    setCropSummary("Original full image");
    setCropModalOpen(false);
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
    <div
      className={cn(
        "min-h-[100dvh] bg-slate-50 text-slate-900 px-3.5 pt-4 sm:px-4 sm:py-10",
        shop?.accepting && file ? "pb-40 sm:pb-10" : "pb-8 sm:pb-10"
      )}
    >
      <SeoHead
        title={shop ? `${shop.name} — Instant QR Print | ScantoAutoPrint` : "Print Shop — ScantoAutoPrint"}
        description="Upload your PDF or image document, pay via UPI or cash, and auto-print at the shop counter."
        path={slug ? `/s/${slug}` : "/shop"}
        noindex
      />
      <div className="mx-auto max-w-lg">
        <div className="mb-4 sm:mb-6 flex items-center justify-between gap-3">
          <Link to="/index.html" className="flex items-center gap-2">
            <img src="/images/logo.png" alt="ScantoAutoPrint" className="h-6 sm:h-7 w-auto" />
            <span className="sr-only">ScantoAutoPrint</span>
            <CmykRegistration />
          </Link>
          <Badge tone="good" dot>
            Instant Print
          </Badge>
        </div>

        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: STUDIO_EASE }} className="mb-4 sm:mb-5">
          <h1 className="font-display text-xl font-bold text-zinc-950 sm:text-3xl">
            {loading ? "Loading shop…" : loadError ? "Shop unavailable" : shop?.name}
          </h1>
          {shop?.address && shop.accepting && <p className="mt-1 text-xs sm:text-sm text-zinc-500">{shop.address}</p>}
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
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => processFile(e.target.files?.[0])}
                  className="sr-only"
                />

                <AnimatePresence mode="wait">
                  {!file ? (
                    <motion.div
                      key="dropzone"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-2.5"
                    >
                      <button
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
                          "flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 sm:py-8 text-center transition-colors touch-manipulation",
                          dragOver
                            ? "border-brand-600 bg-brand-50/80"
                            : "border-zinc-300 bg-paper-50 hover:border-brand-500 hover:bg-brand-50/40"
                        )}
                      >
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-200 bg-brand-50 text-brand-600">
                          <UploadCloud className="h-6 w-6" aria-hidden="true" />
                        </div>
                        <span className="mt-3 text-sm font-bold text-zinc-950">Tap to choose PDF or photo</span>
                        <span className="mt-1 text-xs text-zinc-500">
                          <span className="hidden sm:inline">or drag &amp; drop here · </span>
                          PDF, JPG or PNG · Max 20 MB
                        </span>
                      </button>

                      <div className="grid grid-cols-2 gap-2.5 sm:hidden">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-xs font-bold text-zinc-800 shadow-xs active:scale-[0.98] touch-manipulation"
                        >
                          <FileText className="h-4 w-4 text-brand-600" aria-hidden="true" />
                          <span>Choose PDF / File</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => cameraInputRef.current?.click()}
                          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 text-xs font-bold text-indigo-700 shadow-xs active:scale-[0.98] touch-manipulation"
                        >
                          <Camera className="h-4 w-4" aria-hidden="true" />
                          <span>Scan with Camera</span>
                        </button>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="file-pill"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2 }}
                      className="rounded-2xl border border-blue-200 bg-brand-50/60 p-3.5 space-y-2.5 sm:space-y-0 sm:flex sm:items-center sm:justify-between sm:gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {cropPreviewUrl ? (
                          <img
                            src={cropPreviewUrl}
                            alt="Prepared print preview"
                            className="h-12 w-10 shrink-0 rounded-lg border border-blue-200 bg-white object-contain"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-white text-brand-600">
                            <FileText className="h-5 w-5" aria-hidden="true" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-zinc-950">{file.name}</p>
                          <p className="text-xs text-zinc-600">
                            {pages
                              ? `${pages} page${pages > 1 ? "s" : ""} × ${rupees(rate)} per page`
                              : "Pages will be counted after upload."}
                          </p>
                          {cropSummary && (
                            <p className="mt-0.5 truncate text-[11px] font-semibold text-indigo-700">
                              {cropSummary}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 shrink-0 border-t border-blue-100 pt-2 sm:border-0 sm:pt-0">
                        {rawImageFile && (
                          <button
                            type="button"
                            onClick={() => setCropModalOpen(true)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 touch-manipulation"
                          >
                            <Crop className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Crop / Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label="Remove file"
                          onClick={clearSelectedFile}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900 touch-manipulation sm:border-0 sm:bg-transparent sm:p-1.5"
                        >
                          <X className="h-4 w-4" />
                          <span className="sm:hidden">Remove</span>
                        </button>
                      </div>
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
                            "relative flex min-h-[68px] flex-col items-start rounded-2xl border p-3.5 text-left transition-colors touch-manipulation",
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
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 active:scale-95 transition-transform touch-manipulation"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      id="copies"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={100}
                      value={copies}
                      onChange={(e) => {
                        setCopies(Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 1)));
                        setOrder(null);
                      }}
                      className="h-11 w-14 rounded-xl border border-zinc-200 bg-white py-1.5 text-center font-mono text-base font-bold text-zinc-950 tabular-nums"
                    />
                    <button
                      type="button"
                      aria-label="Increase copies"
                      onClick={() => {
                        setCopies((c) => Math.min(100, c + 1));
                        setOrder(null);
                      }}
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 active:scale-95 transition-transform touch-manipulation"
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

              {/* Payment Buttons (always visible when no file, or on sm+ screens; on mobile with file, sticky dock takes over) */}
              <div className={cn("space-y-2.5", file ? "hidden sm:block" : "block")}>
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

      {/* Mobile Sticky Bottom Checkout Bar */}
      {!loading && !loadError && shop && shop.accepting && file && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md shadow-[0_-8px_24px_rgba(15,23,42,0.08)] sm:hidden">
          <div className="mx-auto max-w-lg space-y-2">
            {error && (
              <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 border border-rose-200">
                {error}
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-[11px] font-medium text-zinc-500">
                  {pages ? `${pages}p × ${copies} ${copies === 1 ? "copy" : "copies"} · ${mode === "color" ? "Colour" : "B&W"}` : "Calculating…"}
                </span>
                <span className="font-display text-lg font-bold text-zinc-950 tabular-nums">
                  {pages ? rupees(totalPaise) : "—"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="md"
                  variant="outline"
                  disabled={!canSubmit}
                  onClick={() => submitOrder("cash")}
                  className="min-h-[44px] px-3 touch-manipulation"
                >
                  <Banknote className="h-4 w-4" aria-hidden="true" />
                  <span>{shop.online_payment ? "Cash" : "Pay Cash"}</span>
                </Button>
                {shop.online_payment && (
                  <Button
                    size="md"
                    disabled={!canSubmit}
                    onClick={() => submitOrder("online")}
                    className="min-h-[44px] px-4 touch-manipulation"
                  >
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                    <span>{busy ? "Wait…" : "Pay & Print"}</span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ImageCropModal
        open={cropModalOpen}
        sourceFile={rawImageFile}
        onOpenChange={(open) => {
          setCropModalOpen(open);
          if (!open && !file && fileInputRef.current) {
            fileInputRef.current.value = "";
          }
        }}
        onUseOriginal={handleUseOriginalImage}
        onApply={handleCropApply}
      />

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
