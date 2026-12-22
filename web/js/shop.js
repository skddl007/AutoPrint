const slug = qs("slug");
let shop, file, busy = false, order = null;

async function countPages(f) { // preview only, the server's count is final
  if (f.type.startsWith("image/")) return 1;
  const text = new TextDecoder("latin1").decode(await f.arrayBuffer());
  return (text.match(/\/Type\s*\/Page(?![s\w])/g) || []).length || 0;
}
let pages = 0;
function render() {
  const copies = parseInt($("#copies").value, 10) || 0;
  const rate = $("#mode").value === "color" ? shop.color_rate : shop.bw_rate;
  $("#total").textContent = pages ? rupees(pages * copies * rate) : "—";
  $("#pages").textContent = !file ? "" : pages ? `${pages} page${pages > 1 ? "s" : ""} × ${rupees(rate)} per page` : "Pages will be counted after upload.";
  const ok = file && copies >= 1 && copies <= 100 && !busy;
  $("#online").disabled = !ok || !shop.online_payment;
  $("#cash").disabled = !ok;
  $("#note").textContent = shop.online_payment ? "" : "Online payment is unavailable right now. You can pay cash at the counter.";
}
function reset() { order = null; render(); }
async function submit(method) {
  busy = true; render(); $("#error").textContent = "";
  try {
    if (!order) {
      order = await API.createOrder(slug, { file, copies: parseInt($("#copies").value, 10), mode: $("#mode").value });
      if (order.pages !== pages) {
        pages = order.pages; busy = false; render();
        $("#error").textContent = `Your file has ${pages} page(s). Total is ${rupees(order.amount)}. Tap a payment button again to continue.`;
        return;
      }
    }
    const c = await API.pay(order.token, method);
    if (c.mode !== "cash") {
      if (c.mode === "cashfree" && c.order_id) {
        try { sessionStorage.setItem("cf_track_" + c.order_id, order.token); } catch {}
      }
      const res = await checkout(c, () => API.fakePay(order.token));
      if (c.mode === "cashfree") {
        const vr = await API.verifyPay(order.token, { provider: "cashfree", order_id: c.order_id });
        if (!vr?.ok) throw new Error("Payment not completed yet. If you were debited, refresh the tracking page in a few seconds.");
      } else if (c.mode === "razorpay" && res?.razorpay_payment_id) {
        await API.verifyPay(order.token, { provider: "razorpay", ...res });
      }
    }
    location.href = "track.html#" + order.token;
  } catch (e) { $("#error").textContent = e.message; busy = false; render(); }
}
$("#file").onchange = async e => {
  const f = e.target.files[0];
  file = null; pages = 0; order = null; $("#error").textContent = "";
  if (f) {
    if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) $("#error").textContent = "Only PDF, JPG or PNG files are supported";
    else if (f.size > 20 * 1024 * 1024) $("#error").textContent = "File is larger than 20 MB";
    else { const n = await countPages(f); if (e.target.files[0] !== f) return; file = f; pages = n; }
  }
  render();
};
$("#copies").oninput = $("#mode").onchange = reset;
$("#online").onclick = () => submit("online");
$("#cash").onclick = () => submit("cash");
API.getShop(slug).then(s => {
  shop = s;
  $("#name").textContent = s.name;
  if (!s.accepting) {
    $("#address").textContent = s.subscription_expired
      ? "This shop's print subscription is currently inactive. PDF uploads and printing are unavailable right now."
      : "This shop is not accepting orders right now.";
    return;
  }
  $("#address").textContent = s.address || "";
  $("#form").classList.remove("hide"); render();
}).catch(e => { $("#name").textContent = e.message; });
