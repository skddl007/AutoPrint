import { Link, useNavigate } from "react-router-dom";
import { LogOut, Store } from "lucide-react";
import { API } from "@/lib/api";
import { SeoHead } from "@/components/SeoHead";
import { CmykRegistration } from "@/components/ui/MotionPrimitives";

export function PlatformLayout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await API.logout();
    } catch {
      // ignore
    }
    navigate("/platform/login.html");
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <SeoHead
        title="Platform Admin — ScantoAutoPrint"
        description="Platform administration portal."
        path="/platform/shops"
        noindex
      />
      <header className="noprint sticky top-0 z-40 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link to="/platform/shops.html" className="flex items-center gap-2.5">
              <img src="/images/logo.png" alt="ScantoAutoPrint" className="h-7 w-auto sm:h-8" />
              <span className="sr-only">ScantoAutoPrint</span>
            </Link>
            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-800">
              Platform
            </span>
            <CmykRegistration className="hidden sm:inline-flex" />
          </div>

          <nav className="flex items-center gap-2" aria-label="Platform navigation">
            <Link
              to="/platform/shops.html"
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200/80 bg-brand-50 px-3 py-2 text-sm font-semibold text-brand-700"
            >
              <Store className="h-4 w-4" aria-hidden="true" />
              <span>Shops</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-zinc-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
