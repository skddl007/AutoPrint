import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  FileText,
  Printer,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Wallet,
} from "lucide-react";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { SeoHead, SITE_URL } from "@/components/SeoHead";
import { CardSpotlight, MovingBorderFrame } from "@/components/aceternity/CardEffects";
import { BackgroundBeams, Spotlight } from "@/components/aceternity/Spotlight";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { Reveal, STUDIO_EASE } from "@/components/ui/MotionPrimitives";
import { cn } from "@/lib/utils";

export interface AudienceSolutionConfig {
  slug: string;
  breadcrumbLabel: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  eyebrow: string;
  priorityBadge?: string;
  h1: string;
  h1Highlight: string;
  lead: string;
  regionNote: string;
  documentsTitle: string;
  documentsSubtitle: string;
  documents: Array<{ name: string; detail: string }>;
  painTitle: string;
  pains: Array<{ problem: string; solution: string }>;
  highlights: Array<{ title: string; desc: string }>;
  faqs: Array<{ q: string; a: string }>;
  relatedLinks: Array<{ title: string; desc: string; to: string }>;
}

const EMITRA_CONFIG: AudienceSolutionConfig = {
  slug: "/emitra-printing",
  breadcrumbLabel: "eMitra Kendra Auto-Print",
  seoTitle: "eMitra Kendra Print Software Rajasthan — QR Auto-Print | ScantoAutoPrint",
  seoDescription:
    "Auto-print software for Rajasthan eMitra Kendra owners. Let walk-in customers scan your counter QR to print certificates, application forms, receipts & PDFs with UPI payment—no WhatsApp or pendrive needed.",
  seoKeywords:
    "eMitra print software, eMitra Kendra auto print Rajasthan, QR printing for eMitra, eMitra certificate printing software, Rajasthan eMitra shop print automation, WhatsApp print alternative eMitra, Pilani Jaipur Jodhpur Sikar eMitra print",
  eyebrow: "Priority Solution · Rajasthan eMitra Kendras",
  priorityBadge: "#1 Priority · Built for Rajasthan eMitra Operators",
  h1: "Stop WhatsApp & pendrive hassle at your ",
  h1Highlight: "eMitra Kendra.",
  lead: "Keep your eMitra SSO portal PC clean and fast. Walk-in citizens scan your counter QR code, upload certificates, forms, or Aadhaar PDFs from their phone, pay via UPI or cash, and pages print silently on your shop printer.",
  regionNote:
    "Trusted workflow for eMitra counters across Rajasthan—Jaipur, Jodhpur, Sikar, Pilani, Kota, Udaipur, Bikaner, Ajmer, Alwar, and tehsil centers.",
  documentsTitle: "Documents printed daily at eMitra Kendras",
  documentsSubtitle:
    "Whether customers bring a downloaded government certificate or a mobile photo of an ID, ScantoAutoPrint counts pages and routes the print automatically.",
  documents: [
    {
      name: "eMitra Certificates",
      detail: "Bonafide (Mool Niwas), Caste, Income, Birth/Death, Marriage & EWS certificates",
    },
    {
      name: "Application Forms & Admit Cards",
      detail: "RSMSSB, RPSC, REET, Police, Patwari, Scholarship & college admission forms",
    },
    {
      name: "Receipts & Token Slips",
      detail: "Electricity/water bill receipts, Jan Aadhaar slips, Ration Card & pension printouts",
    },
    {
      name: "ID & KYC Documents (30m Auto-Wipe)",
      detail: "Aadhaar, PAN, Voter ID & Jamabandi PDFs/images—automatically deleted 30 minutes after printing",
    },
  ],
  painTitle: "Why Rajasthan eMitra operators switch to QR Auto-Print",
  pains: [
    {
      problem: "Customers crowding the counter: 'Bhaiya WhatsApp pe PDF bheja hai, print nikal do'",
      solution: "Customer scans your QR standee, uploads PDF/JPG/PNG directly from their mobile browser—no saving contacts.",
    },
    {
      problem: "Pendrive virus risk on the PC logged into eMitra SSO & biometric RD services",
      solution: "Zero USB/pendrives plugged into your eMitra PC. Files arrive only through the verified Windows Print Agent.",
    },
    {
      problem: "Interrupting form-filling to count pages & collect ₹5–₹20 change",
      solution: "Automatic PDF page count + INR pricing + direct UPI or Cash Counter tracking without leaving your portal tab.",
    },
  ],
  highlights: [
    {
      title: "Zero risk to eMitra SSO & Mantra/Morpho setup",
      desc: "The lightweight Windows Print Agent runs quietly in the system tray alongside your browser and biometric software without interfering with USB ports.",
    },
    {
      title: "30-minute privacy wipe for Aadhaar & certificates",
      desc: "Sensitive citizen PDFs and ID photos are automatically erased after 30 minutes from both server storage and your shop PC's temp folder.",
    },
    {
      title: "Separate B&W Laser & Colour Inkjet routing",
      desc: "Route black-and-white forms to your fast laser printer (e.g. ₹2/page) and colour certificates or photos to your colour printer automatically.",
    },
  ],
  faqs: [
    {
      q: "Will ScantoAutoPrint slow down my eMitra portal or biometric device?",
      a: "No. The Windows Print Agent is a lightweight system-tray app that only polls for paid print jobs and sends them silently to your chosen Windows printer. It does not touch your browser, SSO login, or RD services.",
    },
    {
      q: "Can customers print without installing any app or logging in?",
      a: "Yes. Customers only scan your eMitra counter QR standee using Google Lens, PhonePe/Paytm scanner, or their phone camera. The upload page opens straight in their mobile browser.",
    },
    {
      q: "What if a customer wants to pay cash at the eMitra counter?",
      a: "Cash at Counter is built in. Customers upload their PDF, you see the exact page count and INR amount in your Orders tab, and click Approve to print once they pay cash.",
    },
    {
      q: "How much does it cost for an eMitra Kendra?",
      a: "Every new shop gets 10 free customer prints on registration—no card needed. After the trial, plans start at ₹99/month, ₹549 for 6 months, or ₹999 for a full year, with zero per-order commission.",
    },
  ],
  relatedLinks: [
    {
      title: "Jan Seva Kendra / CSC Printing",
      desc: "Automated citizen form & Digital Seva receipt printing for CSC centers.",
      to: "/jan-seva-kendra-printing",
    },
    {
      title: "Xerox & Cybercafe Auto-Print",
      desc: "High-speed walk-in PDF, resume & photo printing for photocopy shops.",
      to: "/xerox-cybercafe-printing",
    },
  ],
};

const JAN_SEVA_CONFIG: AudienceSolutionConfig = {
  slug: "/jan-seva-kendra-printing",
  breadcrumbLabel: "Jan Seva Kendra / CSC Printing",
  seoTitle: "Jan Seva Kendra & CSC Digital Seva Print Software | ScantoAutoPrint",
  seoDescription:
    "Self-service QR printing automation for Jan Seva Kendra and CSC Digital Seva operators across India. Automate citizen document printouts, UPI collection, and silent Windows printing.",
  seoKeywords:
    "Jan Seva Kendra print software, CSC Digital Seva printing automation, CSC center QR print, Sahaj Jan Seva Kendra auto print, Aadhaar PAN Ayushman print counter software India",
  eyebrow: "For Jan Seva Kendra & CSC Digital Seva Centers",
  h1: "Serve more citizens at your ",
  h1Highlight: "Jan Seva Kendra / CSC.",
  lead: "Stop pausing Digital Seva form entries to download WhatsApp PDFs or plug in customer pendrives. Put a ScantoAutoPrint QR at your counter and let walk-in document prints run automatically.",
  regionNote:
    "Built for CSC, Sahaj, Lokvani, and Jan Seva Kendra operators across Uttar Pradesh, Bihar, Madhya Pradesh, Haryana, Rajasthan, and pan-India.",
  documentsTitle: "Public service documents handled effortlessly",
  documentsSubtitle:
    "Handle walk-in citizen printouts alongside your CSC portal work without switching windows or handing out your personal WhatsApp number.",
  documents: [
    {
      name: "Digital Seva & CSC Printouts",
      detail: "Ayushman Bharat cards, e-Shram, PAN acknowledgements & PM-KISAN status slips",
    },
    {
      name: "State Portal & Land Records",
      detail: "Bhulekh / Khatauni copies, Income/Caste/Domicile certificates & Ration Card lists",
    },
    {
      name: "Exam, Scholarship & Banking BC Slips",
      detail: "UP/Bihar scholarship forms, SSC/Railway admit cards & AEPS/BC transaction receipts",
    },
    {
      name: "Citizen Aadhaar & KYC Copies",
      detail: "PDFs and mobile photos up to 20 MB—auto-deleted in 30 minutes for citizen data privacy",
    },
  ],
  painTitle: "How ScantoAutoPrint upgrades a busy CSC / Jan Seva counter",
  pains: [
    {
      problem: "Operators sharing personal WhatsApp number with dozens of strangers daily",
      solution: "Replace WhatsApp Web completely with one permanent counter QR link (/s/your-shop).",
    },
    {
      problem: "Unattended customers asking 'kitne page hain, kitne paise hue?'",
      solution: "ScantoAutoPrint reads exact PDF pages, multiplies by your B&W or Colour INR rate, and collects UPI first.",
    },
    {
      problem: "Printer offline or out of paper causing payment disputes",
      solution: "60-second heartbeat safety automatically pauses online UPI if your PC/printer is offline—and 1-click Refund handles edge cases.",
    },
  ],
  highlights: [
    {
      title: "Direct UPI settlement to your CSC bank account",
      desc: "Connect Cashfree (UPI/Bank payout) or Razorpay OAuth so every print payment settles directly to your account with zero platform commission.",
    },
    {
      title: "Large-job approval guard",
      desc: "Set auto_print_max_pages so a 100-page PDF waits for your confirmation before consuming a whole ream of paper.",
    },
    {
      title: "Works with your existing Windows printer",
      desc: "Compatible with HP, Canon, Epson, Brother, and Ricoh laser or ink-tank printers installed on Windows 10 or 11.",
    },
  ],
  faqs: [
    {
      q: "Do citizens need an app to print at my Jan Seva Kendra?",
      a: "No app and no login. They scan your printed QR standee, select their PDF or photo, choose B&W or Colour, and pay via UPI or Cash.",
    },
    {
      q: "Is citizen data like Aadhaar or PAN safe on my CSC PC?",
      a: "Yes. Every uploaded file is automatically purged 30 minutes after the order's last status update—both from cloud storage and your Windows temp folder.",
    },
    {
      q: "Can I use two different printers for B&W and Colour?",
      a: "Yes. During Windows Print Agent setup, you map one Black & White printer and one Colour printer. Orders route automatically based on what the customer picks.",
    },
    {
      q: "What happens if a print fails because paper jammed?",
      a: "Your Owner Dashboard highlights jobs needing attention with 1-click Reprint, Browser Print fallback, or instant Refund.",
    },
  ],
  relatedLinks: [
    {
      title: "eMitra Kendra Auto-Print (Rajasthan)",
      desc: "Tailored for Rajasthan eMitra certificates, forms & SSO portal safety.",
      to: "/emitra-printing",
    },
    {
      title: "Xerox & Cybercafe Auto-Print",
      desc: "Self-service QR printing for photocopy shops and college cybercafes.",
      to: "/xerox-cybercafe-printing",
    },
  ],
};

const XEROX_CONFIG: AudienceSolutionConfig = {
  slug: "/xerox-cybercafe-printing",
  breadcrumbLabel: "Xerox & Cybercafe Auto-Print",
  seoTitle: "Xerox Shop & Cybercafe Auto-Print Software India | ScantoAutoPrint",
  seoDescription:
    "Automate document printing for Xerox shops, photocopy centers, and cybercafes in India. QR self-service PDF & photo printing with automatic INR billing, UPI payment & 30-min cleanup.",
  seoKeywords:
    "Xerox shop auto print software, cybercafe automated printing India, QR code self service printing for xerox shop, automatic PDF print software Windows, photocopy shop UPI print automation",
  eyebrow: "For Xerox Shops, Photocopy Centers & Cybercafes",
  h1: "Automated self-service printing for ",
  h1Highlight: "Xerox & cybercafes.",
  lead: "Eliminate manual file downloads, WhatsApp Web clutter, and USB drives. Walk-in customers scan your counter QR, upload PDFs or photos, pay in INR, and pick up finished prints automatically.",
  regionNote:
    "Ideal for neighbourhood Xerox shops, DTP centers, cybercafes, hostel/college campus print counters, and coaching hub print shops across India.",
  documentsTitle: "Built for high-volume walk-in print jobs",
  documentsSubtitle:
    "From single-page resumes to 200-page college notes, let software handle file intake, page counting, payment, and printing.",
  documents: [
    {
      name: "Resumes, Cover Letters & Office Docs",
      detail: "Instant PDF upload from phone with crisp B&W or Colour printer routing",
    },
    {
      name: "College Notes, Assignments & E-Books",
      detail: "Supports PDFs up to 20 MB & 500 pages, plus 1–100 copies with automatic INR total",
    },
    {
      name: "Exam Admit Cards & Travel Tickets",
      detail: "Train/flight tickets, hotel bookings, and exam hall tickets printed in seconds",
    },
    {
      name: "Photos & Scanned ID Prints",
      detail: "JPG and PNG uploads accepted with automatic 30-minute post-print file deletion",
    },
  ],
  painTitle: "Why Xerox & cybercafe owners automate with ScantoAutoPrint",
  pains: [
    {
      problem: "Peak-hour rush where 5 customers wait while you download files one by one",
      solution: "Customers upload & pay in parallel on their own phones; jobs queue automatically in order.",
    },
    {
      problem: "Manual WhatsApp/email cleanup & messy desktop folders full of customer files",
      solution: "Zero desktop clutter—every print job auto-deletes after 30 minutes from server and PC.",
    },
    {
      problem: "Accidental huge printouts or unpaid jobs",
      solution: "Online UPI collects upfront, Cash orders require your click to approve, and large-page limits guard paper stock.",
    },
  ],
  highlights: [
    {
      title: "Custom B&W and Colour rates in INR",
      desc: "Set and update your own per-page Black & White and Colour rates anytime from the Pricing dashboard.",
    },
    {
      title: "Stuck-job recovery & Browser Print fallback",
      desc: "Jobs stuck longer than 5 minutes are flagged automatically with 1-click Reprint, Browser Print, or Refund.",
    },
    {
      title: "Starts at ₹99/month after 10 free prints",
      desc: "Register in 60 seconds with 10 free prints. Continue for ₹99/mo, ₹549/6 mo, or ₹999/yr with zero per-order commission.",
    },
  ],
  faqs: [
    {
      q: "What file formats and sizes can walk-in customers upload?",
      a: "Customers can upload unencrypted PDF, JPG, and PNG files up to 20 MB and up to 500 pages, with 1 to 100 copies per order.",
    },
    {
      q: "Can I pause auto-printing if my Xerox/printer needs paper or toner?",
      a: "Yes. You can pause printing directly from the Windows tray icon or Owner Dashboard. When your agent is offline for 60 seconds, online payments pause automatically.",
    },
    {
      q: "How do I receive online UPI payments from customers?",
      a: "Connect Cashfree (UPI/Bank payout or API keys) or Razorpay OAuth in the Payments tab. Customer payments settle directly to your shop bank account.",
    },
    {
      q: "Do I need special hardware to run ScantoAutoPrint?",
      a: "No special kiosk hardware needed—just any Windows PC connected to your existing B&W or Colour printer and a printed QR standee on your counter.",
    },
  ],
  relatedLinks: [
    {
      title: "eMitra Kendra Auto-Print (Rajasthan)",
      desc: "Automated certificate, form & receipt printing for Rajasthan eMitra centers.",
      to: "/emitra-printing",
    },
    {
      title: "Jan Seva Kendra / CSC Printing",
      desc: "Self-service citizen document printing for Digital Seva & CSC operators.",
      to: "/jan-seva-kendra-printing",
    },
  ],
};

function AudienceSolutionPage({ config }: { config: AudienceSolutionConfig }) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const structuredData = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: config.seoTitle,
      description: config.seoDescription,
      url: `${SITE_URL}${config.slug}`,
      inLanguage: "en-IN",
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: config.breadcrumbLabel, item: `${SITE_URL}${config.slug}` },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: config.faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];

  return (
    <PublicLayout>
      <SeoHead
        title={config.seoTitle}
        description={config.seoDescription}
        path={config.slug}
        keywords={config.seoKeywords}
        structuredData={structuredData}
      />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-800/80 bg-[#030712] bg-grid-dark py-14 sm:py-20">
        <Spotlight className="-top-40 left-0 md:left-40" fill="rgba(99, 102, 241, 0.3)" />
        <Spotlight className="-top-20 right-0 md:right-20" fill="rgba(6, 182, 212, 0.16)" />
        <BackgroundBeams className="opacity-50" />

        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
          <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 font-mono text-xs text-slate-400">
            <Link to="/" className="hover:text-cyan-300 transition-colors">
              Home
            </Link>
            <span>/</span>
            <span className="text-slate-200">{config.breadcrumbLabel}</span>
          </nav>

          <div className="grid gap-10 lg:grid-cols-12 items-center">
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                  {config.eyebrow}
                </span>
                {config.priorityBadge && <Badge tone="good">{config.priorityBadge}</Badge>}
              </div>

              <motion.h1
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: STUDIO_EASE }}
                className="mt-5 font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:leading-[1.08]"
              >
                {config.h1}
                <span className="bg-gradient-to-r from-cyan-300 via-indigo-400 to-emerald-300 bg-clip-text text-transparent">
                  {config.h1Highlight}
                </span>
              </motion.h1>

              <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">{config.lead}</p>
              <p className="mt-3 text-sm text-cyan-200/90">{config.regionNote}</p>

              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                <MovingBorderFrame>
                  <Link
                    to="/admin/register.html"
                    className="inline-flex h-12 items-center gap-2 px-6 text-sm font-semibold text-white hover:text-cyan-200 transition-colors sm:text-[15px]"
                  >
                    <span>Start Free (10 Trial Prints)</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </MovingBorderFrame>
                <Link to="/for-shops" className={buttonVariants({ variant: "darkOutline", size: "lg" })}>
                  See Windows Agent Setup
                </Link>
              </div>

              <div className="mt-7 grid max-w-xl grid-cols-3 gap-4 border-t border-slate-800/80 pt-5">
                <div>
                  <strong className="block font-display text-lg font-bold text-white">0 Pendrives</strong>
                  <span className="text-xs text-slate-400">Zero USB virus risk</span>
                </div>
                <div>
                  <strong className="block font-display text-lg font-bold text-cyan-300">UPI + Cash</strong>
                  <span className="text-xs text-slate-400">Direct shop payout</span>
                </div>
                <div>
                  <strong className="block font-display text-lg font-bold text-emerald-300">₹99 / mo</strong>
                  <span className="text-xs text-slate-400">After 10 free prints</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <CardSpotlight glowColor="rgba(6, 182, 212, 0.22)">
                <div className="overflow-hidden rounded-2xl border border-slate-800">
                  <img
                    src="/images/agent-setup.jpg"
                    alt={`${config.breadcrumbLabel} Windows Print Agent connected to counter printer`}
                    className="h-52 w-full object-cover"
                  />
                </div>
                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-cyan-300">
                      60-Second Counter Setup
                    </span>
                    <Badge tone="brand">Windows 10/11</Badge>
                  </div>
                  <ul className="space-y-2 text-sm text-slate-300">
                    {[
                      "Register shop & get your printable counter QR standee",
                      "Install PrintAgentSetup.exe & pair with 8-digit code",
                      "Set B&W / Colour INR rates & connect UPI or Cash",
                    ].map((step) => (
                      <li key={step} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </CardSpotlight>
            </div>
          </div>
        </div>
      </section>

      {/* Common Documents */}
      <section className="border-b border-slate-800/80 bg-[#050A18] py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="max-w-2xl">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              Everyday Counter Jobs
            </span>
            <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">{config.documentsTitle}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300 sm:text-base">{config.documentsSubtitle}</p>
          </Reveal>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {config.documents.map((doc) => (
              <CardSpotlight key={doc.name} className="flex flex-col justify-between">
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/10 text-cyan-300">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-white">{doc.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{doc.detail}</p>
                </div>
              </CardSpotlight>
            ))}
          </div>
        </div>
      </section>

      {/* Before vs After / Pain Points */}
      <section className="border-b border-slate-800/80 bg-[#030712] bg-dot-dark py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mx-auto max-w-2xl text-center">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">
              Before vs With ScantoAutoPrint
            </span>
            <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">{config.painTitle}</h2>
          </Reveal>

          <div className="mt-10 grid gap-5 lg:grid-cols-3">
            {config.pains.map((item) => (
              <CardSpotlight key={item.problem} glowColor="rgba(16, 185, 129, 0.2)">
                <div className="space-y-4">
                  <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-rose-300">
                      Old Manual Way
                    </span>
                    <p className="mt-1 text-sm text-slate-200">{item.problem}</p>
                  </div>
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      Automated with QR
                    </span>
                    <p className="mt-1 text-sm text-white">{item.solution}</p>
                  </div>
                </div>
              </CardSpotlight>
            ))}
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-3">
            {config.highlights.map((h, i) => {
              const Icon = i === 0 ? ShieldAlert : i === 1 ? Timer : Printer;
              return (
                <CardSpotlight key={h.title}>
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-white">{h.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">{h.desc}</p>
                </CardSpotlight>
              );
            })}
          </div>
        </div>
      </section>

      {/* INR Pricing Strip */}
      <section className="border-b border-slate-800/80 bg-[#050A18] py-14 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <CardSpotlight className="border-indigo-500/30">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 text-cyan-300 font-mono text-xs font-bold uppercase tracking-wider">
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                  <span>Transparent INR Pricing · Zero Commission</span>
                </div>
                <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
                  10 Free Prints to Start, Then ₹99/Month
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  Register your counter directly in 60 seconds with <strong className="text-white">10 free customer prints</strong>.
                  Upgrade anytime to Monthly (<strong className="text-white">₹99 INR</strong>), 6 Months (
                  <strong className="text-white">₹549 INR</strong>), or 1 Year (<strong className="text-white">₹999 INR</strong>).
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <Link to="/admin/register.html" className={buttonVariants({ variant: "primary", size: "lg" })}>
                  Register Shop Free
                </Link>
                <a href="tel:+919982385483" className={buttonVariants({ variant: "darkOutline", size: "lg" })}>
                  Call +91 9982385483
                </a>
              </div>
            </div>
          </CardSpotlight>
        </div>
      </section>

      {/* FAQs + Cross Links */}
      <section className="bg-[#030712] py-14 sm:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <Reveal className="text-center">
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-400">FAQ</span>
            <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
              Frequently Asked Questions
            </h2>
          </Reveal>

          <div className="mt-8 space-y-3">
            {config.faqs.map((item, idx) => {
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

          <div className="mt-12 grid gap-4 sm:grid-cols-2">
            {config.relatedLinks.map((rel) => (
              <Link
                key={rel.to}
                to={rel.to}
                className="group rounded-2xl border border-slate-800 bg-slate-900/60 p-5 hover:border-cyan-400/50 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    Other Counter Solutions
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-cyan-300 transition-colors" />
                </div>
                <h3 className="mt-2 font-display text-base font-bold text-white">{rel.title}</h3>
                <p className="mt-1 text-sm text-slate-400">{rel.desc}</p>
              </Link>
            ))}
          </div>

          <div className="mt-8 flex items-center justify-center gap-2 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>30-minute automatic document deletion · 60-second offline printer safety lock</span>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}

export function EmitraPrintingPage() {
  return <AudienceSolutionPage config={EMITRA_CONFIG} />;
}

export function JanSevaPrintingPage() {
  return <AudienceSolutionPage config={JAN_SEVA_CONFIG} />;
}

export function XeroxCybercafePage() {
  return <AudienceSolutionPage config={XEROX_CONFIG} />;
}
