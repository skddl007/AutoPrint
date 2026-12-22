import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Mail, Phone } from "lucide-react";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { SeoHead, SITE_URL } from "@/components/SeoHead";
import { CardSpotlight } from "@/components/aceternity/CardEffects";
import { buttonVariants } from "@/components/ui/Button";
import { Reveal, STUDIO_EASE } from "@/components/ui/MotionPrimitives";
import { cn } from "@/lib/utils";

const SUPPORT_FAQS = [
  {
    q: 'My order says "Needs Review" — what happened?',
    a: "This happens if the Windows Print Agent reported an error, took more than 5 minutes to finish printing, or the 30-minute file window expired after payment. The shop owner can click Reprint, It printed fine, or Refund in the Orders dashboard.",
  },
  {
    q: 'Why is "Pay online" disabled on a shop\'s page?',
    a: "Online payment requires both a connected payment account and an active Windows Print Agent (heartbeat within the last 60 seconds). You can still choose Pay cash at counter whenever the shop is live.",
  },
  {
    q: "How do I reset a forgotten shop owner password?",
    a: "Ask the Platform Admin to open your shop in the Platform portal and click New link. Opening the new setup link lets you set a fresh owner password immediately.",
  },
  {
    q: "My Windows Print Agent shows offline in the dashboard",
    a: "Check the ScantoAutoPrint tray icon in the Windows taskbar: ensure it is not paused, verify internet connectivity, and make sure a Black & White printer is selected in Settings. If the PC was unpaired, generate a new 8-digit pairing code on the Agent page.",
  },
];

export function SupportPage() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <PublicLayout>
      <SeoHead
        title="Help & Troubleshooting FAQ — ScantoAutoPrint"
        description="Troubleshooting guide and FAQ for ScantoAutoPrint shop owners and walk-in customers: Windows Print Agent pairing, UPI payments, offline protection, and refunds."
        path="/support"
        keywords="ScantoAutoPrint support, Windows Print Agent offline, eMitra printer agent help, QR printing FAQ"
        structuredData={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          url: `${SITE_URL}/support`,
          mainEntity: SUPPORT_FAQS.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }}
      />
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <Reveal>
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">Help center</span>
          <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
            Troubleshooting &amp; Support
          </h1>
          <p className="mt-2 text-base text-slate-400">
            Solutions for common printing, agent pairing, and payment questions.
          </p>
        </Reveal>

        <div className="mt-8 space-y-3">
          {SUPPORT_FAQS.map((item, i) => {
            const isOpen = open === i;
            return (
              <div
                key={item.q}
                className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75 backdrop-blur-sm"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-white hover:bg-slate-800/60 sm:text-base"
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
          <CardSpotlight className="mt-8">
            <h2 className="font-display text-xl font-bold text-white">Contact Us &amp; Shop Support</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              New print shop owners looking to join ScantoAutoPrint—or customers with order, payment, or refund
              questions—can reach us directly at <strong className="text-white">U Block, Gurugram, Haryana, India</strong>:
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
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/admin/register.html" className={buttonVariants({ variant: "primary" })}>
                Register shop free
              </Link>
              <Link to="/refunds.html" className={buttonVariants({ variant: "darkOutline" })}>
                Refunds &amp; Cancellations
              </Link>
              <Link to="/for-shops.html" className={buttonVariants({ variant: "darkOutline" })}>
                Shop setup guide
              </Link>
            </div>
          </CardSpotlight>
        </Reveal>
      </div>
    </PublicLayout>
  );
}
