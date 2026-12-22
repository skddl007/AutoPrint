// All calls to the FastAPI backend live in this file.
async function http(method, path, body, headers = {}) {
  const opts = { method, credentials: "same-origin", headers };
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) { opts.body = JSON.stringify(body); headers["Content-Type"] = "application/json"; }
  const r = await fetch(path, opts);
  const data = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401 && /^\/(admin|platform)\//.test(location.pathname) && !location.pathname.endsWith("login.html"))
      location.href = "login.html";
    const d = data?.detail;
    throw new Error(Array.isArray(d) ? d.map(x => x.msg).join(". ") : d || `Request failed (${r.status})`);
  }
  return data;
}
const tok = t => ({ "X-Tracking-Token": t });
const API = {
  getShop: s => http("GET", `/public/shops/${encodeURIComponent(s)}`),
  createOrder: (s, o) => {
    const f = new FormData();
    f.append("file", o.file); f.append("copies", o.copies); f.append("mode", o.mode);
    return http("POST", `/public/shops/${encodeURIComponent(s)}/orders`, f);
  },
  pay: (t, method) => http("POST", "/public/orders/pay", { method }, tok(t)),
  fakePay: t => http("POST", "/public/orders/fake-pay", undefined, tok(t)),
  verifyPay: (t, rzp) => http("POST", "/public/orders/verify", rzp, tok(t)),
  track: t => http("GET", "/public/orders/track", undefined, tok(t)),
  login: (phone, password) => http("POST", "/admin/login", { phone, password }),
  logout: () => http("POST", "/admin/logout"),
  me: () => http("GET", "/admin/setup-status"),
  orders: () => http("GET", "/admin/orders"),
  orderAction: (i, a) => http("POST", `/admin/orders/${i}/${a}`),
  savePricing: p => http("PUT", "/admin/pricing", p),
  connectCashfree: body => http("POST", "/admin/payments/cashfree/connect", body),
  selectProvider: provider => http("POST", "/admin/payments/provider", { provider }),
  disconnectPayments: (provider = "") => http("DELETE", provider ? `/admin/payments?provider=${encodeURIComponent(provider)}` : "/admin/payments"),
  pairingCode: () => http("POST", "/admin/agents/pairing-code"),
  subscription: () => http("GET", "/admin/subscription"),
  checkSubscriptionPromo: (plan_id, promo_code) => http("POST", "/admin/subscription/promo", { plan_id, promo_code }),
  createSubscriptionOrder: (plan_id, promo_code, provider) => {
    const body = { plan_id };
    if (promo_code) body.promo_code = promo_code;
    if (provider) body.provider = provider;
    return http("POST", "/admin/subscription/order", body);
  },
  verifySubscription: rzp => http("POST", "/admin/subscription/verify", rzp),
  fakeSubscriptionPay: order_id => http("POST", "/admin/subscription/fake-pay", { order_id }),
  register: d => http("POST", "/setup/register", d),
  acceptInvite: (token, password) => http("POST", "/setup/accept", { token, password }),
  shops: () => http("GET", "/platform/shops"),
  shop: i => http("GET", `/platform/shops/${i}`),
  addShop: d => http("POST", "/platform/shops", d),
  invite: i => http("POST", `/platform/shops/${i}/invite`),
  activate: i => http("POST", `/platform/shops/${i}/activate`),
  suspend: i => http("POST", `/platform/shops/${i}/suspend`),
  grantSubscription: (i, plan_id) => http("POST", `/platform/shops/${i}/subscription`, { plan_id }),
  platformSubscriptions: () => http("GET", "/platform/subscriptions"),
};

const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rupees = paise => "₹" + (paise / 100).toFixed(2);
const qs = k => new URLSearchParams(location.search).get(k);
const badge = s => {
  const c = { live: "good", SENT_TO_PRINTER: "good", COLLECTED: "good", connected: "good",
    onboarding: "warn", QUEUED: "warn", PRINTING: "warn", NEEDS_APPROVAL: "warn", PENDING_PAYMENT: "warn",
    NEEDS_REVIEW: "bad", suspended: "bad" }[s] || "";
  return `<span class="badge ${c}">${esc(s.replaceAll("_", " "))}</span>`;
};
function adminNav(on) {
  const icons = {
    orders: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/></svg>',
    pricing: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a4 4 0 0 0 0-8"/></svg>',
    qr: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3h-3M14 20h6v-3"/></svg>',
    payments: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>',
    subscription: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>',
    agent: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>'
  };
  const items = [["orders", "Orders"], ["pricing", "Pricing"], ["qr", "QR"], ["payments", "Payments"], ["subscription", "Plans"], ["agent", "Agent"]];
  const dlIcon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  document.body.insertAdjacentHTML("afterbegin", `<nav class="nav"><div class="nav-inner">
    <a class="brand" href="orders.html"><img src="../images/logo.png" alt="ScantoAutoPrint"><span class="brand-text-sr">ScantoAutoPrint</span><span class="brand-role">Owner</span></a>
    <div class="nav-links">${items.map(([p, t]) =>
      `<a href="${p}.html" class="${p === on ? "on" : ""}">${icons[p] || ""}<span>${t}</span></a>`).join("")}<a href="/download/agent.zip" download="agent.zip">${dlIcon}<span>Download Agent</span></a><a href="#" id="logout" class="logout-link"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg><span>Log out</span></a></div>
  </div></nav>`);
  $("#logout").onclick = async e => { e.preventDefault(); await API.logout(); location.href = "login.html"; };
}
// Opens Cashfree, Razorpay, or fake Checkout. Resolves when the customer finishes.
async function checkout(c, onFake) {
  if (c.mode === "fake") {
    if (!confirm(`TEST MODE: simulate a successful payment of ${rupees(c.amount)}?`)) throw new Error("Payment cancelled");
    return onFake();
  }
  if (c.mode === "cashfree") {
    if (!window.Cashfree) await new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
      s.onload = ok;
      s.onerror = () => no(new Error("Could not load Cashfree Checkout. Check your connection"));
      document.head.appendChild(s);
    });
    const cf = window.Cashfree({ mode: c.cf_env === "production" ? "production" : "sandbox" });
    const result = await cf.checkout({
      paymentSessionId: c.payment_session_id,
      redirectTarget: "_modal"
    });
    if (result?.error) {
      throw new Error(result.error.message || "Payment cancelled or failed");
    }
    return { provider: "cashfree", order_id: c.order_id, paymentDetails: result?.paymentDetails || null };
  }
  if (!window.Razorpay) await new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = ok;
    s.onerror = () => no(new Error("Could not load Razorpay. Check your connection"));
    document.head.appendChild(s);
  });
  return new Promise((ok, no) => new Razorpay({
    key: c.key,
    order_id: c.order_id,
    amount: c.amount,
    currency: "INR",
    name: c.shop_name || "ScantoAutoPrint",
    description: c.description || "Self-service print order",
    prefill: c.prefill || undefined,
    handler: ok,
    modal: { ondismiss: () => no(new Error("Payment cancelled")) }
  }).open());
}

(function addWhatsAppHelp() {
  if (document.getElementById("wa-float") || /^\/platform\//.test(location.pathname)) return;
  const a = document.createElement("a");
  a.id = "wa-float";
  a.className = "wa-float noprint";
  a.href = "https://wa.me/919982385483?text=" + encodeURIComponent("Hi, I need help with ScantoAutoPrint.");
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.title = "Need help? Chat on WhatsApp (9982385483)";
  a.setAttribute("aria-label", "Chat on WhatsApp for help: 9982385483");
  a.innerHTML = '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16.04 3C8.86 3 3.04 8.82 3.04 16c0 2.3.6 4.55 1.75 6.53L3 29l6.65-1.74A12.94 12.94 0 0 0 16.04 29C23.22 29 29 23.18 29 16S23.22 3 16.04 3zm0 23.62c-2.06 0-4.08-.56-5.84-1.62l-.42-.25-3.95 1.03 1.05-3.85-.27-.44A10.6 10.6 0 0 1 5.42 16c0-5.85 4.76-10.62 10.62-10.62 5.85 0 10.62 4.77 10.62 10.62 0 5.86-4.77 10.62-10.62 10.62zm5.82-7.95c-.32-.16-1.88-.93-2.17-1.03-.29-.11-.5-.16-.71.16-.21.32-.82 1.03-1 1.24-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.89-1.78-2.21-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.55.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.71-1.72-.98-2.36-.26-.62-.52-.54-.71-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.11 1.09-1.11 2.65 0 1.56 1.14 3.07 1.3 3.28.16.21 2.24 3.42 5.43 4.8.76.33 1.35.52 1.81.67.76.24 1.45.21 2 .13.61-.09 1.88-.77 2.15-1.51.26-.74.26-1.38.18-1.51-.08-.13-.29-.21-.61-.37z"/></svg><span>Help · WhatsApp</span>';
  document.body.appendChild(a);
})();
