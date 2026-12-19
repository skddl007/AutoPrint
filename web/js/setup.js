const token = location.hash.slice(1);
let currentStep = 1;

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

async function loadPaymentStep() {
  const tile = $("#pay-tile");
  const icon = $("#pay-icon");
  const btn = $("#connect-rzp");
  const skip = $("#skip");
  try {
    const s = await API.me();
    const on = Boolean(s.payments);
    const isOauth = s.payments_mode === "oauth";
    const configured = Boolean(s.payments_configured);

    tile.className = `status-tile ${on ? "good" : ""}`;
    icon.className = `kpi-icon ${on ? "good" : ""}`;

    if (on) {
      $("#pay-title").textContent = "Razorpay account authorized";
      $("#pay-sub").textContent = s.payments_account_id
        ? `Connected account: ${s.payments_account_id}`
        : "Online payments are active for your shop.";
      btn.classList.add("hide");
      skip.className = "full";
      skip.textContent = "Continue to print agent setup";
    } else if (isOauth && !configured) {
      $("#pay-title").textContent = "Razorpay OAuth not configured on server";
      $("#pay-sub").textContent = "Ask the platform admin to set RZP_CLIENT_ID and RZP_CLIENT_SECRET, then authorize from Payments.";
      btn.classList.add("hide");
      skip.className = "full";
      skip.textContent = "Continue to print agent setup";
    } else {
      $("#pay-title").textContent = "Razorpay not authorized yet";
      $("#pay-sub").textContent = isOauth
        ? "Sign in with your Razorpay account to accept direct UPI and card payments."
        : "Enable online payments for your shop.";
      btn.classList.remove("hide");
      btn.textContent = isOauth ? "Authorize Razorpay account" : "Enable online payments";
      skip.className = "full ghost";
      skip.textContent = "Skip for now (cash only)";
    }
  } catch (err) {
    $("#pay-title").textContent = "Could not load payment status";
    $("#pay-sub").textContent = err.message;
    btn.classList.add("hide");
    skip.className = "full";
    skip.textContent = "Continue";
  }
}

$("#connect-rzp").onclick = () => {
  location.href = "/admin/payments/connect?next=setup";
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
    $("#pay-msg").textContent = "Razorpay account authorized and connected!";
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
