let token = location.hash.slice(1);
const cfOrderId = qs("cf_order_id");
if (!token && cfOrderId) {
  try { token = sessionStorage.getItem("cf_track_" + cfOrderId) || ""; } catch {}
}

const MSG = {
  PENDING_PAYMENT: "Waiting for payment.",
  NEEDS_APPROVAL: "Waiting for the shop to approve your order.",
  QUEUED: "You are in the print queue.",
  PRINTING: "Your document is printing now.",
  SENT_TO_PRINTER: "Sent to the printer. Please collect it from the counter.",
  NEEDS_REVIEW: "There was a problem printing. The shop is checking it.",
  COLLECTED: "Order complete. Thank you!",
  REFUNDED: "This order was refunded.",
  CANCELLED: "This order was cancelled.",
  EXPIRED: "This order expired. Please upload again."
};

async function verifyIfReturning() {
  if (!cfOrderId || !token) return;
  try {
    await API.verifyPay(token, { provider: "cashfree", order_id: cfOrderId });
  } catch {}
  try { sessionStorage.removeItem("cf_track_" + cfOrderId); } catch {}
  history.replaceState(null, "", location.pathname + "#" + token);
}

async function refresh() {
  if (!token) {
    $("#box").textContent = "Order tracking token not found.";
    return;
  }
  try {
    const o = await API.track(token);
    $("#box").innerHTML = `${badge(o.status)}
      <h2 style="margin-top:12px">${esc(MSG[o.status] || o.status)}</h2>
      <p class="muted">${o.pages} page(s) × ${o.copies} copies · ${o.mode === "color" ? "Colour" : "B&amp;W"}</p>
      <div class="total"><span>${o.paid ? "Paid online" : "Pay at counter"}</span><b>${rupees(o.amount)}</b></div>`;
  } catch (e) { $("#box").textContent = e.message; }
}

verifyIfReturning().then(() => {
  refresh();
  setInterval(refresh, 2000);
});
