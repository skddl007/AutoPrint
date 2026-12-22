import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Mail, MapPin, Menu, Phone, ShieldCheck, X } from "lucide-react";
import { apiUrl } from "@/lib/api";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/Button";

const navItems = [
  { label: "How it works", href: "/#how-it-works" },
  { label: "For counters", href: "/#target-counters" },
  { label: "Pricing (INR)", href: "/#pricing" },
  { label: "For shops", href: "/for-shops", match: "/for-shops" },
  { label: "Support", href: "/support", match: "/support" },
  { label: "Contact Us", href: "/contact", match: "/contact" },
];

export function PublicHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 14);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 transition-all duration-200",
        scrolled
          ? "border-b border-slate-800/90 bg-[#030712]/85 backdrop-blur-xl shadow-[0_8px_30px_rgba(0,0,0,0.45)]"
          : "border-b border-slate-800/50 bg-[#030712]/70 backdrop-blur-md"
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <span className="inline-flex items-center rounded-xl bg-white px-2.5 py-1 shadow-xs">
            <img src="/images/logo.png" alt="ScantoAutoPrint" className="h-6 w-auto" />
            <span className="sr-only">ScantoAutoPrint</span>
          </span>
        </Link>

        <nav
          className="hidden lg:flex items-center gap-0.5 rounded-full border border-slate-800 bg-slate-900/75 p-1 backdrop-blur-md"
          aria-label="Primary"
          onMouseLeave={() => setHovered(null)}
        >
          {navItems.map((item) => {
            const active = Boolean(item.match && pathname.startsWith(item.match));
            const isHighlighted = hovered === item.label || (!hovered && active);
            const commonClass = cn(
              "relative rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
              active ? "text-white" : "text-slate-300 hover:text-white"
            );

            const content = (
              <>
                {isHighlighted && (
                  <motion.span
                    layoutId="aurora-nav-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-indigo-500/20 border border-indigo-400/35 -z-0"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </>
            );

            return item.href.includes("#") ? (
              <a
                key={item.label}
                href={item.href}
                onMouseEnter={() => setHovered(item.label)}
                className={commonClass}
              >
                {content}
              </a>
            ) : (
              <Link
                key={item.label}
                to={item.href}
                onMouseEnter={() => setHovered(item.label)}
                className={commonClass}
              >
                {content}
              </Link>
            );
          })}
        </nav>

        <div className="hidden lg:flex items-center gap-2">
          <Link to="/admin/login.html" className={buttonVariants({ variant: "darkGhost", size: "sm" })}>
            Owner login
          </Link>
          <Link to="/admin/register.html" className={buttonVariants({ variant: "primary", size: "sm" })}>
            <span>Register shop</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle navigation"
          aria-expanded={open}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 lg:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-slate-800 bg-[#050A18] px-4 py-4 lg:hidden"
          >
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {navItems.map((item) =>
                item.href.includes("#") ? (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800/80"
                  >
                    {item.label}
                  </a>
                ) : (
                  <Link
                    key={item.label}
                    to={item.href}
                    className="rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800/80"
                  >
                    {item.label}
                  </Link>
                )
              )}
            </nav>
            <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-800 pt-4">
              <Link to="/admin/login.html" className={buttonVariants({ variant: "darkOutline", fullWidth: true })}>
                Owner login
              </Link>
              <Link to="/admin/register.html" className={buttonVariants({ variant: "primary", fullWidth: true })}>
                Register shop
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-slate-800/90 bg-[#020510] text-slate-400">
      {/* Subtle Top Aurora Hairline Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 h-56 w-[620px] -translate-x-1/2 rounded-full bg-indigo-600/15 blur-3xl"
      />

      <div className="relative z-10 mx-auto max-w-6xl px-4 pt-14 pb-10 sm:px-6">
        <div className="rounded-3xl border border-slate-800/90 bg-slate-900/50 p-6 backdrop-blur-md sm:p-10">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12">
            {/* Brand + Support Summary */}
            <div className="space-y-4 lg:col-span-4">
              <Link to="/" className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 shadow-xs">
                <img src="/images/logo.png" alt="ScantoAutoPrint" className="h-7 w-auto" />
                <span className="sr-only">ScantoAutoPrint</span>
              </Link>
              <p className="max-w-sm text-sm leading-relaxed text-slate-300">
                QR-based self-service auto-printing for Rajasthan eMitra Kendras, Jan Seva / CSC centers, Xerox shops &amp;
                cybercafes. Direct UPI, INR pricing, and 30-minute automatic file deletion.
              </p>

              <div className="flex flex-col gap-2 pt-1 text-xs text-slate-300">
                <span className="inline-flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
                  U Block, Gurugram, Haryana, India
                </span>
                <div className="flex flex-wrap gap-3 pt-1">
                  <a
                    href="mailto:support@scantoautoprint.shop"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#030712]/80 px-2.5 py-1.5 font-medium text-slate-200 hover:border-cyan-400/50 transition-colors"
                  >
                    <Mail className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                    support@scantoautoprint.shop
                  </a>
                  <a
                    href="tel:+919982385483"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#030712]/80 px-2.5 py-1.5 font-medium text-slate-200 hover:border-cyan-400/50 transition-colors"
                  >
                    <Phone className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    +91 9982385483
                  </a>
                </div>
              </div>
            </div>

            {/* Links Columns */}
            <div className="lg:col-span-3">
              <h4 className="mb-3.5 font-mono text-[11px] font-bold uppercase tracking-widest text-cyan-300">
                Solutions
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link to="/emitra-printing" className="hover:text-white transition-colors">
                    eMitra Kendra (Rajasthan)
                  </Link>
                </li>
                <li>
                  <Link to="/jan-seva-kendra-printing" className="hover:text-white transition-colors">
                    Jan Seva Kendra / CSC
                  </Link>
                </li>
                <li>
                  <Link to="/xerox-cybercafe-printing" className="hover:text-white transition-colors">
                    Xerox &amp; Cybercafes
                  </Link>
                </li>
                <li>
                  <Link to="/for-shops" className="hover:text-white transition-colors">
                    Windows Agent Setup
                  </Link>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h4 className="mb-3.5 font-mono text-[11px] font-bold uppercase tracking-widest text-indigo-300">
                Portals
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li><Link to="/" className="hover:text-white transition-colors">Home</Link></li>
                <li><a href="/#pricing" className="hover:text-white transition-colors">INR Pricing</a></li>
                <li><Link to="/admin/login.html" className="hover:text-white transition-colors">Owner login</Link></li>
                <li><Link to="/admin/register.html" className="hover:text-white transition-colors">Register shop</Link></li>
                <li>
                  <a href={apiUrl("/download/agent.zip")} download="agent.zip" className="hover:text-white transition-colors">
                    Windows Agent
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-3">
              <h4 className="mb-3.5 font-mono text-[11px] font-bold uppercase tracking-widest text-emerald-300">
                Support &amp; Policies
              </h4>
              <ul className="space-y-2.5 text-sm">
                <li><Link to="/support" className="hover:text-white transition-colors">Help &amp; FAQ</Link></li>
                <li><Link to="/contact" className="hover:text-white transition-colors">Contact Us</Link></li>
                <li><Link to="/terms" className="hover:text-white transition-colors">Terms &amp; Conditions</Link></li>
                <li><Link to="/refunds" className="hover:text-white transition-colors">Refunds &amp; Cancellations</Link></li>
                <li><Link to="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-slate-800/80 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
            <span>© 2026 ScantoAutoPrint · U Block, Gurugram, Haryana, India. All rights reserved.</span>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-[#030712] px-2.5 py-1 text-slate-300">
                <ShieldCheck className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                30-min auto cleanup
              </span>
              <span className="rounded-full border border-slate-800 bg-[#030712] px-2.5 py-1 text-slate-300">
                INR (₹)
              </span>
            </div>
          </div>
        </div>

        {/* Subtle Ambient Footer Wordmark */}
        <div
          aria-hidden="true"
          className="mt-6 select-none text-center font-display text-[10vw] font-extrabold uppercase leading-none tracking-tighter text-white/[0.03] sm:text-7xl lg:text-8xl"
        >
          SCANTOAUTOPRINT
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#030712] text-slate-100">
      <PublicHeader />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
