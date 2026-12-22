import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { Check, Minus, Pause, Play, Plus, Printer, QrCode, ShieldCheck, Timer, UploadCloud } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";
import { cn } from "@/lib/utils";

const STAGES = [
  {
    id: 0,
    num: "01",
    title: "Scan Counter QR",
    subtitle: "Walk-in customer scans your shop's QR standee (/s/demo-shop) — zero app install or login.",
    image: "/images/hero-autoprint.svg",
    imageAlt: "Customer scanning ScantoAutoPrint shop QR code",
    badge: "STEP 01 · QR SCAN",
    accent: "from-cyan-400 to-blue-500",
    rangeLabel: "0% – 25%",
  },
  {
    id: 1,
    num: "02",
    title: "Upload PDF & Price in INR",
    subtitle: "PDF, JPG & PNG files up to 20 MB are page-counted automatically with transparent B&W or Colour INR pricing.",
    image: "/images/shop-print.jpg",
    imageAlt: "Upload PDF or image documents at the print shop",
    badge: "STEP 02 · PDF UPLOAD",
    accent: "from-indigo-400 to-violet-500",
    rangeLabel: "25% – 55%",
  },
  {
    id: 2,
    num: "03",
    title: "Pay Direct via UPI or Cash",
    subtitle: "Customer pays directly to your Cashfree or Razorpay shop account via UPI, cards, or counter cash.",
    image: "/images/payments-upi.svg",
    imageAlt: "Direct Cashfree and Razorpay UPI payment settlement",
    badge: "STEP 03 · DIRECT UPI",
    accent: "from-violet-400 to-cyan-400",
    rangeLabel: "55% – 80%",
  },
  {
    id: 3,
    num: "04",
    title: "Silent Windows Auto-Print & 30m Wipe",
    subtitle: "Windows Agent routes B&W or Colour jobs silently in <3s and auto-deletes files after 30 minutes.",
    image: "/images/agent-setup.jpg",
    imageAlt: "Windows Print Agent connected to shop counter printer",
    badge: "STEP 04 · AUTO-PRINT",
    accent: "from-emerald-400 to-cyan-400",
    rangeLabel: "80% – 100%",
  },
] as const;

/**
 * Scroll-Scrubbed Video + Cross-Morphing Media Showcase:
 * As the user scrolls down this section, `/videos/autoprint-demo.mp4` scrubs frame-by-frame
 * with scroll progress while the active stage card & synced product image morph smoothly.
 */
export function ScrollCinemaStage() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rafRef = useRef<number | null>(null);
  const lastProgressRef = useRef(0);

  const [activeStage, setActiveStage] = useState(0);
  const [scrubMode, setScrubMode] = useState(true);
  const [videoDuration, setVideoDuration] = useState(10);
  const [progressPct, setProgressPct] = useState(0);

  const [demoMode, setDemoMode] = useState<"bw" | "color">("bw");
  const [demoCopies, setDemoCopies] = useState(2);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 26,
    restDelta: 0.001,
  });

  const barWidth = useTransform(smoothProgress, [0, 1], ["0%", "100%"]);
  const mediaScale = useTransform(smoothProgress, [0, 0.5, 1], [0.97, 1, 0.99]);

  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) setScrubMode(false);
  }, []);

  useMotionValueEvent(smoothProgress, "change", (val) => {
    const clamped = Math.max(0, Math.min(1, val));
    lastProgressRef.current = clamped;
    setProgressPct(Math.round(clamped * 100));

    if (clamped < 0.26) setActiveStage(0);
    else if (clamped < 0.56) setActiveStage(1);
    else if (clamped < 0.82) setActiveStage(2);
    else setActiveStage(3);

    if (!scrubMode) return;
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const targetTime = clamped * v.duration;
      if (!v.seeking && Math.abs(v.currentTime - targetTime) > 0.03) {
        try {
          v.currentTime = targetTime;
        } catch {
          // ignore seek error while loading
        }
      }
    });
  });

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (scrubMode) {
      v.pause();
    } else {
      v.play().catch(() => {});
    }
  }, [scrubMode]);

  function jumpToStage(idx: number) {
    setActiveStage(idx);
    const el = sectionRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const docTop = window.scrollY + rect.top;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const fractions = [0.06, 0.36, 0.66, 0.92];
    window.scrollTo({
      top: docTop + scrollable * (fractions[idx] ?? 0),
      behavior: "smooth",
    });
  }

  const stage = STAGES[activeStage] || STAGES[0];
  const demoTotal = (3 * demoCopies * (demoMode === "color" ? 10 : 2)).toFixed(2);

  return (
    <div ref={sectionRef} className="relative lg:min-h-[250vh]">
      <div className="lg:sticky lg:top-20">
        <div className="grid gap-6 lg:grid-cols-12 items-stretch">
          {/* Left: Scroll-Synced 4-Stage Rail + Live Controls */}
          <div className="flex flex-col justify-between gap-3 lg:col-span-5">
            <div className="space-y-2.5">
              {STAGES.map((st, idx) => {
                const isActive = idx === activeStage;
                const isPassed = idx < activeStage;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => jumpToStage(idx)}
                    className={cn(
                      "relative w-full overflow-hidden rounded-2xl border p-4 text-left transition-all",
                      isActive
                        ? "border-cyan-400/60 bg-slate-900/95 shadow-[0_0_30px_-10px_rgba(6,182,212,0.4)]"
                        : isPassed
                          ? "border-emerald-500/30 bg-slate-900/50"
                          : "border-slate-800/90 bg-slate-900/40 hover:border-slate-700"
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="cinema-active-rail"
                        transition={{ type: "spring", stiffness: 380, damping: 32 }}
                        className="absolute bottom-2.5 left-0 top-2.5 w-1 rounded-r-full bg-gradient-to-b from-cyan-400 to-indigo-500"
                      />
                    )}
                    <div className="flex items-center justify-between gap-2 pl-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            "font-mono text-xs font-bold",
                            isActive ? "text-cyan-300" : isPassed ? "text-emerald-400" : "text-slate-500"
                          )}
                        >
                          {st.num}
                        </span>
                        <span className="font-display text-sm font-bold text-white sm:text-base">{st.title}</span>
                      </div>
                      {isPassed ? (
                        <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                      ) : (
                        <span className="font-mono text-[10px] text-slate-500">{st.rangeLabel}</span>
                      )}
                    </div>
                    {isActive && (
                      <motion.p
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mt-1.5 pl-2 text-xs leading-relaxed text-slate-300"
                      >
                        {st.subtitle}
                      </motion.p>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Interactive Live Calculator synced alongside the scroll video */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Sample_Resume.pdf · 3 pages</span>
                <span className="font-display text-base font-bold text-cyan-300 tabular-nums">₹{demoTotal}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex rounded-xl border border-slate-800 bg-[#030712] p-1">
                  {(["bw", "color"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDemoMode(m)}
                      className={cn(
                        "relative flex-1 rounded-lg py-1 text-xs font-semibold transition-colors",
                        demoMode === m ? "text-white" : "text-slate-400 hover:text-white"
                      )}
                    >
                      {demoMode === m && (
                        <motion.span
                          layoutId="cinema-mode-pill"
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
          </div>

          {/* Right: Sticky Scroll-Scrubbed Video + Synced Product Photo Overlay */}
          <motion.div
            style={{ scale: mediaScale }}
            className="lg:col-span-7 flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-700/80 bg-slate-900/90 p-3 shadow-elevated backdrop-blur-md sm:p-4"
          >
            {/* Top Status & Mode Switcher */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" aria-hidden="true" />
                <span className="font-mono text-[11px] font-bold text-cyan-300">{stage.badge}</span>
              </div>
              <button
                type="button"
                onClick={() => setScrubMode((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-[#030712] px-3 py-1 font-mono text-[11px] font-semibold text-slate-200 hover:border-cyan-400/60 transition-colors"
              >
                {scrubMode ? <Play className="h-3 w-3 text-cyan-400" /> : <Pause className="h-3 w-3 text-emerald-400" />}
                <span>{scrubMode ? "Scroll-Scrubbing Active" : "Auto-Playing Video"}</span>
              </button>
            </div>

            {/* Video Viewport + Synced Morphing Image Inset */}
            <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-black">
              <video
                ref={videoRef}
                className="aspect-[16/10] w-full object-cover"
                muted
                loop={!scrubMode}
                playsInline
                preload="auto"
                poster="/images/hero-autoprint.svg"
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) setVideoDuration(d);
                }}
                aria-label="Scroll-scrubbed walkthrough of scanning QR, uploading PDF, paying via UPI, and printing"
              >
                <source src="/videos/autoprint-demo.mp4" type="video/mp4" />
              </video>

              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030712]/90 via-transparent to-transparent" />

              {/* Synced Morphing Product Photo / Visual Inset */}
              <div className="absolute bottom-3 left-3 right-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={stage.id}
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.96 }}
                    transition={{ duration: 0.25, ease: STUDIO_EASE }}
                    className="flex items-center gap-3 rounded-2xl border border-white/15 bg-[#030712]/85 p-2.5 backdrop-blur-md shadow-lg max-w-md"
                  >
                    <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-700 bg-white">
                      <img src={stage.image} alt={stage.imageAlt} className="h-full w-full object-cover" />
                    </div>
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        {activeStage === 0 && <QrCode className="h-3.5 w-3.5 text-cyan-400" />}
                        {activeStage === 1 && <UploadCloud className="h-3.5 w-3.5 text-indigo-400" />}
                        {activeStage === 2 && <ShieldCheck className="h-3.5 w-3.5 text-violet-400" />}
                        {activeStage === 3 && <Printer className="h-3.5 w-3.5 text-emerald-400" />}
                        <span className="truncate font-display text-xs font-bold text-white">{stage.title}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-300">{stage.subtitle}</p>
                    </div>
                  </motion.div>
                </AnimatePresence>

                <Badge tone={activeStage === 3 ? "good" : "brand"} className="self-start sm:self-end">
                  <Timer className="h-3 w-3" />
                  <span>{((progressPct / 100) * videoDuration).toFixed(1)}s / {videoDuration.toFixed(0)}s</span>
                </Badge>
              </div>
            </div>

            {/* Scroll Scrubbing Progress Scrubber */}
            <div className="mt-3 space-y-1.5 px-1">
              <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                <span>SCROLL PROGRESS · {progressPct}%</span>
                <span>01 QR → 02 PDF → 03 UPI → 04 PRINT</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                <motion.div
                  style={{ width: barWidth }}
                  className={cn("h-full rounded-full bg-gradient-to-r", stage.accent)}
                />
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/**
 * Dual-Row Opposing Scroll-Parallax Product Gallery Strip:
 * Images glide smoothly left and right as the user scrolls past.
 */
export function ScrollParallaxGallery() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });

  const xLeft = useTransform(scrollYProgress, [0, 1], ["4%", "-12%"]);
  const xRight = useTransform(scrollYProgress, [0, 1], ["-12%", "4%"]);

  const row1 = [
    { img: "/images/shop-print.jpg", tag: "CUSTOMER UPLOAD", title: "PDF, JPG & PNG up to 20 MB" },
    { img: "/images/payments-upi.svg", tag: "DIRECT SETTLEMENT", title: "Cashfree & Razorpay UPI", lightBg: true },
    { img: "/images/agent-setup.jpg", tag: "WINDOWS AGENT", title: "Silent B&W / Colour Routing" },
    { img: "/images/hero-autoprint.svg", tag: "QR STANDEE", title: "Zero App / Zero Customer Login", lightBg: true },
  ];

  const row2 = [
    { img: "/images/agent-setup.jpg", tag: "8-DIGIT PAIRING", title: "60s Offline Safety Lock" },
    { img: "/images/hero-autoprint.svg", tag: "30 MIN TTL", title: "Automatic File Deletion", lightBg: true },
    { img: "/images/shop-print.jpg", tag: "OWNER DASHBOARD", title: "1-Click Reprint & Refunds" },
    { img: "/images/payments-upi.svg", tag: "INR PRICING", title: "Plans from ₹99/month", lightBg: true },
  ];

  return (
    <div ref={ref} className="overflow-hidden border-b border-slate-800/80 bg-[#030712] py-12 space-y-5">
      <motion.div style={{ x: xLeft }} className="flex gap-5 px-4 w-max">
        {[...row1, ...row1].map((card, i) => (
          <div
            key={`r1-${i}`}
            className="flex w-72 shrink-0 items-center gap-3.5 rounded-2xl border border-slate-800 bg-slate-900/85 p-3 sm:w-80"
          >
            <div
              className={cn(
                "h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-700",
                card.lightBg ? "bg-white p-1" : "bg-slate-950"
              )}
            >
              <img src={card.img} alt={card.title} className="h-full w-full object-cover rounded-lg" />
            </div>
            <div className="min-w-0">
              <span className="block font-mono text-[10px] font-bold tracking-wider text-cyan-400">{card.tag}</span>
              <strong className="mt-0.5 block truncate text-sm font-bold text-white">{card.title}</strong>
            </div>
          </div>
        ))}
      </motion.div>

      <motion.div style={{ x: xRight }} className="flex gap-5 px-4 w-max">
        {[...row2, ...row2].map((card, i) => (
          <div
            key={`r2-${i}`}
            className="flex w-72 shrink-0 items-center gap-3.5 rounded-2xl border border-slate-800 bg-slate-900/85 p-3 sm:w-80"
          >
            <div
              className={cn(
                "h-16 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-700",
                card.lightBg ? "bg-white p-1" : "bg-slate-950"
              )}
            >
              <img src={card.img} alt={card.title} className="h-full w-full object-cover rounded-lg" />
            </div>
            <div className="min-w-0">
              <span className="block font-mono text-[10px] font-bold tracking-wider text-indigo-400">{card.tag}</span>
              <strong className="mt-0.5 block truncate text-sm font-bold text-white">{card.title}</strong>
            </div>
          </div>
        ))}
      </motion.div>
    </div>
  );
}
