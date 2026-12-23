// Typed FastAPI client preserving all backend API contracts, CSRF same-origin cookies,
// and Cashfree / Razorpay / Fake checkout flows.

export interface PublicShop {
  name: string;
  address: string | null;
  bw_rate: number;
  color_rate: number;
  accepting: boolean;
  subscription_expired: boolean;
  online_payment: boolean;
  payment_provider: "cashfree" | "razorpay" | "fake" | null;
}

export interface CreateOrderResponse {
  token: string;
  pages: number;
  amount: number;
}

export interface CheckoutSession {
  mode: "cash" | "fake" | "cashfree" | "razorpay";
  provider?: string;
  order_id?: string;
  payment_session_id?: string;
  cf_env?: "sandbox" | "production";
  key?: string;
  amount: number;
  shop_name?: string;
  description?: string;
  prefill?: Record<string, string>;
  plan_name?: string;
  subscription_id?: string;
}

export interface TrackOrder {
  status: string;
  pages: number;
  copies: number;
  mode: "bw" | "color";
  amount: number;
  paid: boolean;
}

export interface SetupStatus {
  name: string;
  slug: string;
  status: "onboarding" | "live" | "suspended";
  owner_phone: string;
  bw_rate: number;
  color_rate: number;
  auto_print_max_pages: number;
  rates_set: boolean;
  payments: boolean;
  payments_mode: "fake" | "keys" | "oauth";
  payment_provider: "cashfree" | "razorpay" | "both";
  active_payment_provider: string | null;
  payments_configured: boolean;
  payments_status: "connected" | "revoked" | "not_connected";
  payments_account_id: string | null;
  payments_connected_at: string | null;
  cf_env: "sandbox" | "production";
  cf_mode: "easy_split" | "shop_keys" | "keys" | "partner_oauth" | "partner_merchant";
  cf_connected: boolean;
  cf_status: string;
  cf_account_mode: string | null;
  cf_payout_summary: string | null;
  cf_connected_at: string | null;
  cf_configured: boolean;
  cf_easy_split_configured?: boolean;
  cf_saved_modes?: string[];
  cf_shop_keys_summary?: string | null;
  cf_redirect_uri: string;
  cf_webhook_url: string;
  cf_webhook_configured: boolean;
  rzp_connected: boolean;
  rzp_configured: boolean;
  rzp_account_id: string | null;
  oauth_mode: string;
  oauth_redirect_uri: string;
  webhook_url: string;
  webhook_configured: boolean;
  agent_online: boolean;
  printers: { bw?: string; color?: string };
  test_printed: boolean;
  free_prints_limit: number;
  free_prints_used: number;
  free_prints_remaining: number;
  subscription_active: boolean;
  subscription_plan: string | null;
  subscription_plan_name: string | null;
  subscription_expires_at: string | null;
  can_accept_prints: boolean;
}

export interface AdminOrder {
  id: string;
  status: string;
  mode: "bw" | "color";
  copies: number;
  pages: number;
  amount: number;
  paid: boolean;
  file_name: string | null;
  has_file: boolean;
  created_at: string;
}

export type RevenueGranularity = "day" | "month" | "year";
export type RevenueMethodFilter = "all" | "cash" | "online" | "refunded" | "pending_cash";

export interface RevenueBucket {
  total_amount: number;
  total_orders: number;
  cash_amount: number;
  cash_orders: number;
  online_amount: number;
  online_orders: number;
  refunded_amount: number;
  refunded_orders: number;
  pending_cash_amount: number;
  pending_cash_orders: number;
  bw_amount: number;
  color_amount: number;
  total_pages: number;
  total_copies: number;
}

export interface RevenueBreakdownItem extends RevenueBucket {
  key: string;
  label: string;
}

export interface RevenueTransaction {
  id: string;
  created_at: string;
  date_ist: string;
  method: "online" | "cash" | "refunded" | "pending_cash" | "unpaid";
  provider: string | null;
  payment_id: string | null;
  amount: number;
  status: string;
  mode: "bw" | "color";
  pages: number;
  copies: number;
  file_name: string | null;
}

export interface RevenueDashboardResponse {
  granularity: RevenueGranularity;
  from_date: string | null;
  to_date: string | null;
  method: RevenueMethodFilter;
  calendar: {
    today: RevenueBucket;
    this_month: RevenueBucket;
    this_year: RevenueBucket;
    all_time: RevenueBucket;
  };
  filtered: RevenueBucket;
  breakdown: RevenueBreakdownItem[];
  total_transactions: number;
  limit: number;
  offset: number;
  transactions: RevenueTransaction[];
}

export interface SubscriptionPlan {
  id: "monthly" | "six_month" | "yearly";
  name: string;
  duration_label: string;
  duration_days: number;
  amount: number;
  description: string;
}

export interface SubscriptionHistoryItem {
  id: string;
  plan_id: string;
  plan_name: string;
  amount: number;
  promo_code: string | null;
  status: string;
  provider: string | null;
  payment_id: string | null;
  rzp_payment_id: string | null;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
}

export interface SubscriptionStatus {
  free_prints_limit: number;
  free_prints_used: number;
  free_prints_remaining: number;
  subscription_active: boolean;
  subscription_plan: string | null;
  subscription_plan_name: string | null;
  subscription_expires_at: string | null;
  can_accept_prints: boolean;
  plans: SubscriptionPlan[];
  payments_mode: "cashfree" | "razorpay" | "fake" | "unconfigured";
  payment_provider: "cashfree" | "razorpay" | "both";
  available_providers: ("cashfree" | "razorpay")[];
  cf_env: "sandbox" | "production";
  payments_configured: boolean;
  platform_webhook_url: string;
  platform_cf_webhook_url: string;
  history: SubscriptionHistoryItem[];
}

export interface PlatformShopSummary {
  id: string;
  name: string;
  phone: string;
  status: string;
  free_prints_limit: number;
  free_prints_used: number;
  free_prints_remaining: number;
  subscription_active: boolean;
  subscription_plan: string | null;
  subscription_plan_name: string | null;
  subscription_expires_at: string | null;
  can_accept_prints: boolean;
}

export interface PlatformShopDetail extends PlatformShopSummary {
  address: string | null;
  slug: string;
  url: string;
  owner_set: boolean;
  rates_set: boolean;
  payments: boolean;
  payment_provider: string | null;
  agent_online: boolean;
  test_printed: boolean;
}

export interface PlatformSubscriptionsResponse {
  total_revenue: number;
  count: number;
  items: {
    id: string;
    shop_id: string;
    shop_name: string;
    plan_id: string;
    plan_name: string;
    amount: number;
    promo_code: string | null;
    provider: string | null;
    payment_id: string | null;
    rzp_payment_id: string | null;
    starts_at: string | null;
    ends_at: string | null;
    created_at: string;
  }[];
}

export const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");

export function apiUrl(path: string): string {
  if (!API_BASE) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(apiUrl(path), {
    ...init,
    credentials: API_BASE ? "include" : "same-origin",
  });
}

export async function fetchProtectedBlob(path: string): Promise<Blob> {
  const r = await apiFetch(path);
  if (!r.ok) {
    throw new Error(`Could not load resource (${r.status})`);
  }
  return r.blob();
}

async function http<T>(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {}
): Promise<T> {
  const opts: RequestInit = {
    method,
    headers: { ...headers },
  };
  if (body instanceof FormData) {
    opts.body = body;
  } else if (body !== undefined) {
    opts.body = JSON.stringify(body);
    (opts.headers as Record<string, string>)["Content-Type"] = "application/json";
  }

  const r = await apiFetch(path, opts);
  const data = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) {
    if (
      r.status === 401 &&
      /^\/(admin|platform)\//.test(location.pathname) &&
      !location.pathname.endsWith("login.html") &&
      !location.pathname.endsWith("/login")
    ) {
      location.href = "login.html";
    }
    const detail = data?.detail;
    const msg = Array.isArray(detail)
      ? detail.map((x: { msg?: string }) => x.msg).join(". ")
      : detail || `Request failed (${r.status})`;
    throw new Error(msg);
  }
  return data as T;
}

const tok = (t: string) => ({ "X-Tracking-Token": t });

export const API = {
  getShop: (slug: string) => http<PublicShop>("GET", `/public/shops/${encodeURIComponent(slug)}`),
  createOrder: (slug: string, o: { file: File; copies: number; mode: "bw" | "color" }) => {
    const f = new FormData();
    f.append("file", o.file);
    f.append("copies", String(o.copies));
    f.append("mode", o.mode);
    return http<CreateOrderResponse>("POST", `/public/shops/${encodeURIComponent(slug)}/orders`, f);
  },
  pay: (t: string, method: "online" | "cash") =>
    http<CheckoutSession>("POST", "/public/orders/pay", { method }, tok(t)),
  fakePay: (t: string) => http<{ ok: boolean }>("POST", "/public/orders/fake-pay", undefined, tok(t)),
  verifyPay: (t: string, payload: Record<string, unknown>) =>
    http<{ ok: boolean; status?: string; pending?: boolean }>("POST", "/public/orders/verify", payload, tok(t)),
  track: (t: string) => http<TrackOrder>("GET", "/public/orders/track", undefined, tok(t)),

  login: (phone: string, password: string) =>
    http<{ role: string }>("POST", "/admin/login", { phone, password }),
  logout: () => http<{ ok: boolean }>("POST", "/admin/logout"),
  me: () => http<SetupStatus>("GET", "/admin/setup-status"),
  orders: () => http<AdminOrder[]>("GET", "/admin/orders"),
  revenue: (params: {
    granularity?: RevenueGranularity;
    method?: RevenueMethodFilter;
    from_date?: string;
    to_date?: string;
    q?: string;
    limit?: number;
    offset?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.granularity) qs.set("granularity", params.granularity);
    if (params.method) qs.set("method", params.method);
    if (params.from_date) qs.set("from_date", params.from_date);
    if (params.to_date) qs.set("to_date", params.to_date);
    if (params.q) qs.set("q", params.q);
    if (params.limit !== undefined) qs.set("limit", String(params.limit));
    if (params.offset !== undefined) qs.set("offset", String(params.offset));
    const qstr = qs.toString();
    return http<RevenueDashboardResponse>("GET", qstr ? `/admin/revenue?${qstr}` : "/admin/revenue");
  },
  orderAction: (id: string, action: string) =>
    http<{ status: string }>("POST", `/admin/orders/${id}/${action}`),
  savePricing: (p: { bw_rate: number; color_rate: number; auto_print_max_pages?: number }) =>
    http<{ ok: boolean }>("PUT", "/admin/pricing", p),
  connectCashfree: (body: Record<string, unknown>) =>
    http<{ ok: boolean }>("POST", "/admin/payments/cashfree/connect", body),
  selectCashfreeMode: (mode: string) =>
    http<{ ok: boolean; cf_mode: string }>("POST", "/admin/payments/cashfree/mode", { mode }),
  selectProvider: (provider: "cashfree" | "razorpay") =>
    http<{ ok: boolean; provider: string }>("POST", "/admin/payments/provider", { provider }),
  disconnectPayments: (provider = "") =>
    http<{ ok: boolean }>(
      "DELETE",
      provider ? `/admin/payments?provider=${encodeURIComponent(provider)}` : "/admin/payments"
    ),
  pairingCode: () => http<{ code: string; expires_at: string }>("POST", "/admin/agents/pairing-code"),

  subscription: () => http<SubscriptionStatus>("GET", "/admin/subscription"),
  checkSubscriptionPromo: (plan_id: string, promo_code: string) =>
    http<{ ok: boolean; plan_id: string; promo_code: string; discount: number; final_amount: number }>(
      "POST",
      "/admin/subscription/promo",
      { plan_id, promo_code }
    ),
  createSubscriptionOrder: (plan_id: string, promo_code?: string | null, provider?: string | null) => {
    const body: Record<string, string> = { plan_id };
    if (promo_code) body.promo_code = promo_code;
    if (provider) body.provider = provider;
    return http<CheckoutSession>("POST", "/admin/subscription/order", body);
  },
  verifySubscription: (payload: Record<string, unknown>) =>
    http<{ ok: boolean }>("POST", "/admin/subscription/verify", payload),
  fakeSubscriptionPay: (order_id: string) =>
    http<{ ok: boolean }>("POST", "/admin/subscription/fake-pay", { order_id }),

  register: (d: { name: string; phone: string; address: string; password: string }) =>
    http<{ ok: boolean; id: string; slug: string }>("POST", "/setup/register", d),
  acceptInvite: (token: string, password: string) =>
    http<{ ok: boolean }>("POST", "/setup/accept", { token, password }),

  shops: () => http<PlatformShopSummary[]>("GET", "/platform/shops"),
  shop: (id: string) => http<PlatformShopDetail>("GET", `/platform/shops/${id}`),
  addShop: (d: { name: string; phone: string; address: string }) =>
    http<{ id: string; slug: string; setup_link: string }>("POST", "/platform/shops", d),
  invite: (id: string) => http<{ setup_link: string }>("POST", `/platform/shops/${id}/invite`),
  activate: (id: string) => http<{ status: string }>("POST", `/platform/shops/${id}/activate`),
  suspend: (id: string) => http<{ status: string }>("POST", `/platform/shops/${id}/suspend`),
  grantSubscription: (id: string, plan_id: string) =>
    http<Record<string, unknown>>("POST", `/platform/shops/${id}/subscription`, { plan_id }),
  platformSubscriptions: () => http<PlatformSubscriptionsResponse>("GET", "/platform/subscriptions"),
};

declare global {
  interface Window {
    Cashfree?: (opts: { mode: "production" | "sandbox" }) => {
      checkout: (opts: { paymentSessionId: string; redirectTarget: string }) => Promise<{
        error?: { message?: string };
        paymentDetails?: unknown;
      }>;
    };
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

export async function launchGatewayCheckout(
  session: CheckoutSession,
  onFakeConfirm: () => Promise<unknown>,
  askFakeConfirm?: (amountPaise: number) => Promise<boolean>
): Promise<Record<string, unknown> | unknown> {
  if (session.mode === "fake") {
    const ok = askFakeConfirm
      ? await askFakeConfirm(session.amount)
      : window.confirm(`TEST MODE: simulate a successful payment of ₹${(session.amount / 100).toFixed(2)}?`);
    if (!ok) throw new Error("Payment cancelled");
    return onFakeConfirm();
  }

  if (session.mode === "cashfree") {
    if (!window.Cashfree) {
      await new Promise<void>((ok, no) => {
        const s = document.createElement("script");
        s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
        s.onload = () => ok();
        s.onerror = () => no(new Error("Could not load Cashfree Checkout. Check your connection"));
        document.head.appendChild(s);
      });
    }
    const cf = window.Cashfree!({ mode: session.cf_env === "production" ? "production" : "sandbox" });
    const result = await cf.checkout({
      paymentSessionId: session.payment_session_id!,
      redirectTarget: "_modal",
    });
    if (result?.error) {
      throw new Error(result.error.message || "Payment cancelled or failed");
    }
    return {
      provider: "cashfree",
      order_id: session.order_id,
      paymentDetails: result?.paymentDetails || null,
    };
  }

  if (!window.Razorpay) {
    await new Promise<void>((ok, no) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => ok();
      s.onerror = () => no(new Error("Could not load Razorpay. Check your connection"));
      document.head.appendChild(s);
    });
  }

  return new Promise((ok, no) => {
    const rzp = new window.Razorpay!({
      key: session.key,
      order_id: session.order_id,
      amount: session.amount,
      currency: "INR",
      name: session.shop_name || "ScantoAutoPrint",
      description: session.description || "Self-service print order",
      prefill: session.prefill || undefined,
      handler: (resp: unknown) => ok(resp),
      modal: { ondismiss: () => no(new Error("Payment cancelled")) },
    });
    rzp.open();
  });
}
