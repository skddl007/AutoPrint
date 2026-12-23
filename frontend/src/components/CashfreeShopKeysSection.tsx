import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { API } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Input";

interface CashfreeShopKeysSectionProps {
  cfEnv: "sandbox" | "production";
  active?: boolean;
  saved?: boolean;
  payoutSummary?: string | null;
  defaultOpen?: boolean;
  idPrefix?: string;
  switchBusy?: boolean;
  onSwitch?: () => Promise<void> | void;
  onSuccess: (message: string) => Promise<void> | void;
  onError?: (message: string) => void;
}

export function CashfreeShopKeysSection({
  cfEnv,
  active = false,
  saved = false,
  payoutSummary,
  defaultOpen = false,
  idPrefix = "cf-own",
  switchBusy = false,
  onSwitch,
  onSuccess,
  onError,
}: CashfreeShopKeysSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await API.connectCashfree({
        mode: "shop_keys",
        client_id: clientId.trim(),
        client_secret: clientSecret.trim(),
      });
      setClientSecret("");
      await onSuccess("Cashfree API keys verified and connected!");
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Failed to verify Cashfree keys");
    } finally {
      setBusy(false);
    }
  }

  const envLabel = cfEnv === "production" ? "Production" : "Sandbox";

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-slate-600" aria-hidden="true" />
          <h4 className="font-display text-sm font-bold text-slate-950">Own Cashfree Account (API Keys)</h4>
        </div>
        {active ? (
          <Badge tone="good" dot>
            Active
          </Badge>
        ) : saved ? (
          <Badge tone="neutral">Saved</Badge>
        ) : null}
      </div>

      <p className="text-xs text-slate-600">
        {active
          ? `Connected with your own Cashfree keys (${payoutSummary || "verified"}). Update your keys anytime.`
          : saved
            ? `Saved Cashfree keys (${payoutSummary || "verified"}). Switch to this mode anytime or update your keys below.`
            : `Have your own Cashfree ${envLabel} merchant account? Connect your own App ID & Secret Key directly (encrypted at rest).`}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        {saved && !active && onSwitch && (
          <Button type="button" fullWidth disabled={switchBusy} onClick={onSwitch}>
            {switchBusy ? "Switching…" : "Switch to own Cashfree keys"}
          </Button>
        )}
        <Button
          type="button"
          fullWidth
          variant={open ? "outline" : saved && !active ? "outline" : "secondary"}
          onClick={() => setOpen((v) => !v)}
        >
          {open
            ? "Hide Cashfree API key fields"
            : active || saved
              ? "Update own Cashfree account keys"
              : "Setup own Cashfree account keys"}
        </Button>
      </div>

      {open && (
        <form onSubmit={handleSubmit} className="space-y-3 border-t border-slate-200 pt-3">
          <div>
            <Label htmlFor={`${idPrefix}-client-id`}>Cashfree App ID (x-client-id)</Label>
            <Input
              id={`${idPrefix}-client-id`}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="TEST... or live App ID"
              required
            />
          </div>
          <div>
            <Label htmlFor={`${idPrefix}-client-secret`}>Cashfree Secret Key (x-client-secret)</Label>
            <Input
              id={`${idPrefix}-client-secret`}
              type="password"
              value={clientSecret}
              onChange={(e) => setClientSecret(e.target.value)}
              placeholder="cfsk_..."
              required
            />
          </div>
          <Button type="submit" fullWidth disabled={busy}>
            {busy ? "Verifying…" : active || saved ? "Update & activate Cashfree keys" : "Verify & connect Cashfree keys"}
          </Button>
        </form>
      )}
    </div>
  );
}
