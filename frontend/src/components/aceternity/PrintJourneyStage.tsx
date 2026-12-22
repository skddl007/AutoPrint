import { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { Check, FileText, Minus, Plus, Printer, QrCode, RotateCcw, ShieldCheck, Timer, Zap } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CardSpotlight } from "@/components/aceternity/CardEffects";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";
import { cn } from "@/lib/utils";

export type PrintPhase = "idle" | "queued" | "printing" | "done";

/**
 * Detailed animated Counter Printer hardware object:
 * - Incoming PDF sheet drops into top feed tray
 * - Cyan printhead laser sweeps during printing
 * - Printed A4 sheet slides out onto the front output tray and stops cleanly
 */
export function PrinterObject({
  phase,
  mode,
  copies,
  pages = 3,
}: {
  phase: PrintPhase;
  mode: "bw" | "color";
  copies: number;
  pages?: number;
}) {
  const isBusy = phase === "queued" || phase === "printing";
  const isDone = phase === "done";

  return (
    <div className="relative mx-auto flex w-full max-w-sm flex-col items-center py-2 select-none">
      {/* Top Feed Tray + Incoming PDF entering printer */}
      <div className="relative flex h-24 w-48 items-end justify-center overflow-hidden">
        <div className="absolute bottom-0 h-10 w-40 rounded-t-xl border border-b-0 border-slate-700 bg-slate-900/90" />
        <motion.div
          initial={false}
          animate={{
            y: phase === "idle" ? -4 : phase === "queued" ? 18 : 42,
            opacity: isDone ? 0 : phase === "idle" ? 0.9 : 1,
            scale: isBusy ? 0.96 : 1,
          }}
          transition={{ duration: 0.55, ease: STUDIO_EASE }}
          className="relative z-10 flex h-20 w-28 flex-col justify-between rounded-t-lg border border-indigo-400/50 bg-white p-2.5 shadow-lg"
        >
          <div className="flex items-center justify-between">
            <span className="rounded bg-rose-100 px-1 py-0.5 font-mono text-[8px] font-bold text-rose-700">PDF</span>
            <span className="font-mono text-[8px] font-semibold text-slate-500">{pages}p</span>
          </div>
          <div className="space-y-1">
            <div className="h-1 w-full rounded bg-slate-800" />
            <div className="h-1 w-4/5 rounded bg-slate-300" />
            <div className="h-1 w-3/5 rounded bg-slate-300" />
          </div>
          <div className="font-mono text-[8px] font-bold text-indigo-700">
            {mode === "color" ? "COLOUR" : "B&W"} · {copies}×
          </div>
        </motion.div>
      </div>

      {/* Main Printer Chassis */}
      <div className="relative z-20 w-full rounded-3xl border border-slate-700/90 bg-gradient-to-b from-slate-800 to-slate-950 p-4 shadow-[0_22px_55px_-15px_rgba(6,182,212,0.35)]">
        {/* Top Slot Line */}
        <div className="mx-auto mb-3 h-1.5 w-36 rounded-full bg-black/80 shadow-inner" />

        <div className="flex items-center justify-between gap-3">
          {/* Status Display */}
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-700/80 bg-[#030712] px-3 py-2 flex-1">
            <Printer
              className={cn(
                "h-5 w-5 shrink-0 transition-colors",
                isDone ? "text-emerald-400" : isBusy ? "text-cyan-400" : "text-slate-400"
              )}
            />
            <div className="min-w-0">
              <span className="block font-mono text-[9px] uppercase tracking-wider text-slate-400">
                WINDOWS AGENT
              </span>
              <span className="block truncate font-mono text-[11px] font-bold text-white">
                {isDone
                  ? "SENT TO PRINTER ✓"
                  : phase === "printing"
                    ? "PRINTING PAGES…"
                    : phase === "queued"
                      ? "JOB RECEIVED (<3s)"
                      : "PRINTER ONLINE"}
              </span>
            </div>
          </div>

          {/* CMYK + Power LED */}
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-cyan-400" />
              <span className="h-2 w-2 rounded-full bg-pink-500" />
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span className="h-2 w-2 rounded-full bg-slate-200" />
            </div>
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                isDone
                  ? "bg-emerald-400 shadow-[0_0_10px_#10b981]"
                  : isBusy
                    ? "bg-cyan-400 animate-ping"
                    : "bg-emerald-500/70"
              )}
            />
          </div>
        </div>

        {/* Printhead Sweeping Laser Bar during Printing */}
        <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-slate-900 border border-slate-800">
          {phase === "printing" && (
            <motion.div
              animate={{ x: ["-30%", "130%", "-30%"] }}
              transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
              className="h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-cyan-400 to-transparent"
            />
          )}
          {isDone && <div className="h-full w-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400" />}
        </div>

        {/* Front Output Slot */}
        <div className="mt-3 h-2 w-full rounded-full bg-black/90 border-t border-slate-700/60" />
      </div>

      {/* Output Paper Tray + Printed Sheet Sliding Out & Stopping */}
      <div className="relative -mt-1 flex h-28 w-56 items-start justify-center overflow-hidden">
        <div className="absolute top-0 h-5 w-48 rounded-b-2xl border border-t-0 border-slate-700 bg-slate-900/90" />
        <motion.div
          initial={false}
          animate={{
            y: isDone ? 10 : phase === "printing" ? -14 : -92,
            opacity: isDone || phase === "printing" ? 1 : 0,
          }}
          transition={{ type: "spring", stiffness: 170, damping: 20 }}
          className="relative z-10 w-40 rounded-b-xl border border-t-0 border-slate-300 bg-white p-3 text-slate-900 shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
            <span className="font-mono text-[9px] font-bold text-indigo-700">Sample_Resume.pdf</span>
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="mt-2 space-y-1.5">
            <div className="h-1.5 w-28 rounded bg-slate-900" />
            <div className="h-1 w-full rounded bg-slate-300" />
            <div className="h-1 w-5/6 rounded bg-slate-300" />
          </div>
          <div className="mt-2.5 flex items-center justify-between font-mono text-[8px] font-bold text-slate-500">
            <span>{mode === "color" ? "COLOUR" : "B&W"}</span>
            <span>{copies}× A4 READY</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

/**
 * Aceternity TracingBeam + Travelling Print Object Journey:
 * As you scroll from top to bottom, the glowing beam and animated PDF packet travel
 * down the vertical rail and stop at each checkpoint down to the PrinterObject!
 */
export function TracingPrintJourney() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 0.65", "end 0.78"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  const beamHeight = useTransform(smoothProgress, [0, 1], ["0%", "100%"]);
  const packetTop = useTransform(smoothProgress, [0, 1], ["2%", "94%"]);

  const [scrollStage, setScrollStage] = useState<number>(0);
  const [demoMode, setDemoMode] = useState<"bw" | "color">("bw");
  const [demoCopies, setDemoCopies] = useState<number>(2);
  const [printPhase, setPrintPhase] = useState<PrintPhase>("idle");

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (latest < 0.25) setScrollStage(0);
    else if (latest < 0.52) setScrollStage(1);
    else if (latest < 0.78) setScrollStage(2);
    else setScrollStage(3);
  });

  const demoPages = 3;
  const demoRate = demoMode === "color" ? 10 : 2;
  const demoTotal = (demoPages * Math.min(20, Math.max(1, demoCopies)) * demoRate).toFixed(2);

  function triggerPrintSequence() {
    setPrintPhase("queued");
    window.setTimeout(() => setPrintPhase("printing"), 650);
    window.setTimeout(() => setPrintPhase("done"), 1850);
  }

  return (
    <div ref={containerRef} className="relative mx-auto mt-12 max-w-5xl">
      {/* Vertical Aceternity TracingBeam + Travelling Document Object */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-10 left-5 top-4 z-10 w-1 md:left-1/2 md:-translate-x-1/2"
      >
        {/* Track */}
        <div className="h-full w-full rounded-full bg-slate-800/90" />
        {/* Illuminated Beam */}
        <motion.div
          style={{ height: beamHeight }}
          className="absolute left-0 top-0 w-full rounded-full bg-gradient-to-b from-cyan-400 via-indigo-500 to-emerald-400 shadow-[0_0_16px_rgba(6,182,212,0.7)]"
        />
        {/* Travelling Document Object moving from top to final Printer stop */}
        <motion.div
          style={{ top: packetTop }}
          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/80 bg-[#060B19] text-cyan-300 shadow-[0_0_24px_rgba(6,182,212,0.7)]">
            <FileText className="h-4 w-4" />
          </div>
        </motion.div>
      </div>

      {/* 4 Checkpoints Stopping at Each Required Place */}
      <div className="space-y-10 pl-14 md:pl-0">
        {/* STEP 01: Scan Counter QR */}
        <div className="grid items-center gap-6 md:grid-cols-2 md:gap-14">
          <div className="md:text-right">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              Checkpoint 01 · Top Entry
            </span>
            <h3 className="mt-1.5 font-display text-2xl font-bold text-white">1. Scan Counter QR</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Walk-in customer scans your shop&apos;s QR standee (<code className="text-cyan-300">/s/demo-shop</code>).
              Opens immediately in any phone browser with zero app download or login.
            </p>
          </div>
          <CardSpotlight
            glowColor="rgba(6, 182, 212, 0.25)"
            className={cn(
              "transition-all duration-300",
              scrollStage >= 0 ? "border-cyan-400/50 shadow-glow" : ""
            )}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-cyan-400/40 bg-white p-2">
                  <motion.div
                    animate={{ y: ["0%", "360%", "0%"] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
                    className="pointer-events-none absolute inset-x-1 top-1 h-0.5 bg-indigo-600"
                  />
                  <QrCode className="h-11 w-11 text-slate-950" />
                </div>
                <div>
                  <strong className="block text-sm font-bold text-white">Demo Copy Centre</strong>
                  <span className="font-mono text-xs text-cyan-300">/s/demo-shop</span>
                </div>
              </div>
              <Badge tone="good">Ready</Badge>
            </div>
          </CardSpotlight>
        </div>

        {/* STEP 02: Upload PDF & Calculate INR */}
        <div className="grid items-center gap-6 md:grid-cols-2 md:gap-14">
          <div className="order-2 md:order-1">
            <CardSpotlight
              glowColor="rgba(99, 102, 241, 0.25)"
              className={cn(scrollStage >= 1 ? "border-indigo-400/50" : "")}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-2 py-1 font-mono text-[11px] font-bold text-rose-300">
                      PDF
                    </span>
                    <div>
                      <strong className="block text-sm text-white">Sample_Resume.pdf</strong>
                      <span className="text-xs text-slate-400">3 pages · A4 auto-fit</span>
                    </div>
                  </div>
                  <span className="font-display text-lg font-bold text-cyan-300 tabular-nums">₹{demoTotal}</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex rounded-xl border border-slate-800 bg-[#030712] p-1">
                    {(["bw", "color"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setDemoMode(m)}
                        className={cn(
                          "relative flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors",
                          demoMode === m ? "text-white" : "text-slate-400 hover:text-white"
                        )}
                      >
                        {demoMode === m && (
                          <motion.span
                            layoutId="journey-mode-pill"
                            transition={{ type: "spring", stiffness: 450, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-indigo-600"
                          />
                        )}
                        <span className="relative z-10">{m === "bw" ? "B&W ₹2" : "Colour ₹10"}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#030712] px-3">
                    <button
                      type="button"
                      aria-label="Decrease copies"
                      onClick={() => setDemoCopies((c) => Math.max(1, c - 1))}
                      className="text-slate-300 hover:text-white"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono text-xs font-bold text-white tabular-nums">
                      {demoCopies} {demoCopies === 1 ? "copy" : "copies"}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase copies"
                      onClick={() => setDemoCopies((c) => Math.min(20, c + 1))}
                      className="text-slate-300 hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </CardSpotlight>
          </div>
          <div className="order-1 md:order-2">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-indigo-400">
              Checkpoint 02 · File &amp; Rate
            </span>
            <h3 className="mt-1.5 font-display text-2xl font-bold text-white">2. Upload &amp; Auto-Price in INR</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              PDFs, JPGs, and PNGs up to 20 MB are page-counted automatically. Customers pick Black &amp; White or Colour
              and see the exact INR total before paying.
            </p>
          </div>
        </div>

        {/* STEP 03: Pay via UPI or Cash */}
        <div className="grid items-center gap-6 md:grid-cols-2 md:gap-14">
          <div className="md:text-right">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              Checkpoint 03 · Direct Settlement
            </span>
            <h3 className="mt-1.5 font-display text-2xl font-bold text-white">3. Pay via UPI or Counter Cash</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Payments settle directly into your Cashfree or Razorpay shop account. Click below to send this test job
              straight down to the Counter Printer object.
            </p>
          </div>
          <CardSpotlight
            glowColor="rgba(16, 185, 129, 0.24)"
            className={cn(scrollStage >= 2 ? "border-emerald-400/50" : "")}
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-300">Instant UPI Total</span>
                <b className="font-display text-xl font-bold text-white tabular-nums">₹{demoTotal}</b>
              </div>
              <div className="flex gap-2">
                <Button fullWidth onClick={triggerPrintSequence}>
                  <Zap className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {printPhase === "done"
                      ? `Paid ₹${demoTotal} · Print Again`
                      : printPhase === "idle"
                        ? `Pay ₹${demoTotal} & Send to Printer ↓`
                        : "Sending Job to Printer…"}
                  </span>
                </Button>
                {printPhase !== "idle" && (
                  <Button variant="darkOutline" size="icon" aria-label="Reset printer demo" onClick={() => setPrintPhase("idle")}>
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </div>
          </CardSpotlight>
        </div>

        {/* STEP 04: Final Destination — Physical Printer Object */}
        <div className="grid items-center gap-6 md:grid-cols-2 md:gap-14">
          <div className="order-2 md:order-1">
            <CardSpotlight
              glowColor="rgba(16, 185, 129, 0.28)"
              className="border-emerald-500/40 bg-[#050B18]/95"
            >
              <PrinterObject
                phase={printPhase === "idle" && scrollStage >= 3 ? "done" : printPhase}
                mode={demoMode}
                copies={demoCopies}
                pages={demoPages}
              />
            </CardSpotlight>
          </div>

          <div className="order-1 md:order-2 space-y-3">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-emerald-400">
              Final Stop · Counter Hardware
            </span>
            <h3 className="font-display text-2xl font-bold text-white">4. Silent Auto-Print &amp; 30m Wipe</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              The travelling document stops right at your shop&apos;s Windows Print Agent, prints silently on your B&amp;W
              or Colour printer in under 3 seconds, and schedules automatic deletion after 30 minutes.
            </p>
            <AnimatePresence mode="wait">
              <motion.div
                key={printPhase === "done" || scrollStage >= 3 ? "ready" : "waiting"}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300"
              >
                {printPhase === "done" || scrollStage >= 3 ? (
                  <>
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Printed at counter · 30:00 privacy auto-delete active</span>
                  </>
                ) : (
                  <>
                    <Timer className="h-4 w-4 shrink-0" />
                    <span>Click &quot;Pay &amp; Send to Printer&quot; or scroll here to complete</span>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
