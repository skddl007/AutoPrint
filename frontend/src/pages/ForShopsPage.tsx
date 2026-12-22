import { Link } from "react-router-dom";
import { Check, Mail, Phone } from "lucide-react";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { CardSpotlight } from "@/components/aceternity/CardEffects";
import { Spotlight } from "@/components/aceternity/Spotlight";
import { buttonVariants } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/MotionPrimitives";

export function ForShopsPage() {
  return (
    <PublicLayout>
      <div className="relative overflow-hidden bg-[#030712] bg-grid-dark">
        <Spotlight className="-top-40 left-0 md:left-40" fill="rgba(99, 102, 241, 0.25)" />
        <div className="relative z-10 mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
          <Reveal className="max-w-3xl">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              Shop owner onboarding
            </span>
            <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
              Turn any Windows printer into a self-service ScantoAutoPrint station
            </h1>
            <p className="mt-3 text-base text-slate-300">
              Stop receiving customer files on WhatsApp or pendrives. Set up ScantoAutoPrint in four simple steps.
            </p>
          </Reveal>

          <div className="mt-8 grid gap-6 md:grid-cols-2">
            <CardSpotlight glowColor="rgba(6, 182, 212, 0.2)">
              <div className="mb-4 overflow-hidden rounded-xl border border-slate-800">
                <img src="/images/agent-setup.jpg" alt="Windows Print Agent setup" className="h-48 w-full object-cover" />
              </div>
              <h2 className="font-display text-lg font-bold text-white">1. Pair your shop PC</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Install <code className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-cyan-300">PrintAgentSetup.exe</code>{" "}
                on your Windows counter PC. Generate an 8-digit pairing code from your dashboard, select your B&amp;W and
                Colour printers, and run a test print.
              </p>
            </CardSpotlight>

            <CardSpotlight glowColor="rgba(99, 102, 241, 0.22)">
              <div className="mb-4 flex h-48 items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-white p-4">
                <img
                  src="/images/payments-upi.svg"
                  alt="Direct UPI & card settlement"
                  className="max-h-40 w-auto object-contain"
                />
              </div>
              <h2 className="font-display text-lg font-bold text-white">2. Connect Online Payments (UPI)</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Link Cashfree (UPI/Bank payout or API keys) or your Razorpay account from the <strong className="text-white">Payments</strong>{" "}
                tab. Customer payments go directly to your account and settle to your bank.
              </p>
            </CardSpotlight>
          </div>

          <Reveal delay={0.05}>
            <CardSpotlight className="mt-6">
              <h2 className="font-display text-xl font-bold text-white">What you control from the Owner Dashboard</h2>
              <ul className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
                {[
                  [
                    "Per-page pricing:",
                    "Set separate Black & White and Colour rates, plus an automatic print limit (auto_print_max_pages) so oversized jobs wait for your approval.",
                  ],
                  [
                    "Printable counter QR:",
                    "Print your branded ScantoAutoPrint counter standee directly from QR.",
                  ],
                  [
                    "Live queue & fallbacks:",
                    "Approve cash orders, trigger one-click Reprints, print via Browser Print if needed, or issue instant refunds.",
                  ],
                  [
                    "Automatic safety checks:",
                    "If your shop PC or printer goes offline for more than 60 seconds, online payments pause automatically so customers only pay cash until you're back online.",
                  ],
                ].map(([title, desc]) => (
                  <li key={title} className="flex items-start gap-2.5">
                    <Check className="h-4 w-4 mt-1 shrink-0 text-cyan-400" aria-hidden="true" />
                    <span>
                      <strong className="text-white">{title}</strong> {desc}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/admin/register.html" className={buttonVariants({ variant: "primary" })}>
                  Register shop &amp; get 10 free prints
                </Link>
                <Link to="/admin/login.html" className={buttonVariants({ variant: "darkOutline" })}>
                  Owner login
                </Link>
                <Link to="/support.html" className={buttonVariants({ variant: "darkGhost" })}>
                  View setup FAQ
                </Link>
              </div>
            </CardSpotlight>
          </Reveal>

          <Reveal delay={0.08}>
            <CardSpotlight className="mt-6">
              <h2 className="font-display text-xl font-bold text-white">Simple Pricing Plans for Shop Owners (INR)</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Start with <strong className="text-white">10 free trial prints</strong> on registration—no card required. Once your 10 free prints
                are used, choose any INR plan to keep your shop QR open for customer PDFs and prints. Walk-in customer
                B&amp;W and Colour per-page rates are set and updated by each shop owner in INR anytime.
              </p>
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-[#030712]/80 p-4">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">Monthly Plan</span>
                  <strong className="mt-1 block font-display text-2xl font-bold text-white">₹99 INR</strong>
                  <span className="text-xs text-slate-400">Valid for 30 days</span>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#030712]/80 p-4">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">6 Months Plan</span>
                  <strong className="mt-1 block font-display text-2xl font-bold text-white">₹549 INR</strong>
                  <span className="text-xs text-slate-400">Valid for 180 days (Save ₹45 INR)</span>
                </div>
                <div className="rounded-xl border border-indigo-400/50 bg-indigo-950/60 p-4">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                    1 Year Plan · Best Value
                  </span>
                  <strong className="mt-1 block font-display text-2xl font-bold text-white">₹999 INR</strong>
                  <span className="text-xs text-slate-300">Valid for 365 days (Save ₹189 INR)</span>
                </div>
              </div>
              <div className="mt-5">
                <Link to="/admin/register.html" className={buttonVariants({ variant: "primary" })}>
                  Register your shop free
                </Link>
              </div>
            </CardSpotlight>
          </Reveal>

          <Reveal delay={0.1}>
            <CardSpotlight className="mt-6">
              <h2 className="font-display text-lg font-bold text-white">Need assisted onboarding?</h2>
              <p className="mt-1.5 text-sm text-slate-300">
                You can register directly online above, or reach our support desk (U Block, Gurugram, Haryana, India):
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href="mailto:support@scantoautoprint.shop"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-cyan-400/50"
                >
                  <Mail className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  support@scantoautoprint.shop
                </a>
                <a
                  href="tel:+919982385483"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 hover:border-cyan-400/50"
                >
                  <Phone className="h-4 w-4 text-cyan-400" aria-hidden="true" />
                  +91 9982385483
                </a>
                <Link to="/contact.html" className={buttonVariants({ variant: "darkOutline" })}>
                  Contact Us
                </Link>
              </div>
            </CardSpotlight>
          </Reveal>
        </div>
      </div>
    </PublicLayout>
  );
}
