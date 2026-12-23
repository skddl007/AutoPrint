import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";
import { HomePage } from "@/pages/HomePage";
import { CustomerShopPage } from "@/pages/CustomerShopPage";
import { TrackOrderPage } from "@/pages/TrackOrderPage";

const ForShopsPage = lazy(() => import("@/pages/ForShopsPage").then((m) => ({ default: m.ForShopsPage })));
const EmitraPrintingPage = lazy(() =>
  import("@/pages/AudienceSolutionPage").then((m) => ({ default: m.EmitraPrintingPage }))
);
const JanSevaPrintingPage = lazy(() =>
  import("@/pages/AudienceSolutionPage").then((m) => ({ default: m.JanSevaPrintingPage }))
);
const XeroxCybercafePage = lazy(() =>
  import("@/pages/AudienceSolutionPage").then((m) => ({ default: m.XeroxCybercafePage }))
);
const SupportPage = lazy(() => import("@/pages/SupportPage").then((m) => ({ default: m.SupportPage })));
const ContactPage = lazy(() => import("@/pages/ContactPage").then((m) => ({ default: m.ContactPage })));
const TermsPage = lazy(() => import("@/pages/LegalPages").then((m) => ({ default: m.TermsPage })));
const RefundsPage = lazy(() => import("@/pages/LegalPages").then((m) => ({ default: m.RefundsPage })));
const PrivacyPage = lazy(() => import("@/pages/LegalPages").then((m) => ({ default: m.PrivacyPage })));
const ShopSetupPage = lazy(() => import("@/pages/ShopSetupPage").then((m) => ({ default: m.ShopSetupPage })));
const OwnerLoginPage = lazy(() => import("@/pages/admin/OwnerLoginPage").then((m) => ({ default: m.OwnerLoginPage })));
const OwnerRegisterPage = lazy(() =>
  import("@/pages/admin/OwnerRegisterPage").then((m) => ({ default: m.OwnerRegisterPage }))
);
const OwnerOrdersPage = lazy(() =>
  import("@/pages/admin/OwnerOrdersPage").then((m) => ({ default: m.OwnerOrdersPage }))
);
const OwnerRevenuePage = lazy(() =>
  import("@/pages/admin/OwnerRevenuePage").then((m) => ({ default: m.OwnerRevenuePage }))
);
const OwnerPricingPage = lazy(() =>
  import("@/pages/admin/OwnerPricingPage").then((m) => ({ default: m.OwnerPricingPage }))
);
const OwnerQrPage = lazy(() => import("@/pages/admin/OwnerQrPage").then((m) => ({ default: m.OwnerQrPage })));
const OwnerPaymentsPage = lazy(() =>
  import("@/pages/admin/OwnerPaymentsPage").then((m) => ({ default: m.OwnerPaymentsPage }))
);
const OwnerSubscriptionPage = lazy(() =>
  import("@/pages/admin/OwnerSubscriptionPage").then((m) => ({ default: m.OwnerSubscriptionPage }))
);
const OwnerAgentPage = lazy(() => import("@/pages/admin/OwnerAgentPage").then((m) => ({ default: m.OwnerAgentPage })));
const PlatformLoginPage = lazy(() =>
  import("@/pages/platform/PlatformLoginPage").then((m) => ({ default: m.PlatformLoginPage }))
);
const PlatformShopsPage = lazy(() =>
  import("@/pages/platform/PlatformShopsPage").then((m) => ({ default: m.PlatformShopsPage }))
);
const PlatformShopDetailPage = lazy(() =>
  import("@/pages/platform/PlatformShopDetailPage").then((m) => ({ default: m.PlatformShopDetailPage }))
);

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-medium text-slate-500">
      Loading…
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/index.html" element={<HomePage />} />
            <Route path="/for-shops" element={<ForShopsPage />} />
            <Route path="/for-shops.html" element={<ForShopsPage />} />
            <Route path="/emitra-printing" element={<EmitraPrintingPage />} />
            <Route path="/emitra-printing.html" element={<EmitraPrintingPage />} />
            <Route path="/jan-seva-kendra-printing" element={<JanSevaPrintingPage />} />
            <Route path="/jan-seva-kendra-printing.html" element={<JanSevaPrintingPage />} />
            <Route path="/xerox-cybercafe-printing" element={<XeroxCybercafePage />} />
            <Route path="/xerox-cybercafe-printing.html" element={<XeroxCybercafePage />} />
            <Route path="/support" element={<SupportPage />} />
            <Route path="/support.html" element={<SupportPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/contact.html" element={<ContactPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/terms.html" element={<TermsPage />} />
            <Route path="/refunds" element={<RefundsPage />} />
            <Route path="/refunds.html" element={<RefundsPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/privacy.html" element={<PrivacyPage />} />

            <Route path="/shop" element={<CustomerShopPage />} />
            <Route path="/shop.html" element={<CustomerShopPage />} />
            <Route path="/s/:slug" element={<CustomerShopPage />} />
            <Route path="/track" element={<TrackOrderPage />} />
            <Route path="/track.html" element={<TrackOrderPage />} />
            <Route path="/setup" element={<ShopSetupPage />} />
            <Route path="/setup.html" element={<ShopSetupPage />} />

            <Route path="/admin/login" element={<OwnerLoginPage />} />
            <Route path="/admin/login.html" element={<OwnerLoginPage />} />
            <Route path="/admin/register" element={<OwnerRegisterPage />} />
            <Route path="/admin/register.html" element={<OwnerRegisterPage />} />
            <Route path="/admin/orders.html" element={<OwnerOrdersPage />} />
            <Route path="/admin/revenue" element={<OwnerRevenuePage />} />
            <Route path="/admin/revenue.html" element={<OwnerRevenuePage />} />
            <Route path="/admin/pricing.html" element={<OwnerPricingPage />} />
            <Route path="/admin/qr.html" element={<OwnerQrPage />} />
            <Route path="/admin/payments.html" element={<OwnerPaymentsPage />} />
            <Route path="/admin/subscription.html" element={<OwnerSubscriptionPage />} />
            <Route path="/admin/agent.html" element={<OwnerAgentPage />} />

            <Route path="/platform/login" element={<PlatformLoginPage />} />
            <Route path="/platform/login.html" element={<PlatformLoginPage />} />
            <Route path="/platform/shops.html" element={<PlatformShopsPage />} />
            <Route path="/platform/shop.html" element={<PlatformShopDetailPage />} />

            <Route path="*" element={<Navigate to="/index.html" replace />} />
          </Routes>
        </Suspense>
        <WhatsAppFloat />
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
