const token = location.hash.slice(1);
let currentStep = 1;
let setupShop = null;

function show(n) {
  currentStep = n;
  for (let i = 1; i <= 5; i++) $("#s" + i).classList.toggle("hide", i !== n);
  $("#step").textContent = n <= 4 ? `Step ${n} of 4` : "";
  $("#error").textContent = "";
  if (n === 3) loadPaymentStep();
}

const guard = fn => async e => {
  e.preventDefault();
  $("#error").textContent = "";
  try { await fn(); } catch (err) { $("#error").textContent = err.message; }
};

function toggleSetupPayout() {
  const isBank = $("#setup-payout-type").value === "bank";
  $("#setup-upi-wrap").classList.toggle("hide", isBank);
  $("#setup-bank-wrap").classList.toggle("hide", !isBank);
}

async function loadPaymentStep() {
  const tile = $("#pay-tile");
  const icon = $("#pay-icon");
  const cfBtn = $("#connect-cf");
  const rzpBtn = $("#connect-rzp");
  const cfForm = $("#setup-cf-easy");
  const skip = $("#skip");
  cfBtn.classList.add("hide");
  rzpBtn.classList.add("hide");
  cfForm.classList.add("hide");

  try {
    const s = await API.me();
    setupShop = s;
    const on = Boolean(s.payments);
    const useCf = s.payment_provider === "cashfree" || s.payment_provider === "both";
    const useRzp = s.payment_provider === "razorpay" || s.payment_provider === "both";
    const isFake = s.payments_mode === "fake";
    const isKeys = s.payments_mode === "keys";

    tile.className = `status-tile ${on ? "good" : ""}`;
    icon.className = `kpi-icon ${on ? "good" : ""}`;

    if (on) {
      $("#pay-title").textContent = `Payments active (${(s.active_payment_provider || "connected").toUpperCase()})`;
      $("#pay-sub").textContent = s.payments_account_id
        ? `Connected: ${s.payments_account_id}`
        : "Online payments are active for your shop.";
      skip.className = "full";
      skip.textContent = "Continue to print agent setup";
      return;
    }

    if (useCf && (isFake || isKeys || (s.cf_mode === "partner_oauth" && s.cf_configured))) {
      $("#pay-title").textContent = "Cashfree not connected yet";
      $("#pay-sub").textContent = isFake
        ? "Enable simulated test payments for your shop."
        : "Enable Cashfree UPI & card payments for your shop.";
      cfBtn.classList.remove("hide");
      cfBtn.textContent = isFake ? "Enable online payments" : "Connect Cashfree";
    } else if (useCf && s.cf_mode === "easy_split" && s.cf_configured) {
      $("#pay-title").textContent = "Cashfree payout setup";
      $("#pay-sub").textContent = "Enter your UPI ID or Bank Account to receive customer print payments.";
      cfForm.classList.remove("hide");
      toggleSetupPayout();
    } else if (useCf && (s.cf_mode === "shop_keys" || !s.cf_configured)) {
      $("#pay-title").textContent = s.cf_mode === "shop_keys" ? "Connect Cashfree in Dashboard" : "Cashfree credentials pending";
      $("#pay-sub").textContent = s.cf_mode === "shop_keys"
        ? "Continue setup and enter your Cashfree App ID & Secret Key from the Payments tab."
        : "Ask the platform admin to set CF_CLIENT_ID and CF_CLIENT_SECRET, then connect in Payments.";
    }

    if (useRzp && !isFake && (s.payments_mode !== "oauth" || s.rzp_configured)) {
      if (!useCf) {
        $("#pay-title").textContent = "Razorpay not authorized yet";
        $("#pay-sub").textContent = "Sign in with your Razorpay account to accept direct UPI and card payments.";
      }
      rzpBtn.classList.remove("hide");
      rzpBtn.className = useCf ? "full ghost" : "full";
      rzpBtn.textContent = s.payments_mode === "oauth" ? "Authorize Razorpay account" : "Enable Razorpay";
    }

    skip.className = "full ghost";
    skip.textContent = "Skip for now (cash only)";
  } catch (err) {
    $("#pay-title").textContent = "Could not load payment status";
    $("#pay-sub").textContent = err.message;
    skip.className = "full";
    skip.textContent = "Continue";
  }
}

$("#setup-payout-type").onchange = toggleSetupPayout;

$("#setup-cf-easy").onsubmit = guard(async () => {
  const btn = $("#setup-cf-save");
  btn.disabled = true;
  try {
    await API.connectCashfree({
      mode: "easy_split",
      payout_type: $("#setup-payout-type").value,
      name: setupShop?.name || "Print Shop",
      phone: setupShop?.owner_phone || "",
      email: $("#setup-email").value.trim(),
      upi_vpa: $("#setup-upi").value.trim(),
      account_number: $("#setup-acc").value.trim(),
      ifsc: $("#setup-ifsc").value.trim(),
    });
    $("#pay-msg").className = "msg-banner ok";
    $("#pay-msg").textContent = "Cashfree payout connected!";
    await loadPaymentStep();
  } finally {
    btn.disabled = false;
  }
});

$("#connect-cf").onclick = () => {
  location.href = "/admin/payments/connect?next=setup&provider=cashfree";
};

$("#connect-rzp").onclick = () => {
  location.href = "/admin/payments/connect?next=setup&provider=razorpay";
};

$("#s1").onsubmit = guard(async () => {
  await API.acceptInvite(token, $("#password").value);
  history.replaceState(null, "", "/setup.html");
  show(2);
});

$("#s2").onsubmit = guard(async () => {
  await API.savePricing({ bw_rate: Math.round($("#bw").value * 100), color_rate: Math.round($("#color").value * 100) });
  show(3);
});

$("#skip").onclick = () => show(4);

(async function init() {
  const stepParam = parseInt(qs("step") || "0", 10);
  const connectedParam = qs("connected");
  const errorParam = qs("error");

  if (connectedParam) {
    $("#pay-msg").className = "msg-banner ok";
    $("#pay-msg").textContent = "Payment account connected!";
  } else if (errorParam) {
    $("#pay-msg").className = "msg-banner err";
    $("#pay-msg").textContent = errorParam;
  }
  if (stepParam || connectedParam || errorParam) {
    history.replaceState(null, "", "/setup.html");
  }

  if (stepParam >= 2 && stepParam <= 5) {
    show(stepParam);
    return;
  }
  if (!token) {
    try {
      const s = await API.me();
      if (!s.rates_set) show(2);
      else if (!s.payments) show(3);
      else show(4);
      return;
    } catch {
      location.replace("/admin/register.html");
      return;
    }
  }
  show(1);
})();
