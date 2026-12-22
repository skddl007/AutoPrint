import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ChevronDown,
  FileText,
  Landmark,
  Pause,
  Play,
  Printer,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Timer,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { SeoHead, SITE_URL } from "@/components/SeoHead";
import { BackgroundBeams, Spotlight } from "@/components/aceternity/Spotlight";
import { ContainerScroll } from "@/components/aceternity/ContainerScroll";
import { CardSpotlight, HoverEffectGrid, MovingBorderFrame } from "@/components/aceternity/CardEffects";
import { ScrollCinemaStage, ScrollParallaxGallery } from "@/components/aceternity/ScrollCinemaStage";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Reveal, STUDIO_EASE } from "@/components/ui/MotionPrimitives";
import { cn } from "@/lib/utils";

const FAQS = [
  {
    q: "Do customers need to install an app or create an account?",
    a: "No. Scanning the shop's QR code opens ScantoAutoPrint directly in the phone's browser. Tracking links use a private order token in the URL so customers can follow status without logging in.",
  },
  {
    q: "What happens to uploaded PDFs and photos after printing?",
    a: "ScantoAutoPrint automatically deletes customer documents 30 minutes after the order's last state change—both from cloud/server storage and from the shop PC's temporary print folder.",
  },
  {
    q: "What if a shop's printer is offline when a customer scans the QR?",
    a: "Online payment is automatically disabled whenever the shop's Windows Print Agent has not checked in within 60 seconds, preventing customers from paying online for an offline printer.",
  },
  {
    q: "How do shop owners receive online payments?",
    a: "Owners connect Cashfree (UPI/Bank payout or API keys) or their Razorpay account via OAuth in the Payments tab. Customer payments settle directly to the shop.",
  },
  {
    q: "Is ScantoAutoPrint safe for eMitra Kendra & CSC Digital Seva PCs?",
    a: "Yes. Customers never plug pendrives into your eMitra or CSC computer and never need your personal WhatsApp. The lightweight Windows Print Agent runs quietly alongside SSO/Digital Seva portals and routes only paid print jobs.",
  },
  {
    q: "Which printers and document types are supported?",
    a: "Any printer installed on Windows 10/11 (HP, Canon, Epson, Brother, Ricoh laser or ink-tank) is supported. Customers can upload PDF, JPG, and PNG files up to 20 MB and 500 pages—ideal for certificates, forms, receipts, resumes, and notes.",
  },
];

const TARGET_COUNTERS = [
  {
    id: "emitra",
    priority: "Highest Priority · Rajasthan",
    badgeTone: "good" as const,
    icon: Landmark,
    title: "eMitra Kendra Owners",
    subtitle: "Rajasthan operators printing certificates, forms & receipts",
    desc: "Keep your eMitra SSO PC safe from customer pendrives and WhatsApp clutter. Walk-in citizens scan your QR standee to print Bonafide, Caste, Income, Jan Aadhaar, Ration Card & exam forms automatically.",
    bullets: [
      "Zero USB virus risk on your eMitra & biometric PC",
      "Instant INR page count for certificates & receipts",
      "30-minute auto-delete for sensitive citizen IDs",
    ],
    cta: "eMitra Auto-Print Guide",
    href: "/emitra-printing",
    featured: true,
  },
  {
    id: "csc",
    priority: "Digital Public Services",
    badgeTone: "brand" as const,
    icon: Building2,
    title: "Jan Seva Kendra / CSC Owners",
    subtitle: "Operators delivering citizen & Digital Seva services",
    desc: "Serve citizens faster without pausing Digital Seva form entry. Accept direct UPI or counter cash for Aadhaar/PAN slips, Ayushman cards, Bhulekh copies, scholarship forms, and banking receipts.",
    bullets: [
      "No sharing personal WhatsApp with walk-in visitors",
      "Direct UPI settlement to your CSC bank account",
      "Separate B&W and Colour printer routing",
    ],
    cta: "Jan Seva / CSC Solution",
    href: "/jan-seva-kendra-printing",
    featured: false,
  },
  {
    id: "xerox",
    priority: "Automated Print Shops",
    badgeTone: "neutral" as const,
    icon: Printer,
    title: "Xerox & Cybercafe Owners",
    subtitle: "Small businesses automating walk-in document printing",
    desc: "Eliminate manual file downloads during peak hours. Students and walk-in customers scan your QR to print resumes, college notes, admit cards, and photos—paying upfront before paper is printed.",
    bullets: [
      "Supports PDF, JPG & PNG up to 20 MB (500 pages)",
      "Large-job approval guard & 1-click Reprint fallback",
      "Starts at ₹99/month after 10 free trial prints",
    ],
    cta: "Xerox & Cybercafe Guide",
    href: "/xerox-cybercafe-printing",
    featured: false,
  },
];

const HOME_JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "ScantoAutoPrint",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Windows 10, Windows 11, Web",
    url: `${SITE_URL}/`,
    description:
      "QR self-service auto-printing software for Rajasthan eMitra Kendras, Jan Seva Kendra / CSC Digital Seva centers, Xerox shops, and cybercafes.",
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "INR",
      lowPrice: "0",
      highPrice: "999",
      offerCount: "4",
    },
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  },
];

const ROLE_ITEMS = [
  {
    id: "customers",
    badge: "Customers",
    tone: "good" as const,
    icon: Smartphone,
    title: "Scan & track live",
    desc: "Scan any ScantoAutoPrint QR sticker to upload documents, choose copies & colour mode, pay safely, and watch live print progress from your browser.",
    cta: "Enter a shop code above",
    action: "focus" as const,
  },
  {
    id: "owners",
    badge: "Shop Owners",
    tone: "brand" as const,
    icon: FileText,
    title: "Control queue & rates",
    desc: "Approve cash or oversized orders, issue refunds, reprint failed pages, print your shop QR standee, and pair your Windows PC in minutes.",
    cta: "Owner login",
    href: "/admin/login.html",
  },
  {
    id: "trial",
    badge: "Start Free Trial",
    tone: "warn" as const,
    icon: Zap,
    title: "Register in 60 seconds",
    desc: "Create your shop account directly and get 10 free prints. Continue after trial with plans starting at ₹99/month (₹549/6 mo · ₹999/yr).",
    cta: "Register your shop free",
    href: "/admin/register.html",
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const [slugInput, setSlugInput] = useState("");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      v.pause();
      setPaused(true);
    }
  }, []);

  function handleFinderSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = slugInput.trim();
    if (!raw) return;
    const slug = raw.replace(/^.*\/s\//, "").replace(/^.*slug=/, "").split(/[?#&/]/)[0].trim();
    if (slug) navigate(`/s/${encodeURIComponent(slug)}`);
  }

  function toggleMute() {
    const v = videoRef.current;
    if (!v) return;
    if (v.muted) {
      v.currentTime = 0;
      v.muted = false;
      v.play().catch(() => {});
      setMuted(false);
      setPaused(false);
    } else {
      v.muted = true;
      setMuted(true);
    }
  }

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  }

  return (
    <PublicLayout>
      <SeoHead
        title="ScantoAutoPrint — QR Auto-Print Software for eMitra, CSC Jan Seva Kendra & Xerox Shops"
        description="Automate walk-in document printing for Rajasthan eMitra Kendras, Jan Seva Kendra / CSC centers, and Xerox & cybercafes. Customers scan your counter QR, upload PDFs, pay via UPI or cash, and print silently."
        path="/"
        keywords="eMitra print software, eMitra Kendra auto print Rajasthan, Jan Seva Kendra print software, CSC Digital Seva printing automation, Xerox shop auto print software, cybercafe QR printing India"
        structuredData={HOME_JSON_LD}
      />
      {/* HERO: Centered Monumental Aceternity Spotlight + BackgroundBeams + 3D ContainerScroll */}
      <section className="relative overflow-hidden border-b border-slate-800/80 bg-[#030712] bg-grid-dark pt-14 pb-16 sm:pt-20 sm:pb-24">
        <Spotlight className="-top-40 left-0 md:left-44 md:-top-20" fill="rgba(99, 102, 241, 0.34)" />
        <Spotlight className="-top-20 right-0 md:right-20" fill="rgba(6, 182, 212, 0.18)" />
        <BackgroundBeams className="opacity-70" />

        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mx-auto max-w-3xl text-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: STUDIO_EASE }}
              className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-4 py-1.5 backdrop-blur-md"
            >
              <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" aria-hidden="true" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                QR auto-print for eMitra, Jan Seva / CSC &amp; Xerox counters
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.52, delay: 0.06, ease: STUDIO_EASE }}
              className="mt-6 font-display text-4xl font-extrabold tracking-tight text-white sm:text-6xl lg:text-[66px] lg:leading-[1.04]"
            >
              Scan, pay &amp; print{" "}
              <span className="bg-gradient-to-r from-cyan-300 via-indigo-400 to-emerald-300 bg-clip-text text-transparent">
                automatically.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.12, ease: STUDIO_EASE }}
              className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg"
            >
              Built for <strong className="text-white">eMitra Kendras (Rajasthan)</strong>,{" "}
              <strong className="text-white">Jan Seva / CSC centers</strong>, and{" "}
              <strong className="text-white">Xerox &amp; cybercafes</strong>. Customers scan your counter QR, upload
              certificates, forms, or PDFs, pay by UPI or cash, and jobs print silently—no WhatsApp or pendrive needed.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.18, ease: STUDIO_EASE }}
              className="mt-8 flex flex-wrap items-center justify-center gap-3.5"
            >
              <MovingBorderFrame>
                <Link
                  to="/admin/register.html"
                  className="inline-flex h-12 items-center gap-2 px-6 text-[15px] font-semibold text-white hover:text-cyan-200 transition-colors"
                >
                  <span>Register your shop (10 Free Prints)</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </MovingBorderFrame>
              <Link to="/admin/login.html" className={buttonVariants({ variant: "darkOutline", size: "lg" })}>
                Owner login
              </Link>
            </motion.div>

            {/* Centered Glass Shop Finder */}
            <motion.form
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.24, ease: STUDIO_EASE }}
              onSubmit={handleFinderSubmit}
              aria-label="Open a shop print page by code"
              className="mx-auto mt-7 flex max-w-lg items-center gap-2 rounded-2xl border border-slate-700/80 bg-slate-900/80 p-1.5 backdrop-blur-md shadow-glow focus-within:border-cyan-400/70 transition-colors"
            >
              <QrCode className="ml-3 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
              <input
                id="shop-slug"
                type="text"
                value={slugInput}
                onChange={(e) => setSlugInput(e.target.value)}
                placeholder="Have a shop code or /s/ link? Enter it here…"
                autoComplete="off"
                className="w-full bg-transparent px-2 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none"
              />
              <Button type="submit" size="md" variant="primary">
                Open shop
              </Button>
            </motion.form>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.3 }}
              className="mx-auto mt-8 grid max-w-lg grid-cols-3 gap-4 border-t border-slate-800/80 pt-6"
            >
              <div>
                <strong className="block font-display text-xl font-bold text-white">0 Apps</strong>
                <span className="text-xs text-slate-400">No customer login</span>
              </div>
              <div>
                <strong className="block font-display text-xl font-bold text-cyan-300">Direct UPI</strong>
                <span className="text-xs text-slate-400">Cashfree &amp; Razorpay</span>
              </div>
              <div>
                <strong className="block font-display text-xl font-bold text-emerald-300">30 Min TTL</strong>
                <span className="text-xs text-slate-400">Auto-deleted files</span>
              </div>
            </motion.div>
          </div>

          {/* Aceternity 3D Perspective Scroll Device Frame */}
          <ContainerScroll>
            <div className="relative">
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/90 px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                  <span className="ml-2 font-mono text-[11px] font-semibold text-slate-400">
                    LIVE 10S WALKTHROUGH · SCANTOAUTOPRINT COUNTER
                  </span>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  AUTO-PRINT READY
                </span>
              </div>

              <div className="relative bg-black">
                <video
                  ref={videoRef}
                  className="aspect-[16/9] w-full object-cover"
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  poster="/images/hero-autoprint.svg"
                  aria-label="Customer scanning shop QR code, uploading a PDF, paying with UPI, and picking up auto-printed pages at the counter"
                >
                  <source src="/videos/autoprint-demo.mp4" type="video/mp4" />
                </video>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 to-transparent" />

                <div className="absolute bottom-4 right-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-pressed={!muted}
                    aria-label={muted ? "Unmute demo video" : "Mute demo video"}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/85 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md hover:bg-slate-900 transition-colors"
                  >
                    {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    <span>{muted ? "Sound" : "Sound on"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-pressed={paused}
                    aria-label={paused ? "Play demo video" : "Pause demo video"}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-slate-950/85 text-white backdrop-blur-md hover:bg-slate-900 transition-colors"
                  >
                    {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <div className="grid gap-3 border-t border-slate-800 bg-slate-950/95 p-4 sm:grid-cols-2">
                <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <b className="block font-mono text-xs font-bold text-white">Paid via UPI · ₹12.00</b>
                    <span className="text-[11px] text-slate-400">Sent silently to counter printer</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 font-mono text-[11px] font-bold text-cyan-300">
                    30m
                  </div>
                  <div>
                    <b className="block font-mono text-xs font-bold text-white">Privacy auto-cleanup</b>
                    <span className="text-[11px] text-slate-400">Files wiped after printing</span>
                  </div>
                </div>
              </div>
            </div>
          </ContainerScroll>
        </div>
      </section>

      {/* Scroll-Parallax Dual-Row Image Gallery */}
      <ScrollParallaxGallery />

      {/* TARGET AUDIENCE POSITIONING: Built for eMitra, Jan Seva / CSC & Xerox Counters */}
      <section id="target-counters" className="border-b border-slate-800/80 bg-[#030712] bg-grid-dark py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mx-auto max-w-2xl text-center">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              Tailored for Indian Service Counters
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              Built for eMitra, Jan Seva / CSC &amp; Xerox shops
            </h2>
            <p className="mt-3 text-base text-slate-400">
              Stop pausing portal work to download WhatsApp PDFs or risk pendrive viruses. Automate walk-in printing
              across certificates, government forms, receipts, and everyday documents.
            </p>
          </Reveal>

          <div className="mt-12 grid gap-6 lg:grid-cols-3 items-stretch">
            {TARGET_COUNTERS.map((seg) => {
              const Icon = seg.icon;
              return (
                <CardSpotlight
                  key={seg.id}
                  className={cn(
                    "flex flex-col justify-between",
                    seg.featured && "border-cyan-400/50 shadow-[0_0_36px_-14px_rgba(6,182,212,0.45)]"
                  )}
                  glowColor={seg.featured ? "rgba(6, 182, 212, 0.26)" : "rgba(99, 102, 241, 0.2)"}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={seg.badgeTone}>{seg.priority}</Badge>
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-slate-950 text-cyan-300">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                    </div>
                    <h3 className="mt-4 font-display text-xl font-bold text-white">{seg.title}</h3>
                    <p className="mt-1 font-mono text-xs text-cyan-300/90">{seg.subtitle}</p>
                    <p className="mt-3 text-sm leading-relaxed text-slate-300">{seg.desc}</p>
                    <ul className="mt-5 space-y-2.5 border-t border-slate-800 pt-4 text-sm text-slate-300">
                      {seg.bullets.map((b) => (
                        <li key={b} className="flex items-start gap-2">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    to={seg.href}
                    className={buttonVariants({
                      variant: seg.featured ? "primary" : "darkOutline",
                      fullWidth: true,
                      className: "mt-6",
                    })}
                  >
                    <span>{seg.cta}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </CardSpotlight>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 2: Scroll-Scrubbed Video + Synced Morphing Media Stage */}
      <section id="how-it-works" className="relative border-b border-slate-800/80 bg-[#050A18] py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mx-auto mb-12 max-w-2xl text-center">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              Scroll-Scrubbed Cinema Walkthrough
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              Scroll to scrub the live print journey
            </h2>
            <p className="mt-3 text-base text-slate-400">
              As you scroll down, the walkthrough video and synced product visuals step smoothly from QR scan to silent
              counter auto-printing.
            </p>
          </Reveal>

          <ScrollCinemaStage />
        </div>
      </section>

      {/* SECTION 3: Aceternity CardSpotlight Bento Grid */}
      <section id="features" className="border-b border-slate-800/80 bg-[#030712] bg-dot-dark py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mx-auto max-w-2xl text-center">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              Built for real shop counters
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              Hardware automation meets direct settlements
            </h2>
            <p className="mt-3 text-base text-slate-400">
              Designed around real-world reliability: stuck-job recovery, browser fallback printing, and zero middleman
              payouts.
            </p>
          </Reveal>

          <div className="mt-12 grid gap-5 lg:grid-cols-12">
            <CardSpotlight className="lg:col-span-7" glowColor="rgba(6, 182, 212, 0.22)">
              <div className="flex h-full flex-col justify-between">
                <div>
                  <div className="mb-6 overflow-hidden rounded-2xl border border-slate-800">
                    <img
                      src="/images/agent-setup.jpg"
                      alt="ScantoAutoPrint Windows agent connected to desktop printer"
                      className="h-52 w-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-xl font-bold text-white">Silent Windows Print Agent</h3>
                    <Badge tone="good">8-Digit Pairing</Badge>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    Lightweight system-tray app that pairs with an 8-digit code and routes B&amp;W or colour jobs to
                    separate printers automatically.
                  </p>
                </div>
                <ul className="mt-5 grid gap-2.5 text-sm text-slate-300 sm:grid-cols-2">
                  {[
                    "Separate B&W and Colour printer mapping",
                    "Pause toggle & 1-click Test Print check",
                    "Auto-flags stuck jobs after 5 minutes",
                    "1-click Browser Print & Reprint fallback",
                  ].map((txt) => (
                    <li key={txt} className="flex items-start gap-2">
                      <Check className="h-4 w-4 mt-0.5 shrink-0 text-cyan-400" aria-hidden="true" />
                      <span>{txt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </CardSpotlight>

            <CardSpotlight className="lg:col-span-5" glowColor="rgba(99, 102, 241, 0.24)">
              <div className="flex h-full flex-col justify-between">
                <div>
                  <div className="mb-6 flex h-52 items-center justify-center rounded-2xl border border-slate-800 bg-white p-4">
                    <img
                      src="/images/payments-upi.svg"
                      alt="Direct Cashfree & Razorpay UPI settlements for shops"
                      className="max-h-40 w-auto object-contain"
                    />
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">Direct UPI &amp; Gateway Settlements</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    Connect Cashfree (UPI/Bank payout or API keys) or Razorpay OAuth so customer payments go straight to
                    your shop, with instant owner refunds in Orders.
                  </p>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <span className="rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1 font-mono text-xs text-indigo-200">
                    Cashfree PG
                  </span>
                  <span className="rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-xs text-cyan-200">
                    Razorpay OAuth
                  </span>
                  <span className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs text-emerald-200">
                    Cash Counter
                  </span>
                </div>
              </div>
            </CardSpotlight>

            <CardSpotlight className="lg:col-span-5" glowColor="rgba(16, 185, 129, 0.22)">
              <div className="flex h-full flex-col justify-between">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-500/10 text-emerald-300">
                    <Timer className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold text-white">30-Minute Auto-Deletion</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    Customer documents are automatically deleted 30 minutes after the order&apos;s last state
                    change—both from cloud/server storage and the shop PC&apos;s temp folder.
                  </p>
                </div>
                <div className="mt-6 flex items-center justify-between rounded-xl border border-slate-800 bg-[#030712]/90 px-4 py-3 font-mono text-xs">
                  <span className="text-slate-400">FILE_TTL_MIN</span>
                  <span className="font-bold text-emerald-400">30 MIN AUTO-WIPE</span>
                </div>
              </div>
            </CardSpotlight>

            <CardSpotlight className="lg:col-span-7" glowColor="rgba(99, 102, 241, 0.22)">
              <div className="flex h-full flex-col justify-between">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/10 text-amber-300">
                    <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold text-white">
                    Offline Protection &amp; Large-Job Guard
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    Online payment automatically pauses if the shop&apos;s Windows Print Agent has not checked in within
                    60 seconds, and paid jobs above <code className="text-cyan-300">auto_print_max_pages</code> wait for
                    manual approval in Orders.
                  </p>
                </div>
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-800 bg-[#030712]/90 px-4 py-3">
                    <span className="block font-mono text-[11px] text-slate-400">AGENT HEARTBEAT</span>
                    <strong className="mt-0.5 block text-sm font-bold text-white">60s Offline Safety Lock</strong>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#030712]/90 px-4 py-3">
                    <span className="block font-mono text-[11px] text-slate-400">PAGE THRESHOLD</span>
                    <strong className="mt-0.5 block text-sm font-bold text-white">Owner Approval Guard</strong>
                  </div>
                </div>
              </div>
            </CardSpotlight>
          </div>
        </div>
      </section>

      {/* SECTION 4: Luminous INR Pricing + MovingBorder Featured Card */}
      <section id="pricing" className="border-b border-slate-800/80 bg-[#050A18] py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mx-auto max-w-2xl text-center">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              Services &amp; INR Pricing
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              Products, services &amp; transparent INR pricing
            </h2>
            <p className="mt-3 text-base text-slate-400">
              Register your shop directly in 60 seconds with <strong className="text-white">10 free customer prints</strong>,
              or scan any shop QR to print PDFs &amp; photos priced per page in <strong className="text-white">INR (₹)</strong>.
            </p>
          </Reveal>

          <Reveal delay={0.05}>
            <div className="mt-10 flex flex-col items-start justify-between gap-5 rounded-3xl border border-indigo-400/30 bg-gradient-to-r from-indigo-950/80 via-slate-900/90 to-cyan-950/60 p-6 backdrop-blur-md sm:flex-row sm:items-center sm:p-7">
              <div className="flex items-start gap-4">
                <div className="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-500 px-4 py-2.5 font-display text-2xl font-bold text-white shadow-glow">
                  10
                </div>
                <div>
                  <strong className="block text-base font-bold text-white">
                    Free Trial Included for Every New Shop · Custom Per-Page Rates in INR
                  </strong>
                  <p className="mt-1 text-sm text-slate-300">
                    First 10 customer prints are 100% free. Each shop owner sets and updates their own B&amp;W and Colour
                    per-page rates in INR anytime; continue with any INR subscription plan below.
                  </p>
                </div>
              </div>
              <Link to="/admin/register.html" className={buttonVariants({ variant: "white", className: "shrink-0" })}>
                Start 10 Free Prints →
              </Link>
            </div>
          </Reveal>

          <div className="mt-10 grid gap-6 lg:grid-cols-3 items-stretch">
            <CardSpotlight className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-white">Monthly Plan</h3>
                  <Badge tone="neutral">Starter · INR</Badge>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <b className="font-display text-4xl font-bold text-white tabular-nums">₹99</b>
                  <span className="text-sm font-medium text-slate-400">INR / 1 month</span>
                </div>
                <p className="mt-2 text-sm text-slate-300">Flexible 30-day SaaS access for growing print counters.</p>
                <ul className="mt-6 space-y-3 border-t border-slate-800 pt-5 text-sm text-slate-300">
                  {[
                    "Unlimited customer PDF uploads & prints",
                    "Online UPI / gateway + Cash counter orders",
                    "Silent Windows Print Agent & shop QR poster",
                  ].map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 mt-0.5 shrink-0 text-cyan-400" aria-hidden="true" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                to="/admin/register.html"
                className={buttonVariants({ variant: "darkOutline", fullWidth: true, size: "lg", className: "mt-7" })}
              >
                Start free trial · ₹99 INR/mo after
              </Link>
            </CardSpotlight>

            <CardSpotlight className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-white">6 Months Plan</h3>
                  <Badge tone="good">Save ₹45 INR</Badge>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <b className="font-display text-4xl font-bold text-white tabular-nums">₹549</b>
                  <span className="text-sm font-medium text-slate-400">INR / 6 months</span>
                </div>
                <p className="mt-2 text-sm text-slate-300">Half-yearly plan (~₹91.50 INR/month) for steady shops.</p>
                <ul className="mt-6 space-y-3 border-t border-slate-800 pt-5 text-sm text-slate-300">
                  {[
                    "Everything in Monthly for 180 days",
                    "Zero per-order platform commission",
                    "Priority Windows agent & queue updates",
                  ].map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 mt-0.5 shrink-0 text-cyan-400" aria-hidden="true" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                to="/admin/register.html"
                className={buttonVariants({ variant: "darkOutline", fullWidth: true, size: "lg", className: "mt-7" })}
              >
                Start free trial · ₹549 INR/6 mo after
              </Link>
            </CardSpotlight>

            <MovingBorderFrame
              containerClassName="rounded-3xl"
              className="flex h-full w-full flex-col justify-between rounded-[22px] bg-[#070D1F] p-6 sm:p-7"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-white">1 Year Plan</h3>
                  <Badge tone="good">Best Value · Save ₹189 INR</Badge>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <b className="font-display text-4xl font-bold text-cyan-300 tabular-nums">₹999</b>
                  <span className="text-sm font-medium text-slate-400">INR / 1 year</span>
                </div>
                <p className="mt-2 text-sm text-slate-300">Full-year peace of mind (~₹83.25 INR/month).</p>
                <ul className="mt-6 space-y-3 border-t border-slate-800 pt-5 text-sm text-slate-200">
                  {[
                    "Unlimited PDF uploads & prints for 365 days",
                    "Direct UPI settlement to your shop bank",
                    "10 free trial prints added on registration",
                  ].map((pt) => (
                    <li key={pt} className="flex items-start gap-2.5">
                      <Check className="h-4 w-4 mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Link
                to="/admin/register.html"
                className={buttonVariants({ variant: "primary", fullWidth: true, size: "lg", className: "mt-7" })}
              >
                Register &amp; get 10 free prints
              </Link>
            </MovingBorderFrame>
          </div>
        </div>
      </section>

      {/* SECTION 5: Aceternity HoverEffect Ecosystem Cards */}
      <section className="border-b border-slate-800/80 bg-[#030712] py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mx-auto max-w-2xl text-center">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              Complete ecosystem
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              Dedicated experiences for every role
            </h2>
            <p className="mt-2 text-base text-slate-400">
              Whether you are walking in to print a resume, running a busy shop, or onboarding partners.
            </p>
          </Reveal>

          <HoverEffectGrid
            className="mt-10"
            items={ROLE_ITEMS}
            renderItem={(item) => {
              const Icon = item.icon;
              return (
                <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/90 p-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <Badge tone={item.tone}>{item.badge}</Badge>
                      <Icon className="h-5 w-5 text-slate-400" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold text-white">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">{item.desc}</p>
                  </div>

                  {item.action === "focus" ? (
                    <button
                      type="button"
                      onClick={() => document.getElementById("shop-slug")?.focus()}
                      className={buttonVariants({ variant: "darkOutline", fullWidth: true, className: "mt-6" })}
                    >
                      {item.cta}
                    </button>
                  ) : (
                    <Link
                      to={item.href!}
                      className={buttonVariants({ variant: "primary", fullWidth: true, className: "mt-6" })}
                    >
                      {item.cta}
                    </Link>
                  )}
                </div>
              );
            }}
          />
        </div>
      </section>

      {/* SECTION 6: FAQ + BackgroundBeams Final CTA */}
      <section id="faq" className="relative overflow-hidden bg-[#050A18] py-16 sm:py-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <Reveal className="text-center">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">FAQ</span>
            <h2 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">Common questions</h2>
            <p className="mt-2 text-base text-slate-400">
              Quick answers about ScantoAutoPrint privacy, printers, and payments.
            </p>
          </Reveal>

          <div className="mt-8 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75 backdrop-blur-sm"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-white hover:bg-slate-800/60 transition-colors sm:text-base"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200",
                        isOpen && "rotate-180 text-cyan-400"
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: STUDIO_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-slate-800 px-5 py-4 text-sm leading-relaxed text-slate-300">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>

          <Reveal delay={0.08}>
            <div className="relative mt-14 overflow-hidden rounded-3xl border border-indigo-500/30 bg-gradient-to-br from-slate-900 via-indigo-950/70 to-slate-950 p-8 text-white shadow-glow sm:p-10">
              <BackgroundBeams className="opacity-50" />
              <div className="relative z-10 flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
                <div className="max-w-xl">
                  <div className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-cyan-300">
                      10 FREE TRIAL PRINTS INCLUDED
                    </span>
                  </div>
                  <h2 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">
                    Ready to automate your print counter?
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    Register directly to get <strong className="text-white">10 free trial prints</strong> (then ₹99
                    INR/mo, ₹549 INR/6 mo, or ₹999 INR/yr), or call{" "}
                    <strong className="text-white">+91 9982385483</strong> / email{" "}
                    <strong className="text-white">support@scantoautoprint.shop</strong> for help.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Link to="/admin/register.html" className={buttonVariants({ variant: "white", size: "lg" })}>
                    <span>Register shop free</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link to="/admin/login.html" className={buttonVariants({ variant: "darkOutline", size: "lg" })}>
                    Owner login
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicLayout>
  );
}
