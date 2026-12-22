import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Eye, EyeOff, Lock, Phone, Sparkles } from "lucide-react";
import { API } from "@/lib/api";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { SeoHead } from "@/components/SeoHead";
import { BackgroundBeams, Spotlight } from "@/components/aceternity/Spotlight";
import { CardSpotlight } from "@/components/aceternity/CardEffects";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";

export function OwnerLoginPage() {
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await API.login(phone.trim(), password);
      navigate("/admin/orders.html");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setBusy(false);
    }
  }

  return (
    <PublicLayout>
      <SeoHead
        title="Shop Owner Login — ScantoAutoPrint"
        description="Sign in to your ScantoAutoPrint shop owner dashboard."
        path="/admin/login"
        noindex
      />
      <div className="relative overflow-hidden bg-[#030712] bg-grid-dark py-12 px-4 sm:px-6 sm:py-16">
        <Spotlight className="-top-40 left-0 md:left-32" fill="rgba(99, 102, 241, 0.28)" />
        <BackgroundBeams className="opacity-40" />

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: STUDIO_EASE }}
          className="relative z-10 mx-auto grid w-full max-w-5xl gap-6 lg:grid-cols-12 items-stretch"
        >
          {/* Left Midnight Info Card */}
          <CardSpotlight className="flex flex-col justify-between gap-6 lg:col-span-5" glowColor="rgba(6, 182, 212, 0.22)">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                <Sparkles className="h-3 w-3" />
                Shop Owner Portal
              </span>
              <h2 className="mt-4 font-display text-2xl font-bold leading-snug text-white">
                Run your print counter on autopilot.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Approve cash or large jobs, monitor your Windows print agent, download your counter QR, and accept
                direct UPI settlements.
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-800">
              <img
                src="/images/agent-setup.jpg"
                alt="ScantoAutoPrint Windows Print Agent"
                className="h-44 w-full object-cover"
              />
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#030712]/90 p-4 space-y-3">
              <div>
                <small className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  New print shop owner?
                </small>
                <p className="mt-1 text-xs text-slate-300">
                  Register your shop directly and get <strong className="text-white">10 free trial prints</strong>{" "}
                  immediately.
                </p>
              </div>
              <Link to="/admin/register.html" className={buttonVariants({ variant: "primary", fullWidth: true, size: "sm" })}>
                Register your shop free →
              </Link>
              <div className="border-t border-slate-800 pt-2.5 text-xs text-slate-400">
                Need help? Call or WhatsApp:{" "}
                <a href="tel:9982385483" className="font-semibold text-white hover:text-cyan-300">9982385483</a> ·{" "}
                <a href="tel:6397039765" className="font-semibold text-white hover:text-cyan-300">6397039765</a>
              </div>
            </div>
          </CardSpotlight>

          {/* Right Glass Login Form */}
          <CardSpotlight className="flex flex-col justify-center lg:col-span-7" glowColor="rgba(99, 102, 241, 0.24)">
            <div className="mx-auto w-full max-w-md py-2">
              <Badge tone="brand">Owner Access</Badge>
              <h1 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">Welcome back</h1>
              <p className="mt-1.5 text-sm text-slate-300">
                Sign in with your registered shop mobile number and password.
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
                      placeholder="10-digit mobile number"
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
                      type={showPw ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      required
                      className="w-full rounded-xl border border-slate-700 bg-[#030712]/90 py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="absolute right-3 top-2.5 rounded-md p-1 text-slate-400 hover:text-white"
                    >
                      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button type="submit" variant="primary" fullWidth size="lg" disabled={busy}>
                  {busy ? "Signing in…" : "Sign in to dashboard"}
                </Button>

                {error && <AlertBanner tone="err" message={error} />}
              </form>

              <p className="mt-6 text-center text-xs text-slate-400">
                New shop?{" "}
                <Link to="/admin/register.html" className="font-semibold text-cyan-300 hover:underline">
                  Register directly &amp; get 10 free prints
                </Link>
                . Forgot password? See{" "}
                <Link to="/support.html" className="font-semibold text-cyan-300 hover:underline">
                  Support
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
