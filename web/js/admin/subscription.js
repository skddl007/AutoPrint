adminNav("subscription");

let busy = false;
let latestSub = null;
let yearlyPromo = null; // { code, discount, final_amount }
let selectedProvider = null;

function showBanner(kind, text) {
  const b = $("#banner");
  b.className = `msg-banner ${kind}`;
  b.textContent = text;
}

function fmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function renderStatus(s) {
  const tile = $("#sub-tile");
  const icon = $("#sub-icon");
  const badgeEl = $("#sub-badge");
  const meter = $("#trial-meter");

  const used = s.free_prints_used ?? 0;
  const limit = s.free_prints_limit ?? 10;
  const rem = s.free_prints_remaining ?? 0;

  if (s.subscription_active) {
    badgeEl.innerHTML = `<span class="badge good">Active Subscription</span>`;
    tile.className = "status-tile good";
    icon.className = "kpi-icon good";
    $("#sub-title").textContent = `${s.subscription_plan_name || "Subscription"} is active`;
    $("#sub-desc").textContent = `Valid until ${fmtDate(s.subscription_expires_at)}. Renewing early extends your expiry date.`;
    meter.classList.add("hide");
    $("#accept-state").textContent = "Enabled (Unlimited prints)";
    $("#plan-name").textContent = s.subscription_plan_name || s.subscription_plan;
    $("#plan-expiry").textContent = fmtDate(s.subscription_expires_at);
  } else if (rem > 0) {
    badgeEl.innerHTML = `<span class="badge warn">Free Trial (${rem} left)</span>`;
    tile.className = "status-tile";
    icon.className = "kpi-icon warn";
    $("#sub-title").textContent = `Free Trial: ${rem} of ${limit} free prints remaining`;
    $("#sub-desc").textContent = "Your shop is live on the 10-print free trial. Subscribe anytime to avoid interruption.";
    meter.classList.remove("hide");
    $("#trial-count").textContent = `${used} / ${limit} prints used`;
    $("#trial-fill").className = "trial-bar-fill";
    $("#trial-fill").style.width = `${Math.min(100, Math.round((used / Math.max(1, limit)) * 100))}%`;
    $("#accept-state").textContent = `Enabled (${rem} trial prints left)`;
    $("#plan-name").textContent = "Free Trial";
    $("#plan-expiry").textContent = `${rem} prints left`;
  } else {
    badgeEl.innerHTML = `<span class="badge bad">Subscription Required</span>`;
    tile.className = "status-tile bad";
    icon.className = "kpi-icon bad";
    $("#sub-title").textContent = "Free trial finished — Subscription required";
    $("#sub-desc").textContent = "All 10 free prints have been used. Customers cannot send PDFs or print until you subscribe below.";
    meter.classList.remove("hide");
    $("#trial-count").textContent = `${used} / ${limit} prints used`;
    $("#trial-fill").className = "trial-bar-fill full";
    $("#trial-fill").style.width = "100%";
    $("#accept-state").textContent = "Paused (Subscribe to unlock)";
    $("#plan-name").textContent = "None";
    $("#plan-expiry").textContent = "Expired";
  }
}

function renderPlans(s) {
  const plans = s.plans || [];
  const canPay = ["cashfree", "razorpay", "fake"].includes(s.payments_mode);
  const avail = s.available_providers || [];
  if (!selectedProvider || !avail.includes(selectedProvider)) {
    selectedProvider = avail[0] || null;
  }

  const providerPicker = avail.length > 1 ? `
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px">
      <span class="muted small" style="font-weight:600">Pay via:</span>
      ${avail.map(p => `<button type="button" class="sm ${selectedProvider === p ? "" : "ghost"}" data-sub-prov="${esc(p)}">${p === "cashfree" ? "Cashfree (Recommended)" : "Razorpay"}</button>`).join("")}
    </div>
  ` : "";
  $("#provider-picker").innerHTML = providerPicker;

  $("#plans").innerHTML = plans.map(p => {
    const featured = p.id === "yearly";
    const activeSame = s.subscription_active && s.subscription_plan === p.id;
    const applied = featured && yearlyPromo;
    const finalAmt = applied ? yearlyPromo.final_amount : p.amount;
    const priceLabel = rupees(finalAmt).replace(".00", "");
    const origLabel = rupees(p.amount).replace(".00", "");

    const promoHtml = featured ? `
      <div class="promo-box">
        <label for="yearly-promo" style="margin:0;font-size:12px">Promo code (1 Year plan only)</label>
        <div class="promo-row">
          <input id="yearly-promo" type="text" maxlength="40" placeholder="Enter promo code" value="${esc(applied ? yearlyPromo.code : "")}" ${applied ? "readonly" : ""}>
          ${applied
            ? `<button type="button" class="ghost" id="remove-promo">Remove</button>`
            : `<button type="button" class="ghost" id="apply-promo">Apply</button>`}
        </div>
        <div class="promo-msg ${applied ? "ok" : ""}" id="yearly-promo-msg">${applied ? `${esc(yearlyPromo.code)} applied · ${rupees(yearlyPromo.discount).replace(".00", "")} off` : ""}</div>
      </div>
    ` : "";

    return `
      <div class="plan-card ${featured ? "featured" : ""}">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <h3>${esc(p.name)}</h3>
            ${featured ? '<span class="badge good">Best Value</span>' : ""}
          </div>
          <div class="plan-price">
            ${applied ? `<s style="font-size:18px;color:var(--muted);font-weight:600;margin-right:6px">${origLabel}</s>` : ""}${priceLabel}
            <span>/ ${esc(p.duration_label)}</span>
          </div>
          <p class="muted small">${esc(p.description)}</p>
          <ul class="check-list" style="margin-top:14px">
            <li><span class="check-dot">✓</span><span>Customer PDF uploads &amp; auto-printing enabled</span></li>
            <li><span class="check-dot">✓</span><span>UPI + Cash counter orders</span></li>
            <li><span class="check-dot">✓</span><span>Paid directly to ScantoAutoPrint platform</span></li>
          </ul>
          ${promoHtml}
        </div>
        <button class="full ${featured ? "" : "ghost"}" style="margin-top:18px" data-plan="${esc(p.id)}" ${!canPay || busy ? "disabled" : ""}>
          ${activeSame ? `Extend ${esc(p.duration_label)} (${priceLabel})` : `Pay ${priceLabel} & Subscribe`}
        </button>
      </div>
    `;
  }).join("");
}

function renderHistory(history) {
  const rows = history || [];
  $("#no-history").classList.toggle("hide", rows.length > 0);
  $("#history").innerHTML = rows.map(h => `
    <tr>
      <td>${fmtDate(h.created_at)}</td>
      <td><strong>${esc(h.plan_name)}</strong>${h.promo_code ? ` <span class="badge good">${esc(h.promo_code)}</span>` : ""}</td>
      <td>${rupees(h.amount)}</td>
      <td>${fmtDate(h.ends_at)}</td>
      <td><code>${esc(h.payment_id || h.rzp_payment_id || "—")}</code>${h.provider ? ` <span class="badge">${esc(h.provider)}</span>` : ""}</td>
    </tr>
  `).join("");
}

async function refresh() {
  latestSub = await API.subscription();
  renderStatus(latestSub);
  renderPlans(latestSub);
  renderHistory(latestSub.history);
}

$("#provider-picker").onclick = e => {
  const provBtn = e.target.closest("button[data-sub-prov]");
  if (!provBtn) return;
  selectedProvider = provBtn.dataset.subProv;
  renderPlans(latestSub);
};

$("#plans").onclick = async e => {
  if (e.target.id === "apply-promo") {
    const input = $("#yearly-promo");
    const msg = $("#yearly-promo-msg");
    const code = (input?.value || "").trim().toUpperCase();
    if (!code) {
      msg.className = "promo-msg err";
      msg.textContent = "Enter a promo code first";
      return;
    }
    e.target.disabled = true;
    try {
      const res = await API.checkSubscriptionPromo("yearly", code);
      yearlyPromo = { code: res.promo_code, discount: res.discount, final_amount: res.final_amount };
      renderPlans(latestSub);
    } catch (err) {
      msg.className = "promo-msg err";
      msg.textContent = err.message;
      e.target.disabled = false;
    }
    return;
  }

  if (e.target.id === "remove-promo") {
    yearlyPromo = null;
    renderPlans(latestSub);
    return;
  }

  const btn = e.target.closest("button[data-plan]");
  if (!btn || busy) return;
  const planId = btn.dataset.plan;
  let promoToUse = null;
  if (planId === "yearly") {
    promoToUse = yearlyPromo?.code || ($("#yearly-promo")?.value || "").trim().toUpperCase() || null;
  }

  busy = true;
  btn.disabled = true;
  showBanner("", "");
  $("#banner").className = "msg-banner";
  try {
    const order = await API.createSubscriptionOrder(planId, promoToUse, selectedProvider);
    const res = await checkout(order, () => API.fakeSubscriptionPay(order.order_id));
    if (order.mode === "cashfree") {
      await API.verifySubscription({ provider: "cashfree", order_id: order.order_id });
    } else if (order.mode === "razorpay" && res?.razorpay_payment_id) {
      await API.verifySubscription({ provider: "razorpay", ...res });
    }
    yearlyPromo = null;
    showBanner("ok", `${order.plan_name} activated! Your shop can now accept customer PDFs and prints.`);
    await refresh();
  } catch (err) {
    showBanner("err", err.message);
  } finally {
    busy = false;
    await refresh().catch(() => {});
  }
};

const returnCfOrderId = qs("cf_order_id");
(async function init() {
  if (returnCfOrderId) {
    history.replaceState(null, "", location.pathname);
    try {
      await API.verifySubscription({ provider: "cashfree", order_id: returnCfOrderId });
      showBanner("ok", "Subscription payment verified and plan activated!");
    } catch (err) {
      showBanner("err", err.message);
    }
  }
  await refresh();
})().catch(err => showBanner("err", err.message));
