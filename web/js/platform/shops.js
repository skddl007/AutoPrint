function planLabel(s) {
  if (s.subscription_active) {
    const exp = s.subscription_expires_at
      ? new Date(s.subscription_expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
      : "";
    return `<span class="badge good">${esc(s.subscription_plan_name || s.subscription_plan)}${exp ? " · " + exp : ""}</span>`;
  }
  const rem = s.free_prints_remaining ?? 0;
  if (rem > 0) return `<span class="badge warn">Trial: ${rem}/${s.free_prints_limit || 10} left</span>`;
  return `<span class="badge bad">Trial ended</span>`;
}

Promise.all([API.shops(), API.platformSubscriptions()]).then(([list, subs]) => {
  $("#kpi-shops").textContent = list.length;
  $("#kpi-live").textContent = `${list.filter(s => s.status === "live").length} live`;
  $("#kpi-subs").textContent = subs.count || 0;
  $("#kpi-rev").textContent = rupees(subs.total_revenue || 0);

  $("#rows").innerHTML = list.map(s => `<tr>
    <td>${esc(s.name)}</td>
    <td>${esc(s.phone)}</td>
    <td>${planLabel(s)}</td>
    <td>${badge(s.status)}</td>
    <td><a href="shop.html?id=${encodeURIComponent(s.id)}">Open</a></td>
  </tr>`).join("");

  $("#sub-rows").innerHTML = (subs.items || []).map(r => `<tr>
    <td>${new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
    <td><a href="shop.html?id=${encodeURIComponent(r.shop_id)}">${esc(r.shop_name)}</a></td>
    <td>${esc(r.plan_name)}${r.promo_code ? ` <span class="badge good">${esc(r.promo_code)}</span>` : ""}</td>
    <td><strong>${rupees(r.amount)}</strong></td>
    <td><code>${esc(r.rzp_payment_id || "—")}</code></td>
  </tr>`).join("") || '<tr><td colspan="5" class="muted">No subscription payments yet.</td></tr>';
}).catch(e => { $("#error").textContent = e.message; });

$("#f").onsubmit = async e => {
  e.preventDefault();
  try {
    const s = await API.addShop({ name: $("#name").value.trim(), phone: $("#phone").value.trim(), address: $("#address").value.trim() });
    try { sessionStorage.setItem("link:" + s.id, s.setup_link); } catch {}
    location.href = "shop.html?id=" + encodeURIComponent(s.id);
  } catch (err) { $("#error").textContent = err.message; }
};
