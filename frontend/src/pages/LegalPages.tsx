import { Link } from "react-router-dom";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { SeoHead } from "@/components/SeoHead";
import { CardSpotlight } from "@/components/aceternity/CardEffects";
import { Reveal } from "@/components/ui/MotionPrimitives";

export function TermsPage() {
  return (
    <PublicLayout>
      <SeoHead
        title="Terms & Conditions — ScantoAutoPrint"
        description="Terms & Conditions for walk-in print customers and partner print shops (eMitra, CSC, Xerox) using ScantoAutoPrint."
        path="/terms"
      />
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <Reveal>
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
            Terms &amp; Conditions
          </span>
          <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
            ScantoAutoPrint Terms &amp; Conditions
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Effective Date: December 2026 · Applicable to walk-in print customers, partner print shops, and users of
            ScantoAutoPrint.
          </p>
        </Reveal>

        <CardSpotlight className="mt-8 space-y-6 text-sm leading-relaxed text-slate-300">
          <section>
            <h2 className="font-display text-lg font-bold text-white">1. Acceptance of Terms</h2>
            <p className="mt-2">
              By accessing or using ScantoAutoPrint (operated from U Block, Gurugram, Haryana, India), you agree to be
              bound by these Terms &amp; Conditions, our{" "}
              <Link to="/privacy.html" className="font-medium text-cyan-300 underline">Privacy Policy</Link>, and our{" "}
              <Link to="/refunds.html" className="font-medium text-cyan-300 underline">Refunds &amp; Cancellations Policy</Link>.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">2. Services &amp; Pricing (INR)</h2>
            <p className="mt-2">
              ScantoAutoPrint provides a QR-based self-service document upload, automated page-count pricing, online
              payment routing, and silent Windows print delivery platform:
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-white">Customer Self-Service Printing:</strong> Per-page Black &amp; White and Colour print rates are
                set and updated in Indian Rupees (INR) by each participating print shop based on their requirements and
                displayed transparently before checkout. Minimum online payment is ₹1.00 INR.
              </li>
              <li>
                <strong className="text-white">Shop Owner SaaS Subscription Plans:</strong> New shops receive 10 free trial prints upon
                registration. Ongoing platform subscriptions are billed in INR: <strong className="text-white">Monthly Plan — ₹99 INR</strong>{" "}
                (30 days), <strong className="text-white">6 Months Plan — ₹549 INR</strong> (180 days), and{" "}
                <strong className="text-white">1 Year Plan — ₹999 INR</strong> (365 days).
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">3. Supported Files &amp; Acceptable Use</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>Accepted formats: PDF, JPG, and PNG (unencrypted PDFs only).</li>
              <li>Maximum upload size: 20 MB; maximum PDF length: 500 pages; copies per order: 1 to 100.</li>
              <li>
                Users must not upload unlawful, infringing, malicious, or unauthorized copyrighted material and are
                solely responsible for the content submitted for printing.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">4. Payments, Cancellations &amp; Refunds</h2>
            <p className="mt-2">
              All payments are denominated in Indian Rupees (INR) and processed via authorized payment gateways (such as
              Cashfree / Razorpay UPI, cards, and net banking) or cash at the shop counter where enabled. Cancellations
              and refunds are governed by our{" "}
              <Link to="/refunds.html" className="font-medium text-cyan-300 underline">Refunds &amp; Cancellations Policy</Link>,
              with approved refunds credited within 5–7 business days.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">5. Temporary File Retention &amp; Reprints</h2>
            <p className="mt-2">
              Uploaded documents are automatically deleted after a 30-minute retention window following the order&apos;s
              last status update. Once deleted, expired files cannot be reprinted and must be uploaded again.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">6. Limitation of Liability</h2>
            <p className="mt-2">
              Each participating print shop independently operates its physical printers, paper stock, and counter
              fulfilment. ScantoAutoPrint&apos;s liability for any platform billing or order issue shall not exceed the
              amount paid for the specific transaction in question.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">7. Governing Law &amp; Jurisdiction</h2>
            <p className="mt-2">
              These Terms &amp; Conditions are governed by the laws of India. Any disputes arising from these terms shall
              be subject to the exclusive jurisdiction of the competent courts in Gurugram, Haryana, India.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">8. Contact Us</h2>
            <p className="mt-2">
              For questions regarding these Terms &amp; Conditions, contact us at{" "}
              <a href="mailto:support@scantoautoprint.shop" className="font-medium text-cyan-300 underline">
                support@scantoautoprint.shop
              </a>
              , call <a href="tel:+919982385483" className="font-medium text-cyan-300 underline">+91 9982385483</a>, or
              visit our <Link to="/contact.html" className="font-medium text-cyan-300 underline">Contact Us</Link> page
              (U Block, Gurugram, Haryana, India).
            </p>
          </section>
        </CardSpotlight>
      </div>
    </PublicLayout>
  );
}

export function RefundsPage() {
  return (
    <PublicLayout>
      <SeoHead
        title="Refund & Cancellation Policy — ScantoAutoPrint"
        description="Transparent refund and cancellation rules in INR for walk-in print orders and shop owner subscription plans on ScantoAutoPrint."
        path="/refunds"
      />
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <Reveal>
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
            Refunds &amp; Cancellations
          </span>
          <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
            Refund &amp; Cancellation Policy
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Transparent cancellation and refund rules for walk-in print customers and partner print shop owners on
            ScantoAutoPrint. All transactions are processed in Indian Rupees (INR).
          </p>
        </Reveal>

        <CardSpotlight className="mt-8 space-y-6 text-sm leading-relaxed text-slate-300">
          <section>
            <h2 className="font-display text-lg font-bold text-white">
              1. Cancellation Policy — Customer Print Orders
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-white">Before Printing Starts:</strong> You may cancel a print order before the document is sent to or
                printed by the shop counter printer. Unpaid orders expire automatically and are never charged.
              </li>
              <li>
                <strong className="text-white">After Printing Starts:</strong> Once a paid document has been printed at the shop counter, the
                order cannot be cancelled because paper and ink have already been consumed.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">
              2. Refund Eligibility — Customer Print Orders
            </h2>
            <p className="mt-2">A full refund (in INR) is eligible in any of the following cases:</p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-white">Print Failure or Hardware Issue:</strong> The printer jammed, ran out of paper/ink, or failed to
                produce your pages, and a reprint could not be completed at the counter.
              </li>
              <li>
                <strong className="text-white">Printer Offline or Expired Job:</strong> Your payment succeeded, but the shop printer went
                offline or the 30-minute file retention window expired before your job could be printed.
              </li>
              <li>
                <strong className="text-white">Duplicate Payment:</strong> Your UPI/card/bank account was debited more than once for the same
                print order.
              </li>
            </ul>
            <p className="mt-2">
              Shop owners can trigger an instant refund directly from their <strong className="text-white">Orders</strong> dashboard, or you
              can request assistance by contacting our support team.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">
              3. Cancellation &amp; Refunds — Shop Owner Subscription Plans
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-white">Subscription Plans:</strong> ScantoAutoPrint offers a free trial of 10 prints on registration,
                followed by paid plans in INR: Monthly (₹99 INR / 30 days), 6 Months (₹549 INR / 180 days), and 1 Year
                (₹999 INR / 365 days).
              </li>
              <li>
                <strong className="text-white">Plan Cancellations:</strong> Subscriptions are one-time/term-based activations or renewals that
                you may choose not to renew at any time. Once a plan period is activated and utilized, partial-period
                refunds are generally not issued unless caused by a billing error.
              </li>
              <li>
                <strong className="text-white">Billing Errors &amp; Duplicate Charges:</strong> If you were charged twice or your plan validity
                was not credited after a successful payment, we will issue a full 100% refund upon verification.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">4. Refund Processing Timeline</h2>
            <p className="mt-2">
              Once a refund is approved and initiated, the amount is credited back to the original payment method (UPI,
              debit/credit card, or net banking) within <strong className="text-white">5–7 business days</strong>, subject to your bank and
              payment gateway settlement timelines.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">
              5. How to Request a Cancellation or Refund
            </h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-white">Email:</strong>{" "}
                <a href="mailto:support@scantoautoprint.shop" className="font-medium text-cyan-300 underline">
                  support@scantoautoprint.shop
                </a>
              </li>
              <li>
                <strong className="text-white">Phone:</strong>{" "}
                <a href="tel:+919982385483" className="font-medium text-cyan-300 underline">+91 9982385483</a>{" "}
                (Mon–Sat, 9:00 AM – 8:00 PM IST)
              </li>
              <li>
                <strong className="text-white">Address:</strong> ScantoAutoPrint, U Block, Gurugram, Haryana, India
              </li>
            </ul>
          </section>
        </CardSpotlight>
      </div>
    </PublicLayout>
  );
}

export function PrivacyPage() {
  return (
    <PublicLayout>
      <SeoHead
        title="Privacy Policy & 30-Min Auto-Deletion — ScantoAutoPrint"
        description="Learn how ScantoAutoPrint protects Aadhaar, certificates, and customer files with automatic 30-minute deletion and encrypted credentials."
        path="/privacy"
      />
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <Reveal>
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">Privacy Policy</span>
          <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
            Your documents are printed and automatically erased
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            ScantoAutoPrint is built from the ground up so sensitive customer files never linger on shop computers or
            cloud storage.
          </p>
        </Reveal>

        <CardSpotlight className="mt-8 space-y-6 text-sm leading-relaxed text-slate-300">
          <section>
            <h2 className="font-display text-lg font-bold text-white">1. 30-Minute Automatic Deletion</h2>
            <p className="mt-2">
              Every uploaded document is stored under a randomized key and scheduled for automatic deletion{" "}
              <strong className="text-white">30 minutes</strong> after the order&apos;s last status transition. Our background cleanup job
              sweeps expired files on the server, and the Windows Print Agent independently purges its local job folder
              after 30 minutes.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">2. Zero Customer Account Required</h2>
            <p className="mt-2">
              Customers do not create accounts or share phone numbers or emails to print. Order tracking relies on a
              cryptographically random token placed in the URL fragment (<code className="rounded bg-slate-800 px-1 py-0.5 font-mono text-xs text-cyan-300">#token</code>),
              which is never sent to servers in <code className="rounded bg-slate-800 px-1 py-0.5 font-mono text-xs text-cyan-300">Referer</code>{" "}
              headers and is stored in the database only as a keyed HMAC-SHA256 hash.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">3. Secure Shop &amp; Payment Credentials</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li><strong className="text-white">Passwords:</strong> Hashed with salted <code>scrypt</code> and verified using constant-time comparison.</li>
              <li><strong className="text-white">Sessions:</strong> Stored in <code>HttpOnly</code>, <code>SameSite=Lax</code>, Fernet-encrypted cookies with same-origin CSRF protection.</li>
              <li>
                <strong className="text-white">Payment Gateway Security:</strong> Online payments (in INR) are processed through authorized
                payment gateways (such as Cashfree / Razorpay) with encrypted credential storage and verified webhook
                signatures. ScantoAutoPrint does not store customer card numbers or UPI PINs.
              </li>
              <li>
                <strong className="text-white">Windows Agent:</strong> Pairing codes expire in 10 minutes, and agent bearer tokens are stored
                in Windows Credential Manager rather than plain text.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">4. Upload Validation</h2>
            <p className="mt-2">
              Uploads are verified by file signature (PDF, JPG, or PNG), limited to 20 MB and 500 pages, and encrypted
              PDFs are rejected rather than stored.
            </p>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-white">5. Contact Us for Privacy Requests</h2>
            <p className="mt-2">
              For any privacy questions or data inquiries, contact ScantoAutoPrint at{" "}
              <a href="mailto:support@scantoautoprint.shop" className="font-medium text-cyan-300 underline">
                support@scantoautoprint.shop
              </a>
              , call <a href="tel:+919982385483" className="font-medium text-cyan-300 underline">+91 9982385483</a>, or
              write to U Block, Gurugram, Haryana, India.
            </p>
          </section>
        </CardSpotlight>
      </div>
    </PublicLayout>
  );
}
