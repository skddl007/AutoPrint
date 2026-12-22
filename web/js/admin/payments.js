adminNav("payments");

let latestStatus = null;

function showBanner(kind, text) {
  const b = $("#banner");
  b.className = `msg-banner ${kind}`;
  b.textContent = text;
}

const cbConnected = qs("connected");
const cbError = qs("error");
if (cbConnected) showBanner("ok", "Payment account authorized and connected. Customers can now pay online.");
else if (cbError) showBanner("err", cbError);
if (cbConnected || cbError) history.replaceState(null, "", location.pathname);

function cfModeLabel(s) {
  if (s.payments_mode === "fake") return "Simulated (Dev)";
  const envTag = s.cf_env === "production" ? "Live" : "Sandbox";
  const m = {
    easy_split: "Easy Split Payout",
    shop_keys: "Shop API Keys",
    keys: "Platform Keys",
    partner_oauth: "Partner OAuth",
    partner_merchant: "Partner Merchant",
  }[s.cf_mode] || s.cf_mode;
  return `Cashfree ${m} (${envTag})`;
}

function rzpModeLabel(s) {
  if (s.payments_mode === "oauth") {
    return s.oauth_mode === "test" ? "Razorpay OAuth (Test)" : "Razorpay OAuth (Live)";
  }
  if (s.payments_mode === "keys") return "Razorpay Test Keys";
  return "Simulated (Dev)";
}

function modeLabel(s) {
  if (s.payments_mode === "fake") return "Simulated (Dev)";
  if (s.active_payment_provider === "razorpay") return rzpModeLabel(s);
  if (s.active_payment_provider === "cashfree") return cfModeLabel(s);
  return s.payment_provider === "razorpay" ? rzpModeLabel(s) : cfModeLabel(s);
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
      "Connect online payments (Cashfree / Razorpay)",
      s.payments,
      s.payments ? `Active: ${s.active_payment_provider || "connected"} (${s.payments_account_id || "connected"})` : "Required for online UPI & card payments",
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

function togglePayoutFields() {
  const isBank = $("#cf-payout-type").value === "bank";
  $("#cf-upi-fields").classList.toggle("hide", isBank);
  $("#cf-bank-fields").classList.toggle("hide", !isBank);
}

function renderCashfreeSection(s) {
  const showCf = s.payment_provider === "cashfree" || s.payment_provider === "both";
  $("#cf-section").classList.toggle("hide", !showCf);
  $("#cf-config-box").classList.toggle("hide", !showCf || s.payments_mode === "fake");
  if (!showCf) return;

  const cfOn = Boolean(s.cf_connected);
  const cfMode = s.payments_mode === "fake" ? "fake" : (s.payments_mode === "keys" ? "keys" : s.cf_mode);
  const cfConfigured = Boolean(s.cf_configured);

  $("#cf-badge").innerHTML = badge(cfOn ? "connected" : "not connected");
  $("#cf-webhook-uri").textContent = s.cf_webhook_url || `${location.origin}/webhooks/cashfree`;
  $("#cf-redirect-wrap").classList.toggle("hide", cfMode !== "partner_oauth");
  if (cfMode === "partner_oauth") {
    $("#cf-redirect-uri").textContent = s.cf_redirect_uri || `${location.origin}/admin/payments/cashfree/callback`;
  }
  $("#cf-webhook-state").textContent = s.cf_webhook_configured
    ? `✅ Cashfree (${s.cf_env}) webhook verification is active.`
    : "⚠️ Configure CF_CLIENT_SECRET / CF_WEBHOOK_SECRET in .env.";

  $("#cf-easy-form").classList.add("hide");
  $("#cf-keys-form").classList.add("hide");
  $("#cf-merchant-form").classList.add("hide");
  $("#cf-btn").classList.add("hide");
  $("#cf-disconnect").classList.toggle("hide", !cfOn);

  if (cfMode === "fake" || cfMode === "keys") {
    $("#cf-desc").textContent = cfOn
      ? "Cashfree payments are enabled using platform credentials."
      : "Enable Cashfree UPI, cards & netbanking for customer print orders.";
    if (!cfOn) {
      $("#cf-btn").classList.remove("hide");
      $("#cf-btn").disabled = !cfConfigured;
      $("#cf-btn").textContent = cfConfigured ? "Enable Cashfree Payments" : "Configure CF_CLIENT_ID & CF_CLIENT_SECRET in .env";
    }
  } else if (cfMode === "easy_split") {
    $("#cf-desc").textContent = cfOn
      ? `Connected payout: ${s.cf_payout_summary || "Cashfree Easy Split"}. Update your bank/UPI details below anytime.`
      : "Enter your shop's UPI ID or Bank Account so Cashfree settles customer print payments straight to you.";
    if (!cfConfigured) {
      $("#cf-note").textContent = "Server CF_CLIENT_ID and CF_CLIENT_SECRET must be configured in .env for Easy Split.";
    } else {
      $("#cf-easy-form").classList.remove("hide");
      if (!$("#cf-name").value) $("#cf-name").value = s.name || "";
      if (!$("#cf-phone").value) $("#cf-phone").value = s.owner_phone || "";
      togglePayoutFields();
      $("#cf-easy-submit").textContent = cfOn ? "Update payout details" : "Save payout details & connect Cashfree";
      $("#cf-note").textContent = "";
    }
  } else if (cfMode === "shop_keys") {
    $("#cf-desc").textContent = cfOn
      ? `Connected with your Cashfree keys (${s.cf_payout_summary || "verified"}). Enter new keys below to rotate.`
      : `Paste your own Cashfree ${s.cf_env === "production" ? "Production" : "Sandbox"} App ID & Secret Key (encrypted at rest).`;
    $("#cf-keys-form").classList.remove("hide");
    $("#cf-note").textContent = "";
  } else if (cfMode === "partner_merchant") {
    $("#cf-desc").textContent = cfOn
      ? `Linked Cashfree Merchant: ${s.cf_payout_summary || "connected"}.`
      : "Enter your Cashfree Merchant ID to connect via Partner API.";
    $("#cf-merchant-form").classList.remove("hide");
  } else if (cfMode === "partner_oauth") {
    $("#cf-desc").textContent = cfOn
      ? `Authorized via Cashfree Partner OAuth (${s.cf_payout_summary || "connected"}).`
      : "Sign in to your Cashfree Merchant account and authorize ScantoAutoPrint.";
    if (!cfOn) {
      $("#cf-btn").classList.remove("hide");
      $("#cf-btn").disabled = !cfConfigured;
      $("#cf-btn").textContent = cfConfigured ? "Authorize with Cashfree" : "Configure Cashfree Partner OAuth in .env";
    }
  }
}

function renderRazorpaySection(s) {
  const showRzp = s.payment_provider === "razorpay" || s.payment_provider === "both";
  $("#rzp-section").classList.toggle("hide", !showRzp);
  const isOauth = s.payments_mode === "oauth";
  const rzpOn = Boolean(s.rzp_connected);
  const configured = Boolean(s.rzp_configured);

  const showConfigBox = showRzp && isOauth && (!configured || !s.webhook_configured || !rzpOn);
  $("#oauth-config-box").classList.toggle("hide", !showConfigBox);
  if (showConfigBox) {
    $("#redirect-uri").textContent = s.oauth_redirect_uri || `${location.origin}/admin/payments/callback`;
    $("#webhook-uri").textContent = s.webhook_url || `${location.origin}/webhooks/razorpay`;
    $("#webhook-state").textContent = s.webhook_configured
      ? "✅ RZP_WEBHOOK_SECRET is configured."
      : "⚠️ RZP_WEBHOOK_SECRET is not set yet in .env.";
  }
  if (!showRzp) return;

  $("#rzp-badge").innerHTML = badge(rzpOn ? "connected" : "not connected");
  $("#rzp-desc").textContent = rzpOn
    ? `Connected Razorpay account: ${s.rzp_account_id || "connected"}`
    : isOauth
      ? "Optional/Fallback: Authorize your Razorpay account via Partner OAuth."
      : "Enable Razorpay payments.";

  const canConnect = !isOauth || configured;
  const btn = $("#btn");
  btn.disabled = !rzpOn && !canConnect;
  btn.textContent = rzpOn
    ? "Disconnect Razorpay"
    : !canConnect
      ? "Configure Razorpay OAuth in .env first"
      : isOauth ? "Authorize with Razorpay" : "Enable Razorpay";
  btn.className = rzpOn ? "full danger" : "full ghost";
  $("#btn-note").textContent = rzpOn
    ? "Disconnecting stops Razorpay payments for new orders."
    : "";

  if (isOauth && s.oauth_redirect_uri && s.payment_provider === "razorpay") {
    try {
      const expectedOrigin = new URL(s.oauth_redirect_uri).origin;
      if (location.origin !== expectedOrigin && !cbError && !cbConnected) {
        showBanner("err", `Open this dashboard on ${expectedOrigin} (instead of ${location.origin}) before authorizing so Razorpay's callback matches your session.`);
      }
    } catch {}
  }
}

async function refresh() {
  const s = await API.me();
  latestStatus = s;
  const on = Boolean(s.payments);

  $("#status").innerHTML = badge(on ? "connected" : "not connected");
  $("#pay-provider").textContent = s.active_payment_provider
    ? s.active_payment_provider.toUpperCase()
    : (s.payment_provider === "both" ? "Cashfree / Razorpay" : s.payment_provider.toUpperCase());
  $("#pay-mode").textContent = modeLabel(s);
  $("#pay-account").textContent = on && s.payments_account_id ? s.payments_account_id : "Not linked";
  $("#pay-state").textContent = on
    ? (s.payments_connected_at
      ? `Connected · ${new Date(s.payments_connected_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
      : "Connected")
    : s.payments_status === "revoked" ? "Revoked — reconnect" : "Not connected";

  const tile = $("#pay-tile");
  const icon = $("#pay-icon");
  tile.className = `status-tile ${on ? "good" : !s.payments_configured ? "bad" : ""}`;
  icon.className = `kpi-icon ${on ? "good" : !s.payments_configured ? "bad" : ""}`;

  if (on) {
    $("#pay-title").textContent = `Online payments active (${(s.active_payment_provider || "connected").toUpperCase()})`;
    $("#pay-sub").textContent = "Customers can pay online via UPI, cards & netbanking when scanning your shop QR.";
  } else if (!s.payments_configured) {
    $("#pay-title").textContent = "Payment gateway credentials missing on server";
    $("#pay-sub").textContent = "Add Cashfree keys (CF_CLIENT_ID / CF_CLIENT_SECRET) in .env to enable payments.";
  } else {
    $("#pay-title").textContent = "Connect a payment gateway";
    $("#pay-sub").textContent = "Complete the Cashfree (or Razorpay) setup below to accept online orders.";
  }

  const bothConnected = s.payment_provider === "both" && s.cf_connected && s.rzp_connected;
  $("#provider-switch").classList.toggle("hide", !bothConnected);
  if (bothConnected) {
    $("#use-cf").className = s.active_payment_provider === "cashfree" ? "sm" : "sm ghost";
    $("#use-rzp").className = s.active_payment_provider === "razorpay" ? "sm" : "sm ghost";
  }

  renderCashfreeSection(s);
  renderRazorpaySection(s);
  renderChecklist(s);
}

$("#cf-payout-type").onchange = togglePayoutFields;

$("#cf-easy-form").onsubmit = async e => {
  e.preventDefault();
  const btn = $("#cf-easy-submit");
  btn.disabled = true;
  try {
    await API.connectCashfree({
      mode: "easy_split",
      payout_type: $("#cf-payout-type").value,
      name: $("#cf-name").value.trim(),
      phone: $("#cf-phone").value.trim(),
      email: $("#cf-email").value.trim(),
      pan: $("#cf-pan").value.trim(),
      upi_vpa: $("#cf-upi-vpa").value.trim(),
      account_holder: $("#cf-acc-holder").value.trim(),
      account_number: $("#cf-acc-num").value.trim(),
      ifsc: $("#cf-ifsc").value.trim(),
    });
    showBanner("ok", "Cashfree payout details saved and connected!");
    await refresh();
  } catch (err) {
    showBanner("err", err.message);
  } finally {
    btn.disabled = false;
  }
};

$("#cf-keys-form").onsubmit = async e => {
  e.preventDefault();
  const btn = $("#cf-keys-submit");
  btn.disabled = true;
  try {
    await API.connectCashfree({
      mode: "shop_keys",
      client_id: $("#cf-client-id").value.trim(),
      client_secret: $("#cf-client-secret").value.trim(),
    });
    $("#cf-client-secret").value = "";
    showBanner("ok", "Cashfree API keys verified and connected!");
    await refresh();
  } catch (err) {
    showBanner("err", err.message);
  } finally {
    btn.disabled = false;
  }
};

$("#cf-merchant-form").onsubmit = async e => {
  e.preventDefault();
  try {
    await API.connectCashfree({ mode: "partner_merchant", merchant_id: $("#cf-merchant-id").value.trim() });
    showBanner("ok", "Cashfree Merchant ID linked!");
    await refresh();
  } catch (err) {
    showBanner("err", err.message);
  }
};

$("#cf-btn").onclick = async () => {
  const s = latestStatus;
  if (!s) return;
  if (s.payments_mode === "oauth" && s.cf_mode === "partner_oauth") {
    location.href = "/admin/payments/connect?provider=cashfree";
    return;
  }
  try {
    await API.connectCashfree({ mode: s.payments_mode === "keys" ? "keys" : s.cf_mode });
    showBanner("ok", "Cashfree payments enabled!");
    await refresh();
  } catch (err) {
    showBanner("err", err.message);
  }
};

$("#cf-disconnect").onclick = async () => {
  if (!confirm("Disconnect Cashfree for this shop?")) return;
  try { await API.disconnectPayments("cashfree"); } catch (err) { alert(err.message); }
  refresh();
};

$("#use-cf").onclick = async () => {
  try { await API.selectProvider("cashfree"); showBanner("ok", "Switched active gateway to Cashfree."); refresh(); }
  catch (err) { showBanner("err", err.message); }
};

$("#use-rzp").onclick = async () => {
  try { await API.selectProvider("razorpay"); showBanner("ok", "Switched active gateway to Razorpay."); refresh(); }
  catch (err) { showBanner("err", err.message); }
};

$("#btn").onclick = async () => {
  if (!latestStatus?.rzp_connected) {
    if (!latestStatus?.rzp_configured && latestStatus?.payments_mode === "oauth") return;
    location.href = "/admin/payments/connect?provider=razorpay";
    return;
  }
  if (!confirm("Online Razorpay payments will stop for your shop until you re-authorize. Continue?")) return;
  try { await API.disconnectPayments("razorpay"); } catch (e) { alert(e.message); }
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
