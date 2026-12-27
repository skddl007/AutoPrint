import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import { CheckCircle2, CreditCard, Printer } from "lucide-react";
import { API, apiUrl, type SetupStatus } from "@/lib/api";
import { SeoHead } from "@/components/SeoHead";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CashfreeShopKeysSection } from "@/components/CashfreeShopKeysSection";
import { Input, Label, Select } from "@/components/ui/Input";
import { CmykRegistration, STUDIO_EASE } from "@/components/ui/MotionPrimitives";

export function ShopSetupPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const [inviteToken] = useState(() => window.location.hash.slice(1));
  const [step, setStep] = useState(1);
  const [error, setError] = useState("");
  const [payMsg, setPayMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const [password, setPassword] = useState("");
  const [busy1, setBusy1] = useState(false);

  const [bwRate, setBwRate] = useState("2");
  const [colorRate, setColorRate] = useState("10");
  const [busy2, setBusy2] = useState(false);

  const [setupShop, setSetupShop] = useState<SetupStatus | null>(null);
  const [payLoading, setPayLoading] = useState(false);
  const [payoutType, setPayoutType] = useState<"upi" | "bank">("upi");
  const [cfName, setCfName] = useState("");
  const [cfPhone, setCfPhone] = useState("");
  const [cfEmail, setCfEmail] = useState("");
  const [cfPan, setCfPan] = useState("");
  const [cfUpi, setCfUpi] = useState("");
  const [cfAccHolder, setCfAccHolder] = useState("");
  const [cfAcc, setCfAcc] = useState("");
  const [cfIfsc, setCfIfsc] = useState("");
  const [cfSaving, setCfSaving] = useState(false);

  async function loadPaymentStep() {
    setPayLoading(true);
    try {
      const s = await API.me();
      setSetupShop(s);
      setCfName((prev) => prev || s.name || "");
      setCfPhone((prev) => prev || s.owner_phone || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load payment status");
    } finally {
      setPayLoading(false);
    }
  }

  useEffect(() => {
    const stepParam = parseInt(params.get("step") || "0", 10);
    const connectedParam = params.get("connected");
    const errorParam = params.get("error");

    if (connectedParam) setPayMsg({ tone: "ok", text: "Payment account connected!" });
    else if (errorParam) setPayMsg({ tone: "err", text: errorParam });

    if (stepParam || connectedParam || errorParam) {
      window.history.replaceState(null, "", "/setup.html");
    }

    if (stepParam >= 2 && stepParam <= 5) {
      setStep(stepParam);
      if (stepParam === 3) loadPaymentStep();
      return;
    }

    if (!inviteToken) {
      API.me()
        .then((s) => {
          setSetupShop(s);
          if (!s.rates_set) setStep(2);
          else if (!s.payments) setStep(3);
          else setStep(4);
        })
        .catch(() => {
          navigate("/admin/register.html", { replace: true });
        });
    } else {
      setStep(1);
    }
  }, [params, inviteToken, navigate]);

  useEffect(() => {
    if (step === 3 && !setupShop) {
      loadPaymentStep();
    }
  }, [step, setupShop]);

  async function handleStep1(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy1(true);
    try {
      await API.acceptInvite(inviteToken, password);
      window.history.replaceState(null, "", "/setup.html");
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save password");
    } finally {
      setBusy1(false);
    }
  }

  async function handleStep2(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy2(true);
    try {
      await API.savePricing({
        bw_rate: Math.round(Number(bwRate) * 100),
        color_rate: Math.round(Number(colorRate) * 100),
      });
      setStep(3);
      loadPaymentStep();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save pricing");
    } finally {
      setBusy2(false);
    }
  }

  async function handleEasySplitSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setPayMsg(null);
    setCfSaving(true);
    try {
      await API.connectCashfree({
        mode: "easy_split",
        payout_type: payoutType,
        name: cfName.trim() || setupShop?.name || "Print Shop",
        phone: cfPhone.trim() || setupShop?.owner_phone || "",
        email: cfEmail.trim(),
        pan: cfPan.trim(),
        upi_vpa: cfUpi.trim(),
        account_holder: cfAccHolder.trim(),
        account_number: cfAcc.trim(),
        ifsc: cfIfsc.trim(),
      });
      setPayMsg({ tone: "ok", text: "Cashfree payout connected!" });
      await loadPaymentStep();
    } catch (err) {
      setPayMsg({ tone: "err", text: err instanceof Error ? err.message : "Could not connect Cashfree" });
    } finally {
      setCfSaving(false);
    }
  }

  const useCf = setupShop?.payment_provider === "cashfree" || setupShop?.payment_provider === "both";
  const useRzp = setupShop?.payment_provider === "razorpay" || setupShop?.payment_provider === "both";
  const isFake = setupShop?.payments_mode === "fake";
  const isKeys = setupShop?.payments_mode === "keys";
  const showCfBtn =
    !setupShop?.payments &&
    useCf &&
    (isFake || isKeys || (setupShop?.cf_mode === "partner_oauth" && setupShop?.cf_configured));
  const showCfEasyForm =
    !setupShop?.payments &&
    useCf &&
    !isFake &&
    Boolean(
      (setupShop?.cf_mode === "easy_split" ||
        (setupShop?.cf_mode === "shop_keys" && setupShop?.cf_easy_split_configured)) &&
        setupShop?.cf_configured
    );
  const showCfShopKeys = !setupShop?.payments && useCf && !isFake;
  const showRzpBtn =
    !setupShop?.payments && useRzp && !isFake && (setupShop?.payments_mode !== "oauth" || setupShop?.rzp_configured);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 px-4 py-8 sm:py-12">
      <SeoHead
        title="Shop Setup Wizard — ScantoAutoPrint"
        description="Complete your ScantoAutoPrint shop setup."
        path="/setup"
        noindex
      />
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link to="/index.html" className="flex items-center gap-2">
            <img src="/images/logo.png" alt="ScantoAutoPrint" className="h-7 w-auto" />
            <span className="sr-only">ScantoAutoPrint</span>
            <CmykRegistration />
          </Link>
          {step <= 4 && <Badge tone="warn">Step {step} of 4</Badge>}
        </div>

        <div className="mb-6">
          <h1 className="font-display text-2xl font-bold text-zinc-950 sm:text-3xl">Set up your shop</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Complete these quick steps to connect your printer and start accepting ScantoAutoPrint orders.
          </p>
        </div>

        {step <= 4 && (
          <div className="mb-6 grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-1.5 overflow-hidden rounded-full bg-zinc-200">
                <motion.div
                  initial={false}
                  animate={{ width: n <= step ? "100%" : "0%" }}
                  transition={{ duration: 0.3, ease: STUDIO_EASE }}
                  className="h-full bg-brand-600"
                />
              </div>
            ))}
          </div>
        )}

        <motion.div key={step} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: STUDIO_EASE }}>
          {step === 1 && (
            <Card>
              <form onSubmit={handleStep1} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-zinc-950">Create your owner password</h2>
                  <p className="mt-1 text-sm text-zinc-600">
                    Use this password with your registered phone number to access your ScantoAutoPrint dashboard.
                  </p>
                </div>
                <div>
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    required
                  />
                </div>
                <Button type="submit" variant="secondary" fullWidth size="lg" disabled={busy1}>
                  {busy1 ? "Saving…" : "Continue"}
                </Button>
              </form>
            </Card>
          )}

          {step === 2 && (
            <Card>
              <form onSubmit={handleStep2} className="space-y-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-zinc-950">Set your per-page prices</h2>
                  <p className="mt-1 text-sm text-zinc-600">
                    Customers see the total calculated automatically from your rates before paying.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="bw">Black &amp; white (₹/page)</Label>
                    <Input
                      id="bw"
                      type="number"
                      min={0}
                      step="0.5"
                      value={bwRate}
                      onChange={(e) => setBwRate(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <Label htmlFor="color">Colour (₹/page)</Label>
                    <Input
                      id="color"
                      type="number"
                      min={0}
                      step="0.5"
                      value={colorRate}
                      onChange={(e) => setColorRate(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <Button type="submit" variant="secondary" fullWidth size="lg" disabled={busy2}>
                  {busy2 ? "Saving…" : "Continue"}
                </Button>
              </form>
            </Card>
          )}

          {step === 3 && (
            <Card className="space-y-4">
              <div className="flex h-36 items-center justify-center rounded-xl border border-zinc-100 bg-paper-50 p-4">
                <img src="/images/payments-upi.svg" alt="Direct UPI & card payments" className="max-h-28 w-auto" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-950">Set up online payments</h2>
                <p className="mt-1 text-sm text-zinc-600">
                  Connect Cashfree (default) or Razorpay so customer UPI &amp; card payments settle to your shop.
                </p>
              </div>

              <div
                className={`flex items-start gap-3 rounded-xl border p-3.5 ${
                  setupShop?.payments ? "border-emerald-200 bg-emerald-50" : "border-zinc-200 bg-paper-50"
                }`}
              >
                <CreditCard
                  className={`h-5 w-5 mt-0.5 shrink-0 ${setupShop?.payments ? "text-emerald-600" : "text-zinc-500"}`}
                />
                <div>
                  <strong className="block text-sm font-bold text-zinc-950">
                    {payLoading
                      ? "Checking payment status…"
                      : setupShop?.payments
                        ? `Payments active (${(setupShop.active_payment_provider || "connected").toUpperCase()})`
                        : "Online payments not connected yet"}
                  </strong>
                  <span className="text-xs text-zinc-600">
                    {setupShop?.payments
                      ? setupShop.payments_account_id
                        ? `Connected: ${setupShop.payments_account_id}`
                        : "Online payments are active for your shop."
                      : "Connect below or skip to start with cash counter orders."}
                  </span>
                </div>
              </div>

              {payMsg && <AlertBanner tone={payMsg.tone} message={payMsg.text} />}

              {showCfEasyForm && (
                <form onSubmit={handleEasySplitSubmit} className="space-y-3 border-t border-zinc-100 pt-4">
                  <div>
                    <Label htmlFor="setup-payout-type">Payout destination</Label>
                    <Select
                      id="setup-payout-type"
                      value={payoutType}
                      onChange={(e) => setPayoutType(e.target.value as "upi" | "bank")}
                    >
                      <option value="upi">UPI ID (VPA)</option>
                      <option value="bank">Bank Account</option>
                    </Select>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="setup-cf-name">Account / Business name</Label>
                      <Input
                        id="setup-cf-name"
                        value={cfName}
                        onChange={(e) => setCfName(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="setup-cf-phone">Phone (10 digits)</Label>
                      <Input
                        id="setup-cf-phone"
                        type="tel"
                        value={cfPhone}
                        onChange={(e) => setCfPhone(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="setup-email">Email</Label>
                      <Input
                        id="setup-email"
                        type="email"
                        value={cfEmail}
                        onChange={(e) => setCfEmail(e.target.value)}
                        placeholder="shop@example.com"
                        required
                      />
                    </div>
                    <div>
                      <Label htmlFor="setup-cf-pan">PAN (optional)</Label>
                      <Input
                        id="setup-cf-pan"
                        maxLength={10}
                        value={cfPan}
                        onChange={(e) => setCfPan(e.target.value.toUpperCase())}
                        placeholder="ABCDE1234F"
                      />
                    </div>
                  </div>
                  {payoutType === "upi" ? (
                    <div>
                      <Label htmlFor="setup-upi">UPI ID</Label>
                      <Input
                        id="setup-upi"
                        type="text"
                        value={cfUpi}
                        onChange={(e) => setCfUpi(e.target.value)}
                        placeholder="yourshop@okaxis"
                        required
                      />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <Label htmlFor="setup-acc-holder">Account holder name</Label>
                        <Input
                          id="setup-acc-holder"
                          type="text"
                          value={cfAccHolder}
                          onChange={(e) => setCfAccHolder(e.target.value)}
                          placeholder="As on bank account"
                          required
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <Label htmlFor="setup-acc">Bank account number</Label>
                          <Input
                            id="setup-acc"
                            type="text"
                            inputMode="numeric"
                            value={cfAcc}
                            onChange={(e) => setCfAcc(e.target.value)}
                            placeholder="123456789012"
                            required
                          />
                        </div>
                        <div>
                          <Label htmlFor="setup-ifsc">IFSC code</Label>
                          <Input
                            id="setup-ifsc"
                            type="text"
                            maxLength={11}
                            value={cfIfsc}
                            onChange={(e) => setCfIfsc(e.target.value.toUpperCase())}
                            placeholder="HDFC0001234"
                            required
                          />
                        </div>
                      </div>
                    </div>
                  )}
                  <Button type="submit" fullWidth disabled={cfSaving}>
                    {cfSaving ? "Saving…" : "Save payout & connect Cashfree"}
                  </Button>
                </form>
              )}

              {showCfShopKeys && setupShop && (
                <CashfreeShopKeysSection
                  cfEnv={setupShop.cf_env}
                  defaultOpen={setupShop.cf_mode === "shop_keys"}
                  idPrefix="setup-cf"
                  onSuccess={async (msg) => {
                    setError("");
                    setPayMsg({ tone: "ok", text: msg });
                    await loadPaymentStep();
                  }}
                  onError={(msg) => setError(msg)}
                />
              )}

              <div className="space-y-2.5 pt-1">
                {showCfBtn && (
                  <Button
                    fullWidth
                    onClick={() => {
                      window.location.href = apiUrl("/admin/payments/connect?next=setup&provider=cashfree");
                    }}
                  >
                    {isFake ? "Enable online payments" : "Connect Cashfree"}
                  </Button>
                )}
                {showRzpBtn && (
                  <Button
                    fullWidth
                    variant={useCf ? "outline" : "primary"}
                    onClick={() => {
                      window.location.href = apiUrl("/admin/payments/connect?next=setup&provider=razorpay");
                    }}
                  >
                    {setupShop?.payments_mode === "oauth" ? "Authorize Razorpay account" : "Enable Razorpay"}
                  </Button>
                )}
                <Button
                  fullWidth
                  variant={setupShop?.payments ? "secondary" : "outline"}
                  onClick={() => setStep(4)}
                >
                  {setupShop?.payments ? "Continue to print agent setup" : "Skip for now (cash only)"}
                </Button>
                {setupShop?.payments && (
                  <Link
                    to="/admin/payments.html"
                    className={buttonVariants({ variant: "outline", fullWidth: true })}
                  >
                    Update or switch Cashfree mode
                  </Link>
                )}
              </div>
              <p className="text-xs text-zinc-500">
                You can update or switch between Cashfree modes (Easy Split / Own Keys) and Razorpay anytime from{" "}
                <strong>Payments</strong> in your dashboard.
              </p>
            </Card>
          )}

          {step === 4 && (
            <Card className="space-y-5">
              <div className="overflow-hidden rounded-xl border border-zinc-200 bg-paper-50">
                <img src="/images/agent-setup.jpg" alt="Connect Windows PC print agent" className="h-44 w-full object-cover" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-950 flex items-center gap-2">
                  <Printer className="h-5 w-5 text-brand-600" />
                  Install the Windows print agent
                </h2>
                <ol className="mt-3 space-y-2 text-sm text-zinc-600">
                  <li>1. Download and install <code>PrintAgentSetup.exe</code> on the shop PC</li>
                  <li>2. Generate a pairing code on the Agent page and enter it in the tray app</li>
                  <li>3. Choose your Black &amp; White and Colour printers</li>
                  <li>4. Click <strong>Save and test print</strong></li>
                </ol>
              </div>
              <div className="space-y-2.5">
                <Link to="/admin/agent.html" className={buttonVariants({ variant: "secondary", fullWidth: true, size: "lg" })}>
                  Get my pairing code
                </Link>
                <Link to="/admin/orders.html" className={buttonVariants({ variant: "outline", fullWidth: true, size: "lg" })}>
                  Open owner dashboard
                </Link>
              </div>
            </Card>
          )}

          {step === 5 && (
            <Card className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <h2 className="font-display text-xl font-bold text-zinc-950">All done!</h2>
              </div>
              <p className="text-sm text-zinc-600">
                Your shop includes <strong>10 free trial prints</strong> to get started. Share your counter QR code to
                accept orders, and manage your plan anytime in <strong>Plans</strong>.
              </p>
              <div className="space-y-2.5">
                <Link to="/admin/orders.html" className={buttonVariants({ variant: "secondary", fullWidth: true })}>
                  Open owner dashboard
                </Link>
                <Link to="/admin/qr.html" className={buttonVariants({ variant: "outline", fullWidth: true })}>
                  View &amp; print shop QR
                </Link>
              </div>
            </Card>
          )}
        </motion.div>

        {error && <AlertBanner tone="err" message={error} className="mt-4" />}
      </div>
    </div>
  );
}
