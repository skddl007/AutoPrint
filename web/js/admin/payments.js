adminNav("payments");

let on = false;
let canConnect = false;

function showBanner(kind, text) {
  const b = $("#banner");
  b.className = `msg-banner ${kind}`;
  b.textContent = text;
}

const cbConnected = qs("connected");
const cbError = qs("error");
if (cbConnected) showBanner("ok", "Razorpay account authorized and connected. Customers can now pay online.");
else if (cbError) showBanner("err", cbError);
if (cbConnected || cbError) history.replaceState(null, "", location.pathname);

function modeLabel(s) {
  if (s.payments_mode === "oauth") {
    return s.oauth_mode === "test" ? "Razorpay OAuth (Test)" : "Razorpay OAuth (Live)";
  }
  if (s.payments_mode === "keys") return "Razorpay Test Keys";
  return "Simulated (Dev)";
}

function renderChecklist(s) {
  const agentReady = Boolean(s.agent_online && s.test_printed);
  const items = [
    [
      "Set per-page print pricing",
      s.rates_set,
      s.rates_set ? "B&W & colour rates saved" : "Set your per-page rates",
      "pricing.html",
      s.rates_set ? "Edit rates" : "Set pricing"
    ],
    [
      "Authorize Razorpay account",
      s.payments,
      s.payments ? `Authorized (${s.payments_account_id || "connected"})` : "Required for online UPI & card payments",
      null,
      null
    ],
    [
      "Pair Windows print agent & test print",
      agentReady,
      agentReady ? "Agent online and test page printed" : "Pair your shop PC and run a test print",
      "agent.html",
      agentReady ? "View agent" : "Pair agent"
    ],
    [
      "Shop live status",
      s.status === "live",
      s.status === "live"
        ? "Your shop QR is live and accepting customer orders"
        : s.status === "suspended"
          ? "Shop is currently suspended by platform admin"
          : "Waiting for platform admin activation after checklist completion",
      s.status === "live" ? "qr.html" : null,
      s.status === "live" ? "View QR" : null
    ]
  ];

  $("#setup-list").innerHTML = items.map(([title, done, desc, href, linkText]) => `
    <li>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div>
          <strong>${done ? "✅" : "⬜"} ${esc(title)}</strong>
          <span class="muted small">${esc(desc)}</span>
        </div>
        ${href ? `<a class="btn sm ghost" href="${href}">${esc(linkText)}</a>` : ""}
      </div>
    </li>
  `).join("");
}

async function refresh() {
  const s = await API.me();
  on = Boolean(s.payments);
  const isOauth = s.payments_mode === "oauth";
  const configured = Boolean(s.payments_configured);
  canConnect = !isOauth || configured;

  $("#status").innerHTML = badge(on ? "connected" : "not connected");
  $("#pay-mode").textContent = modeLabel(s);
  $("#pay-account").textContent = on && s.payments_account_id ? s.payments_account_id : "Not linked";
  $("#pay-state").textContent = on
    ? (s.payments_connected_at
      ? `Authorized · ${new Date(s.payments_connected_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
      : "Authorized")
    : s.payments_status === "revoked" ? "Revoked — re-authorize" : "Not authorized";

  const tile = $("#pay-tile");
  const icon = $("#pay-icon");
  tile.className = `status-tile ${on ? "good" : isOauth && !configured ? "bad" : ""}`;
  icon.className = `kpi-icon ${on ? "good" : isOauth && !configured ? "bad" : ""}`;

  if (on) {
    $("#pay-title").textContent = isOauth ? "Razorpay account authorized" : "Payments enabled";
    $("#pay-sub").textContent = isOauth
      ? "Customers can pay online via UPI, cards & netbanking straight to your Razorpay account."
      : "Online payments are active for this shop.";
  } else if (isOauth && !configured) {
    $("#pay-title").textContent = "Server Razorpay OAuth credentials missing";
    $("#pay-sub").textContent = "Add RZP_CLIENT_ID and RZP_CLIENT_SECRET in .env to enable real Razorpay authorization.";
  } else {
    $("#pay-title").textContent = "Razorpay authorization required";
    $("#pay-sub").textContent = isOauth
      ? "Sign in to Razorpay and authorize ScantoAutoPrint to accept live UPI & card orders."
      : "Enable payments for customer checkout.";
  }

  if (isOauth && s.oauth_redirect_uri) {
    try {
      const expectedOrigin = new URL(s.oauth_redirect_uri).origin;
      if (location.origin !== expectedOrigin && !cbError && !cbConnected) {
        showBanner("err", `Open this dashboard on ${expectedOrigin} (instead of ${location.origin}) before authorizing so Razorpay's callback matches your session.`);
      }
    } catch {}
  }

  const showConfigBox = isOauth && (!configured || !s.webhook_configured || !on);
  $("#oauth-config-box").classList.toggle("hide", !showConfigBox);
  if (showConfigBox) {
    $("#redirect-uri").textContent = s.oauth_redirect_uri || `${location.origin}/admin/payments/callback`;
    $("#webhook-uri").textContent = s.webhook_url || `${location.origin}/webhooks/razorpay`;
    $("#webhook-state").textContent = s.webhook_configured
      ? "✅ RZP_WEBHOOK_SECRET is configured."
      : "⚠️ RZP_WEBHOOK_SECRET is not set yet in .env.";
  }

  const btn = $("#btn");
  btn.disabled = !on && !canConnect;
  btn.textContent = on
    ? "Disconnect Razorpay"
    : !canConnect
      ? "Configure Razorpay OAuth in .env first"
      : isOauth ? "Authorize with Razorpay" : "Enable payments";
  btn.className = on ? "full danger" : "full";

  $("#btn-note").textContent = on
    ? "Disconnecting immediately stops online Razorpay payments for new orders."
    : canConnect && isOauth
      ? "You will be redirected to Razorpay to sign in and approve permissions for your shop."
      : "";

  renderChecklist(s);
}

$("#btn").onclick = async () => {
  if (!on) {
    if (!canConnect) return;
    location.href = "/admin/payments/connect";
    return;
  }
  if (!confirm("Online Razorpay payments will stop for your shop until you re-authorize. Continue?")) return;
  try { await API.disconnectPayments(); } catch (e) { alert(e.message); }
  refresh();
};

document.addEventListener("click", async e => {
  const b = e.target.closest("button[data-copy]");
  if (!b) return;
  const text = $("#" + b.dataset.copy)?.textContent || "";
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    const prev = b.textContent;
    b.textContent = "Copied!";
    setTimeout(() => { b.textContent = prev; }, 1500);
  } catch {
    prompt("Copy URL:", text);
  }
});

refresh();
