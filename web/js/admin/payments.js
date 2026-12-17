adminNav("payments");

let on = false;

async function refresh() {
  const s = await API.me();
  on = s.payments;
  const isOauth = s.payments_mode === "oauth";

  $("#status").innerHTML = badge(on ? "connected" : "not connected");
  $("#pay-mode").textContent = isOauth ? "Razorpay OAuth (Live)" : "Test payments mode";

  const tile = $("#pay-tile");
  const icon = $("#pay-icon");
  tile.className = `status-tile ${on ? "good" : ""}`;
  icon.className = `kpi-icon ${on ? "good" : ""}`;

  if (on) {
    $("#pay-title").textContent = isOauth ? "Razorpay account connected" : "Test payments enabled";
    $("#pay-sub").textContent = isOauth
      ? "Customers can pay online via UPI and cards at checkout."
      : "Customers can simulate online payments for local testing.";
  } else {
    $("#pay-title").textContent = "Online payments not connected";
    $("#pay-sub").textContent = isOauth
      ? "Connect your Razorpay account to accept UPI & card orders."
      : "Enable test payments to try the full customer checkout flow.";
  }

  $("#btn").textContent = on ? "Disconnect payments" : isOauth ? "Connect Razorpay" : "Enable test payments";
  $("#btn").className = on ? "full danger" : "full";
}

$("#btn").onclick = async () => {
  if (!on) { location.href = "/admin/payments/connect"; return; }
  if (!confirm("Online payments will stop for your shop. Continue?")) return;
  try { await API.disconnectPayments(); } catch (e) { alert(e.message); }
  refresh();
};

refresh();
