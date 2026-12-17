const id = qs("id");
let link = null, phone = "";
try { link = sessionStorage.getItem("link:" + id); } catch {}
function showLink() {
  $("#link").textContent = link || "Setup links are shown only once. Click New link to create one (this also resets a forgotten owner password).";
  $("#wa").classList.toggle("hide", !link);
  if (link) $("#wa").href = `https://wa.me/91${phone}?text=${encodeURIComponent("Set up your print shop account: " + link)}`;
}
function render(s) {
  phone = s.phone;
  $("#name").textContent = s.name;
  $("#status").innerHTML = badge(s.status);
  $("#meta").textContent = `${s.phone} · ${s.address || ""}`;
  $("#url").textContent = s.url;
  if (!$("#qr img")) { const img = new Image(); img.src = `/platform/shops/${id}/qr`; img.width = 200; img.alt = "Shop QR code"; $("#qr").appendChild(img); }
  showLink();
  const checks = [["Owner set a password", s.owner_set], ["Rates set", s.rates_set],
    ["Razorpay connected (optional)", s.payments], ["Print agent online", s.agent_online], ["Test page printed", s.test_printed]];
  $("#checks").innerHTML = checks.map(([t, ok]) => `<li>${ok ? "✅" : "⬜"} ${t}</li>`).join("");
  $("#live").disabled = s.status === "live" || !(s.owner_set && s.rates_set && s.test_printed);
  $("#suspend").disabled = s.status !== "live";
}
const run = fn => async () => {
  $("#error").textContent = "";
  try { await fn(); render(await API.shop(id)); } catch (e) { $("#error").textContent = e.message; }
};
$("#live").onclick = run(() => API.activate(id));
$("#suspend").onclick = run(async () => { if (confirm("Stop new orders for this shop?")) await API.suspend(id); });
$("#resend").onclick = run(async () => { link = (await API.invite(id)).setup_link; });
$("#download").onclick = () => { const a = document.createElement("a"); a.href = `/platform/shops/${id}/qr`; a.download = "shop-qr.png"; a.click(); };
API.shop(id).then(render).catch(e => { $("#name").textContent = e.message; });
