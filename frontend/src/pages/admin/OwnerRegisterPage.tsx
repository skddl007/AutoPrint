import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Check } from "lucide-react";
import { API } from "@/lib/api";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { SeoHead } from "@/components/SeoHead";
import { BackgroundBeams, Spotlight } from "@/components/aceternity/Spotlight";
import { CardSpotlight } from "@/components/aceternity/CardEffects";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { STUDIO_EASE } from "@/components/ui/MotionPrimitives";

export function OwnerRegisterPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setBusy(true);
    try {
      await API.register({
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        password,
      });
      navigate("/setup.html?step=2");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
      setBusy(false);
    }
  }

  return (
    <PublicLayout>
      <SeoHead
        title="Register Your Print Shop (10 Free Prints) — ScantoAutoPrint"
        description="Register your eMitra Kendra, Jan Seva / CSC center, or Xerox shop on ScantoAutoPrint in 60 seconds and get 10 free trial prints."
        path="/admin/register"
        noindex
      />
      <div className="relative overflow-hidden bg-[#030712] bg-grid-dark py-12 px-4 sm:px-6 sm:py-16">
        <Spotlight className="-top-40 left-0 md:left-32" fill="rgba(16, 185, 129, 0.22)" />
        <BackgroundBeams className="opacity-40" />

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: STUDIO_EASE }}
          className="relative z-10 mx-auto grid w-full max-w-5xl gap-6 lg:grid-cols-12 items-stretch"
        >
          {/* Left Trial & Plan Benefits */}
          <CardSpotlight className="flex flex-col justify-between gap-6 lg:col-span-5" glowColor="rgba(16, 185, 129, 0.22)">
            <div>
              <span className="inline-flex rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
                10 Free Trial Prints
              </span>
              <h2 className="mt-4 font-display text-2xl font-bold leading-snug text-white">
                Register your shop in 60 seconds.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Create your ScantoAutoPrint counter QR directly—no waiting. Every new shop starts with{" "}
                <strong className="text-white">10 free prints</strong>, then choose an affordable plan anytime.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#030712]/80 p-5">
              <small className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                Simple Shop Subscription Plans
              </small>
              <ul className="mt-3 space-y-2.5 text-sm text-slate-200">
                {[
                  "First 10 customer prints FREE on registration",
                  "Monthly Plan — ₹99 / month",
                  "6 Months Plan — ₹549 / 6 months",
                  "1 Year Plan — ₹999 / year",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <Check className="h-4 w-4 mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-[#030712]/80 p-4 text-xs text-slate-300">
              <small className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Need help setting up?
              </small>
              <p className="mt-1">
                Call or WhatsApp:{" "}
                <a href="tel:9982385483" className="font-semibold text-white hover:text-cyan-300">9982385483</a> ·{" "}
                <a href="tel:6397039765" className="font-semibold text-white hover:text-cyan-300">6397039765</a>
              </p>
            </div>
          </CardSpotlight>

          {/* Right Registration Form */}
          <CardSpotlight className="flex flex-col justify-center lg:col-span-7" glowColor="rgba(99, 102, 241, 0.24)">
            <div className="mx-auto w-full max-w-md py-2">
              <Badge tone="brand">Direct Shop Registration</Badge>
              <h1 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">
                Create your shop account
              </h1>
              <p className="mt-1.5 text-sm text-slate-300">
                Get your shop QR, 10 free trial prints, and Windows agent pairing right away.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-3.5">
                <div>
                  <label htmlFor="name" className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Shop name
                  </label>
                  <input
                    id="name"
                    maxLength={200}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Shree Sai Xerox & Print"
                    required
                    className="w-full rounded-xl border border-slate-700 bg-[#030712]/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                  />
                </div>

                <div>
                  <label htmlFor="phone" className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Owner mobile number
                  </label>
                  <input
                    id="phone"
                    inputMode="numeric"
                    pattern="[6-9][0-9]{9}"
                    title="10-digit Indian mobile number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    autoComplete="username"
                    required
                    className="w-full rounded-xl border border-slate-700 bg-[#030712]/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                  />
                </div>

                <div>
                  <label htmlFor="address" className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Shop address (shown on customer QR page)
                  </label>
                  <input
                    id="address"
                    maxLength={500}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Shop no., market, landmark"
                    className="w-full rounded-xl border border-slate-700 bg-[#030712]/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                  />
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="password" className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                      Create password
                    </label>
                    <input
                      id="password"
                      type="password"
                      minLength={8}
                      maxLength={200}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 chars"
                      autoComplete="new-password"
                      required
                      className="w-full rounded-xl border border-slate-700 bg-[#030712]/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="confirm" className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                      Confirm password
                    </label>
                    <input
                      id="confirm"
                      type="password"
                      minLength={8}
                      maxLength={200}
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      placeholder="Re-enter password"
                      autoComplete="new-password"
                      required
                      className="w-full rounded-xl border border-slate-700 bg-[#030712]/90 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                    />
                  </div>
                </div>

                <Button type="submit" variant="primary" fullWidth size="lg" disabled={busy} className="mt-2">
                  {busy ? "Creating shop…" : "Register shop & continue setup"}
                </Button>

                {error && <AlertBanner tone="err" message={error} />}
              </form>

              <p className="mt-5 text-center text-xs text-slate-400">
                Already registered?{" "}
                <Link to="/admin/login.html" className="font-semibold text-cyan-300 hover:underline">
                  Sign in to owner dashboard
                </Link>
              </p>
            </div>
          </CardSpotlight>
        </motion.div>
      </div>
    </PublicLayout>
  );
}
