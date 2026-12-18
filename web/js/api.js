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
  disconnectPayments: () => http("DELETE", "/admin/payments"),
  pairingCode: () => http("POST", "/admin/agents/pairing-code"),
  acceptInvite: (token, password) => http("POST", "/setup/accept", { token, password }),
  shops: () => http("GET", "/platform/shops"),
  shop: i => http("GET", `/platform/shops/${i}`),
  addShop: d => http("POST", "/platform/shops", d),
  invite: i => http("POST", `/platform/shops/${i}/invite`),
  activate: i => http("POST", `/platform/shops/${i}/activate`),
  suspend: i => http("POST", `/platform/shops/${i}/suspend`),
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
    agent: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>'
  };
  const items = [["orders", "Orders"], ["pricing", "Pricing"], ["qr", "QR"], ["payments", "Payments"], ["agent", "Agent"]];
  const dlIcon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  document.body.insertAdjacentHTML("afterbegin", `<nav class="nav"><div class="nav-inner">
    <a class="brand" href="orders.html"><img src="../images/logo.svg" alt="AutoPrint"><span>AutoPrint</span><span class="brand-role">Owner</span></a>
    <div class="nav-links">${items.map(([p, t]) =>
      `<a href="${p}.html" class="${p === on ? "on" : ""}">${icons[p] || ""}<span>${t}</span></a>`).join("")}<a href="/download/agent.zip" download="agent.zip">${dlIcon}<span>Download Agent</span></a><a href="#" id="logout" class="logout-link"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg><span>Log out</span></a></div>
  </div></nav>`);
  $("#logout").onclick = async e => { e.preventDefault(); await API.logout(); location.href = "login.html"; };
}
// Opens Razorpay Checkout (or the fake one in development). Resolves when the customer finishes.
async function checkout(c, onFake) {
  if (c.mode === "fake") {
    if (!confirm(`TEST MODE: simulate a successful payment of ${rupees(c.amount)}?`)) throw new Error("Payment cancelled");
    return onFake();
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
    name: c.shop_name || "AutoPrint",
    description: "Self-service print order",
    handler: ok,
    modal: { ondismiss: () => no(new Error("Payment cancelled")) }
  }).open());
}
