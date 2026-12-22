import { Link } from "react-router-dom";
import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { SeoHead } from "@/components/SeoHead";
import { CardSpotlight } from "@/components/aceternity/CardEffects";
import { buttonVariants } from "@/components/ui/Button";
import { Reveal } from "@/components/ui/MotionPrimitives";

export function ContactPage() {
  return (
    <PublicLayout>
      <SeoHead
        title="Contact Us — ScantoAutoPrint Support & Shop Onboarding"
        description="Contact ScantoAutoPrint for eMitra Kendra, Jan Seva / CSC, or Xerox shop onboarding, Windows Print Agent setup, order support, or INR billing inquiries."
        path="/contact"
        keywords="ScantoAutoPrint contact, print shop onboarding India, eMitra print software support"
      />
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
        <Reveal>
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">Contact Us</span>
          <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
            Get in touch with ScantoAutoPrint
          </h1>
          <p className="mt-2 text-base text-slate-400">
            Reach our team for customer print order help, payment or refund inquiries, and print shop onboarding.
          </p>
        </Reveal>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <CardSpotlight>
            <h2 className="font-display text-lg font-bold text-white">Official Contact Details</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-start gap-3">
                <Mail className="h-4 w-4 mt-0.5 text-cyan-400 shrink-0" aria-hidden="true" />
                <div>
                  <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">Email</dt>
                  <dd>
                    <a href="mailto:support@scantoautoprint.shop" className="font-medium text-white hover:text-cyan-300">
                      support@scantoautoprint.shop
                    </a>
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="h-4 w-4 mt-0.5 text-cyan-400 shrink-0" aria-hidden="true" />
                <div>
                  <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">Phone</dt>
                  <dd>
                    <a href="tel:+919982385483" className="font-medium text-white hover:text-cyan-300">
                      +91 9982385483
                    </a>
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="h-4 w-4 mt-0.5 text-cyan-400 shrink-0" aria-hidden="true" />
                <div>
                  <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Operating Address
                  </dt>
                  <dd className="text-slate-200">U Block, Gurugram, Haryana, India</dd>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="h-4 w-4 mt-0.5 text-cyan-400 shrink-0" aria-hidden="true" />
                <div>
                  <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Support Hours
                  </dt>
                  <dd className="text-slate-200">Monday – Saturday, 9:00 AM – 8:00 PM IST</dd>
                </div>
              </div>
            </dl>
          </CardSpotlight>

          <CardSpotlight>
            <h2 className="font-display text-lg font-bold text-white">How We Can Help</h2>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
              <li>
                <strong className="text-white">Print Order &amp; Refund Support:</strong> Share your Order ID or
                payment reference via email or phone for quick resolution.
              </li>
              <li>
                <strong className="text-white">Shop Owner Onboarding:</strong> Need help pairing the Windows Print
                Agent, setting INR per-page rates, or activating a subscription plan? Call us directly.
              </li>
              <li>
                <strong className="text-white">Billing &amp; Subscription Queries:</strong> Questions on Monthly (₹99
                INR), 6 Months (₹549 INR), or 1 Year (₹999 INR) plans.
              </li>
            </ul>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <a href="mailto:support@scantoautoprint.shop" className={buttonVariants({ variant: "primary", size: "sm" })}>
                Email support
              </a>
              <a href="tel:+919982385483" className={buttonVariants({ variant: "darkOutline", size: "sm" })}>
                Call +91 9982385483
              </a>
            </div>
          </CardSpotlight>
        </div>

        <Reveal delay={0.1}>
          <CardSpotlight className="mt-6">
            <h2 className="font-display text-lg font-bold text-white">Quick Links &amp; Policies</h2>
            <p className="mt-1.5 text-sm text-slate-300">
              Review our service terms, refund timelines, and document auto-deletion policy:
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link to="/terms.html" className={buttonVariants({ variant: "darkOutline" })}>Terms &amp; Conditions</Link>
              <Link to="/refunds.html" className={buttonVariants({ variant: "darkOutline" })}>Refunds &amp; Cancellations</Link>
              <Link to="/privacy.html" className={buttonVariants({ variant: "darkOutline" })}>Privacy Policy</Link>
              <Link to="/support.html" className={buttonVariants({ variant: "darkOutline" })}>Help &amp; FAQ</Link>
            </div>
          </CardSpotlight>
        </Reveal>
      </div>
    </PublicLayout>
  );
}
