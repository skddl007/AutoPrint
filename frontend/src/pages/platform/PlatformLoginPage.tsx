import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Lock, Phone } from "lucide-react";
import { API } from "@/lib/api";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { SeoHead } from "@/components/SeoHead";
import { BackgroundBeams, Spotlight } from "@/components/aceternity/Spotlight";
import { CardSpotlight } from "@/components/aceternity/CardEffects";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";

export function PlatformLoginPage() {
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const r = await API.login(phone.trim(), password);
      if (r.role !== "superadmin") {
        throw new Error("This is not an admin account");
      }
      navigate("/platform/shops.html");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setBusy(false);
    }
  }

  return (
    <PublicLayout>
      <SeoHead
        title="Platform Admin Login — ScantoAutoPrint"
        description="Platform administrator login."
        path="/platform/login"
        noindex
      />
      <div className="relative overflow-hidden bg-[#030712] bg-grid-dark py-12 px-4 sm:px-6 sm:py-16">
        <Spotlight className="-top-40 left-0 md:left-32" fill="rgba(245, 158, 11, 0.18)" />
        <BackgroundBeams className="opacity-40" />

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: STUDIO_EASE }}
          className="relative z-10 mx-auto grid w-full max-w-5xl gap-6 lg:grid-cols-12 items-stretch"
        >
          <CardSpotlight className="flex flex-col justify-between gap-6 lg:col-span-5" glowColor="rgba(245, 158, 11, 0.2)">
            <div>
              <span className="inline-flex rounded-full border border-amber-400/30 bg-amber-500/15 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-200">
                Platform Administration
              </span>
              <h2 className="mt-4 font-display text-2xl font-bold leading-snug text-white">
                Manage partner print shops across ScantoAutoPrint.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Onboard new copy centres, issue one-time WhatsApp setup links, monitor readiness checklists, and
                activate live QR stations.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-white p-4">
              <img
                src="/images/hero-autoprint.svg"
                alt="ScantoAutoPrint QR Printing Network"
                className="h-40 w-full object-contain"
              />
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#030712]/80 p-4 text-xs text-slate-300">
              <small className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Shop Onboarding Desk
              </small>
              <p className="mt-1">
                <a href="tel:9982385483" className="font-semibold text-white hover:text-cyan-300">Mo. 9982385483</a> ·{" "}
                <a href="tel:6397039765" className="font-semibold text-white hover:text-cyan-300">Mo. 6397039765</a>
              </p>
            </div>
          </CardSpotlight>

          <CardSpotlight className="flex flex-col justify-center lg:col-span-7" glowColor="rgba(99, 102, 241, 0.24)">
            <div className="mx-auto w-full max-w-md py-2">
              <Badge tone="warn">Superadmin</Badge>
              <h1 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">Platform sign in</h1>
              <p className="mt-1.5 text-sm text-slate-300">
                Authorized platform administrators only. Enter your superadmin credentials.
              </p>

              <form onSubmit={handleSubmit} className="mt-7 space-y-4">
                <div>
                  <label htmlFor="phone" className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Phone number
                  </label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
                    <input
                      id="phone"
                      inputMode="numeric"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Admin phone number"
                      autoComplete="username"
                      required
                      className="w-full rounded-xl border border-slate-700 bg-[#030712]/90 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="password" className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
                    <input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter admin password"
                      autoComplete="current-password"
                      required
                      className="w-full rounded-xl border border-slate-700 bg-[#030712]/90 py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                    />
                  </div>
                </div>

                <Button type="submit" variant="primary" fullWidth size="lg" disabled={busy}>
                  {busy ? "Signing in…" : "Sign in as superadmin"}
                </Button>

                {error && <AlertBanner tone="err" message={error} />}
              </form>

              <p className="mt-6 text-center text-xs text-slate-400">
                Are you a shop owner? Go to{" "}
                <Link to="/admin/login.html" className="font-semibold text-cyan-300 hover:underline">
                  Owner login
                </Link>
                .
              </p>
            </div>
          </CardSpotlight>
        </motion.div>
      </div>
    </PublicLayout>
  );
}
