import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, CheckSquare, CreditCard } from "lucide-react";
import { API, apiUrl, type SetupStatus } from "@/lib/api";
import { formatDateIN } from "@/lib/utils";
import { AdminLayout } from "@/components/layouts/AdminLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { CashfreeShopKeysSection } from "@/components/CashfreeShopKeysSection";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Input, Label, Select } from "@/components/ui/Input";

function cfModeLabel(s: SetupStatus) {
  if (s.payments_mode === "fake") return "Simulated (Dev)";
  const envTag = s.cf_env === "production" ? "Live" : "Sandbox";
  const m: Record<string, string> = {
    easy_split: "Easy Split Payout",
    shop_keys: "Shop API Keys",
    keys: "Platform Keys",
    partner_oauth: "Partner OAuth",
    partner_merchant: "Partner Merchant",
  };
  const effective = s.cf_connected && s.cf_account_mode ? s.cf_account_mode : s.cf_mode;
  return `Cashfree ${m[effective] || effective} (${envTag})`;
}

function rzpModeLabel(s: SetupStatus) {
  if (s.payments_mode === "oauth") {
    return s.oauth_mode === "test" ? "Razorpay OAuth (Test)" : "Razorpay OAuth (Live)";
  }
  if (s.payments_mode === "keys") return "Razorpay Test Keys";
  return "Simulated (Dev)";
}

function modeLabel(s: SetupStatus) {
  if (s.payments_mode === "fake") return "Simulated (Dev)";
  if (s.active_payment_provider === "razorpay") return rzpModeLabel(s);
  if (s.active_payment_provider === "cashfree") return cfModeLabel(s);
  return s.payment_provider === "razorpay" ? rzpModeLabel(s) : cfModeLabel(s);
}

export function OwnerPaymentsPage() {
  const [params] = useSearchParams();
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [banner, setBanner] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // Cashfree Easy Split
  const [payoutType, setPayoutType] = useState<"upi" | "bank">("upi");
  const [cfName, setCfName] = useState("");
  const [cfPhone, setCfPhone] = useState("");
  const [cfEmail, setCfEmail] = useState("");
  const [cfPan, setCfPan] = useState("");
  const [cfUpiVpa, setCfUpiVpa] = useState("");
  const [cfAccHolder, setCfAccHolder] = useState("");
  const [cfAccNum, setCfAccNum] = useState("");
  const [cfIfsc, setCfIfsc] = useState("");
  const [cfEasyBusy, setCfEasyBusy] = useState(false);

  // Cashfree Partner Merchant
  const [cfMerchantId, setCfMerchantId] = useState("");
  const [cfMerchantBusy, setCfMerchantBusy] = useState(false);

  // Disconnect confirmation
  const [disconnectTarget, setDisconnectTarget] = useState<"cashfree" | "razorpay" | null>(null);
  const [disconnectBusy, setDisconnectBusy] = useState(false);
  const [cfSwitchBusy, setCfSwitchBusy] = useState(false);
  const originCheckedRef = useRef(false);

  const refresh = useCallback(async () => {
    const s = await API.me();
    setStatus(s);
    setCfName((prev) => prev || s.name || "");
    setCfPhone((prev) => prev || s.owner_phone || "");

    if (
      !originCheckedRef.current &&
      s.payments_mode === "oauth" &&
      s.oauth_redirect_uri &&
      s.payment_provider === "razorpay"
    ) {
      originCheckedRef.current = true;
      try {
        const expectedOrigin = new URL(s.oauth_redirect_uri).origin;
        if (window.location.origin !== expectedOrigin) {
          setBanner(
            (prev) =>
              prev || {
                tone: "err",
                text: `Open this dashboard on ${expectedOrigin} (instead of ${window.location.origin}) before authorizing so Razorpay's callback matches your session.`,
              }
          );
        }
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    const cbConnected = params.get("connected");
    const cbError = params.get("error");
    if (cbConnected) {
      setBanner({ tone: "ok", text: "Payment account authorized and connected. Customers can now pay online." });
    } else if (cbError) {
      setBanner({ tone: "err", text: cbError });
    }
    if (cbConnected || cbError) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    refresh().catch(() => {});
  }, [params, refresh]);

  async function handleCfEasySubmit(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    setCfEasyBusy(true);
    try {
      await API.connectCashfree({
        mode: "easy_split",
        payout_type: payoutType,
        name: cfName.trim(),
        phone: cfPhone.trim(),
        email: cfEmail.trim(),
        pan: cfPan.trim(),
        upi_vpa: cfUpiVpa.trim(),
        account_holder: cfAccHolder.trim(),
        account_number: cfAccNum.trim(),
        ifsc: cfIfsc.trim(),
      });
      setBanner({ tone: "ok", text: "Cashfree payout details saved and connected!" });
      await refresh();
    } catch (err) {
      setBanner({ tone: "err", text: err instanceof Error ? err.message : "Failed to connect Cashfree" });
    } finally {
      setCfEasyBusy(false);
    }
  }

  async function handleCfMerchantSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCfMerchantBusy(true);
    try {
      await API.connectCashfree({ mode: "partner_merchant", merchant_id: cfMerchantId.trim() });
      setBanner({ tone: "ok", text: "Cashfree Merchant ID linked!" });
      await refresh();
    } catch (err) {
      setBanner({ tone: "err", text: err instanceof Error ? err.message : "Failed to link Merchant ID" });
    } finally {
      setCfMerchantBusy(false);
    }
  }

  async function handleCfOneClick() {
    if (!status) return;
    if (status.payments_mode === "oauth" && status.cf_mode === "partner_oauth") {
      window.location.href = apiUrl("/admin/payments/connect?provider=cashfree");
      return;
    }
    try {
      await API.connectCashfree({ mode: status.payments_mode === "keys" ? "keys" : status.cf_mode });
      setBanner({ tone: "ok", text: "Cashfree payments enabled!" });
      await refresh();
    } catch (err) {
      setBanner({ tone: "err", text: err instanceof Error ? err.message : "Could not enable Cashfree" });
    }
  }

  async function handleSwitchCfMode(targetMode: string) {
    setCfSwitchBusy(true);
    try {
      await API.selectCashfreeMode(targetMode);
      const names: Record<string, string> = {
        easy_split: "Easy Split Payout",
        shop_keys: "Own Cashfree Keys",
        keys: "Platform Cashfree Keys",
        partner_oauth: "Cashfree Partner OAuth",
        partner_merchant: "Cashfree Partner Merchant",
      };
      setBanner({ tone: "ok", text: `Switched Cashfree mode to ${names[targetMode] || targetMode}.` });
      await refresh();
    } catch (err) {
      setBanner({ tone: "err", text: err instanceof Error ? err.message : "Could not switch Cashfree mode" });
    } finally {
      setCfSwitchBusy(false);
    }
  }

  async function handleDisconnectConfirm() {
    if (!disconnectTarget) return;
    setDisconnectBusy(true);
    try {
      await API.disconnectPayments(disconnectTarget);
      setBanner({ tone: "ok", text: `${disconnectTarget === "cashfree" ? "Cashfree" : "Razorpay"} disconnected.` });
      await refresh();
    } catch (err) {
      setBanner({ tone: "err", text: err instanceof Error ? err.message : "Disconnect failed" });
    } finally {
      setDisconnectBusy(false);
      setDisconnectTarget(null);
    }
  }

  const on = Boolean(status?.payments);
  const showCf = status?.payment_provider === "cashfree" || status?.payment_provider === "both";
  const showRzp = status?.payment_provider === "razorpay" || status?.payment_provider === "both";
  const cfMode = status
    ? status.payments_mode === "fake"
      ? "fake"
      : status.payments_mode === "keys"
        ? "keys"
        : status.cf_mode
    : "easy_split";
  const cfOn = Boolean(status?.cf_connected);
  const rzpOn = Boolean(status?.rzp_connected);
  const bothConnected = status?.payment_provider === "both" && cfOn && rzpOn;
  const cfSavedModes = status?.cf_saved_modes || [];
  const activeCfMode = cfOn ? status?.cf_account_mode || cfMode : null;
  const easySaved = cfSavedModes.includes("easy_split");
  const shopKeysSaved = cfSavedModes.includes("shop_keys");
  const agentReady = Boolean(status?.agent_online && status?.test_printed);

  return (
    <AdminLayout active="payments">
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-950 sm:text-3xl">Payments setup</h1>
          <p className="mt-1 text-sm text-slate-600">
            Connect Cashfree (default) or Razorpay so customers can pay online via UPI, cards &amp; netbanking.
          </p>
        </div>
        {status && <StatusBadge status={on ? "connected" : "not_connected"} />}
      </div>

      {banner && <AlertBanner tone={banner.tone} message={banner.text} className="mb-6" />}

      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <Card className="space-y-5">
          <div className="flex h-36 items-center justify-center rounded-xl border border-slate-100 bg-slate-50 p-4">
            <img src="/images/payments-upi.svg" alt="Direct UPI & card payments" className="max-h-28 w-auto" />
          </div>

          <div
            className={`flex items-start gap-3 rounded-xl border p-4 ${
              on
                ? "border-emerald-200 bg-emerald-50"
                : status && !status.payments_configured
                  ? "border-rose-200 bg-rose-50"
                  : "border-slate-200 bg-slate-50"
            }`}
          >
            <CreditCard
              className={`h-5 w-5 mt-0.5 shrink-0 ${
                on ? "text-emerald-600" : status && !status.payments_configured ? "text-rose-600" : "text-slate-500"
              }`}
            />
            <div>
              <strong className="block text-sm font-bold text-slate-900">
                {!status
                  ? "Checking payment status…"
                  : on
                    ? `Online payments active (${(status.active_payment_provider || "connected").toUpperCase()})`
                    : !status.payments_configured
                      ? "Payment gateway credentials missing on server"
                      : "Connect a payment gateway"}
              </strong>
              <span className="text-xs text-slate-600">
                {!status
                  ? "Loading your payment gateway details."
                  : on
                    ? "Customers can pay online via UPI, cards & netbanking when scanning your shop QR."
                    : !status.payments_configured
                      ? "Add Cashfree keys (CF_CLIENT_ID / CF_CLIENT_SECRET) in .env to enable payments."
                      : "Complete the Cashfree (or Razorpay) setup below to accept online orders."}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <small className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Active gateway
              </small>
              <span className="mt-1 block text-sm font-bold text-slate-900">
                {!status
                  ? "—"
                  : status.active_payment_provider
                    ? status.active_payment_provider.toUpperCase()
                    : status.payment_provider === "both"
                      ? "Cashfree / Razorpay"
                      : status.payment_provider.toUpperCase()}
              </span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <small className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">Mode</small>
              <span className="mt-1 block text-sm font-bold text-slate-900">{status ? modeLabel(status) : "—"}</span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <small className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Linked account / payout
              </small>
              <span className="mt-1 block break-all text-sm font-bold text-slate-900">
                {on && status?.payments_account_id ? status.payments_account_id : "Not linked"}
              </span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <small className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Connection state
              </small>
              <span className="mt-1 block text-sm font-bold text-slate-900">
                {!status
                  ? "—"
                  : on
                    ? status.payments_connected_at
                      ? `Connected · ${formatDateIN(status.payments_connected_at)}`
                      : "Connected"
                    : status.payments_status === "revoked"
                      ? "Revoked — reconnect"
                      : "Not connected"}
              </span>
            </div>
          </div>

          {bothConnected && status && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5">
              <span className="text-xs font-semibold text-slate-700">Checkout gateway for customer orders:</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={status.active_payment_provider === "cashfree" ? "primary" : "outline"}
                  onClick={async () => {
                    try {
                      await API.selectProvider("cashfree");
                      setBanner({ tone: "ok", text: "Switched active gateway to Cashfree." });
                      refresh();
                    } catch (e) {
                      setBanner({ tone: "err", text: e instanceof Error ? e.message : "Switch failed" });
                    }
                  }}
                >
                  Use Cashfree
                </Button>
                <Button
                  size="sm"
                  variant={status.active_payment_provider === "razorpay" ? "primary" : "outline"}
                  onClick={async () => {
                    try {
                      await API.selectProvider("razorpay");
                      setBanner({ tone: "ok", text: "Switched active gateway to Razorpay." });
                      refresh();
                    } catch (e) {
                      setBanner({ tone: "err", text: e instanceof Error ? e.message : "Switch failed" });
                    }
                  }}
                >
                  Use Razorpay
                </Button>
              </div>
            </div>
          )}

          {/* Cashfree Section */}
          {showCf && status && (
            <div className="space-y-4 border-t border-slate-200 pt-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-slate-950">Cashfree Payments</h3>
                <StatusBadge status={cfOn ? "connected" : "not_connected"} />
              </div>

              {cfMode === "fake" && (
                <>
                  <p className="text-xs text-slate-600">
                    {cfOn
                      ? "Cashfree payments are enabled in simulated dev mode."
                      : "Enable Cashfree UPI, cards & netbanking for customer print orders."}
                  </p>
                  {!cfOn && (
                    <Button fullWidth disabled={!status.cf_configured} onClick={handleCfOneClick}>
                      Enable Cashfree Payments
                    </Button>
                  )}
                </>
              )}

              {cfMode !== "fake" && (
                <>
                  {cfSavedModes.length > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <span className="text-xs font-semibold text-slate-700">Active Cashfree mode:</span>
                      <div className="flex flex-wrap gap-2">
                        {cfSavedModes.map((m) => {
                          const label =
                            m === "easy_split"
                              ? "Use Easy Split"
                              : m === "shop_keys"
                                ? "Use Own Keys"
                                : m === "keys"
                                  ? "Use Platform Keys"
                                  : m === "partner_oauth"
                                    ? "Use Partner OAuth"
                                    : "Use Merchant ID";
                          return (
                            <Button
                              key={m}
                              size="sm"
                              variant={activeCfMode === m ? "primary" : "outline"}
                              disabled={cfSwitchBusy || activeCfMode === m}
                              onClick={() => handleSwitchCfMode(m)}
                            >
                              {label}
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(cfMode === "easy_split" ||
                    (cfMode === "shop_keys" && Boolean(status.cf_easy_split_configured)) ||
                    easySaved) && (
                    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-display text-sm font-bold text-slate-950">
                          Easy Split Payout (UPI / Bank)
                        </h4>
                        {activeCfMode === "easy_split" ? (
                          <Badge tone="good" dot>
                            Active
                          </Badge>
                        ) : easySaved ? (
                          <Badge tone="neutral">Saved</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-slate-600">
                        {activeCfMode === "easy_split"
                          ? `Connected payout: ${status.cf_payout_summary || "Cashfree Easy Split"}. Update your bank/UPI details below anytime.`
                          : easySaved
                            ? "Your Easy Split payout vendor is already saved. Switch back in 1 click or update your bank/UPI details below."
                            : "Enter your shop's UPI ID or Bank Account so Cashfree settles customer print payments straight to you."}
                      </p>
                      {easySaved && activeCfMode !== "easy_split" && (
                        <Button
                          type="button"
                          fullWidth
                          disabled={cfSwitchBusy}
                          onClick={() => handleSwitchCfMode("easy_split")}
                        >
                          {cfSwitchBusy ? "Switching…" : "Switch to Easy Split"}
                        </Button>
                      )}
                      {!(status.cf_easy_split_configured ?? status.cf_configured) ? (
                        <AlertBanner
                          tone="warn"
                          message="Server CF_CLIENT_ID and CF_CLIENT_SECRET must be configured in .env for Easy Split."
                        />
                      ) : (
                        <form onSubmit={handleCfEasySubmit} className="space-y-3">
                          <div>
                            <Label htmlFor="cf-payout-type">Settlement destination</Label>
                            <Select
                              id="cf-payout-type"
                              value={payoutType}
                              onChange={(e) => setPayoutType(e.target.value as "upi" | "bank")}
                            >
                              <option value="upi">UPI ID (VPA)</option>
                              <option value="bank">Bank Account (NEFT/IMPS)</option>
                            </Select>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <Label htmlFor="cf-name">Account / Business name</Label>
                              <Input id="cf-name" value={cfName} onChange={(e) => setCfName(e.target.value)} required />
                            </div>
                            <div>
                              <Label htmlFor="cf-phone">Phone (10 digits)</Label>
                              <Input
                                id="cf-phone"
                                type="tel"
                                value={cfPhone}
                                onChange={(e) => setCfPhone(e.target.value)}
                                required
                              />
                            </div>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <Label htmlFor="cf-email">Email</Label>
                              <Input
                                id="cf-email"
                                type="email"
                                value={cfEmail}
                                onChange={(e) => setCfEmail(e.target.value)}
                                placeholder="shop@example.com"
                                required
                              />
                            </div>
                            <div>
                              <Label htmlFor="cf-pan">PAN (optional)</Label>
                              <Input
                                id="cf-pan"
                                maxLength={10}
                                value={cfPan}
                                onChange={(e) => setCfPan(e.target.value.toUpperCase())}
                                placeholder="ABCDE1234F"
                              />
                            </div>
                          </div>

                          {payoutType === "upi" ? (
                            <div>
                              <Label htmlFor="cf-upi-vpa">UPI ID (VPA)</Label>
                              <Input
                                id="cf-upi-vpa"
                                value={cfUpiVpa}
                                onChange={(e) => setCfUpiVpa(e.target.value)}
                                placeholder="yourshop@okaxis"
                                required
                              />
                            </div>
                          ) : (
                            <div className="space-y-3">
                              <div>
                                <Label htmlFor="cf-acc-holder">Account holder name</Label>
                                <Input
                                  id="cf-acc-holder"
                                  value={cfAccHolder}
                                  onChange={(e) => setCfAccHolder(e.target.value)}
                                  placeholder="As on bank account"
                                  required
                                />
                              </div>
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                  <Label htmlFor="cf-acc-num">Account number</Label>
                                  <Input
                                    id="cf-acc-num"
                                    inputMode="numeric"
                                    value={cfAccNum}
                                    onChange={(e) => setCfAccNum(e.target.value)}
                                    placeholder="123456789012"
                                    required
                                  />
                                </div>
                                <div>
                                  <Label htmlFor="cf-ifsc">IFSC code</Label>
                                  <Input
                                    id="cf-ifsc"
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
                          <Button type="submit" fullWidth disabled={cfEasyBusy}>
                            {cfEasyBusy
                              ? "Saving…"
                              : activeCfMode === "easy_split"
                                ? "Update payout details"
                                : easySaved
                                  ? "Update payout details & switch to Easy Split"
                                  : "Save payout details & connect Cashfree"}
                          </Button>
                        </form>
                      )}
                    </div>
                  )}

                  {cfMode === "partner_merchant" && (
                    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                      <p className="text-xs text-slate-600">
                        {cfOn && status.cf_account_mode === "partner_merchant"
                          ? `Linked Cashfree Merchant: ${status.cf_payout_summary || "connected"}.`
                          : "Enter your Cashfree Merchant ID to connect via Partner API."}
                      </p>
                      <form onSubmit={handleCfMerchantSubmit} className="space-y-3">
                        <div>
                          <Label htmlFor="cf-merchant-id">Cashfree Merchant ID</Label>
                          <Input
                            id="cf-merchant-id"
                            value={cfMerchantId}
                            onChange={(e) => setCfMerchantId(e.target.value)}
                            placeholder="Merchant ID from Cashfree"
                            required
                          />
                        </div>
                        <Button type="submit" fullWidth disabled={cfMerchantBusy}>
                          {cfMerchantBusy ? "Linking…" : "Link Cashfree Merchant"}
                        </Button>
                      </form>
                    </div>
                  )}

                  {(cfMode === "keys" || cfMode === "partner_oauth") && (
                    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
                      <p className="text-xs text-slate-600">
                        {cfMode === "partner_oauth"
                          ? cfOn && status.cf_account_mode === "partner_oauth"
                            ? `Authorized via Cashfree Partner OAuth (${status.cf_payout_summary || "connected"}).`
                            : "Sign in to your Cashfree Merchant account and authorize ScantoAutoPrint."
                          : cfOn && status.cf_account_mode === "keys"
                            ? "Cashfree payments are enabled using platform credentials."
                            : "Enable Cashfree UPI, cards & netbanking for customer print orders."}
                      </p>
                      {cfMode === "partner_oauth" && cfSavedModes.includes("partner_oauth") && activeCfMode !== "partner_oauth" && (
                        <Button
                          fullWidth
                          disabled={cfSwitchBusy}
                          onClick={() => handleSwitchCfMode("partner_oauth")}
                        >
                          {cfSwitchBusy ? "Switching…" : "Switch to Cashfree Partner OAuth"}
                        </Button>
                      )}
                      {(!cfOn || status.cf_account_mode === "shop_keys") && (
                        <Button fullWidth disabled={!status.cf_configured} onClick={handleCfOneClick}>
                          {!status.cf_configured
                            ? cfMode === "partner_oauth"
                              ? "Configure Cashfree Partner OAuth in .env"
                              : "Configure CF_CLIENT_ID & CF_CLIENT_SECRET in .env"
                            : cfMode === "partner_oauth"
                              ? "Authorize with Cashfree"
                              : "Enable Cashfree Payments"}
                        </Button>
                      )}
                    </div>
                  )}

                  <CashfreeShopKeysSection
                    cfEnv={status.cf_env}
                    active={activeCfMode === "shop_keys"}
                    saved={shopKeysSaved}
                    payoutSummary={
                      status.cf_shop_keys_summary || (activeCfMode === "shop_keys" ? status.cf_payout_summary : null)
                    }
                    defaultOpen={cfMode === "shop_keys" && !cfOn}
                    idPrefix="owner-cf"
                    switchBusy={cfSwitchBusy}
                    onSwitch={() => handleSwitchCfMode("shop_keys")}
                    onSuccess={async (msg) => {
                      setBanner({ tone: "ok", text: msg });
                      await refresh();
                    }}
                    onError={(msg) => setBanner({ tone: "err", text: msg })}
                  />
                </>
              )}

              {cfOn && (
                <Button fullWidth variant="danger" onClick={() => setDisconnectTarget("cashfree")}>
                  Disconnect Cashfree
                </Button>
              )}
            </div>
          )}

          {/* Razorpay Section */}
          {showRzp && status && (
            <div className="space-y-3 border-t border-slate-200 pt-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-slate-950">Razorpay</h3>
                <StatusBadge status={rzpOn ? "connected" : "not_connected"} />
              </div>
              <p className="text-xs text-slate-600">
                {rzpOn
                  ? `Connected Razorpay account: ${status.rzp_account_id || "connected"}`
                  : status.payments_mode === "oauth"
                    ? "Optional/Fallback: Authorize your Razorpay account via Partner OAuth."
                    : "Enable Razorpay payments."}
              </p>
              <Button
                fullWidth
                variant={rzpOn ? "danger" : "outline"}
                disabled={!rzpOn && status.payments_mode === "oauth" && !status.rzp_configured}
                onClick={() => {
                  if (!rzpOn) {
                    window.location.href = apiUrl("/admin/payments/connect?provider=razorpay");
                  } else {
                    setDisconnectTarget("razorpay");
                  }
                }}
              >
                {rzpOn
                  ? "Disconnect Razorpay"
                  : status.payments_mode === "oauth" && !status.rzp_configured
                    ? "Configure Razorpay OAuth in .env first"
                    : status.payments_mode === "oauth"
                      ? "Authorize with Razorpay"
                      : "Enable Razorpay"}
              </Button>
              {rzpOn && (
                <p className="text-xs text-slate-500">Disconnecting stops Razorpay payments for new orders.</p>
              )}
            </div>
          )}
        </Card>

        {/* Right Column: Checklist & Webhooks */}
        <Card className="space-y-6">
          <div>
            <CardHeader className="mb-2">
              <CardTitle>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-brand-600">
                  <CheckSquare className="h-4 w-4" aria-hidden="true" />
                </span>
                Shop setup checklist
              </CardTitle>
            </CardHeader>
            <p className="text-sm text-slate-600">
              Complete all setup steps so your shop can go live and accept automated print orders.
            </p>

            {status && (
              <ol className="mt-4 space-y-3">
                {[
                  {
                    title: "Set per-page print pricing",
                    done: status.rates_set,
                    desc: status.rates_set ? "B&W & colour rates saved" : "Set your per-page rates",
                    href: "/admin/pricing.html",
                    linkText: status.rates_set ? "Edit rates" : "Set pricing",
                  },
                  {
                    title: "Connect online payments (Cashfree / Razorpay)",
                    done: status.payments,
                    desc: status.payments
                      ? `Active: ${status.active_payment_provider || "connected"} (${status.payments_account_id || "connected"})`
                      : "Required for online UPI & card payments",
                  },
                  {
                    title: "Pair Windows print agent & test print",
                    done: agentReady,
                    desc: agentReady
                      ? "Agent online and test page printed"
                      : "Pair your shop PC and run a test print",
                    href: "/admin/agent.html",
                    linkText: agentReady ? "View agent" : "Pair agent",
                  },
                  {
                    title: "Shop live status",
                    done: status.status === "live",
                    desc:
                      status.status === "live"
                        ? "Your shop QR is live and accepting customer orders"
                        : status.status === "suspended"
                          ? "Shop is currently suspended by platform admin"
                          : "Waiting for platform admin activation after checklist completion",
                    href: status.status === "live" ? "/admin/qr.html" : undefined,
                    linkText: status.status === "live" ? "View QR" : undefined,
                  },
                ].map((item) => (
                  <li
                    key={item.title}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <div>
                      <strong className="block text-sm font-bold text-slate-900">
                        {item.done ? "✅" : "⬜"} {item.title}
                      </strong>
                      <span className="text-xs text-slate-500">{item.desc}</span>
                    </div>
                    {item.href && item.linkText && (
                      <Link to={item.href} className={buttonVariants({ variant: "outline", size: "sm" })}>
                        {item.linkText}
                      </Link>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>

          {showCf && status && status.payments_mode !== "fake" && (
            <div className="space-y-3 border-t border-slate-200 pt-5">
              <h3 className="font-display text-base font-bold text-slate-950">
                Cashfree webhook &amp; callback settings
              </h3>
              <p className="text-xs text-slate-600">
                Register this webhook URL in your Cashfree Merchant Dashboard (<code>PAYMENT_SUCCESS_WEBHOOK</code>,{" "}
                <code>REFUND_STATUS_WEBHOOK</code>).
              </p>
              <div>
                <Label>Cashfree Webhook URL</Label>
                <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                  <code className="truncate font-mono text-xs text-slate-800">
                    {status.cf_webhook_url || `${window.location.origin}/webhooks/cashfree`}
                  </code>
                  <CopyButton value={status.cf_webhook_url || `${window.location.origin}/webhooks/cashfree`} />
                </div>
              </div>
              {cfMode === "partner_oauth" && (
                <div>
                  <Label>Cashfree Partner OAuth Redirect URL</Label>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <code className="truncate font-mono text-xs text-slate-800">
                      {status.cf_redirect_uri || `${window.location.origin}/admin/payments/cashfree/callback`}
                    </code>
                    <CopyButton
                      value={status.cf_redirect_uri || `${window.location.origin}/admin/payments/cashfree/callback`}
                    />
                  </div>
                </div>
              )}
              <p className="text-xs text-slate-600">
                {status.cf_webhook_configured
                  ? `✅ Cashfree (${status.cf_env}) webhook verification is active.`
                  : "⚠️ Configure CF_CLIENT_SECRET / CF_WEBHOOK_SECRET in .env."}
              </p>
            </div>
          )}

          {showRzp &&
            status &&
            status.payments_mode === "oauth" &&
            (!status.rzp_configured || !status.webhook_configured || !rzpOn) && (
              <div className="space-y-3 border-t border-slate-200 pt-5">
                <h3 className="font-display text-base font-bold text-slate-950">Razorpay Partner OAuth app settings</h3>
                <div>
                  <Label>Redirect URL (Callback)</Label>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <code className="truncate font-mono text-xs text-slate-800">
                      {status.oauth_redirect_uri || `${window.location.origin}/admin/payments/callback`}
                    </code>
                    <CopyButton
                      value={status.oauth_redirect_uri || `${window.location.origin}/admin/payments/callback`}
                    />
                  </div>
                </div>
                <div>
                  <Label>Webhook URL</Label>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <code className="truncate font-mono text-xs text-slate-800">
                      {status.webhook_url || `${window.location.origin}/webhooks/razorpay`}
                    </code>
                    <CopyButton value={status.webhook_url || `${window.location.origin}/webhooks/razorpay`} />
                  </div>
                </div>
                <p className="text-xs text-slate-600">
                  {status.webhook_configured
                    ? "✅ RZP_WEBHOOK_SECRET is configured."
                    : "⚠️ RZP_WEBHOOK_SECRET is not set yet in .env."}
                </p>
              </div>
            )}

          <ul className="space-y-2.5 border-t border-slate-200 pt-5 text-xs text-slate-600">
            {[
              "Direct payouts: Customer payments settle to your connected Cashfree / Razorpay account.",
              "Offline protection: Online pay pauses automatically if your Windows print agent is offline.",
              "1-click refunds: Issue instant refunds directly from the Orders tab when needed.",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2">
                <Check className="h-4 w-4 mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        onOpenChange={(open) => !open && setDisconnectTarget(null)}
        title={`Disconnect ${disconnectTarget === "cashfree" ? "Cashfree" : "Razorpay"}?`}
        description="Online payments through this gateway will stop for new customer orders until you reconnect."
        confirmLabel="Disconnect"
        variant="danger"
        busy={disconnectBusy}
        onConfirm={handleDisconnectConfirm}
      />
    </AdminLayout>
  );
}
