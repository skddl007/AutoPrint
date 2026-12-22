import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { KeyRound, Monitor, Printer } from "lucide-react";
import { API, type SetupStatus } from "@/lib/api";
import { AdminLayout } from "@/components/layouts/AdminLayout";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { CopyButton } from "@/components/ui/CopyButton";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";

export function OwnerAgentPage() {
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [pair, setPair] = useState<{ code: string; expires_at: string } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [genBusy, setGenBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = () => API.me().then(setStatus).catch(() => {});
    load();
    const timer = window.setInterval(load, 5000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!pair) return;
    const update = () => {
      const left = Math.floor((new Date(pair.expires_at).getTime() - Date.now()) / 1000);
      setSecondsLeft(Math.max(0, left));
    };
    update();
    const t = window.setInterval(update, 1000);
    return () => clearInterval(t);
  }, [pair]);

  async function handleGenerate() {
    setError("");
    setGenBusy(true);
    try {
      const res = await API.pairingCode();
      setPair(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate pairing code");
    } finally {
      setGenBusy(false);
    }
  }

  const online = Boolean(status?.agent_online);
  const codeActive = Boolean(pair && secondsLeft > 0);
  const displayCode = codeActive && pair ? `${pair.code.slice(0, 4)} ${pair.code.slice(4)}` : "---- ----";

  return (
    <AdminLayout active="agent">
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-950 sm:text-3xl">Windows print agent</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Connect your shop PC so paid ScantoAutoPrint jobs route to your printers silently in the background.
          </p>
        </div>
        {status && (
          <Badge tone={online ? "good" : "bad"} dot>
            {online ? "Online" : "Offline"}
          </Badge>
        )}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: STUDIO_EASE }}
        className="grid gap-6 lg:grid-cols-2"
      >
        <Card className="space-y-5">
          <CardHeader className="mb-0">
            <CardTitle>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <Printer className="h-4 w-4" aria-hidden="true" />
              </span>
              Connected PC &amp; printers
            </CardTitle>
          </CardHeader>

          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-paper-50">
            <img
              src="/images/agent-setup.jpg"
              alt="Windows PC connected to ScantoAutoPrint printer"
              className="h-44 w-full object-cover"
            />
          </div>

          <div
            className={`flex items-start gap-3 rounded-xl border p-4 ${
              online ? "border-emerald-200 bg-emerald-50" : "border-rose-200 bg-rose-50"
            }`}
          >
            <Monitor className={`h-5 w-5 mt-0.5 shrink-0 ${online ? "text-emerald-600" : "text-rose-600"}`} />
            <div>
              <strong className="block text-sm font-bold text-zinc-950">
                {!status ? "Checking agent status…" : online ? "Agent online and ready" : "Agent offline"}
              </strong>
              <span className="text-xs text-zinc-600">
                {!status
                  ? "Polling shop connection every 5 seconds."
                  : online
                    ? "Paid print jobs within your page limit will print automatically."
                    : "Start the Windows agent on your shop PC and select a B&W printer."}
              </span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 bg-paper-50 px-3.5 py-3">
              <small className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Black &amp; White printer
              </small>
              <span className="mt-1 block text-sm font-bold text-zinc-950">
                {status?.printers?.bw || "Not selected"}
              </span>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-paper-50 px-3.5 py-3">
              <small className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Colour printer
              </small>
              <span className="mt-1 block text-sm font-bold text-zinc-950">
                {status?.printers?.color || "Not set"}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-700">
            {status?.test_printed
              ? "✅ Test page printed successfully"
              : "⬜ Test page not printed yet — run Save and test print in the agent."}
          </div>
        </Card>

        <Card className="space-y-5">
          <CardHeader className="mb-0">
            <CardTitle>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              </span>
              Pair this shop&apos;s PC
            </CardTitle>
          </CardHeader>

          <p className="text-sm text-zinc-600">
            Enter this 8-digit code in the ScantoAutoPrint Windows agent. It works once, expires in 10 minutes, and
            replaces any previously paired PC (max 5 codes/hour).
          </p>

          <div className="rounded-2xl border border-zinc-800 bg-obsidian-950 bg-obsidian-grid p-6 text-center text-white">
            <motion.div
              key={displayCode}
              initial={{ opacity: 0.6, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              className="font-mono text-3xl font-extrabold tracking-[0.22em] text-white tabular-nums sm:text-4xl"
            >
              {displayCode}
            </motion.div>
            <p className="mt-2 font-mono text-xs text-zinc-400">
              {!pair
                ? "Click below to generate a one-time pairing code."
                : codeActive
                  ? `Expires in ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`
                  : "Code expired. Generate a new one."}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={handleGenerate} disabled={genBusy} className="flex-1">
              {genBusy ? "Generating…" : "Generate new code"}
            </Button>
            <CopyButton
              value={codeActive && pair ? pair.code : ""}
              label="Copy code"
              copiedLabel="Copied!"
              size="md"
              disabled={!codeActive}
            />
          </div>

          {error && <AlertBanner tone="err" message={error} />}

          <ol className="space-y-3 border-t border-zinc-100 pt-5 text-sm leading-relaxed text-zinc-600">
            <li>
              <strong className="block text-zinc-950">1. Generate a code</strong>
              Click <em>Generate new code</em> above to get a fresh 8-digit pairing code.
            </li>
            <li>
              <strong className="block text-zinc-950">2. Connect in the Windows Agent</strong>
              Open the QR Print Agent app on your shop PC, paste the code, and click <em>Connect</em>.
            </li>
            <li>
              <strong className="block text-zinc-950">3. Pick printers &amp; test print</strong>
              Select your Black &amp; White (and optional Colour) printer, then click <em>Save and test print</em>.
            </li>
          </ol>
        </Card>
      </motion.div>
    </AdminLayout>
  );
}
